import { test } from "node:test";
import assert from "node:assert/strict";
import { database } from "./database.mjs";
import { runDrill } from "../lib/drill.ts";
import { verifiedCopy } from "../lib/recovery.ts";

test("hosted recovery drill runs once, has isolated storage and leaves live records alone", async () => {
  const { db, sql } = database();
  sql.exec(
    "INSERT INTO members VALUES('real','v','live@example.invalid','approved',10)",
  );
  let writes = 0,
    object;
  const bucket = {
    head: async () => object,
    put: async (key, content, options) => {
      assert.equal(key, "drill/v1/fixture.json");
      assert.ok(
        !content.includes("live@example.invalid") &&
          !content.includes("123456"),
      );
      writes++;
      return (object = {
        key,
        customMetadata: options.customMetadata,
        json: async () => JSON.parse(content),
      });
    },
    get: async () => object,
  };
  await Promise.all([runDrill(db, bucket), runDrill(db, bucket)]);
  assert.equal(writes, 1);
  assert.equal(
    sql.prepare("SELECT verified FROM drill_runs").get().verified,
    1,
  );
  assert.equal(
    sql.prepare("SELECT count(*) n FROM members WHERE state='approved'").get()
      .n,
    1,
  );
  assert.equal(sql.prepare("SELECT count(*) n FROM payment_log").get().n, 0);
  await assert.rejects(verifiedCopy(bucket, object.key));
  await assert.rejects(verifiedCopy(bucket, "network/v1/0.json", "drill"));
});
test("failed backup leaves only synthetic fixtures and a failure status", async () => {
  const { db, sql } = database();
  await runDrill(db, {
    head: async () => {
      throw Error("test outage");
    },
  });
  assert.equal(
    sql.prepare("SELECT status FROM drill_runs").get().status,
    "failed",
  );
  assert.equal(sql.prepare("SELECT count(*) n FROM drill_requests").get().n, 2);
  assert.equal(sql.prepare("SELECT count(*) n FROM requests").get().n, 0);
});
