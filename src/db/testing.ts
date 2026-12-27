import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "./client";
import * as schema from "./schema";

/** A fresh in-memory PostgreSQL with every migration applied. */
export async function createTestDatabase(): Promise<Database> {
  const db = drizzle(new PGlite({ extensions: { btree_gist } }), {
    schema,
    casing: "snake_case",
  });
  await migrate(db, { migrationsFolder: "./src/db/migrations" });
  return db;
}
