import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { contracts, rooms } from "@/db/schema";
import {
  billableMonths,
  describeMonth,
  issueMonthlyInvoice,
  monthlyRecordedReading,
  recordMonthlyReading,
} from "@/domain/billing/invoices";
import {
  addMonths,
  dueDate,
  PERIOD_PATTERN,
  periodOf,
} from "@/domain/billing/period";
import { contractInvoices } from "@/domain/billing/queries";
import { BusinessRuleError } from "@/domain/errors";
import type { Context, State } from "./workflow";

export async function ledgerContext(
  db: Database,
  room: number,
  today: string,
  requested?: string,
): Promise<Context> {
  const current = periodOf(today);
  const empty = {
    period: requested ?? current,
    rent: 0,
    waterFee: 0,
    utilities: null,
  };
  const [record] = await db
    .select()
    .from(rooms)
    .where(and(eq(rooms.number, String(room)), isNull(rooms.archivedAt)));
  if (!record)
    return { month: empty, problem: "Không tìm thấy phòng đang hoạt động." };
  const active = await db
    .select()
    .from(contracts)
    .where(and(eq(contracts.roomId, record.id), isNull(contracts.endedOn)));
  if (
    active.length !== 1 ||
    active[0].startDate > today ||
    active[0].needsReview
  )
    return {
      month: empty,
      problem:
        "Cần một hợp đồng đang hiệu lực và đã được kiểm tra cho phòng này.",
    };
  const contract = active[0];
  const rows = (await contractInvoices(db, contract.id)).filter(
    (invoice) => invoice.kind === "monthly",
  );
  const eligible = billableMonths(
    contract,
    rows.map((invoice) => invoice.period),
    current,
  );
  const period =
    requested ??
    (rows.some((invoice) => invoice.period === current)
      ? current
      : eligible[contract.legacyId ? eligible.length - 1 : 0]);
  const existing = rows.find((invoice) => invoice.period === period);
  if (existing)
    return {
      month: { ...empty, period },
      contractId: contract.id,
      existing: existing.status === "paid" ? "paid" : "open",
      existingInvoiceId: existing.id,
    };
  if (
    !PERIOD_PATTERN.test(period) ||
    !eligible.includes(period) ||
    period > addMonths(current, 1)
  )
    return {
      month: empty,
      problem: "Kỳ này chưa thể lập. Hãy kiểm tra kỳ cần lập trong hợp đồng.",
    };
  try {
    const month = await describeMonth(db, contract, period);
    const reading = await monthlyRecordedReading(db, contract.id, period);
    if (reading?.replacedMeterUsage)
      return {
        month,
        problem:
          "Kỳ này có ghi nhận thay công tơ. Hãy mở hóa đơn từ hợp đồng để kiểm tra.",
      };
    const dueOn = dueDate(contract.startDate, period);
    return {
      month,
      contractId: contract.id,
      recorded: reading?.currentIndex,
      dueOn,
      early: today < dueOn,
      outstanding: rows.reduce(
        (sum, invoice) => sum + Math.max(0, invoice.due),
        0,
      ),
    };
  } catch (error) {
    if (error instanceof BusinessRuleError)
      return { month: empty, problem: error.message };
    throw error;
  }
}

export async function confirmLedger(
  db: Database,
  owner: string,
  review: State,
): Promise<State> {
  const context = review.context;
  if (!context?.contractId || review.status !== "preview" || !review.mode)
    throw new BusinessRuleError("Bản xem trước đã hết hiệu lực.");
  const reading =
    review.index === undefined ? undefined : { currentIndex: review.index };
  const request = {
    contractId: context.contractId,
    period: context.month.period,
    reading,
    confirmedUsage: review.checked
      ? (review.draft?.unusual?.usage ??
        (review.index ?? 0) - (context.month.utilities?.previousIndex ?? 0))
      : undefined,
  };
  const actor = { id: owner, source: "assistant" as const };
  const saved =
    review.mode === "meter"
      ? await recordMonthlyReading(db, actor, request, context.month)
      : await issueMonthlyInvoice(db, actor, request, context.month);
  return {
    ...review,
    status: "complete",
    actions: [],
    message:
      review.mode === "meter"
        ? "Đã lưu chỉ số điện vào Staging."
        : "Đã lập hóa đơn trên Staging.",
    receipt: { id: saved.id, kind: review.mode },
    link: review.mode === "meter" ? "/readings" : `/invoices/${saved.id}`,
  };
}
