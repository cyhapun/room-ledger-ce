import type { Database } from "@/db/client";
import { contractsToBill, listInvoices } from "@/domain/billing/overview";
import { daysBetween } from "@/domain/billing/payment-status";
import { addMonths, periodOf } from "@/domain/billing/period";
import {
  type DayAmount,
  electricityByMonth,
  loadIncome,
  monthSchedule,
  sumByContract,
  sumByMonth,
} from "@/domain/billing/statistics";
import {
  type ContractSummary,
  loadContracts,
} from "@/domain/contracts/queries";
import { contractsToRenew, stayLength } from "@/domain/contracts/terms";
import { listRooms } from "@/domain/rooms/service";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 30;

/** The last 30 days up to the given one, also those without any amount. */
function recentDays(days: readonly DayAmount[], day: string): DayAmount[] {
  return Array.from({ length: RECENT_DAYS }, (_, index) => {
    const age = RECENT_DAYS - 1 - index;
    const date = new Date(Date.parse(day) - age * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return {
      date,
      amount: days
        .filter((entry) => entry.date === date)
        .reduce((sum, { amount }) => sum + amount, 0),
    };
  });
}

/** Everything on the first page, as it is on the given day. */
export async function loadDashboard(db: Database, day: string) {
  const period = periodOf(day);
  const [rooms, contracts, invoices, income, electricity, schedule, toBill] =
    await Promise.all([
      listRooms(db, { archived: false }),
      loadContracts(db),
      listInvoices(db, "all", period),
      loadIncome(db),
      electricityByMonth(db),
      monthSchedule(db, day),
      contractsToBill(db, period),
    ]);

  const moveIns = contracts.map(({ startDate }) => once(startDate));
  const moveOuts = contracts.flatMap(({ endedOn }) =>
    endedOn ? [once(endedOn)] : [],
  );
  const firstOf = (days: readonly DayAmount[]) =>
    [period, ...days.map(({ date }) => periodOf(date))].sort()[0];
  const startsByMonth = sumByMonth(moveIns, firstOf(moveIns), period);
  const endsByMonth = sumByMonth(moveOuts, firstOf(moveIns), period);
  const startsByDay = recentDays(moveIns, day);
  const endsByDay = recentDays(moveOuts, day);
  const incomeByMonth = sumByMonth(income, firstOf(income), period);

  const isRenting = ({ startDate, endedOn }: (typeof contracts)[number]) =>
    startDate <= day && (endedOn === null || endedOn > day);
  const summary = (contract: ContractSummary) => {
    const ended =
      contract.endedOn && contract.endedOn <= day ? contract.endedOn : null;
    const started = contract.startDate <= day;
    return {
      ...labelOf(contract),
      startDate: contract.startDate,
      started,
      plannedEndDate: contract.plannedEndDate,
      endedOn: ended,
      rent: contract.rent,
      length: stayLength(
        contract.startDate,
        started ? (ended ?? day) : contract.startDate,
      ),
    };
  };
  const summaries = contracts.map((contract) => ({
    ...summary(contract),
    renting: isRenting(contract),
  }));
  /** The money each contract brought in from that day on, the most first. */
  const incomeSince = (from: string) => {
    const sums = sumByContract(income, from);
    // loadIncome returns dated entries in ascending Vietnam date order.
    const first = new Map<string, string>();
    const last = new Map<string, string>();
    for (const { date, amount, contractId } of income) {
      if (date < from || amount === 0) continue;
      if (!first.has(contractId)) first.set(contractId, date);
      last.set(contractId, date);
    }
    return summaries
      .map((contract) => ({
        ...contract,
        firstEntry: first.get(contract.contractId) ?? null,
        lastEntry: last.get(contract.contractId) ?? null,
        amount: sums.get(contract.contractId) ?? 0,
      }))
      .filter(({ renting, amount }) => renting || amount !== 0)
      .sort((a, b) => b.amount - a.amount);
  };
  const unpaid = invoices.filter(({ due }) => due > 0);
  const rentedRooms = new Set(
    contracts.filter(isRenting).map(({ roomId }) => roomId),
  );
  const firstElectricity = electricity.months[0]?.period ?? period;
  const electricityMonths = new Map(
    electricity.months.map((month) => [month.period, month]),
  );

  return {
    rooms: {
      total: rooms.length,
      rented: rooms.filter(({ id }) => rentedRooms.has(id)).length,
    },
    toBill,
    toRenew: contractsToRenew(contracts, day),
    /** Invoices that are not fully paid, oldest first. */
    unpaid: unpaid.reverse(),
    debt: unpaid.reduce((sum, { due }) => sum + due, 0),
    income: {
      thisMonth: incomeByMonth.at(-1)?.amount ?? 0,
      days: recentDays(income, day),
      months: incomeByMonth,
    },
    /** For the same ranges as the income itself. */
    incomeByContract: {
      days: incomeSince(startsByDay[0].date),
      6: incomeSince(`${addMonths(period, -5)}-01`),
      12: incomeSince(`${addMonths(period, -11)}-01`),
      all: incomeSince(""),
    },
    /** Who lives here now, the longest stay first. */
    stays: contracts
      .filter(isRenting)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((contract) => ({
        ...summary(contract),
        totalDays: daysBetween(contract.startDate, day),
      })),
    moves: {
      days: startsByDay.map(({ date, amount }, index) => ({
        date,
        starts: amount,
        ends: endsByDay[index].amount,
      })),
      months: startsByMonth.map(({ period, amount }, index) => ({
        period,
        starts: amount,
        ends: endsByMonth[index].amount,
      })),
    },
    electricity: {
      toReview: electricity.toReview,
      months: sumByMonth([], firstElectricity, period).map(
        ({ period }) =>
          electricityMonths.get(period) ?? { period, total: 0, rooms: [] },
      ),
    },
    schedule,
    period,
    daysInMonth: Number(lastDay(period).slice(8)),
  };
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;

/** The room and who signed, to name a contract in a chart. */
function labelOf(contract: ContractSummary) {
  return {
    contractId: contract.id,
    roomNumber: contract.roomNumber,
    tenantName: contract.tenants[0]?.fullName ?? null,
  };
}

function once(date: string): DayAmount {
  return { date, amount: 1 };
}

function lastDay(period: string): string {
  const next = Date.parse(`${addMonths(period, 1)}-01`);
  return new Date(next - DAY_MS).toISOString().slice(0, 10);
}
