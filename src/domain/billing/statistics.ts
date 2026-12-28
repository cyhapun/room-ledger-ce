import { and, eq, isNull, like } from "drizzle-orm";
import type { Database } from "@/db/client";
import { invoices, meterReadings, rooms } from "@/db/schema";
import { listContracts } from "@/domain/contracts/queries";
import { vietnamDate } from "@/lib/dates";
import { invoiceTotal, usageOf } from "./calculate";
import { daysBetween, SOON_DAYS } from "./payment-status";
import { addMonths, dueDate, monthsBetween, periodOf } from "./period";
import { loadInvoices } from "./queries";

export type DayAmount = { date: string; amount: number };
export type Income = DayAmount & { contractId: string };

export async function loadIncome(db: Database): Promise<Income[]> {
  return incomeFromInvoices(await loadInvoices(db));
}

/**
 * Money earned from each contract, with the day in Vietnam. A deposit belongs to the tenant until
 * the settlement: then the part that covers what they owe is earned, and giving
 * back the rest is not a loss.
 */
function incomeFromInvoices(
  bills: Awaited<ReturnType<typeof loadInvoices>>,
): Income[] {
  const income: Income[] = [];
  for (const invoice of bills) {
    const { contractId } = invoice;
    const add = (time: Date, amount: number) =>
      income.push({ contractId, date: vietnamDate(time), amount });
    const deposit = -invoiceTotal(
      invoice.lines.filter(({ kind }) => kind === "deposit"),
    );
    if (deposit > 0 && !invoice.voidedAt) {
      const owed = invoice.total + deposit;
      add(invoice.issuedAt, Math.max(Math.min(deposit, owed), 0));
    }
    // A refund can include unused rent in addition to the deposit. Only
    // the part paid out beyond the deposit reduces income, even in installments.
    let returned = 0;
    for (const { method, paidAt, amount } of invoice.payments.toSorted(
      (a, b) => a.paidAt.getTime() - b.paidAt.getTime(),
    )) {
      if (method === "settlement") continue;
      if (deposit > 0 && invoice.total < 0) {
        const before = Math.max(0, returned - deposit);
        returned -= amount;
        const change = before - Math.max(0, returned - deposit);
        if (change !== 0) add(paidAt, change);
      } else {
        add(paidAt, amount);
      }
    }
  }
  return income.sort((a, b) => a.date.localeCompare(b.date));
}

/** The income of each contract from the given day on. */
export function sumByContract(
  income: readonly Income[],
  from: string,
): Map<string, number> {
  const sums = new Map<string, number>();
  for (const { contractId, date, amount } of income) {
    if (date >= from) {
      sums.set(contractId, (sums.get(contractId) ?? 0) + amount);
    }
  }
  return sums;
}

/** One entry for every month of the range, also for those without amounts. */
export function sumByMonth(
  days: readonly DayAmount[],
  from: string,
  to: string,
): { period: string; amount: number }[] {
  return Array.from({ length: monthsBetween(from, to) + 1 }, (_, index) => {
    const period = addMonths(from, index);
    return {
      period,
      amount: invoiceTotal(
        days.filter(({ date }) => periodOf(date) === period),
      ),
    };
  });
}

/** Newest first. `during` is a month (YYYY-MM) or a year (YYYY). */
export async function listReadings(db: Database, during?: string) {
  const found = await db
    .select({ reading: meterReadings, roomNumber: rooms.number })
    .from(meterReadings)
    .innerJoin(rooms, eq(rooms.id, meterReadings.roomId))
    .where(
      and(
        isNull(meterReadings.voidedAt),
        during ? like(meterReadings.period, `${during}%`) : undefined,
      ),
    );
  return found
    .map(({ reading, roomNumber }) => ({
      ...reading,
      roomNumber,
      usage: usageOf(reading),
    }))
    .sort(
      (a, b) =>
        b.period.localeCompare(a.period) ||
        byRoom.compare(a.roomNumber, b.roomNumber) ||
        b.currentIndex - a.currentIndex,
    );
}

const byRoom = new Intl.Collator("vi", { numeric: true });

/** kWh by the month they were billed in. Rooms with the highest use first. */
export async function electricityByMonth(db: Database) {
  const readings = await listReadings(db);
  const reliable = readings.filter(({ needsReview }) => !needsReview);
  const months = new Map<
    string,
    Map<string, { roomId: string; roomNumber: string; usage: number }>
  >();
  for (const { period, roomId, roomNumber, usage } of reliable) {
    const month = months.get(period) ?? new Map();
    months.set(period, month);
    const before = month.get(roomId)?.usage ?? 0;
    month.set(roomId, { roomId, roomNumber, usage: before + usage });
  }
  return {
    months: [...months]
      .map(([period, byRoomId]) => {
        const used = [...byRoomId.values()].sort((a, b) => b.usage - a.usage);
        return {
          period,
          total: used.reduce((sum, { usage }) => sum + usage, 0),
          rooms: used,
        };
      })
      .sort((a, b) => a.period.localeCompare(b.period)),
    /** Imported readings left out until the owner has checked them. */
    toReview: readings.length - reliable.length,
  };
}

export type ScheduleStatus = "invoiced" | "overdue" | "soon" | "later";

/** When rent falls due this month in each rented room. */
export async function monthSchedule(db: Database, day: string) {
  const period = periodOf(day);
  const active = await listContracts(db, { ended: false });
  const billed = new Set(
    (
      await db
        .select({ contractId: invoices.contractId })
        .from(invoices)
        .where(
          and(
            eq(invoices.period, period),
            eq(invoices.kind, "monthly"),
            isNull(invoices.voidedAt),
          ),
        )
    ).map(({ contractId }) => contractId),
  );
  return active
    .filter(({ startDate }) => periodOf(startDate) <= period)
    .map((contract) => {
      const dueOn = dueDate(contract.startDate, period);
      const daysLeft = daysBetween(day, dueOn);
      const status: ScheduleStatus = billed.has(contract.id)
        ? "invoiced"
        : daysLeft < 0
          ? "overdue"
          : daysLeft <= SOON_DAYS
            ? "soon"
            : "later";
      return {
        contractId: contract.id,
        roomNumber: contract.roomNumber,
        tenantName: contract.tenants[0]?.fullName ?? null,
        dueOn,
        daysLeft,
        status,
      };
    })
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}
