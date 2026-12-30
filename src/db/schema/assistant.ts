import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const rehearsals = pgTable(
  "assistant_rehearsals",
  {
    id: uuid().primaryKey(),
    owner: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    revision: integer().notNull(),
    envelope: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("rehearsal_owner").on(t.owner, t.createdAt),
    index("rehearsal_expiry").on(t.createdAt),
    check("bounded_revision", sql`${t.revision} between 1 and 40`),
    check(
      "encrypted_rehearsal",
      sql`${t.envelope} like 'v1.%' and length(${t.envelope}) <= 100000`,
    ),
  ],
);
