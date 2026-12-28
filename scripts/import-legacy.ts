import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { getDatabase } from "@/db/client";
import { readDump } from "@/domain/legacy-import/dump";
import { formatReport } from "@/domain/legacy-import/report";
import { importLegacy } from "@/domain/legacy-import/run";
import { getEnv } from "@/lib/env";
import { createVault } from "@/lib/vault";

const USAGE =
  "Usage: npm run import-legacy -- <mongodump folder> [--commit] [--report <file>]";

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      commit: { type: "boolean", default: false },
      report: { type: "string", default: "migration/data/import-report.md" },
    },
  });
  const [folder] = positionals;
  if (!folder) {
    throw new Error(USAGE);
  }
  const waterFee = Number(process.env.LEGACY_WATER_FEE ?? 50_000);
  if (!Number.isSafeInteger(waterFee) || waterFee < 0) {
    throw new Error("LEGACY_WATER_FEE must be a whole number");
  }

  const result = await importLegacy(getDatabase(), await readDump(folder), {
    vault: createVault(getEnv().DATA_ENCRYPTION_KEY),
    legacyKey: process.env.LEGACY_DATA_ENCRYPTION_KEY || undefined,
    waterFee,
    commit: values.commit,
  });
  await mkdir(dirname(values.report), { recursive: true });
  await writeFile(values.report, formatReport(result));

  const unexplained = result.differences.filter((row) => !row.explained);
  console.log(`Report: ${values.report}`);
  console.log(`Unexpected data: ${result.findings.length}`);
  console.log(`Records to review: ${result.issues.length}`);
  console.log(`Unexplained differences: ${unexplained.length}`);
  console.log(result.saved ? "Saved." : "Nothing was saved.");
  if (unexplained.length > 0) {
    process.exitCode = 1;
  }
}

main().then(
  () => process.exit(),
  (error) => {
    // A failed query lists its values, which include names. Show the cause.
    console.error((error.cause ?? error).message);
    process.exit(1);
  },
);
