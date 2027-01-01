import { test } from "node:test";
import assert from "node:assert/strict";
import { database } from "./database.mjs";
import { networkRead, networkChange } from "../lib/network.ts";
import { drain, forecast, paymentMode } from "../lib/integrations.ts";
import { parseMutation } from "../lib/request.ts";
import { read } from "../lib/service.ts";
const user = (userId) => ({ userId, email: userId + "@example.invalid" });
const admin = user("operator"),
  ngo = user("ngo"),
  alice = user("alice"),
  bob = user("bob");
const form = { name: "Community Bank", point: "Pune centre, 10 am to 4 pm" };
const listing = {
  title: "Folding chair",
  kind: 0,
  area: "Nigdi",
  provider: form.name,
  mode: "Free loan",
  rate: 0,
  notes: "Inspect before pickup",
  condition: "Good",
};
function setup(config = {}) {
  const { db, sql } = database(),
    c = { MEDRELAY_ADMIN_EMAIL: admin.email, ...config };
  for (const u of [ngo, alice, bob])
    sql
      .prepare("INSERT INTO members VALUES(?,?,?,'approved',?)")
      .run(u.userId, crypto.randomUUID(), u.email, Date.now());
  const get = (u) => networkRead(db, u, c);
  const act = async (u, action, extra = {}, send) =>
    networkChange(
      db,
      u,
      c,
      {
        actor: ["request", "cancel", "save", "refundRequest"].includes(action)
          ? "Borrower"
          : "Provider",
        revision: (await get(u)).revision,
        action,
        ...extra,
      },
      send,
    );
  async function enroll(who = ngo, name = form.name) {
    const target = (await act(who, "apply", { ...form, name })).data.network
      .membership.id;
    await act(admin, "accept", { target });
    return target;
  }
  async function unit(mode = "Free loan") {
    const target = await enroll();
    const item = (
      await act(ngo, "add", {
        listing: { ...listing, mode, rate: mode === "Rental" ? 20 : 0 },
      })
    ).data.items[0].id;
    return { item, target };
  }
  async function reserve(mode) {
    const { item, target } = await unit(mode);
    const booking = (await act(alice, "request", { item, days: 5 })).data
      .requests[0].id;
    const b = { item, booking };
    await act(ngo, "approve", b);
    const pin = (await act(alice, "issue", b)).data.requests[0].pin;
    return { b, pin, target };
  }
  return { act, get, enroll, unit, reserve, db, sql, c };
}
test("sign-in, provider review, membership privacy and demo isolation", async () => {
  const { act, get, db } = setup();
  await assert.rejects(get(null), { code: 401 });
  await read(db, "alice");
  assert.equal((await get(alice)).items.length, 0);
  const target = (await act(ngo, "apply", form)).data.network.membership.id;
  await assert.rejects(act(ngo, "accept", { target }), { code: 403 });
  await assert.rejects(act(ngo, "add", { listing }), { code: 403 });
  assert.equal((await get(bob)).network.applications.length, 0);
  assert.equal((await get(admin)).network.applications[0].email, ngo.email);
  await act(admin, "reject", { target });
  await act(ngo, "apply", form);
  await act(admin, "accept", { target });
  await assert.rejects(
    act(ngo, "add", { listing: { ...listing, provider: "Another" } }),
    { code: 403 },
  );
});
test("operator desk is reserved for admin and cannot self-book", async () => {
  const { act } = setup();
  await assert.rejects(act(ngo, "desk", form), { code: 403 });
  const provider = (await act(admin, "desk", { point: form.point })).data
    .network.membership.name;
  const item = (await act(admin, "add", { listing: { ...listing, provider } }))
    .data.items[0].id;
  await assert.rejects(act(admin, "request", { item, days: 3 }), { code: 403 });
  await assert.rejects(act(admin, "queue", { item }), { code: 403 });
});
test("only the listing provider can approve, suspension blocks operations", async () => {
  const { act, get, unit, enroll } = setup();
  const { item, target } = await unit();
  await enroll(bob, "Other charity");
  const booking = (await act(alice, "request", { item, days: 7 })).data
    .requests[0].id;
  for (const who of [alice, bob, admin])
    await assert.rejects(act(who, "approve", { item, booking }), { code: 403 });
  await assert.rejects(act(bob, "cancel", { item, booking }), { code: 403 });
  await act(alice, "save", { item });
  assert.deepEqual((await get(bob)).saved, []);
  assert.equal((await get(bob)).requests.length, 0);
  assert.equal((await get(bob)).items[0].busy, true);
  await act(admin, "suspend", { target });
  await assert.rejects(act(ngo, "approve", { item, booking }), { code: 404 });
  assert.equal((await get(bob)).items.length, 0);
  await act(alice, "cancel", { item, booking });
});
test("borrower-only code, expiry, rotation, failed attempts and lockout", async () => {
  const { act, get, reserve, sql } = setup();
  const { b, pin } = await reserve();
  assert.match(pin, /^\d{6}$/);
  assert.equal((await get(ngo)).requests[0].pin, "");
  assert.equal((await get(admin)).requests.length, 0);
  await assert.rejects(act(ngo, "issue", b), { code: 403 });
  sql.exec("UPDATE pickup SET expires=1");
  assert.equal((await get(alice)).requests[0].pin, "");
  await assert.rejects(act(ngo, "handover", { ...b, checked: true, pin }), {
    code: 400,
  });
  const fresh = (await act(alice, "issue", b)).data.requests[0].pin;
  for (let n = 0; n < 4; n++)
    await assert.rejects(
      act(ngo, "handover", { ...b, checked: true, pin: "000000" }),
      { code: 400 },
    );
  await assert.rejects(
    act(ngo, "handover", { ...b, checked: true, pin: fresh }),
    { code: 429 },
  );
  assert.equal((await get(alice)).requests[0].status, "approved");
});
test("one-time handover, inspection and FIFO promotion", async () => {
  const { act, get, reserve } = setup();
  const { b, pin } = await reserve();
  await act(bob, "request", { item: b.item, days: 3 });
  await act(ngo, "handover", { ...b, checked: true, pin });
  await assert.rejects(act(ngo, "handover", { ...b, checked: true, pin }));
  await act(ngo, "return", b);
  await assert.rejects(act(ngo, "inspect", { item: b.item, checked: true }), {
    code: 400,
  });
  assert.equal((await get(bob)).requests[0].status, "waiting");
  await act(ngo, "inspect", { item: b.item, checked: true, cleaned: true });
  assert.equal((await get(bob)).requests[0].status, "requested");
  assert.equal((await get(alice)).requests[0].pin, "");
});
test("two simultaneous users cannot reserve a donation twice", async () => {
  const { act, get, unit, db, c } = setup();
  const { item } = await unit("Donation");
  const revision = (await get(alice)).revision;
  const attempts = await Promise.allSettled(
    [alice, bob].map((u) =>
      networkChange(db, u, c, {
        action: "request",
        actor: "Borrower",
        revision,
        item,
        days: 1,
      }),
    ),
  );
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await get(ngo)).requests.length, 1);
  await assert.rejects(act(bob, "request", { item, days: 3 }), { code: 409 });
});
test("disabled services and guarded live keys", async () => {
  const { act, enroll } = setup();
  await enroll();
  assert.equal(
    paymentMode({
      RAZORPAY_KEY_ID: "rzp_live_example",
      RAZORPAY_KEY_SECRET: "mock",
    }),
    "off",
  );
  assert.equal(
    (
      await act(ngo, "add", {
        listing: { ...listing, mode: "Rental", rate: 20 },
      })
    ).data.items[0].billing,
    "manual",
  );
  await assert.rejects(act(alice, "subscribe"), { code: 503 });
});
test("server verifies amount, booking, ownership and duplicate checkout with mocked Razorpay", async () => {
  const { act, reserve } = setup({
    RAZORPAY_KEY_ID: "rzp_test_example",
    RAZORPAY_KEY_SECRET: "mock",
  });
  const { b, pin } = await reserve("Rental");
  await act(ngo, "handover", { ...b, pin, checked: true });
  const link = {
    id: "plink_ab12",
    amount: 10000,
    currency: "INR",
    reference_id: b.booking.replaceAll("-", ""),
    short_url: "https://rzp.io/i/example",
    status: "created",
    amount_paid: 0,
  };
  const create = async (url, opts) => {
    if (opts.method === "GET") return Response.json({ payment_links: [] });
    assert.equal(JSON.parse(opts.body).amount, 10000);
    return Response.json(link);
  };
  await assert.rejects(act(bob, "checkout", b, create), { code: 403 });
  assert.equal(
    (await act(alice, "checkout", b, create)).paymentUrl,
    link.short_url,
  );
  const fetchLink = async () => Response.json({ payment_links: [link] });
  link.status = "paid";
  link.amount_paid = 1;
  await assert.rejects(act(alice, "checkout", b, fetchLink), { code: 409 });
  link.amount_paid = 10000;
  assert.equal(
    (await act(alice, "checkout", b, fetchLink)).data.requests[0].paid,
    true,
  );
  await assert.rejects(act(alice, "checkout", b, fetchLink), { code: 409 });
});
test("opt-in email, retry and idempotency with mock provider", async () => {
  const { act, db, sql, unit, c } = setup({
    RESEND_API_KEY: "mock",
    MAIL_FROM: "test@example.invalid",
  });
  const { item } = await unit();
  await act(ngo, "subscribe");
  await act(alice, "request", { item, days: 4 });
  let key;
  await drain(db, c, async (_, opts) => {
    key = opts.headers["Idempotency-Key"];
    return new Response(null, { status: 503 });
  });
  assert.ok(key);
  sql.exec("UPDATE outbox SET tried=0");
  await drain(db, c, async (_, opts) => {
    assert.equal(opts.headers["Idempotency-Key"], key);
    assert.deepEqual(JSON.parse(opts.body).to, [ngo.email]);
    assert.ok(!opts.body.includes(alice.email));
    return Response.json({});
  });
  assert.equal(sql.prepare("SELECT count(*) n FROM outbox").get().n, 0);
  await act(ngo, "unsubscribe");
});
test("demand waits for 12 weeks of data and reports rolling error", () => {
  const w = 604800000,
    now = Date.now(),
    times = Array.from({ length: 24 }, (_, i) => now - Math.floor(i / 2) * w);
  assert.equal(forecast([], now, 0).estimate, null);
  assert.equal(forecast(times, now, now - w).estimate, null);
  assert.deepEqual(forecast(times, now, now - 12 * w), {
    count: 2,
    estimate: 2,
    error: 0,
  });
});
test("test rental never becomes a live charge after switching keys", async () => {
  const { act, reserve, c } = setup({
    RAZORPAY_KEY_ID: "rzp_test_example",
    RAZORPAY_KEY_SECRET: "mock",
  });
  const { b, pin } = await reserve("Rental");
  await act(ngo, "handover", { ...b, pin, checked: true });
  c.RAZORPAY_KEY_ID = "rzp_live_example";
  c.ENABLE_LIVE_PAYMENTS = "true";
  await assert.rejects(
    act(alice, "checkout", b, () => assert.fail("Unexpected gateway call")),
    { code: 409 },
  );
  await act(ngo, "return", b);
});
test("request envelope enforces origin, metadata, JSON and byte limits", async () => {
  const origin = "https://example.invalid";
  const parse = (body, headers = {}) =>
    parseMutation(
      new Request(origin + "/api/relay", {
        method: "POST",
        body,
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "X-MedRelay": "1",
          ...headers,
        },
      }),
      origin,
    );
  assert.deepEqual(await parse("{}"), {});
  for (const override of [
    { Origin: "https://other.invalid" },
    { "X-MedRelay": "0" },
    { "Sec-Fetch-Site": "cross-site" },
    { "Content-Type": "text/plain" },
  ])
    await assert.rejects(parse("{}", override), { code: 403 });
  await assert.rejects(parse("x"), { code: 400 });
  await assert.rejects(parse(JSON.stringify("₹".repeat(1700))), { code: 413 });
});
test("cash pickup requires provider, live code, exact server total and confirmation", async () => {
  const { act, get, reserve } = setup();
  const { b, pin } = await reserve("Rental");
  const handover = { ...b, pin, checked: true, method: "cash", received: true };
  await assert.rejects(act(alice, "handover", handover), { code: 403 });
  await assert.rejects(act(ngo, "handover", { ...handover, amount: 1 }), {
    code: 400,
  });
  await assert.rejects(
    act(ngo, "handover", { ...handover, received: undefined }),
    { code: 400 },
  );
  await assert.rejects(act(ngo, "handover", { ...handover, method: "upi" }), {
    code: 400,
  });
  assert.equal((await get(alice)).requests[0].ledger.length, 0);
  await act(ngo, "handover", handover);
  const paid = (await get(alice)).requests[0];
  assert.equal(paid.paid, true);
  assert.equal(paid.ledger[0].amount, 100);
  assert.equal(paid.ledger[0].method, "cash");
  await assert.rejects(act(alice, "checkout", b), { code: 409 });
  await assert.rejects(act(alice, "refundRequest", b), { code: 409 });
  await act(ngo, "return", b);
  await assert.rejects(
    act(ngo, "depositSent", { ...b, sent: true, method: "cash" }),
    { code: 409 },
  );
});
test("provider-only QR and separate deposit and rental refund receipts", async () => {
  const { get, act } = setup();
  const { paymentQR } = await import("../lib/payments.ts");
  const details = { ...form, vpa: "example@invalid", payee: "Pune Test" };
  await assert.rejects(act(ngo, "apply", { ...details, vpa: "x@y&am=5" }), {
    code: 400,
  });
  await assert.rejects(act(ngo, "apply", { ...details, payee: "" }), {
    code: 400,
  });
  const target = (await act(ngo, "apply", details)).data.network.membership.id;
  await act(admin, "accept", { target });
  await assert.rejects(
    act(ngo, "add", { listing: { ...listing, deposit: 10 } }),
    { code: 400 },
  );
  const item = (
    await act(ngo, "add", {
      listing: { ...listing, mode: "Rental", rate: 75, deposit: 600 },
    })
  ).data.items[0].id;
  const booking = (await act(alice, "request", { item, days: 2 })).data
    .requests[0].id;
  const b = { item, booking };
  const d = (await act(ngo, "approve", b)).data;
  const merchant = d.network.membership;
  const uri = paymentQR(merchant, d.items[0], d.requests[0]);
  const url = new URL(uri);
  assert.equal(url.searchParams.get("am"), "750.00");
  assert.equal(url.searchParams.get("pa"), details.vpa);
  assert.equal(url.searchParams.get("pn"), details.payee);
  assert.equal(url.searchParams.get("tr"), booking.replaceAll("-", ""));
  const { default: QR } = await import("../vendor/qr.mjs");
  const qr = new QR(-1, 1);
  qr.addData(uri);
  qr.make();
  assert.ok(qr.getModuleCount() > 21);
  assert.ok(!JSON.stringify(await get(alice)).includes(details.vpa));
  const pin = (await act(alice, "issue", b)).data.requests[0].pin;
  await act(ngo, "handover", {
    ...b,
    pin,
    checked: true,
    received: true,
    method: "upi",
  });
  await act(ngo, "return", b);
  const sent = { ...b, method: "cash", sent: true };
  await assert.rejects(act(ngo, "refundSent", sent), { code: 409 });
  await assert.rejects(act(bob, "refundRequest", b), { code: 403 });
  await act(alice, "refundRequest", b);
  await assert.rejects(act(alice, "refundRequest", b), { code: 409 });
  await assert.rejects(act(alice, "refundSent", sent), { code: 403 });
  await assert.rejects(act(ngo, "refundSent", b), { code: 400 });
  for (const op of ["depositSent", "refundSent"]) {
    await act(ngo, op, sent);
    await assert.rejects(act(ngo, op, sent), { code: 409 });
  }
  const [r] = (await get(alice)).requests;
  assert.deepEqual(
    r.ledger.map((e) => [e.action, e.amount]),
    [
      ["collected", 750],
      ["refundRequest", 150],
      ["depositSent", 600],
      ["refundSent", 150],
    ],
  );
  assert.equal(paymentQR(merchant, d.items[0], r), "");
  assert.equal((await get(bob)).requests.length, 0);
  assert.equal((await get(admin)).requests.length, 0);
});
test("cancel before pickup leaves no payment or redeemable code", async () => {
  const { act, reserve, get } = setup();
  const { b, pin } = await reserve("Rental");
  await act(alice, "cancel", b);
  await assert.rejects(
    act(ngo, "handover", {
      ...b,
      pin,
      checked: true,
      received: true,
      method: "cash",
    }),
  );
  assert.deepEqual((await get(alice)).requests[0].ledger, []);
});

test("new members cannot read or book until approval and revocation invalidates pickup", async () => {
  const { act, get, unit } = setup(),
    stranger = user("applicant");
  const { item } = await unit();
  assert.equal((await get(stranger)).gate, "new");
  await assert.rejects(act(stranger, "request", { item, days: 3 }), {
    code: 403,
  });
  await act(stranger, "join");
  await assert.rejects(act(stranger, "join"), { code: 409 });
  const pending = await get(stranger);
  assert.equal(pending.gate, "pending");
  assert.equal(pending.items.length, 0);
  assert.equal(pending.network, undefined);
  const target = (await get(admin)).network.members.find(
    (p) => p.email === stranger.email,
  ).id;
  assert.deepEqual((await get(alice)).network.members, []);
  await assert.rejects(act(stranger, "allowMember", { target }), { code: 403 });
  await assert.rejects(act(ngo, "allowMember", { target }), { code: 403 });
  await act(admin, "allowMember", { target });
  const booking = (await act(stranger, "request", { item, days: 3 })).data
    .requests[0].id;
  await act(ngo, "approve", { item, booking });
  const pin = (await act(stranger, "issue", { item, booking })).data.requests[0]
    .pin;
  await act(admin, "blockMember", { target });
  assert.equal((await get(stranger)).gate, "blocked");
  await assert.rejects(act(stranger, "issue", { item, booking }), {
    code: 403,
  });
  await assert.rejects(
    act(ngo, "handover", { item, booking, pin, checked: true }),
  );
  await act(admin, "allowMember", { target });
  assert.equal((await get(stranger)).requests[0].pin, "");
});
test("blocking a provider removes inventory and requires separate reinstatement", async () => {
  const { act, get, unit } = setup();
  const { target } = await unit();
  const account = (await get(admin)).network.members.find(
    (m) => m.email === ngo.email,
  ).id;
  await act(admin, "blockMember", { target: account });
  assert.equal((await get(alice)).items.length, 0);
  await assert.rejects(act(admin, "accept", { target }), { code: 409 });
  await act(admin, "allowMember", { target: account });
  assert.equal((await get(alice)).items.length, 0);
  await act(admin, "accept", { target });
  assert.equal((await get(alice)).items.length, 1);
});

test("network recovery retains durable history, strips PINs and requires fresh membership approval", async () => {
  const { capture, restoreEmpty, checkpoint, catalogue, verifiedCopy } =
    await import("../lib/recovery.ts");
  const { db, act, reserve } = setup();
  const { b, pin } = await reserve("Rental");
  await act(ngo, "handover", {
    ...b,
    pin,
    method: "cash",
    received: true,
    checked: true,
  });
  await act(ngo, "return", b);
  await act(ngo, "inspect", { item: b.item, checked: true, cleaned: true });
  const booking = (await act(bob, "request", { item: b.item, days: 2 })).data
    .requests[0].id;
  const other = { item: b.item, booking };
  await act(ngo, "approve", other);
  await act(bob, "issue", other);
  await read(db, "practice");
  let stored;
  const bucket = {
    list: async () => ({ objects: [stored] }),
    head: async () => stored,
    put: async (key, payload, { customMetadata }) =>
      (stored = {
        key,
        json: async () => JSON.parse(payload),
        customMetadata,
        etag: "example",
      }),
    get: async () => stored,
  };
  await checkpoint(db, bucket);
  const [metadata] = await catalogue(bucket);
  const snapshot = await verifiedCopy(bucket, metadata.key);
  assert.equal(snapshot.records.requests.length, 2);
  assert.equal(snapshot.records.equipment.length, 1);
  assert.ok(snapshot.records.requests.every((r) => r.pin === ""));
  assert.equal(snapshot.records.payment_log[0].amount, 100);
  const fresh = database();
  await restoreEmpty(fresh.db, snapshot);
  const recovered = await capture(fresh.db);
  for (const key of Object.keys(snapshot.records)) {
    if (key !== "members")
      assert.deepEqual(
        recovered.records[key].map((r) => ({ ...r })),
        snapshot.records[key],
      );
  }
  assert.ok(recovered.records.members.every((m) => m.state === "pending"));
  assert.equal((await networkRead(fresh.db, alice, {})).gate, "pending");
  await assert.rejects(restoreEmpty(fresh.db, snapshot));
  assert.equal((await capture(fresh.db)).revision, snapshot.revision);
  const broken = structuredClone(snapshot);
  broken.records.audit.pop();
  await assert.rejects(restoreEmpty(database().db, broken));
  const blank = database();
  const duplicate = structuredClone(snapshot);
  duplicate.records.payment_log.push(duplicate.records.payment_log[0]);
  await assert.rejects(restoreEmpty(blank.db, duplicate));
  assert.equal((await capture(blank.db)).records.members.length, 0);
});
test("two approved accounts can rehearse handover and refunds without a live payment path", async () => {
  const { act, get, enroll } = setup();
  await enroll();
  const item = (
    await act(ngo, "add", {
      listing: {
        ...listing,
        mode: "Rental",
        simulation: true,
        rate: 10,
        deposit: 20,
      },
    })
  ).data.items[0].id;
  const booking = (await act(alice, "request", { item, days: 2 })).data
    .requests[0].id;
  const b = { item, booking };
  const d = (await act(ngo, "approve", b)).data;
  assert.equal(d.items[0].billing, "simulation");
  const { paymentQR } = await import("../lib/payments.ts");
  assert.equal(
    paymentQR(
      { ...d.network.membership, vpa: "desk@invalid", payee: "Example" },
      d.items[0],
      d.requests[0],
    ),
    "",
  );
  const pin = (await act(alice, "issue", b)).data.requests[0].pin;
  const handover = { ...b, pin, checked: true, received: true };
  for (const method of ["cash", "upi"])
    await assert.rejects(act(ngo, "handover", { ...handover, method }), {
      code: 400,
    });
  await act(ngo, "handover", { ...handover, method: "simulation" });
  await assert.rejects(act(alice, "checkout", b), { code: 409 });
  await act(ngo, "return", b);
  await act(alice, "refundRequest", b);
  for (const op of ["depositSent", "refundSent"]) {
    await assert.rejects(act(ngo, op, { ...b, sent: true, method: "cash" }), {
      code: 400,
    });
    await act(ngo, op, { ...b, sent: true, method: "simulation" });
  }
  const ledger = (await get(alice)).requests[0].ledger;
  assert.deepEqual(
    ledger.map((e) => e.amount),
    [40, 20, 20, 20],
  );
  assert.ok(ledger.every((e) => e.method === "simulation"));
});
