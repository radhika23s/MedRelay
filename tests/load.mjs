// Repeatable local service benchmark. No external traffic or production records.
import { database } from "./database.mjs";
import { networkRead, networkChange } from "../lib/network.ts";
import { NETWORK } from "../lib/service.ts";
import { capture, validate } from "../lib/recovery.ts";
import assert from "node:assert/strict";
const { db, sql } = database();
const config = { MEDRELAY_ADMIN_EMAIL: "operator@example.invalid" };
const owner = { userId: "org", email: "org@example.invalid" };
const users = Array.from({ length: 40 }, (_, i) => ({
  userId: "member-" + i,
  email: "visitor" + i + "@example.invalid",
}));
for (const u of [owner, ...users])
  sql
    .prepare("INSERT INTO members VALUES(?,?,?,'approved',?)")
    .run(u.userId, crypto.randomUUID(), u.email, Date.now());
sql
  .prepare("INSERT INTO providers VALUES(?,?,?,?,?,?)")
  .run(
    crypto.randomUUID(),
    owner.userId,
    owner.email,
    "Demo bank",
    "Nigdi desk",
    "approved",
  );
const ids = Array.from({ length: 200 }, () => crypto.randomUUID());
for (const id of ids) {
  sql
    .prepare("INSERT INTO equipment VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(
      NETWORK,
      id,
      "Wheelchair",
      0,
      "Nigdi",
      "Demo bank",
      "Free loan",
      0,
      "Example only",
      "Good",
      "ready",
      Date.now(),
    );
  sql.prepare("INSERT INTO custody VALUES(?,?,?)").run(id, owner.userId, "off");
}
for (let i = 0; i < 500; i++) {
  sql
    .prepare("INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?)")
    .run(
      NETWORK,
      crypto.randomUUID(),
      ids[i % ids.length],
      users[i % users.length].userId,
      4,
      "returned",
      "",
      Date.now() - 9999999,
      Date.now() - 8000000,
    );
}
const timings = [];
const start = performance.now();
for (let round = 0; round < 5; round++) {
  await Promise.all(
    users.map(async (u) => {
      const t = performance.now(),
        data = await networkRead(db, u, config);
      assert.equal(data.items.length, 200);
      assert.ok(data.requests.every((r) => r.borrower === "You"));
      timings.push(performance.now() - t);
    }),
  );
}
const duration = performance.now() - start;
timings.sort((a, b) => a - b);
const item = ids[0];
const attempts = await Promise.allSettled(
  users.map((u) =>
    networkChange(db, u, config, {
      actor: "Borrower",
      action: "request",
      item,
      revision: 0,
      days: 5,
    }),
  ),
);
assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
assert.equal(
  attempts.filter((a) => a.status === "rejected" && a.reason.code === 409)
    .length,
  39,
);
const inventory = await networkRead(db, owner, config);
assert.equal(
  inventory.requests.filter((r) => r.status === "requested").length,
  1,
);
const snapshot = await capture(db);
validate(snapshot);
console.log(
  JSON.stringify({
    users: users.length,
    units: ids.length,
    history: 500,
    reads: timings.length,
    elapsedMs: Math.round(duration),
    p95Ms: Math.round(timings[189]),
    accepted: 1,
    conflicts: 39,
    snapshotBytes: JSON.stringify(snapshot).length,
  }),
);
sql.close();
