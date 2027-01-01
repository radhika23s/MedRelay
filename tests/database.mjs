import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
// SQLite test double for the two D1 methods used by the service.
export function database() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("drizzle/0000_slim_spacker_dave.sql", "utf8"));
  sql.exec(readFileSync("drizzle/0001_hard_cyclops.sql", "utf8"));
  sql.exec(readFileSync("drizzle/0002_pickup_payments.sql", "utf8"));
  sql.exec(readFileSync("drizzle/0003_members.sql", "utf8"));
  sql.exec(readFileSync("drizzle/0004_isolated_recovery.sql", "utf8"));
  const db = {
    prepare(q) {
      return {
        bind(...args) {
          return () => ({ results: sql.prepare(q).all(...args) });
        },
      };
    },
    async batch(batch) {
      sql.exec("BEGIN IMMEDIATE");
      try {
        const result = batch.map((fn) => fn());
        sql.exec("COMMIT");
        return result;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return { db, sql };
}
