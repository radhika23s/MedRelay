import { test } from "node:test";
import assert from "node:assert/strict";
import { read, change } from "../lib/service.ts";

import { database } from "./database.mjs";
function setup() {
  const { db, sql } = database();
  const get = (w = "a") => read(db, w);
  const act = async (action, extra = {}, user = "a") => {
    const actor = ["request", "cancel", "save"].includes(action)
      ? "Borrower"
      : "Provider";
    return (
      await change(db, user, {
        revision: (await get(user)).revision,
        actor,
        action,
        item: "mr-101",
        ...extra,
      })
    ).data;
  };
  return { sql, db, get, act };
}
test("user workspace isolation and missing identity", async () => {
  const { db, get, act } = setup();
  await assert.rejects(read(db, ""), { code: 401 });
  const a = await act("request", { days: 7 });
  const b = await get("b");
  assert.equal(b.requests.length, 0);
  await assert.rejects(act("approve", { booking: a.requests[0].id }, "b"), {
    code: 404,
  });
  assert.equal((await get()).revision, 1);
});
test("stale and simultaneous reservations cannot both commit", async () => {
  const { get, db, sql } = setup();
  await get();
  const a = {
    action: "request",
    actor: "Borrower",
    days: 1,
    revision: 0,
    item: "mr-101",
  };
  const results = await Promise.allSettled([
    change(db, "a", a),
    change(db, "a", a),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  await assert.rejects(change(db, "a", a), { code: 409 });
  assert.throws(
    () =>
      sql.exec(
        "INSERT INTO requests SELECT workspace,'other',item,'Another',days,status,pin,created,picked FROM requests",
      ),
    /UNIQUE/,
  );
  assert.equal((await get()).requests.length, 1);
  assert.equal((await get()).events.length, 1);
});
test("rental handover, queue, return, repair and inspection", async () => {
  const { act, get } = setup();
  const item = "mr-103";
  const [r] = (await act("request", { item, days: 7 })).requests;
  const book = { item, booking: r.id };
  await act("queue", { item });
  await assert.rejects(
    act("handover", { ...book, pin: "123456", checked: true }),
    { code: 409 },
  );
  const { pin } = (await act("approve", book)).requests.find(
    (b) => b.id === r.id,
  );
  await assert.rejects(
    act("handover", { ...book, pin: "000000", checked: true }),
    { code: 400 },
  );
  await act("handover", {
    ...book,
    pin,
    checked: true,
    method: "cash",
    received: true,
  });
  await assert.rejects(act("cancel", book), { code: 409 });
  await act("return", book);
  const d = await act("repair", { item });
  assert.equal(d.items.find((i) => i.id === item).state, "maintenance");
  assert.ok(d.requests.some((b) => b.status === "waiting"));
  await assert.rejects(act("inspect", { item }), { code: 400 });
  await act("inspect", { item, cleaned: true, checked: true });
  assert.equal(
    (await get()).requests.find((b) => b.borrower === "Demo neighbour").status,
    "requested",
  );
});
test("donation is permanent", async () => {
  const { act } = setup();
  const item = "mr-102";
  const [r] = (await act("request", { item })).requests;
  const b = { item, booking: r.id };
  const { pin } = (await act("approve", b)).requests[0];
  const done = await act("handover", { ...b, pin, checked: true });
  assert.equal(done.requests[0].status, "donated");
  await assert.rejects(act("request", { item }), { code: 409 });
  await assert.rejects(act("return", b), { code: 409 });
});
test("form validation, wrong action context, and saved items", async () => {
  const { act } = setup();
  await assert.rejects(act("request", { days: 0 }), { code: 400 });
  await assert.rejects(act("request", { days: 10, workspace: "b" }), {
    code: 400,
  });
  await assert.rejects(act("pause", { actor: "Borrower" }), { code: 403 });
  assert.deepEqual((await act("save")).saved, ["mr-101"]);
  assert.deepEqual((await act("save")).saved, []);
});
test("listing a loan and promoting the waitlist after cancellation", async () => {
  const { act } = setup();
  const listing = {
    title: "Test walker",
    provider: "Demo NGO",
    kind: 1,
    mode: "Free loan",
    condition: "Good",
    area: "Nigdi",
    rate: 0,
    notes: "Test listing",
  };
  await assert.rejects(act("add", { listing: { ...listing, rate: 50 } }), {
    code: 400,
  });
  const item = (await act("add", { listing })).items[0].id;
  const booking = (await act("request", { item, days: 3 })).requests[0].id;
  await act("queue", { item });
  const d = await act("cancel", { item, booking });
  assert.equal(
    d.requests.find((x) => x.borrower === "Demo neighbour").status,
    "requested",
  );
});
test("rate limit for committed changes", async () => {
  const { act } = setup();
  for (let i = 0; i < 50; i++) await act("save");
  await assert.rejects(act("save"), { code: 429 });
});
test("public practice runs without a database and never changes other visitors' data", async () => {
  const { seed } = await import("../lib/model.ts");
  const first = {
    items: seed(),
    requests: [],
    saved: [],
    events: [],
    revision: 0,
  };
  let data = first;
  async function apply(action, actor, extra = {}) {
    data = (
      await change(
        null,
        "guest",
        { item: "mr-103", revision: data.revision, action, actor, ...extra },
        undefined,
        data,
      )
    ).data;
  }
  await apply("request", "Borrower", { days: 7 });
  const booking = data.requests[0].id;
  await apply("approve", "Provider", { booking });
  const pin = data.requests[0].pin;
  await apply("handover", "Provider", {
    booking,
    pin,
    received: true,
    method: "cash",
    checked: true,
  });
  assert.equal(data.requests[0].ledger[0].amount, 840);
  await apply("return", "Provider", { booking });
  await apply("refundRequest", "Borrower", { booking });
  await apply("refundSent", "Provider", {
    booking,
    method: "cash",
    sent: true,
  });
  assert.equal(data.requests[0].ledger.length, 3);
  assert.equal(first.requests.length, 0);
  assert.equal(first.items[2].state, "ready");
  await assert.rejects(change(null, "shared:pune:v1", {}, undefined, first), {
    code: 403,
  });
});
