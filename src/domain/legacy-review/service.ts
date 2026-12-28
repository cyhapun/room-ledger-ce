import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import {
  contracts,
  invoices,
  legacyIssues,
  meterReadings,
  rooms,
  tenants,
} from "@/db/schema";
import { type Actor, recordAudit } from "@/domain/audit/log";
import { formatPeriod } from "@/domain/billing/period";
import { BusinessRuleError } from "@/domain/errors";
import { ISSUES } from "@/domain/legacy-import/issues";

type Issue = typeof legacyIssues.$inferSelect;

/** Mistakes found in the legacy data, each with a link to its record. */
export async function listLegacyIssues(
  db: Database,
  { resolved }: { resolved: boolean },
) {
  const found = await db
    .select()
    .from(legacyIssues)
    .where(
      resolved
        ? isNotNull(legacyIssues.resolvedAt)
        : isNull(legacyIssues.resolvedAt),
    )
    .orderBy(asc(legacyIssues.room), asc(legacyIssues.period));
  const links = await recordLinks(db, found);
  return found.map((issue) => ({
    ...issue,
    title: ISSUES[issue.code as keyof typeof ISSUES] ?? issue.code,
    href: links.get(recordKey(issue)) ?? null,
  }));
}

/** Null when nothing was imported, so that there is nothing to review. */
export async function countOpenIssues(db: Database): Promise<number | null> {
  if ((await db.$count(legacyIssues)) === 0) {
    return null;
  }
  return db.$count(legacyIssues, isNull(legacyIssues.resolvedAt));
}

const recordKey = ({ collection, legacyId }: Issue) =>
  `${collection} ${legacyId}`;

async function recordLinks(db: Database, issues: Issue[]) {
  const links = new Map<string, string>();
  const idsOf = (collection: string) =>
    issues
      .filter((issue) => issue.collection === collection)
      .map((issue) => issue.legacyId);
  for (const [collection, table, path] of [
    ["rooms", rooms, "/rooms"],
    ["tenants", tenants, "/tenants"],
    ["contracts", contracts, "/contracts"],
    ["bills", invoices, "/invoices"],
  ] as const) {
    const rows = await db
      .select({ id: table.id, legacyId: table.legacyId })
      .from(table)
      .where(inArray(table.legacyId, idsOf(collection)));
    for (const { id, legacyId } of rows) {
      links.set(`${collection} ${legacyId}`, `${path}/${id}`);
    }
  }
  const readings = await db
    .select({ legacyId: meterReadings.legacyId, invoiceId: invoices.id })
    .from(meterReadings)
    .innerJoin(invoices, eq(invoices.readingId, meterReadings.id))
    .where(inArray(meterReadings.legacyId, idsOf("electric_readings")));
  for (const { legacyId, invoiceId } of readings) {
    links.set(`electric_readings ${legacyId}`, `/invoices/${invoiceId}`);
  }
  return links;
}

/**
 * Marks issues as checked. A record without open issues follows the usual
 * rules again, as far as it does not break them.
 */
export async function resolveLegacyIssues(
  db: Database,
  actor: Actor,
  ids: string[],
): Promise<void> {
  const issueIds = z.array(z.uuid()).min(1).max(10_000).parse(ids);
  await db.transaction(async (tx) => {
    const resolved = await tx
      .update(legacyIssues)
      .set({ resolvedAt: new Date() })
      .where(
        and(
          inArray(legacyIssues.id, issueIds),
          isNull(legacyIssues.resolvedAt),
        ),
      )
      .returning();
    for (const { id, code, collection, legacyId } of resolved) {
      await recordAudit(tx, actor, "legacy_issue.resolved", id, {
        code,
        collection,
        legacyId,
      });
    }

    const stillOpen = await tx
      .select()
      .from(legacyIssues)
      .where(isNull(legacyIssues.resolvedAt));
    const openRecords = new Set(stillOpen.map(recordKey));
    const records = new Map(
      resolved.map((issue) => [recordKey(issue), issue] as const),
    );
    for (const [key, issue] of records) {
      if (!openRecords.has(key)) {
        await clearFlag(tx, issue);
      }
    }
    if (resolved.some(({ code }) => code === "rebuilt_contract")) {
      await clearRebuiltContracts(tx, resolved, stillOpen);
    }
  });
}

async function clearFlag(tx: Database, issue: Issue) {
  const { collection, legacyId, room, period } = issue;
  if (collection === "bills") {
    const cleared = await tryClear(
      tx,
      invoices,
      eq(invoices.legacyId, legacyId),
    );
    // Unlike the others, a flagged invoice is left out of settlements.
    if (!cleared) {
      throw new BusinessRuleError(
        `Phòng ${room} có nhiều hóa đơn tháng ${formatPeriod(period ?? "")}. Cần hủy hóa đơn thừa trước`,
      );
    }
  } else if (collection === "tenants") {
    await tryClear(tx, tenants, eq(tenants.legacyId, legacyId));
  } else if (collection === "contracts") {
    await tryClear(tx, contracts, eq(contracts.legacyId, legacyId));
  } else if (collection === "electric_readings") {
    await tryClear(tx, meterReadings, eq(meterReadings.legacyId, legacyId));
  }
}

/** Such a contract has no document, so its issues are on its invoices. */
async function clearRebuiltContracts(
  tx: Database,
  resolved: Issue[],
  stillOpen: Issue[],
) {
  const contractsOf = async (issues: Issue[]) => {
    const legacyIds = issues
      .filter(({ code }) => code === "rebuilt_contract")
      .map(({ legacyId }) => legacyId);
    const rows = await tx
      .selectDistinct({ id: invoices.contractId })
      .from(invoices)
      .where(inArray(invoices.legacyId, legacyIds));
    return rows.map(({ id }) => id);
  };
  const waiting = new Set(await contractsOf(stillOpen));
  for (const id of await contractsOf(resolved)) {
    if (!waiting.has(id)) {
      await tryClear(tx, contracts, eq(contracts.id, id));
    }
  }
}

/** False when the record still breaks a rule. It then stays exempt. */
async function tryClear(
  tx: Database,
  table:
    | typeof invoices
    | typeof tenants
    | typeof contracts
    | typeof meterReadings,
  condition: SQL,
): Promise<boolean> {
  try {
    await tx.transaction(async (savepoint) => {
      await savepoint
        .update(table)
        .set({ needsReview: false })
        .where(condition);
    });
    return true;
  } catch (error) {
    if (isConstraintViolation(error)) {
      return false;
    }
    throw error;
  }
}

/** PostgreSQL error class 23. */
function isConstraintViolation(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return (
    cause instanceof Error &&
    "code" in cause &&
    String(cause.code).startsWith("23")
  );
}
