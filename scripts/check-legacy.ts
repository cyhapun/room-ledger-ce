import { parseArgs } from "node:util";
import { getDatabase } from "@/db/client";
import {
  listLegacyIssues,
  resolveLegacyIssues,
} from "@/domain/legacy-review/service";

/** Lists the mistakes found by the import, and checks them off. */
async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { all: { type: "boolean", default: false } },
  });
  const db = getDatabase();
  const open = await listLegacyIssues(db, { resolved: false });
  const ids = values.all ? open.map(({ id }) => id) : positionals;
  if (ids.length > 0) {
    await resolveLegacyIssues(db, { id: null, source: "import" }, ids);
  }
  const left = await listLegacyIssues(db, { resolved: false });
  for (const { id, title, room, period, detail } of left) {
    console.log([id, room, period, title, detail].filter(Boolean).join(" | "));
  }
  console.log(`Checked off: ${open.length - left.length}`);
  console.log(`Left to check: ${left.length}`);
}

main().then(
  () => process.exit(),
  (error) => {
    console.error((error.cause ?? error).message);
    process.exit(1);
  },
);
