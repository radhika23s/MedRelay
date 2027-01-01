import { z } from "zod";
import {
  NETWORK as W,
  change,
  code,
  ensure,
  Problem,
  ledgerSQL,
  withLedger,
} from "./service.ts";
import {
  type Config,
  forecast,
  paymentMode,
  checkout,
  mailEnabled,
} from "./integrations.ts";
import {
  type Item,
  type Member,
  type Booking,
  type Provider,
  type EventRow,
  type Data,
} from "./model.ts";
const billing = (c: Config) =>
  paymentMode(c) === "off" ? "manual" : paymentMode(c);
type User = { userId: string; email: string };
export const admin = (u: User, c: Config) =>
  !!c.MEDRELAY_ADMIN_EMAIL &&
  u.email.toLowerCase() === c.MEDRELAY_ADMIN_EMAIL.trim().toLowerCase();
const query =
  (db: D1Database) =>
  (sql: string, ...args: (string | number | null)[]) =>
    db.prepare(sql).bind(...args);
function rows<T>(r: D1Result) {
  return r.results as T[];
}

const gate = (state: Data["gate"]): Data => ({
  gate: state,
  items: [],
  requests: [],
  events: [],
  saved: [],
  revision: 0,
});
export async function memberState(
  db: D1Database,
  u: User,
  c: Config,
): Promise<Member["state"] | "new"> {
  ensure(u?.userId && u.email, "Sign in required.", 401);
  if (admin(u, c)) return "approved";
  const [r] = await db.batch([
    query(db)("SELECT state FROM members WHERE member=?", u.userId),
  ]);
  return r.results.length ? rows<Member>(r)[0].state : "new";
}
// Scope the SQL projections before serializing. A provider never receives a borrower's pickup code.
export async function networkRead(
  db: D1Database,
  u: User,
  c: Config,
): Promise<Data> {
  ensure(u?.userId && u.email, "Sign in required.", 401);
  const id = u.userId,
    q = query(db),
    root = admin(u, c);
  const access = await memberState(db, u, c);
  if (access !== "approved") return gate(access);
  const [i, b, e, s, m, a, p, v, people, permission] = await db.batch([
    q(
      `SELECT e.id,e.title,e.kind,e.area,e.mode,e.rate,e.notes,e.condition,e.provider,e.created,e.state,t.billing,p.point,COALESCE(s.deposit,0) deposit,
 p.owner=? AS managed,p.status!='approved' AS paused,
 EXISTS(SELECT 1 FROM requests r WHERE r.workspace=e.workspace AND r.item=e.id AND r.status IN ('requested','approved','active')) AS busy
 FROM equipment e JOIN custody t ON t.item=e.id JOIN providers p ON p.owner=t.owner
 LEFT JOIN rental_settings s ON s.workspace=e.workspace AND s.item=e.id WHERE e.workspace=? AND (p.status='approved' OR EXISTS(SELECT 1 FROM requests r WHERE r.workspace=e.workspace AND r.item=e.id AND r.borrower=?))
 ORDER BY e.created DESC`,
      id,
      W,
      id,
    ),
    q(
      `SELECT r.id,r.item,r.days,r.status,r.created,r.picked,CASE WHEN r.borrower=? THEN 'You' ELSE 'Request '||substr(r.id,1,8) END borrower,
 CASE WHEN r.borrower=? AND p.status='approved' AND r.status='approved' AND x.expires>? THEN r.pin ELSE '' END pin,
 x.expires,f.paid,${ledgerSQL} FROM requests r JOIN custody t ON t.item=r.item JOIN providers p ON p.owner=t.owner
 LEFT JOIN pickup x ON x.booking=r.id LEFT JOIN receipts f ON f.booking=r.id
 WHERE r.workspace=? AND (r.borrower=? OR (t.owner=? AND p.status='approved')) ORDER BY r.created DESC,r.rowid DESC`,
      id,
      id,
      Date.now(),
      W,
      id,
      id,
    ),
    q(
      `SELECT e.revision,e.item,e.actor,e.action,e.created FROM events e JOIN audit a ON a.revision=e.revision
 WHERE e.workspace=? AND (a.member=? OR a.recipient=? OR ?=1) ORDER BY e.revision DESC LIMIT 60`,
      W,
      id,
      id,
      +root,
    ),
    q("SELECT item FROM saved WHERE workspace=?", "member:" + id),
    q(
      "SELECT id,email,name,point,status,vpa,payee FROM providers LEFT JOIN payees USING(owner) WHERE owner=?",
      id,
    ),
    q(
      "SELECT id,email,name,point,status,vpa,payee FROM providers LEFT JOIN payees USING(owner) WHERE ?=1 ORDER BY providers.rowid DESC",
      +root,
    ),
    q("SELECT 1 FROM alerts WHERE member=?", id),
    q("SELECT MAX(revision) rev FROM events WHERE workspace=?", W),
    q(
      "SELECT id,email,state,created FROM members WHERE ?=1 ORDER BY state='pending' DESC,created DESC",
      +root,
    ),
    q("SELECT 1 FROM members WHERE member=? AND state='approved'", id),
  ]);
  if (!root && !permission.results.length) return gate("blocked");
  const items = rows<Item>(i).map((t) => ({
    ...t,
    managed: !!t.managed,
    busy: !!t.busy,
    paused: !!t.paused,
  }));
  const requests = rows<Booking & { history: string }>(b).map(withLedger);
  const owned = new Set(items.filter((t) => t.managed).map((t) => t.id));
  const since = items.reduce(
    (n, t) => (t.managed ? Math.min(n, t.created) : n),
    Date.now(),
  );
  return {
    items,
    requests,
    events: rows<EventRow>(e),
    saved: rows<{ item: string }>(s).map((t) => t.item),
    revision: Number(rows<{ rev: number }>(v)[0].rev) || 0,
    network: {
      admin: root,
      members: rows<Member>(people),
      membership: rows<Provider>(m)[0],
      applications: rows<Provider>(a),
      mail: mailEnabled(c),
      subscribed: !!p.results.length,
      payment: billing(c),
      demand: forecast(
        requests
          .filter(
            (t) =>
              owned.has(t.item) &&
              items.find((i) => i.id === t.item)?.billing !== "simulation",
          )
          .map((t) => t.created),
        Date.now(),
        since,
      ),
    },
  };
}
async function limit(db: D1Database, key: string, max: number, period: number) {
  const now = Date.now();
  const [r] = await db.batch([
    query(db)(
      `INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET
 hits=CASE WHEN start<=? THEN 1 ELSE hits+1 END,start=CASE WHEN start<=? THEN excluded.start ELSE start END RETURNING hits`,
      key,
      now,
      now - period,
      now - period,
    ),
  ]);
  ensure(
    Number(rows<{ hits: number }>(r)[0].hits) <= max,
    "Too many attempts. Wait before retrying.",
    429,
  );
}
const key = z.string().uuid().optional();
const payload = z
  .object({
    action: z.string().min(1).max(20),
    revision: z.number().int().nonnegative(),
    actor: z.enum(["Provider", "Borrower"]),
    target: key,
    booking: key,
    item: key,
    name: z.string().trim().min(3).max(50).optional(),
    point: z.string().trim().min(6).max(130).optional(),
    pin: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    days: z.number().int().min(1).max(90).optional(),
    cleaned: z.literal(true).optional(),
    checked: z.literal(true).optional(),
    method: z.enum(["cash", "upi", "simulation"]).optional(),
    received: z.literal(true).optional(),
    sent: z.literal(true).optional(),
    vpa: z
      .string()
      .trim()
      .regex(/^([a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z0-9]{2,32})?$/)
      .optional(),
    payee: z
      .string()
      .trim()
      .regex(/^([a-zA-Z0-9][a-zA-Z0-9 .-]{1,49})?$/)
      .optional(),
    listing: z.unknown().optional(),
  })
  .strict();
export async function networkChange(
  db: D1Database,
  u: User,
  c: Config,
  body: unknown,
  send = fetch,
) {
  ensure(u?.userId && u.email, "Sign in required.", 401);
  const q = query(db),
    id = u.userId,
    now = Date.now(),
    mode = billing(c);

  const parsed = payload.safeParse(body);
  ensure(parsed.success, "Check the form fields.", 400);
  const a = parsed.data,
    op = a.action;
  const permission = await memberState(db, u, c);
  if (op === "join") {
    ensure(permission === "new", "An access decision already exists.");
    const [applied] = await db.batch([
      q(
        "INSERT OR IGNORE INTO members(member,id,email,state,created) SELECT ?,?,?,'pending',? WHERE (SELECT count(*) FROM members WHERE state='pending')<500 RETURNING id",
        id,
        crypto.randomUUID(),
        u.email,
        now,
      ),
    ]);
    ensure(
      applied.results.length,
      "Applications are paused. Try again later.",
      429,
    );
    return { data: gate("pending"), message: "Access requested" };
  }
  ensure(permission === "approved", "Network approval required.", 403);
  await limit(db, "write:" + id, 35, 60000);
  // The event revision fences the membership snapshot and all inventory writes in one transaction.
  const d = await networkRead(db, u, c);
  ensure(!d.gate, "Network approval required.", 403);
  ensure(d.revision === a.revision, "Inventory changed. Please refresh.");
  const me = d.network?.membership,
    root = admin(u, c);
  const first = async <T>(...params: Parameters<typeof q>) =>
    rows<T>((await db.batch([q(...params)]))[0])[0];
  const statements: D1PreparedStatement[] = [];
  function run(...params: Parameters<typeof q>) {
    statements.push(q(...params));
  }
  let item = a.item || "",
    recipient: string | null = null,
    actor = "Borrower",
    message = "",
    paymentUrl: string | undefined;
  if (op === "allowMember" || op === "blockMember") {
    ensure(root, "Administrator access required.", 403);
    const person = await first<Member & { member: string }>(
      "SELECT * FROM members WHERE id=?",
      a.target || "",
    );
    ensure(person && person.member !== id, "Unknown account.", 404);
    const state = op === "allowMember" ? "approved" : "blocked";
    ensure(person.state !== state, "Access already updated.");
    actor = "Admin";
    item = person.id;
    recipient = person.member;
    run("UPDATE members SET state=? WHERE id=?", state, person.id);
    if (state === "blocked") {
      run(
        "UPDATE providers SET status='suspended' WHERE owner=? AND status='approved'",
        person.member,
      );
      run("DELETE FROM alerts WHERE member=?", person.member);
      run("DELETE FROM outbox WHERE member=?", person.member);
      run(
        "DELETE FROM pickup WHERE booking IN (SELECT r.id FROM requests r JOIN custody t ON t.item=r.item WHERE r.workspace=? AND (r.borrower=? OR t.owner=?))",
        W,
        person.member,
        person.member,
      );
    }
    message =
      state === "approved"
        ? "Network access approved"
        : "Network access blocked";
  } else if (op === "apply" || op === "desk") {
    ensure((op === "desk") === root, "Use a separate provider account.", 403);
    ensure(!me || me.status === "rejected", "You already applied.");
    ensure(
      a.point && (root || a.name),
      "Enter a public pickup point and organisation.",
      400,
    );
    item = me?.id || crypto.randomUUID();
    run(
      `INSERT INTO providers VALUES(?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET name=excluded.name,point=excluded.point,email=excluded.email,status=excluded.status`,
      item,
      id,
      u.email,
      root ? "MedRelay community desk" : a.name!,
      a.point,
      root ? "approved" : "pending",
    );
    ensure(
      !!a.vpa === !!a.payee,
      "Fill in both UPI fields or leave both blank.",
      400,
    );
    run("DELETE FROM payees WHERE owner=?", id);
    if (a.vpa && a.payee)
      run("INSERT INTO payees VALUES(?,?,?)", id, a.vpa, a.payee);
    if (root) actor = "Admin";
    message = root ? "Community desk opened" : "Application submitted";
  } else if (["accept", "reject", "suspend"].includes(op)) {
    ensure(root, "Administrator access required.", 403);
    const provider = await first<Provider & { owner: string }>(
      "SELECT * FROM providers WHERE id=?",
      a.target || "",
    );
    ensure(provider, "Provider not found.", 404);
    ensure(
      provider.owner !== id,
      "You cannot review your own organisation.",
      403,
    );
    ensure(
      (provider.status === "pending" && op !== "suspend") ||
        (provider.status === "approved" && op === "suspend") ||
        (provider.status === "suspended" && op === "accept"),
    );
    if (op === "accept")
      ensure(
        await first(
          "SELECT 1 FROM members WHERE member=? AND state='approved'",
          provider.owner,
        ),
        "Approve this member first.",
      );
    const state =
      op === "accept"
        ? "approved"
        : op === "suspend"
          ? "suspended"
          : "rejected";
    recipient = provider.owner;
    item = provider.id;
    actor = "Admin";
    run("UPDATE providers SET status=? WHERE id=?", state, item);
    if (op === "suspend")
      run(
        "DELETE FROM pickup WHERE booking IN (SELECT r.id FROM requests r JOIN custody t ON r.item=t.item WHERE t.owner=? AND r.workspace=?)",
        recipient,
        W,
      );
    message = "Provider " + state;
  } else if (op === "subscribe" || op === "unsubscribe") {
    item = "alerts";
    if (op === "subscribe") {
      ensure(mailEnabled(c), "Email delivery is off.", 503);
      run("INSERT OR REPLACE INTO alerts VALUES(?,?)", id, u.email);
      message = "Email enabled";
    } else {
      run("DELETE FROM alerts WHERE member=?", id);
      run("DELETE FROM outbox WHERE member=?", id);
      message = "Email disabled";
    }
  } else {
    const unit = d.items.find((i) => i.id === item);
    if (op !== "add") {
      ensure(unit, "Listing unavailable.", 404);
      ensure(
        !unit.paused || op === "cancel" || op === "save",
        "Provider paused.",
      );
      if (
        unit.mode === "Rental" &&
        ["request", "approve", "handover", "issue", "checkout"].includes(op)
      )
        ensure(
          unit.billing === "manual" || unit.billing === "simulation"
            ? op !== "checkout"
            : unit.billing === mode,
          "Rental checkout unavailable.",
        );
    }
    const b = d.requests.find((b) => b.id === a.booking && b.item === item);
    if (op === "issue" || op === "checkout") {
      ensure(b && b.borrower === "You", "Borrower access required.", 403);
      if (op === "issue") {
        ensure(b.status === "approved");
        await limit(db, "issue:" + id, 4, 600000);
        run("INSERT OR REPLACE INTO pickup VALUES(?,?)", b.id, now + 600000);
        run(
          "UPDATE requests SET pin=? WHERE workspace=? AND id=?",
          code(),
          W,
          b.id,
        );
        message = "Pickup code issued";
      } else {
        ensure(
          unit?.mode === "Rental" &&
            b.picked &&
            ["active", "returned"].includes(b.status) &&
            !b.paid,
          "No open rental invoice.",
        );
        await limit(db, "pay:" + id, 5, 60000);
        const amount = b.days * unit.rate * 100;
        const invoice = await checkout(c, b.id, amount, send);
        if (invoice.paid) {
          run(
            "INSERT INTO receipts VALUES(?,?,?,?,?)",
            b.id,
            invoice.id,
            amount,
            mode,
            now,
          );
          recipient = (
            await first<{ owner: string }>(
              "SELECT owner FROM custody WHERE item=?",
              item,
            )
          ).owner;
          message =
            mode === "test" ? "Test payment verified" : "Payment verified";
        } else {
          paymentUrl = invoice.url;
          message = "Checkout ready";
        }
      }
    } else {
      if (op === "handover") {
        ensure(
          unit?.managed && b,
          "Only the provider can confirm pickup.",
          403,
        );
        await limit(db, "pin:" + b.id, 5, 600000);
      }
      const owner = unit
        ? (
            await first<{ owner: string }>(
              "SELECT owner FROM custody WHERE item=?",
              item,
            )
          )?.owner
        : undefined;
      const result = await change(db, W, body, {
        id,
        org: me?.status === "approved" ? me.name : undefined,
        owner,
        payment: op === "add" ? mode : unit?.billing || mode,
        upi: !!me?.vpa && !!me.payee,
        expires: b?.expires,
        saved: d.saved,
        mail: mailEnabled(c),
      });
      return { data: await networkRead(db, u, c), message: result.message };
    }
  }
  if (recipient && mailEnabled(c))
    run(
      "INSERT INTO outbox SELECT ?,member,?,0,0 FROM alerts WHERE member=?",
      crypto.randomUUID(),
      now,
      recipient,
    );
  statements.unshift(
    q(
      "INSERT INTO events VALUES(?,?,?,?,?,?)",
      W,
      d.revision + 1,
      item,
      actor,
      message,
      now,
    ),
    q("INSERT INTO audit VALUES(?,?,?)", d.revision + 1, id, recipient),
  );
  try {
    await db.batch(statements);
  } catch (e) {
    if (/UNIQUE constraint/i.test(String(e)))
      throw new Problem("Inventory changed. Refresh and retry.", 409);
    throw e;
  }
  return { data: await networkRead(db, u, c), message, paymentUrl };
}
