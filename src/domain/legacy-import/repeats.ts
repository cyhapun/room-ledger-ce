import type { Issue } from "./issues";
import {
  createdAt,
  type LegacyData,
  type LegacyDocument,
  toDate,
  toInteger,
  toText,
} from "./values";

/**
 * The legacy app saved twice on a double click. For duplicate
 * records, the latest entry takes precedence. Contracts and readings that repeat are left
 * out here; their verbatim copies are kept.
 */
export function leaveOutRepeats(data: LegacyData, issues: Issue[]): LegacyData {
  const roomNumber = (reference: unknown) => {
    const text = toText(reference);
    const room = data.rooms.find(({ _id }) => toText(_id) === text);
    return toText(room?.room_number) || text;
  };

  const lastContract = new Map<string, string>();
  const openContracts = data.contracts.filter(
    (document) =>
      toText(document.room_id) &&
      toText(document.tenant_id) &&
      toDate(document.start_date) &&
      !toText(document.termination_date),
  );
  const contractGroups = Map.groupBy(openContracts, (document) =>
    [document.room_id, document.tenant_id, toDate(document.start_date)]
      .map(toText)
      .join(" "),
  );
  for (const group of contractGroups.values()) {
    const last = oldestFirst(group).at(-1);
    for (const document of group) {
      if (document !== last) {
        const legacyId = toText(document._id);
        lastContract.set(legacyId, toText(last?._id));
        issues.push({
          code: "repeated_contract",
          collection: "contracts",
          legacyId,
          room: roomNumber(document.room_id),
        });
      }
    }
  }

  const leftOut = new Set<LegacyDocument>();
  const readingGroups = Map.groupBy(
    data.electric_readings.filter(
      ({ room_id, month }) => toText(room_id) && toText(month),
    ),
    ({ room_id, month }) => `${toText(room_id)} ${toText(month)}`,
  );
  for (const group of readingGroups.values()) {
    const [first, ...others] = oldestFirst(group);
    let kept = first;
    for (const document of others) {
      const extra = repeatedReading(kept, document);
      if (extra !== document) {
        kept = document;
      }
      if (extra) {
        leftOut.add(extra);
        issues.push({
          code: "repeated_reading",
          collection: "electric_readings",
          legacyId: toText(extra._id),
          room: roomNumber(extra.room_id),
          period: toText(extra.month),
        });
      }
    }
  }

  return {
    ...data,
    contracts: data.contracts.filter(
      ({ _id }) => !lastContract.has(toText(_id)),
    ),
    electric_readings: data.electric_readings.filter(
      (document) => !leftOut.has(document),
    ),
    bills: data.bills.map((bill) => {
      const contract = lastContract.get(toText(bill.contract_id));
      return contract ? { ...bill, contract_id: contract } : bill;
    }),
  };
}

/** Which of two readings of one month to leave out, if any. */
function repeatedReading(earlier: LegacyDocument, later: LegacyDocument) {
  const from = toInteger(later.old_index);
  if (from === null) {
    return undefined;
  }
  if (from === toInteger(earlier.old_index)) {
    return earlier;
  }
  // Saving again started from the new index and added nothing.
  const addsNothing = from === toInteger(later.new_index);
  return addsNothing && from === toInteger(earlier.new_index)
    ? later
    : undefined;
}

/**
 * The invoices to void: those followed by another one of the same kind and
 * month, unless money was collected on them.
 */
export function repeatedInvoices(
  groups: Iterable<LegacyDocument[]>,
  payments: Map<string, LegacyDocument[]>,
): Set<LegacyDocument> {
  const hasMoney = (bill: LegacyDocument) =>
    bill.status === "paid" ||
    (toInteger(bill.paid_amount) ?? 0) !== 0 ||
    payments.has(toText(bill._id));
  return new Set(
    [...groups].flatMap((group) =>
      oldestFirst(group)
        .slice(0, -1)
        .filter((bill) => !hasMoney(bill)),
    ),
  );
}

function oldestFirst(documents: LegacyDocument[]): LegacyDocument[] {
  return documents.toSorted(
    (a, b) =>
      createdAt(a).getTime() - createdAt(b).getTime() ||
      toText(a._id).localeCompare(toText(b._id)),
  );
}
