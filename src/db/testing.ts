import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { drizzle as drizzlePostgres } from "drizzle-orm/node-postgres";
import { migrate as migratePostgres } from "drizzle-orm/node-postgres/migrator";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Client, Pool } from "pg";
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

/**
 * A temporary database on a real server, for tests that need several
 * connections at once. PGlite runs one transaction at a time.
 */
export async function createServerTestDatabase(
  serverUrl: string,
): Promise<{ db: Database; drop: () => Promise<void> }> {
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const server = new Client({ connectionString: serverUrl });
  await server.connect();
  await server.query(`CREATE DATABASE ${name}`);

  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.href });
  const db = drizzlePostgres(pool, { schema, casing: "snake_case" });
  await migratePostgres(db, { migrationsFolder: "./src/db/migrations" });

  return {
    db,
    drop: async () => {
      await pool.end();
      await server.query(`DROP DATABASE ${name}`);
      await server.end();
    },
  };
}
