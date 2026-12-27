import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { getEnv } from "@/lib/env";
import * as schema from "./schema";

/** Any PostgreSQL connection or transaction with this app's schema. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

let database: NodePgDatabase<typeof schema> | undefined;

export function getDatabase(): Database {
  database ??= drizzle(getEnv().DATABASE_URL, { schema, casing: "snake_case" });
  return database;
}
