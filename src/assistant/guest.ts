import { isIP } from "node:net";
import { type SQL, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import type { Vault } from "@/lib/vault";
import { RateLimited } from "./llm";

export type Guest = { sessionId: string; guestUntil: number };
const expired = () =>
  new RateLimited("Phiên trải nghiệm đã hết hạn. Hãy mở lại bản thử.");
function active(g: Guest) {
  if (!g.sessionId || !(g.guestUntil > Date.now())) throw expired();
}
async function rows<T>(db: Database, query: SQL) {
  return ((await db.execute(query)) as unknown as { rows: T[] }).rows;
}
const key = (v: Vault, id: string) => `session:${v.digest(id)}`;
async function increment(
  db: Database,
  scope: string,
  until: number,
  max: number,
  message: string,
) {
  const [result] = await rows<{ used: number }>(
    db,
    sql`
 INSERT INTO public.demo_assistant(scope,expires_at,used) VALUES (${scope},${new Date(until).toISOString()},1)
 ON CONFLICT(scope) DO UPDATE SET used=demo_assistant.used+1 WHERE demo_assistant.used<${max} AND demo_assistant.expires_at>clock_timestamp()
 RETURNING used`,
  );
  if (!result) throw new RateLimited(message);
  return result.used;
}
const day = 86400000;
export async function reserveMessage(
  db: Database,
  vault: Vault,
  g: Guest,
  ip: string,
) {
  active(g);
  if (!isIP(ip)) throw new RateLimited("Chưa thể xác minh phiên trải nghiệm.");
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`DELETE FROM public.demo_assistant WHERE expires_at <= now()`,
    );
    const used = await increment(
      tx,
      key(vault, g.sessionId),
      g.guestUntil,
      10,
      "Bạn đã dùng hết 10 tin nhắn. Bạn vẫn có thể xem dữ liệu mẫu.",
    );
    if (used === 1) {
      const bucket = Math.floor(Date.now() / day);
      await increment(
        tx,
        "ip:" +
          bucket +
          ":" +
          vault.digest(`${bucket}x${Buffer.from(ip).toString("hex")}`),
        (bucket + 1) * day,
        2,
        "Mạng này đã dùng hết 2 phiên trải nghiệm trợ lý. Hạn mức mở lại lúc 07:00 giờ Việt Nam.",
      );
    }
    return 10 - used;
  });
}

// Charge actual HTTP attempts, including failover, outside the ledger transaction.
export async function reserveCall(db: Database) {
  const now = Date.now();
  await db.transaction(async (tx) => {
    for (const [width, max] of [
      [60000, 6],
      [day, 120],
    ]) {
      const n = Math.floor(now / width);
      await increment(
        tx,
        `api:${width}:${n}`,
        (n + 1) * width,
        max,
        width === day
          ? "Trợ lý đã hết lượt thử hôm nay."
          : "Trợ lý đang bận. Vui lòng thử lại sau một phút.",
      );
    }
  });
}
export async function guestUsage(db: Database, v: Vault, g: Guest) {
  active(g);
  const [row] = await rows<{ used: number }>(
    db,
    sql`SELECT used FROM public.demo_assistant WHERE scope=${key(v, g.sessionId)} AND expires_at>now()`,
  );
  return row?.used ?? 0;
}
export async function forgetGuest(db: Database, v: Vault, id: string) {
  await db.execute(
    sql`UPDATE public.demo_assistant SET payload=NULL, used=10 WHERE scope=${key(v, id)}`,
  );
}

const mutable = ["meter_readings", "invoices", "invoice_lines"] as const;
const tables = [
  "rooms",
  "tenants",
  "tariffs",
  "contract_tenants",
  "contracts",
  "payments",
  "legacy_issues",
  "contract_renewals",
  ...mutable,
] as const;
const privateTables = ["assistant_rehearsals", "audit_log"] as const;
const saved = [...mutable, ...privateTables];
// Only compile identifiers from the fixed lists above. Never fall back to
// public tables for an unqualified query on the sandbox connection.
const prepare = [
  "SET LOCAL search_path = pg_temp, pg_catalog",
  "CREATE TEMP TABLE users(id text PRIMARY KEY, role text) ON COMMIT DROP",
  "CREATE TEMP TABLE audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), at timestamptz default now(), actor_id text, source text, action text, entity_id text, details jsonb) ON COMMIT DROP",
  ...[...tables, "assistant_rehearsals"].map(
    (t) =>
      `CREATE TEMP TABLE ${t} (LIKE public.${t} INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES) ON COMMIT DROP`,
  ),
  ...tables.map((t) => `INSERT INTO pg_temp.${t} SELECT * FROM public.${t}`),
].join("; ");
const delta = sql.raw(
  "SELECT jsonb_build_object(" +
    saved
      .map(
        (t) =>
          `'${t}',COALESCE((SELECT jsonb_agg(to_jsonb(r)) FROM pg_temp.${t} r ${(mutable as readonly string[]).includes(t) ? `WHERE NOT EXISTS (SELECT 1 FROM public.${t} b WHERE b.id=r.id AND to_jsonb(b)=to_jsonb(r))` : ""}),'[]'::jsonb)`,
      )
      .join(",") +
    ")::text AS content",
);

export async function workspace<T>(
  db: Database,
  vault: Vault,
  g: Guest,
  write: boolean,
  run: (tx: Database) => Promise<T>,
): Promise<T> {
  active(g);
  const scope = key(vault, g.sessionId);
  return db.transaction(async (tx) => {
    if (write)
      await tx.execute(
        sql`INSERT INTO public.demo_assistant(scope,expires_at) VALUES(${scope},${new Date(g.guestUntil).toISOString()}) ON CONFLICT DO NOTHING`,
      );
    const [row] = await rows<{ payload: string | null }>(
      tx,
      sql`SELECT payload FROM public.demo_assistant WHERE scope=${scope} AND expires_at>now() ${write ? sql.raw("FOR UPDATE") : sql.raw("")}`,
    );
    if (write && !row) throw expired();
    if (!write && !row?.payload) return run(tx);
    await tx.execute(sql.raw(`DO $$ BEGIN ${prepare}; END $$`));
    // The synthetic writer exists only inside pg_temp. No session role is changed.
    await tx.execute(
      sql`INSERT INTO pg_temp.users VALUES(${g.sessionId},'manager')`,
    );
    if (row?.payload) {
      const state = JSON.parse(vault.decrypt(row.payload));
      if (state.scope !== scope) throw expired();
      for (const t of saved) {
        if (!state.data[t].length) continue;
        const table = sql.identifier(t);
        const source = sql`jsonb_populate_recordset(NULL::pg_temp.${table},${JSON.stringify(state.data[t])}::jsonb)`;
        await tx.execute(
          sql`DELETE FROM pg_temp.${table} WHERE id IN (SELECT id FROM ${source})`,
        );
        await tx.execute(
          sql`INSERT INTO pg_temp.${table} SELECT * FROM ${source}`,
        );
      }
    }
    const value = await run(tx);
    if (write) {
      const [snapshot] = await rows<{ content: string }>(tx, delta);
      const payload = vault.encrypt(
        JSON.stringify({ scope, data: JSON.parse(snapshot.content) }),
      );
      await tx.execute(
        sql`UPDATE public.demo_assistant SET payload=${payload} WHERE scope=${scope}`,
      );
    }
    active(g);
    return value;
  });
}
