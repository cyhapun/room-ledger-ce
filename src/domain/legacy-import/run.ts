import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "@/db/client";
import {
  account,
  contracts,
  contractTenants,
  invoiceLines,
  invoices,
  legacyDocuments,
  meterReadings,
  payments,
  rooms,
  tenants,
  user,
} from "@/db/schema";
import type { Vault } from "@/lib/vault";
import { convertAccounts } from "./accounts";
import { compare, type Difference } from "./compare";
import { convert } from "./convert";
import type { Dump } from "./dump";
import type { Issue } from "./issues";
import type { Finding } from "./survey";

export type ImportResult = {
  saved: boolean;
  counts: { collection: string; documents: number }[];
  issues: Issue[];
  differences: Difference[];
  /** Data the import did not expect. */
  findings: Finding[];
  /** Prices last used, for the owner to enter as the first tariff. */
  lastPrices: { electricity: number | null; water: number | null };
};

/** Undoes the transaction without being an error to the caller. */
class Rollback extends Error {}

/**
 * Imports a backup into an empty database and compares it with what the legacy
 * app shows. Nothing is saved without `commit`, or when a difference is
 * unexplained.
 */
export async function importLegacy(
  db: Database,
  dump: Dump,
  options: {
    vault: Vault;
    legacyKey: string | undefined;
    waterFee: number;
    commit: boolean;
  },
): Promise<ImportResult> {
  const { data, copies, findings } = dump;
  const { vault, legacyKey, waterFee, commit } = options;
  const converted = convert(data, {
    vault,
    legacyKey,
    legacyWaterFee: waterFee,
  });
  let result: ImportResult | undefined;

  try {
    await db.transaction(async (tx) => {
      await assertEmpty(tx);
      const usernames = await tx.select({ name: user.username }).from(user);
      const accounts = await convertAccounts(
        data.accounts,
        usernames.map(({ name }) => name),
      );

      await insertAll(
        tx,
        legacyDocuments,
        copies.map(({ collection, legacyId, content }) => ({
          collection,
          legacyId,
          encryptedContent: vault.encrypt(content),
        })),
      );
      await insertAll(tx, user, accounts.users);
      await insertAll(tx, account, accounts.credentials);
      await insertAll(tx, rooms, converted.rooms);
      await insertAll(tx, tenants, converted.tenants);
      await insertAll(tx, contracts, converted.contracts);
      await insertAll(tx, contractTenants, converted.contractTenants);
      await insertAll(tx, meterReadings, converted.readings);
      await insertAll(tx, invoices, converted.invoices);
      await insertAll(tx, invoiceLines, converted.lines);
      await insertAll(tx, payments, converted.payments);

      const issues = [...converted.issues, ...accounts.issues];
      const differences = await compare(tx, data, issues, {
        vault,
        legacyKey,
        waterFee,
      });
      const saved = commit && differences.every(({ explained }) => explained);
      result = {
        saved,
        counts: Object.entries(
          Object.groupBy(copies, ({ collection }) => collection),
        ).map(([collection, documents]) => ({
          collection,
          documents: documents?.length ?? 0,
        })),
        issues,
        differences,
        findings,
        lastPrices: lastPrices(converted),
      };
      if (!saved) {
        throw new Rollback();
      }
    });
  } catch (error) {
    if (!(error instanceof Rollback)) {
      throw error;
    }
  }
  if (!result) {
    throw new Error("The import did not finish");
  }
  return result;
}

async function assertEmpty(tx: Database) {
  for (const table of [rooms, tenants, contracts, legacyDocuments]) {
    if ((await tx.$count(table)) > 0) {
      throw new Error("The database already has data. Use an empty one");
    }
  }
}

/** PostgreSQL allows 65,535 parameters in a statement. */
async function insertAll<Table extends PgTable>(
  tx: Database,
  table: Table,
  rows: Table["$inferInsert"][],
) {
  const size = 1000;
  for (let start = 0; start < rows.length; start += size) {
    await tx.insert(table).values(rows.slice(start, start + size));
  }
}

function lastPrices({ readings, lines, invoices }: ReturnType<typeof convert>) {
  const newest = <Row extends { period: string }>(rows: Row[]) =>
    rows.toSorted((a, b) => a.period.localeCompare(b.period)).at(-1);
  const periods = new Map(invoices.map(({ id, period }) => [id, period]));
  const water = newest(
    lines
      .filter((line) => line.kind === "water")
      .map((line) => ({ ...line, period: periods.get(line.invoiceId) ?? "" })),
  );
  return {
    electricity:
      newest(readings.filter(({ unitPrice }) => unitPrice > 0))?.unitPrice ??
      null,
    water: water?.unitPrice ?? null,
  };
}
