import { randomUUID } from "node:crypto";
import type {
  contracts,
  contractTenants,
  invoiceLines,
  invoices,
  meterReadings,
  payments,
  rooms,
  tariffs,
  tenants,
} from "@/db/schema";
import { addMonths, PERIOD_PATTERN, periodOf } from "@/domain/billing/period";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import type { Vault } from "@/lib/vault";
import { decryptFernet, isFernetToken } from "./fernet";
import type { Issue } from "./issues";
import { leaveOutRepeats, repeatedInvoices } from "./repeats";
import { convertTariffs } from "./tariffs";
import {
  createdAt,
  firstAmount,
  type LegacyData,
  type LegacyDocument,
  toDate,
  toInteger,
  toText,
  toTimestamp,
} from "./values";

type Row<Table extends { $inferInsert: object }> = Table["$inferInsert"] & {
  id: string;
};

export type ConvertedData = {
  rooms: Row<typeof rooms>[];
  tenants: Row<typeof tenants>[];
  contracts: Row<typeof contracts>[];
  contractTenants: (typeof contractTenants.$inferInsert)[];
  readings: Row<typeof meterReadings>[];
  invoices: Row<typeof invoices>[];
  lines: (typeof invoiceLines.$inferInsert)[];
  payments: (typeof payments.$inferInsert)[];
  tariffs: (typeof tariffs.$inferInsert)[];
  issues: Issue[];
};

export type ConvertOptions = {
  vault: Vault;
  legacyKey: string | undefined;
  /** Shown by the legacy app on invoices without a stored total or water. */
  legacyWaterFee: number;
};

/** Turns legacy documents into rows. Bad records are kept and reported. */
export function convert(
  original: LegacyData,
  options: ConvertOptions,
): ConvertedData {
  const issues: Issue[] = [];
  const data = leaveOutRepeats(original, issues);
  const roomIndex = convertRooms(data.rooms, issues);
  const tenantIndex = convertTenants(data.tenants, options, issues);
  const contractIndex = convertContracts(data, roomIndex, tenantIndex, issues);
  const readings = convertReadings(data, roomIndex, contractIndex, issues);
  const billing = convertBills(
    data,
    roomIndex,
    contractIndex,
    readings,
    options,
    issues,
  );

  flagOverlaps(contractIndex.rows, roomIndex, issues);
  flagReadings(readings, billing.invoices, roomIndex, issues);
  setStartIndexes(data, contractIndex.rows, readings, roomIndex, issues);

  reportRoomStatuses(data, roomIndex, contractIndex.rows, issues);

  const converted = {
    rooms: roomIndex.rows,
    tenants: tenantIndex.rows,
    contracts: contractIndex.rows,
    contractTenants: contractIndex.tenants,
    readings,
    ...billing,
  };
  return {
    ...converted,
    tariffs: convertTariffs(converted, options.legacyWaterFee, issues),
    issues,
  };
}

// Rooms

type RoomIndex = {
  rows: ConvertedData["rooms"];
  /** Finds a room by its MongoDB id, then by its number. */
  find(reference: unknown): Row<typeof rooms> | undefined;
  /** Holds records whose room was deleted. */
  unknown(): Row<typeof rooms>;
  number(id: string): string;
};

function convertRooms(documents: LegacyDocument[], issues: Issue[]): RoomIndex {
  const rows: ConvertedData["rooms"] = [];
  const byReference = new Map<string, Row<typeof rooms>>();
  const numbers = new Set<string>();

  for (const document of documents) {
    const legacyId = toText(document._id);
    const original = toText(document.room_number) || "Không số";
    let number = original;
    for (let copy = 2; numbers.has(number); copy++) {
      number = `${original} (${copy})`;
    }
    if (number !== original) {
      issues.push({
        code: "duplicate_room",
        collection: "rooms",
        legacyId,
        room: number,
      });
    }
    if (!toText(document.room_number)) {
      issues.push({
        code: "missing_room_number",
        collection: "rooms",
        legacyId,
        room: number,
      });
    }
    numbers.add(number);
    const row = {
      id: randomUUID(),
      number,
      listPrice: Math.max(toInteger(document.price) ?? 0, 0),
      legacyId,
      createdAt: createdAt(document),
    };
    rows.push(row);
    byReference.set(legacyId, row);
  }
  for (const row of rows) {
    if (!byReference.has(row.number)) {
      byReference.set(row.number, row);
    }
  }

  let placeholder: Row<typeof rooms> | undefined;
  return {
    rows,
    find: (reference) => byReference.get(toText(reference)),
    unknown() {
      if (!placeholder) {
        placeholder = {
          id: randomUUID(),
          number: "Phòng đã xóa ở app cũ",
          listPrice: 0,
          archivedAt: new Date(),
        };
        rows.push(placeholder);
      }
      return placeholder;
    },
    number: (id) => rows.find((row) => row.id === id)?.number ?? "",
  };
}

// Tenants

type TenantIndex = {
  rows: ConvertedData["tenants"];
  /** Finds a tenant by MongoDB id, then by national ID. */
  find(reference: unknown): Row<typeof tenants> | undefined;
};

function decryptLegacy(value: unknown, key: string | undefined): string {
  const text = toText(value);
  if (!isFernetToken(text)) {
    return text;
  }
  if (!key) {
    throw new Error("LEGACY_DATA_ENCRYPTION_KEY is needed for this data");
  }
  return decryptFernet(text, key).trim();
}

function convertTenants(
  documents: LegacyDocument[],
  { vault, legacyKey }: ConvertOptions,
  issues: Issue[],
): TenantIndex {
  const byLegacyId = new Map<string, Row<typeof tenants>>();
  const byDigest = new Map<string, Row<typeof tenants>>();

  for (const document of documents) {
    const legacyId = toText(document._id);
    const nationalId = decryptLegacy(document.cccd, legacyKey);
    const phone = decryptLegacy(document.phone, legacyKey);
    const digest = nationalId ? vault.digest(nationalId) : null;
    const isDuplicate = digest !== null && byDigest.has(digest);
    if (isDuplicate) {
      issues.push({
        code: "duplicate_national_id",
        collection: "tenants",
        legacyId,
      });
    }
    const fullName = toText(document.full_name);
    if (!fullName) {
      issues.push({ code: "missing_name", collection: "tenants", legacyId });
    }
    const row = {
      id: randomUUID(),
      fullName: fullName || "Không rõ tên",
      nationalIdEncrypted: nationalId ? vault.encrypt(nationalId) : null,
      nationalIdDigest: digest,
      phoneEncrypted: phone ? vault.encrypt(phone) : null,
      gender: toText(document.gender) || null,
      birthYear: toInteger(document.birth_year),
      needsReview: isDuplicate,
      legacyId,
      createdAt: createdAt(document),
    };
    byLegacyId.set(legacyId, row);
    if (digest && !isDuplicate) {
      byDigest.set(digest, row);
    }
  }
  return {
    rows: [...byLegacyId.values()],
    find(reference) {
      const text = toText(reference);
      return (
        byLegacyId.get(text) ??
        (text ? byDigest.get(vault.digest(text)) : undefined)
      );
    },
  };
}

// Contracts

type ContractIndex = {
  rows: ConvertedData["contracts"];
  tenants: ConvertedData["contractTenants"];
  find(bill: LegacyDocument): Row<typeof contracts>;
};

/** Invoices without a contract id get a rebuilt contract of their own. */
function contractKey(bill: LegacyDocument): string {
  return toText(bill.contract_id) || `bill:${toText(bill._id)}`;
}

function isSettlement(bill: LegacyDocument): boolean {
  return bill.type === "liquidation";
}

function periodOfDocument(document: LegacyDocument): string {
  const month = toText(document.month);
  return PERIOD_PATTERN.test(month)
    ? month
    : periodOf(toDate(createdAt(document)) ?? "1970-01-01");
}

function convertContracts(
  data: LegacyData,
  roomIndex: RoomIndex,
  tenantIndex: TenantIndex,
  issues: Issue[],
): ContractIndex {
  const rows = new Map<string, Row<typeof contracts>>();
  const links: ConvertedData["contractTenants"] = [];
  const billsByContract = Map.groupBy(data.bills, contractKey);

  const link = (contractId: string, reference: unknown) => {
    const tenant = tenantIndex.find(reference);
    if (tenant) {
      links.push({ contractId, tenantId: tenant.id, isPrimary: true });
    }
    return tenant !== undefined;
  };

  for (const document of data.contracts) {
    const legacyId = toText(document._id);
    const report = (code: Issue["code"]) =>
      issues.push({
        code,
        collection: "contracts",
        legacyId,
        room: room?.number,
      });
    const room = roomIndex.find(document.room_id);
    const bills = billsByContract.get(legacyId) ?? [];

    const startDate = toDate(document.start_date);
    const firstPeriod = bills.map(periodOfDocument).sort()[0];
    const start =
      startDate ??
      (firstPeriod
        ? `${firstPeriod}-01`
        : (toDate(createdAt(document)) ?? "1970-01-01"));
    const terminated = toText(document.termination_date) !== "";
    const endedOn = toDate(document.termination_date);
    const datesAreValid =
      startDate !== null && (!terminated || (endedOn ?? "") >= start);

    const id = randomUUID();
    rows.set(legacyId, {
      id,
      roomId: (room ?? roomIndex.unknown()).id,
      rent: contractRent(terminated, room?.listPrice, bills),
      deposit: Math.max(toInteger(document.deposit) ?? 0, 0),
      startDate: start,
      // Ending a contract overwrote its agreed end, so that date is lost.
      plannedEndDate: terminated ? null : toDate(document.end_date),
      endedOn: terminated && (endedOn ?? "") < start ? start : endedOn,
      startMeterIndex: 0,
      legacyTerm: toText(document.contract_type) || null,
      needsReview: !datesAreValid || !room,
      legacyId,
      createdAt: createdAt(document),
    });
    if (!room) {
      report("unknown_room");
    }
    if (!link(id, document.tenant_id)) {
      report("unknown_tenant");
    }
    if (!datesAreValid) {
      report("invalid_dates");
    }
  }

  endReplacedContracts([...rows.values()], billsByContract, roomIndex, issues);

  for (const [key, bills] of billsByContract) {
    if (rows.has(key)) {
      continue;
    }
    const periods = bills.map(periodOfDocument).sort();
    const source = bills.find((bill) => roomIndex.find(bill.room_id));
    const room = roomIndex.find(source?.room_id) ?? roomIndex.unknown();
    const id = randomUUID();
    rows.set(key, {
      id,
      roomId: room.id,
      rent: contractRent(true, undefined, bills),
      startDate: `${periods[0]}-01`,
      endedOn: `${addMonths(periods[periods.length - 1], 1)}-01`,
      startMeterIndex: 0,
      needsReview: true,
      legacyId: key,
      createdAt: createdAt(bills[0]),
    });
    link(id, bills.find((bill) => bill.tenant_id)?.tenant_id);
    for (const bill of bills) {
      issues.push({
        code: "rebuilt_contract",
        collection: "bills",
        legacyId: toText(bill._id),
        room: room.number,
        period: periodOfDocument(bill),
      });
    }
  }

  reportTenantStatuses(data, rows, links, tenantIndex, issues);
  return {
    rows: [...rows.values()],
    tenants: links,
    find(bill) {
      const contract = rows.get(contractKey(bill));
      if (!contract) {
        throw new Error(`No contract for invoice ${toText(bill._id)}`);
      }
      return contract;
    },
  };
}

/**
 * The legacy app lets a new contract start without ending the previous one,
 * and then shows only the last one as active.
 */
function endReplacedContracts(
  rows: ConvertedData["contracts"],
  billsByContract: Map<string, LegacyDocument[]>,
  roomIndex: RoomIndex,
  issues: Issue[],
) {
  const order = (row: Row<typeof contracts>) =>
    `${row.startDate} ${row.legacyId}`;
  const sorted = rows
    .filter((row) => !row.needsReview)
    .sort((a, b) => order(a).localeCompare(order(b)));
  for (const [position, row] of sorted.entries()) {
    const next = sorted
      .slice(position + 1)
      .find((other) => other.roomId === row.roomId);
    if (row.endedOn || !next) {
      continue;
    }
    row.endedOn = next.startDate;
    const bills = billsByContract.get(row.legacyId ?? "") ?? [];
    row.rent = contractRent(true, row.rent, bills);
    issues.push({
      code: "replaced_contract",
      collection: "contracts",
      legacyId: row.legacyId ?? "",
      room: roomIndex.number(row.roomId),
      detail: `hợp đồng mới từ ${formatDate(next.startDate)}`,
    });
  }
}

/** Legacy contracts had no rent: invoices used the price of the room. */
function contractRent(
  ended: boolean,
  roomPrice: number | undefined,
  bills: LegacyDocument[],
): number {
  if (!ended && roomPrice !== undefined) {
    return roomPrice;
  }
  const billed = bills
    .filter((bill) => !isSettlement(bill))
    .sort((a, b) => periodOfDocument(a).localeCompare(periodOfDocument(b)))
    .map((bill) => firstAmount(bill.room_price, bill.rent_amount))
    .filter((amount) => amount > 0);
  return billed.at(-1) ?? roomPrice ?? 0;
}

function reportTenantStatuses(
  data: LegacyData,
  rows: Map<string, Row<typeof contracts>>,
  links: ConvertedData["contractTenants"],
  tenantIndex: TenantIndex,
  issues: Issue[],
) {
  const active = new Set(
    [...rows.values()].filter((row) => !row.endedOn).map((row) => row.id),
  );
  const renting = new Set(
    links
      .filter((link) => active.has(link.contractId))
      .map((link) => link.tenantId),
  );
  for (const document of data.tenants) {
    const tenant = tenantIndex.find(document._id);
    const status = toText(document.rental_status);
    if (
      tenant &&
      status &&
      (status === "Đang thuê") !== renting.has(tenant.id)
    ) {
      issues.push({
        code: "status_of_tenant",
        collection: "tenants",
        legacyId: toText(document._id),
        detail: status,
      });
    }
  }
}

function reportRoomStatuses(
  data: LegacyData,
  roomIndex: RoomIndex,
  rows: ConvertedData["contracts"],
  issues: Issue[],
) {
  const occupied = new Set(
    rows.filter((row) => !row.endedOn).map((row) => row.roomId),
  );
  for (const document of data.rooms) {
    const room = roomIndex.find(document._id);
    const status = toText(document.status);
    if (room && status && (status === "occupied") !== occupied.has(room.id)) {
      issues.push({
        code: "status_of_room",
        collection: "rooms",
        legacyId: toText(document._id),
        room: room.number,
        detail: status === "occupied" ? "đang thuê" : "trống",
      });
    }
  }
}

/** Of overlapping contracts, the one that started last is kept unflagged. */
function flagOverlaps(
  rows: ConvertedData["contracts"],
  roomIndex: RoomIndex,
  issues: Issue[],
) {
  const newestFirst = rows
    .filter((row) => !row.needsReview)
    .sort((a, b) =>
      `${b.startDate}${b.legacyId}`.localeCompare(
        `${a.startDate}${a.legacyId}`,
      ),
    );
  const accepted: typeof newestFirst = [];
  const isEmpty = (row: Row<typeof contracts>) => row.endedOn === row.startDate;
  for (const row of newestFirst) {
    const overlaps = accepted.some(
      (other) =>
        other.roomId === row.roomId &&
        !isEmpty(row) &&
        !isEmpty(other) &&
        (!row.endedOn || row.endedOn > other.startDate) &&
        (!other.endedOn || other.endedOn > row.startDate),
    );
    if (overlaps) {
      row.needsReview = true;
      issues.push({
        code: "overlapping_contract",
        collection: "contracts",
        legacyId: row.legacyId ?? "",
        room: roomIndex.number(row.roomId),
      });
    } else {
      accepted.push(row);
    }
  }
}

// Meter readings

function convertReadings(
  data: LegacyData,
  roomIndex: RoomIndex,
  contractIndex: ContractIndex,
  issues: Issue[],
): ConvertedData["readings"] {
  return data.electric_readings.map((document) => {
    const legacyId = toText(document._id);
    const period = periodOfDocument(document);
    const found = roomIndex.find(document.room_id);
    const room = found ?? roomIndex.unknown();
    const report = (code: Issue["code"], detail?: string) =>
      issues.push({
        code,
        collection: "electric_readings",
        legacyId,
        room: room.number,
        period,
        detail,
      });

    const previous = toInteger(document.old_index ?? 0);
    const current = toInteger(document.new_index);
    const isValid =
      previous !== null &&
      current !== null &&
      previous >= 0 &&
      current >= previous;
    if (!isValid) {
      report(
        "invalid_reading",
        `${toText(document.old_index)} → ${toText(document.new_index)}`,
      );
    }
    const usage = toInteger(document.usage);
    if (isValid && usage !== null && usage !== current - previous) {
      report("usage_differs", `${formatNumber(usage)} kWh`);
    }
    if (!found) {
      report("unknown_room", toText(document.room_id));
    }
    if (!PERIOD_PATTERN.test(toText(document.month))) {
      report("invalid_period", toText(document.month));
    }

    const match = found
      ? matchContract(data, contractIndex, room.id, period, current)
      : undefined;
    if (!match) {
      report("reading_without_contract");
    }
    return {
      id: randomUUID(),
      roomId: room.id,
      contractId: match?.contractId ?? null,
      period,
      kind: match?.kind ?? "monthly",
      previousIndex: previous ?? 0,
      currentIndex: current ?? previous ?? 0,
      unitPrice: Math.max(toInteger(document.price_per_kwh) ?? 0, 0),
      needsReview: !isValid || !match,
      legacyId,
      createdAt: createdAt(document),
    };
  });
}

/** Legacy readings name only a room, so the invoice of the month decides. */
function matchContract(
  data: LegacyData,
  contractIndex: ContractIndex,
  roomId: string,
  period: string,
  currentIndex: number | null,
) {
  const billed = data.bills
    .filter((bill) => periodOfDocument(bill) === period)
    .map((bill) => ({ bill, contract: contractIndex.find(bill) }))
    .filter(({ contract }) => contract.roomId === roomId)
    .sort(
      (a, b) =>
        Number(toInteger(b.bill.usage) !== 0) -
        Number(toInteger(a.bill.usage) !== 0),
    )
    .find(
      ({ bill }) =>
        currentIndex !== null && toInteger(bill.curr_index) === currentIndex,
    );
  if (billed) {
    return {
      contractId: billed.contract.id,
      kind: isSettlement(billed.bill)
        ? ("settlement" as const)
        : ("monthly" as const),
    };
  }
  const active = contractIndex.rows
    .filter(
      (contract) =>
        contract.roomId === roomId &&
        periodOf(contract.startDate) <= period &&
        (!contract.endedOn || periodOf(contract.endedOn) >= period),
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .at(-1);
  return active && { contractId: active.id, kind: "monthly" as const };
}

function flagReadings(
  readings: ConvertedData["readings"],
  converted: ConvertedData["invoices"],
  roomIndex: RoomIndex,
  issues: Issue[],
) {
  const flag = (
    reading: ConvertedData["readings"][number],
    code: Issue["code"],
  ) => {
    reading.needsReview = true;
    issues.push({
      code,
      collection: "electric_readings",
      legacyId: reading.legacyId ?? "",
      room: roomIndex.number(reading.roomId),
      period: reading.period,
    });
  };
  const matched = readings.filter((reading) => reading.contractId);
  const groups = Map.groupBy(
    matched,
    ({ contractId, period, kind }) => `${contractId} ${period} ${kind}`,
  );
  for (const group of groups.values()) {
    if (group.length > 1) {
      for (const reading of group) {
        flag(reading, "duplicate_reading");
      }
    }
  }
  // The next invoice must start from the last index that was billed, so an
  // unbilled reading stays with its room but not with the contract.
  const billed = new Set(
    converted.map(({ contractId, period }) => `${contractId} ${period}`),
  );
  for (const reading of matched) {
    if (!billed.has(`${reading.contractId} ${reading.period}`)) {
      flag(reading, "reading_without_invoice");
      reading.contractId = null;
    }
  }
}

/** The index a contract started from, and a check of where it stands now. */
function setStartIndexes(
  data: LegacyData,
  rows: ConvertedData["contracts"],
  readings: ConvertedData["readings"],
  roomIndex: RoomIndex,
  issues: Issue[],
) {
  const billsByContract = Map.groupBy(data.bills, contractKey);
  const roomDocuments = new Map(
    data.rooms.map((room) => [roomIndex.find(room._id)?.id, room]),
  );
  for (const row of rows) {
    const own = readings
      .filter((reading) => reading.contractId === row.id)
      .sort(
        (a, b) =>
          a.period.localeCompare(b.period) || a.currentIndex - b.currentIndex,
      );
    const firstBill = (billsByContract.get(row.legacyId ?? "") ?? [])
      .filter((bill) => toInteger(bill.prev_index) !== null)
      .sort((a, b) =>
        periodOfDocument(a).localeCompare(periodOfDocument(b)),
      )[0];
    const roomDocument = roomDocuments.get(row.roomId);
    const roomNow = toInteger(roomDocument?.current_electric_index);
    row.startMeterIndex = Math.max(
      toInteger(firstBill?.prev_index) ?? own[0]?.previousIndex ?? roomNow ?? 0,
      0,
    );

    const contractNow = own.at(-1)?.currentIndex ?? row.startMeterIndex;
    if (
      !row.endedOn &&
      !row.needsReview &&
      roomNow !== null &&
      roomNow !== contractNow
    ) {
      issues.push({
        code: "meter_differs",
        collection: "contracts",
        legacyId: row.legacyId ?? "",
        room: roomIndex.number(row.roomId),
        detail: `phòng ${formatNumber(roomNow)}, hợp đồng ${formatNumber(contractNow)}`,
      });
    }
  }
}

// Invoices and payments

function convertBills(
  data: LegacyData,
  roomIndex: RoomIndex,
  contractIndex: ContractIndex,
  readings: ConvertedData["readings"],
  { legacyWaterFee }: ConvertOptions,
  issues: Issue[],
): Pick<ConvertedData, "invoices" | "lines" | "payments"> {
  const converted: ReturnType<typeof convertBills> = {
    invoices: [],
    lines: [],
    payments: [],
  };
  const paymentsByBill = Map.groupBy(data.payments, (payment) =>
    toText(payment.bill_id),
  );
  const groupKey = (bill: LegacyDocument) =>
    `${contractIndex.find(bill).id} ${periodOfDocument(bill)} ${isSettlement(bill)}`;
  const groups = Map.groupBy(data.bills, groupKey);
  const repeats = repeatedInvoices(groups.values(), paymentsByBill);

  for (const bill of data.bills) {
    const legacyId = toText(bill._id);
    const contract = contractIndex.find(bill);
    const period = periodOfDocument(bill);
    const id = randomUUID();
    let needsReview = false;
    const report = (code: Issue["code"], detail?: string, review = true) => {
      needsReview ||= review;
      issues.push({
        code,
        collection: "bills",
        legacyId,
        room: roomIndex.number(contract.roomId),
        period,
        detail,
      });
    };

    const { lines, total, storedTotalDiffers } = billLines(
      bill,
      legacyWaterFee,
    );
    if (!PERIOD_PATTERN.test(toText(bill.month))) {
      report("invalid_period", toText(bill.month));
    }
    const isRepeat = repeats.has(bill);
    if (isRepeat) {
      report("repeated_invoice", undefined, false);
    }
    const valid = groups.get(groupKey(bill))?.filter((b) => !repeats.has(b));
    if (!isRepeat && valid && valid.length > 1) {
      report("duplicate_invoice");
    }
    if (storedTotalDiffers) {
      report("total_differs");
    }

    const paid = billPayments(
      bill,
      id,
      total,
      paymentsByBill.get(legacyId) ?? [],
      report,
      issues,
    );
    const due = total - paid.reduce((sum, payment) => sum + payment.amount, 0);
    if (due < 0) {
      report(
        isSettlement(bill) ? "settlement_overwrote_rent" : "overpaid",
        `đã thu ${formatMoney(total - due)}, hóa đơn ${formatMoney(total)}`,
      );
    }
    const status = toText(bill.status);
    // Without a status, the legacy app shows an invoice for nothing as unpaid.
    const shownAsPaid = status ? status === "paid" : due <= 0 && total > 0;
    if (shownAsPaid !== due <= 0) {
      report(
        "status_differs",
        `app cũ ghi ${shownAsPaid ? "đã trả" : "chưa trả"}`,
        shownAsPaid,
      );
    }

    const kind = isSettlement(bill) ? "settlement" : "monthly";
    const reading = isRepeat
      ? { id: null }
      : billReading(bill, contract, period, kind, readings);
    if (reading.issue) {
      report(reading.issue, undefined, false);
    }
    converted.invoices.push({
      id,
      contractId: contract.id,
      period,
      kind,
      readingId: reading.id,
      issuedAt: createdAt(bill),
      ...(isRepeat && {
        voidedAt: new Date(),
        voidReason: "Tạo trùng ở app cũ",
      }),
      needsReview,
      legacyId,
      createdAt: createdAt(bill),
    });
    converted.lines.push(
      ...lines.map((line, position) => ({ invoiceId: id, position, ...line })),
    );
    converted.payments.push(...paid);
  }

  const known = new Set(data.bills.map((bill) => toText(bill._id)));
  for (const payment of data.payments) {
    if (!known.has(toText(payment.bill_id))) {
      issues.push({
        code: "payment_without_invoice",
        collection: "payments",
        legacyId: toText(payment._id),
        detail: toText(payment.amount),
      });
    }
  }
  return converted;
}

/** Finds the reading of an invoice, or rebuilds it when it was deleted. */
function billReading(
  bill: LegacyDocument,
  contract: Row<typeof contracts>,
  period: string,
  kind: "monthly" | "settlement",
  readings: ConvertedData["readings"],
): { id: string | null; issue?: Issue["code"] } {
  const currentIndex = toInteger(bill.curr_index);
  const candidates = readings.filter(
    (reading) =>
      reading.contractId === contract.id &&
      reading.period === period &&
      reading.kind === kind,
  );
  const exact = candidates.find(
    (reading) => reading.currentIndex === currentIndex,
  );
  if (exact) {
    return { id: exact.id };
  }
  const previousIndex = toInteger(bill.prev_index);
  if (
    currentIndex === null ||
    previousIndex === null ||
    previousIndex < 0 ||
    currentIndex <= previousIndex
  ) {
    return { id: null };
  }
  if (candidates.length > 0) {
    return { id: null, issue: "reading_differs" };
  }
  const id = randomUUID();
  readings.push({
    id,
    roomId: contract.roomId,
    contractId: contract.id,
    period,
    kind,
    previousIndex,
    currentIndex,
    unitPrice: Math.max(toInteger(bill.kwh_price) ?? 0, 0),
    createdAt: createdAt(bill),
  });
  return { id, issue: "rebuilt_reading" };
}

type Line = Omit<typeof invoiceLines.$inferInsert, "invoiceId" | "position">;

function billLines(bill: LegacyDocument, legacyWaterFee: number) {
  const storedTotal = toInteger(bill.total);
  const hasTotal = bill.total !== null && bill.total !== undefined;
  const rent = firstAmount(bill.room_price, bill.rent_amount);
  const electricity = firstAmount(
    bill.electric_cost,
    bill.electric_amount,
    bill.electric,
  );
  let water = firstAmount(bill.water_cost, bill.water_amount, bill.water);
  if (!hasTotal && water === 0 && !("water_cost" in bill)) {
    water = legacyWaterFee;
  }
  const other = firstAmount(bill.other_cost);

  const single = (
    kind: Line["kind"],
    description: string,
    amount: number,
  ): Line => ({ kind, description, quantity: 1, unitPrice: amount, amount });
  const usage = toInteger(bill.usage) ?? 0;
  const price = toInteger(bill.kwh_price) ?? 0;
  const electricityLine =
    usage * price === electricity
      ? {
          ...single("electricity", "Tiền điện", electricity),
          quantity: usage,
          unitPrice: price,
        }
      : single("electricity", "Tiền điện", electricity);

  const sum = rent + electricity + water + other;
  const total = storedTotal ?? sum;
  const lines = [
    single("rent", "Tiền phòng", rent),
    electricityLine,
    single("water", "Tiền nước", water),
    single("other", "Khoản khác", other),
    single("adjustment", "Chênh lệch trong dữ liệu cũ", total - sum),
  ].filter((line) => line.amount !== 0);
  return { lines, total, storedTotalDiffers: total !== sum };
}

const PAYMENT_METHODS = new Map([
  ["Chuyển khoản", "transfer" as const],
  ["Tiền mặt", "cash" as const],
]);

/** The legacy app kept payments in three places that could disagree. */
function billPayments(
  bill: LegacyDocument,
  invoiceId: string,
  total: number,
  documents: LegacyDocument[],
  report: (code: Issue["code"], detail?: string, review?: boolean) => void,
  issues: Issue[],
) {
  const convertPayment = (source: {
    amount: number;
    method: unknown;
    paidAt: Date;
    legacyId?: string;
    note?: string;
  }) => {
    const label = toText(source.method);
    const method = PAYMENT_METHODS.get(label) ?? ("other" as const);
    return {
      invoiceId,
      amount: source.amount,
      method,
      paidAt: source.paidAt,
      note: source.note ?? (method === "other" && label ? label : null),
      legacyId: source.legacyId ?? null,
      createdAt: source.paidAt,
    };
  };

  const recorded = documents.flatMap((document) => {
    const amount = toInteger(document.amount);
    const legacyId = toText(document._id);
    if (!amount) {
      issues.push({
        code: "invalid_amount",
        collection: "payments",
        legacyId,
        detail: toText(document.amount),
      });
      return [];
    }
    const paidAt = toTimestamp(document.payment_date) ?? createdAt(document);
    return [
      convertPayment({ amount, method: document.method, paidAt, legacyId }),
    ];
  });
  const sumOf = (rows: { amount: number }[]) =>
    rows.reduce((sum, { amount }) => sum + amount, 0);
  const lastPaidAt = toTimestamp(bill.paid_at) ?? createdAt(bill);
  const shown = toInteger(bill.paid_amount);

  if (shown === null) {
    if (recorded.length === 0 && bill.status === "paid" && total > 0) {
      report("paid_without_record", undefined, false);
      return [
        convertPayment({
          amount: total,
          method: bill.paid_method,
          paidAt: lastPaidAt,
          note: "Thêm khi chuyển dữ liệu: hóa đơn cũ đã đánh dấu đã trả",
        }),
      ];
    }
    return recorded;
  }

  const missing = shown - sumOf(recorded);
  if (missing === 0) {
    return recorded;
  }
  if (recorded.length === 0 && Array.isArray(bill.payment_history)) {
    const history = bill.payment_history.flatMap((entry: LegacyDocument) => {
      const amount = toInteger(entry?.amount);
      return amount
        ? [
            convertPayment({
              amount,
              method: entry.method,
              paidAt: toTimestamp(entry.date) ?? lastPaidAt,
            }),
          ]
        : [];
    });
    if (sumOf(history) === shown) {
      return history;
    }
  }
  report(
    "payments_differ",
    `hóa đơn ghi ${formatMoney(shown)}, các lần thu ${formatMoney(sumOf(recorded))}`,
  );
  // Money that was recorded is never dropped, and what was shown is kept.
  return missing > 0
    ? [
        ...recorded,
        convertPayment({
          amount: missing,
          method: bill.paid_method,
          paidAt: lastPaidAt,
          note: "Thêm khi chuyển dữ liệu: phần đã trả không có lần thu",
        }),
      ]
    : recorded;
}
