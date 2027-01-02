import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { importKnowledge } from "@/assistant/knowledge/import";
import { createTestDatabase } from "@/db/testing";
import { createVault } from "@/lib/vault";

async function main() {
  const mode = process.argv[2];
  if (process.argv.length !== 3 || (mode !== "dry-run" && mode !== "apply")) {
    throw new Error("Choose dry-run or apply");
  }
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));
  const db = await createTestDatabase();
  try {
    const report = await importKnowledge(
      db,
      createVault(randomBytes(32).toString("base64")),
      input,
      { mode, expectedDatabase: "postgres" },
    );
    console.log(
      JSON.stringify({ target: "disposable-pglite", mode, ...report }),
    );
  } finally {
    await db.$client.close();
  }
}

main().catch(() => {
  console.error("Knowledge import check failed");
  process.exitCode = 1;
});
