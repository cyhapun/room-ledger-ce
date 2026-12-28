import type { Database } from "@/db/client";
import { contractsToBill, listInvoices } from "@/domain/billing/overview";
import { addMonths, periodOf } from "@/domain/billing/period";
import {
  type DayAmount,
  electricityByMonth,
  incomeByDay,
  monthSchedule,
  sumByMonth,
} from "@/domain/billing/statistics";
import { loadContracts } from "@/domain/contracts/queries";
import { contractsToRenew } from "@/domain/contracts/terms";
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
      incomeByDay(db),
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

function once(date: string): DayAmount {
  return { date, amount: 1 };
}

function lastDay(period: string): string {
  const next = Date.parse(`${addMonths(period, 1)}-01`);
  return new Date(next - DAY_MS).toISOString().slice(0, 10);
}
