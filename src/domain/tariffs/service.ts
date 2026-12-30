import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { contracts, invoices, rooms, tariffs } from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import {
  firstDayOf,
  formatPeriod,
  PERIOD_PATTERN,
  periodOf,
} from "@/domain/billing/period";
import { BusinessRuleError } from "@/domain/errors";

const price = z.int().min(0).max(1_000_000_000);

export const tariffSchema = z.object({
  /** Null for every room without prices of its own. */
  roomId: z.uuid().nullable(),
  /** The first month of use these prices apply to. */
  period: z.string().regex(PERIOD_PATTERN),
  electricityPrice: price,
  waterFee: price,
});

/** Newest first. */
export async function listTariffs(db: Database) {
  return db
    .select({
      id: tariffs.id,
      roomNumber: rooms.number,
      effectiveFrom: tariffs.effectiveFrom,
      electricityPrice: tariffs.electricityPrice,
      waterFee: tariffs.waterFee,
    })
    .from(tariffs)
    .leftJoin(rooms, eq(rooms.id, tariffs.roomId))
    .orderBy(desc(tariffs.effectiveFrom), desc(tariffs.createdAt));
}

export async function addTariff(
  db: Database,
  actor: Actor,
  input: z.input<typeof tariffSchema>,
): Promise<{ id: string }> {
  const { period, ...values } = tariffSchema.parse(input);
  return db.transaction(async (tx) => {
    const [tariff] = await tx
      .insert(tariffs)
      .values({ ...values, effectiveFrom: firstDayOf(period) })
      .onConflictDoNothing()
      .returning({ id: tariffs.id });
    if (!tariff) {
      throw new BusinessRuleError(
        `Đã có giá áp dụng từ tháng ${formatPeriod(period)}`,
      );
    }
    await recordAudit(tx, actor, "tariff.added", tariff.id, {
      period,
      ...values,
    });
    return tariff;
  });
}

/** Undoes a typing mistake. Refused once an invoice could have used it. */
export async function removeTariff(
  db: Database,
  actor: Actor,
  id: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [tariff] = await tx
      .select()
      .from(tariffs)
      .where(eq(tariffs.id, id))
      .for("update");
    if (!tariff) {
      throw new BusinessRuleError("Không tìm thấy bảng giá");
    }
    const [used] = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .innerJoin(contracts, eq(contracts.id, invoices.contractId))
      .where(
        and(
          isNull(invoices.voidedAt),
          gte(invoices.period, periodOf(tariff.effectiveFrom)),
          gte(invoices.createdAt, tariff.createdAt),
          tariff.roomId ? eq(contracts.roomId, tariff.roomId) : undefined,
        ),
      )
      .limit(1);
    if (used) {
      throw new BusinessRuleError(
        "Giá này có thể đã được dùng trong hóa đơn. Hãy thêm giá mới",
      );
    }
    await tx.delete(tariffs).where(eq(tariffs.id, id));
    await recordAudit(tx, actor, "tariff.removed", id, {
      roomId: tariff.roomId,
      effectiveFrom: tariff.effectiveFrom,
      electricityPrice: tariff.electricityPrice,
      waterFee: tariff.waterFee,
    });
  });
}
