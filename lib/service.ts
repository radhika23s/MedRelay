import { due } from "./payments.ts";
import { z } from "zod";
import {
  type Data,
  type Item,
  type Booking,
  type EventRow,
  type PaymentEntry,
  areas,
  modes,
  types,
  seed,
  current,
  occupied,
} from "./model.ts";

const id = z.string().min(1).max(50);
const actor = z.enum(["Borrower", "Provider"]);
const schema = z
  .object({
    revision: z.number().int().nonnegative(),
    actor,
    action: z.enum([
      "save",
      "add",
      "request",
      "cancel",
      "approve",
      "decline",
      "handover",
      "return",
      "inspect",
      "repair",
      "pause",
      "queue",
      "refundRequest",
      "refundSent",
      "depositSent",
    ]),
    item: id.optional(),
    booking: id.optional(),
    checked: z.literal(true).optional(),
    method: z.enum(["cash", "upi", "simulation"]).optional(),
    received: z.literal(true).optional(),
    sent: z.literal(true).optional(),
    cleaned: z.literal(true).optional(),
    pin: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    days: z.number().int().min(1).max(90).optional(),
    listing: z
      .object({
        title: z.string().trim().min(3).max(60),
        kind: z
          .number()
          .int()
          .min(0)
          .max(types.length - 1),
        area: z.string().refine((k) => Object.hasOwn(areas, k)),
        provider: z.string().trim().min(2).max(50),
        mode: z.enum(modes),
        deposit: z.number().int().min(0).max(50000).default(0),
        simulation: z.boolean().optional(),
        rate: z.number().int().min(0).max(5000),
        notes: z.string().trim().min(5).max(350),
        condition: z.enum(["Good", "Excellent", "New"]),
      })
      .strict()
      .optional(),
  })
  .strict();
export class Problem extends Error {
  code: number;
  constructor(message: string, code = 400) {
    super(message);
    this.code = code;
  }
}
export function ensure(
  ok: unknown,
  message = "This action is unavailable.",
  code = 409,
): asserts ok {
  if (!ok) throw new Problem(message, code);
}
function itemSQL(db: D1Database, w: string, i: Item) {
  return db
    .prepare(
      "INSERT OR IGNORE INTO equipment (workspace,id,title,kind,area,provider,mode,rate,notes,condition,state,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      w,
      i.id,
      i.title,
      i.kind,
      i.area,
      i.provider,
      i.mode,
      i.rate,
      i.notes,
      i.condition,
      i.state,
      i.created,
    );
}
// Scope each payment history to the request already selected by the caller.
export const ledgerSQL =
  "(SELECT json_group_array(json_object('action',l.action,'amount',l.amount,'method',l.method,'created',l.created) ORDER BY l.created,l.rowid) FROM payment_log l WHERE l.workspace=r.workspace AND l.booking=r.id) AS history";
export function withLedger({
  history,
  ...b
}: Booking & { history: string }): Booking {
  const ledger: NonNullable<Booking["ledger"]> = JSON.parse(history);
  return {
    ...b,
    ledger,
    paid: !!b.paid || ledger.some((e) => e.action === "collected"),
  };
}
export async function read(db: D1Database, w: string): Promise<Data> {
  ensure(w, "Sign in required", 401);
  const query = (q: string) => db.prepare(q).bind(w);
  const [i, b, e, s] = await db.batch([
    query(
      "SELECT id,title,kind,area,provider,mode,rate,notes,condition,state,created,COALESCE((SELECT deposit FROM rental_settings s WHERE s.workspace=e.workspace AND s.item=e.id),0) deposit FROM equipment e WHERE workspace=? ORDER BY created DESC,id",
    ),
    query(
      `SELECT id,item,borrower,days,status,CASE WHEN status='approved' THEN pin ELSE '' END AS pin,created,picked,${ledgerSQL} FROM requests r WHERE workspace=? ORDER BY created DESC,rowid DESC`,
    ),
    query(
      "SELECT revision,item,actor,action,created FROM events WHERE workspace=? ORDER BY revision DESC LIMIT 60",
    ),
    query("SELECT item FROM saved WHERE workspace=?"),
  ]);
  if (w !== NETWORK && !i.results.length) {
    const items = seed();
    await db.batch(items.map((it) => itemSQL(db, w, it)));
    return { items, requests: [], events: [], saved: [], revision: 0 };
  }
  const events = e.results as unknown as EventRow[];
  return {
    items: i.results as unknown as Item[],
    requests: (b.results as unknown as (Booking & { history: string })[]).map(
      withLedger,
    ),
    events,
    saved: (s.results as { item: string }[]).map((t) => t.item),
    revision: events[0]?.revision ?? 0,
  };
}
export function code() {
  const v = crypto.getRandomValues(new Uint32Array(1))[0];
  return String(100000 + (v % 900000));
}
export const NETWORK = "shared:pune:v1";
type Session = {
  id: string;
  org?: string;
  owner?: string;
  payment: string;
  upi?: boolean;
  expires?: number;
  saved: string[];
  mail: boolean;
};
export async function change(
  db: D1Database | null,
  w: string,
  body: unknown,
  session?: Session,
  practice?: Data,
) {
  ensure(
    db ? !practice : practice && !session && w === "guest" && !practice.network,
    "Invalid data source.",
    403,
  );
  ensure((w === NETWORK) === Boolean(session), "Access denied.", 403);
  const parsed = schema.safeParse(body);
  ensure(parsed.success, "Check the form fields and try again.", 400);
  const a = parsed.data;
  const provider = [
    "add",
    "approve",
    "decline",
    "handover",
    "return",
    "inspect",
    "repair",
    "pause",
    "queue",
    "refundSent",
    "depositSent",
  ].includes(a.action);
  ensure(
    a.actor === (provider ? "Provider" : "Borrower"),
    "Use the correct workspace view.",
    403,
  );
  if (session) {
    ensure(a.action !== "queue", "Simulation disabled.", 403);
    if (provider)
      ensure(
        session.org &&
          (a.action === "add"
            ? a.listing?.provider === session.org
            : session.owner === session.id),
        "Only the registered provider may do that.",
        403,
      );
    if (a.action === "request")
      ensure(
        session.owner !== session.id,
        "Cannot request your own item.",
        403,
      );
  }
  const d = db ? await read(db, w) : structuredClone(practice!),
    now = Date.now();
  ensure(
    d.revision === a.revision,
    "Inventory changed. Check the latest status and retry.",
  );
  ensure(
    session || d.events.filter((e) => now - e.created < 60000).length < 50,
    "Too many updates. Wait a minute.",
    429,
  );
  const statements: D1PreparedStatement[] = [];
  function run(q: string, ...values: (number | string | null)[]) {
    if (db) statements.push(db.prepare(q).bind(...values));
  }
  let key = a.item || "";
  const borrowerId = session?.id || "You",
    savedKey = session ? "member:" + session.id : w;
  let recipient: string | null = null;
  const notify = new Set<string>();
  let log = "";
  if (a.action === "add") {
    const l = a.listing;
    ensure(
      l &&
        (l.mode === "Rental"
          ? l.rate > 0 &&
            (!l.deposit || !session || session.payment === "manual")
          : l.rate === 0 && !l.deposit),
      "Check your rate and listing details.",
      400,
    );
    ensure(
      !l.simulation || (session?.payment === "manual" && l.mode === "Rental"),
      "Select a network rental for simulation.",
      400,
    );
    key = crypto.randomUUID();
    if (session) {
      ensure(
        l.mode !== "Rental" || session.payment !== "off",
        "Payment service unavailable.",
        503,
      );
      run(
        "INSERT INTO custody VALUES(?,?,?)",
        key,
        session.id,
        l.simulation
          ? "simulation"
          : l.mode === "Rental"
            ? session.payment
            : "off",
      );
    }
    const listing: Item = { ...l, id: key, state: "ready", created: now };
    if (db) statements.push(itemSQL(db, w, listing));
    else d.items.unshift(listing);
    if (l.deposit)
      run("INSERT INTO rental_settings VALUES(?,?,?)", w, key, l.deposit);
    log = "Listed equipment";
  } else {
    const it = d.items.find((x) => x.id === key);
    ensure(it, "Equipment not found.", 404);
    const bookings = d.requests.filter((b) => b.item === key);
    const active = bookings.find(occupied);
    const set = (s: Item["state"]) =>
      db
        ? run(
            "UPDATE equipment SET state=? WHERE workspace=? AND id=?",
            s,
            w,
            key,
          )
        : (it.state = s);
    function next() {
      const first = bookings.filter((b) => b.status === "waiting").pop();
      if (first) {
        if (session) {
          notify.add(first.borrower);
          if (!recipient) recipient = first.borrower;
        }
        run(
          "UPDATE requests SET status='requested' WHERE workspace=? AND id=?",
          w,
          first.id,
        );
        if (!db) first.status = "requested";
        log += " · Next request promoted";
      }
    }
    if (a.action === "save") {
      if ((session?.saved || d.saved).includes(key)) {
        run("DELETE FROM saved WHERE workspace=? AND item=?", savedKey, key);
        if (!db) d.saved = d.saved.filter((id) => id !== key);
        log = "Removed from saved";
      } else {
        run("INSERT INTO saved VALUES (?,?)", savedKey, key);
        if (!db) d.saved.push(key);
        log = "Saved equipment";
      }
    } else if (a.action === "request" || a.action === "queue") {
      ensure(it.state !== "donated", "This equipment was donated.");
      const waiting = !!active || it.state !== "ready";
      ensure(
        !(waiting && it.mode === "Donation"),
        "This donation is already reserved.",
      );
      const borrower = provider ? "Demo neighbour" : borrowerId;
      recipient = session?.owner || null;
      ensure(
        !provider || waiting,
        "Use this to simulate a second request on a busy item.",
      );
      ensure(
        !bookings.some((b) => current(b) && b.borrower === borrower),
        "A request already exists.",
      );
      const days = it.mode === "Donation" ? 0 : provider ? 7 : a.days;
      ensure(days !== undefined, "Select a duration.", 400);
      const requestID = crypto.randomUUID(),
        requestPin = session ? "" : code();
      if (!db)
        d.requests.unshift({
          id: requestID,
          item: key,
          pin: requestPin,
          borrower,
          days,
          status: waiting ? "waiting" : "requested",
          created: now,
          picked: null,
        });
      run(
        "INSERT INTO requests (workspace,id,item,borrower,days,status,pin,created) VALUES (?,?,?,?,?,?,?,?)",
        w,
        requestID,
        key,
        borrower,
        days,
        waiting ? "waiting" : "requested",
        requestPin,
        now,
      );
      log = waiting ? "Joined the waitlist" : "Requested equipment";
    } else if (["inspect", "repair", "pause"].includes(a.action)) {
      ensure(!active && it.state !== "donated");
      if (a.action === "pause") {
        ensure(it.state === "ready");
        set("maintenance");
        log = "Paused for maintenance";
      } else if (a.action === "repair") {
        ensure(it.state === "inspection");
        set("maintenance");
        log = "Flagged for repair";
      } else {
        ensure(["inspection", "maintenance"].includes(it.state));
        ensure(a.checked && a.cleaned, "Confirm inspection and cleaning.", 400);
        set("ready");
        log = "Cleaning and inspection confirmed";
        next();
      }
    } else {
      const b = bookings.find((x) => x.id === a.booking);
      ensure(b, "Request not found.", 404);
      if (session) {
        recipient = provider ? b.borrower : session.owner || null;
        if (!provider) ensure(b.borrower === session.id, "Access denied.", 403);
        if (a.action === "handover")
          ensure(
            b.pin && session.expires && session.expires > now,
            "Generate a new pickup code.",
            400,
          );
        run("UPDATE requests SET pin='' WHERE workspace=? AND id=?", w, b.id);
        run("DELETE FROM pickup WHERE booking=?", b.id);
      }
      const move = (s: Booking["status"], time: number | null = b.picked) => {
        if (!db) {
          b.status = s;
          b.picked = time;
          if (s !== "approved") b.pin = "";
        }
        run(
          "UPDATE requests SET status=?, picked=? WHERE workspace=? AND id=?",
          s,
          time,
          w,
          b.id,
        );
      };
      const simulated = session?.payment === "simulation";
      const manual =
        it.mode === "Rental" &&
        (!session || simulated || session.payment === "manual");
      const entry = (action: string) =>
        b.ledger?.find((e) => e.action === action);
      const record = (
        action: PaymentEntry["action"],
        amount: number,
        method: PaymentEntry["method"],
      ) => {
        if (!db) {
          (b.ledger ??= []).push({ action, amount, method, created: now });
          b.paid = true;
        }
        run(
          "INSERT INTO payment_log VALUES(?,?,?,?,?,?)",
          w,
          b.id,
          action,
          amount,
          method,
          now,
        );
      };
      const wasWaiting = b.status === "waiting";
      switch (a.action) {
        case "refundRequest":
        case "refundSent":
        case "depositSent": {
          const payment = entry("collected");
          ensure(
            manual && b.status === "returned" && payment && !entry(a.action),
            "Check the return and payment history.",
          );
          const amount = it.rate * b.days;
          if (a.action === "refundRequest") {
            ensure(
              b.borrower === borrowerId,
              "Only the borrower can request a refund.",
              403,
            );
            record(a.action, amount, payment.method);
            log = "Rental refund requested";
          } else {
            ensure(a.sent && a.method, "Confirm the transfer first.", 400);
            ensure(
              (a.method === "simulation") === simulated,
              "Payment method does not match the listing.",
              400,
            );
            const deposit = a.action === "depositSent";
            ensure(
              deposit ? !!it.deposit : !!entry("refundRequest"),
              "No outstanding refund.",
            );
            record(a.action, deposit ? it.deposit! : amount, a.method);
            log = deposit
              ? "Deposit return recorded"
              : "Rental refund recorded";
          }
          break;
        }
        case "cancel":
          ensure(
            b.borrower === borrowerId &&
              ["requested", "approved", "waiting"].includes(b.status),
          );
          move("cancelled");
          log = "Cancelled request";
          if (!wasWaiting) next();
          break;
        case "decline":
          ensure(["requested", "approved", "waiting"].includes(b.status));
          move("declined");
          log = "Declined request";
          if (!wasWaiting) next();
          break;
        case "approve":
          ensure(b.status === "requested" && it.state === "ready");
          move("approved");
          log = "Approved for pickup";
          break;
        case "handover":
          ensure(b.status === "approved" && it.state === "ready");
          ensure(a.checked, "Confirm the item and recipient.", 400);
          ensure(a.pin === b.pin, "Incorrect pickup code.", 400);
          if (manual) {
            ensure(
              a.received && a.method,
              "Confirm receipt of the full pickup amount.",
              400,
            );
            ensure(
              simulated
                ? a.method === "simulation"
                : a.method === "cash" || (a.method === "upi" && session?.upi),
              "UPI unavailable for this provider.",
              400,
            );
            record("collected", due(it, b.days), a.method);
          }
          if (it.mode === "Donation") {
            move("donated", now);
            set("donated");
            log = "Donation handed over";
          } else {
            move("active", now);
            log = manual
              ? "Pickup and payment recorded"
              : "Handed over equipment";
          }
          break;
        case "return":
          ensure(b.status === "active");
          move("returned");
          set("inspection");
          log = "Returned for inspection";
          break;
        default:
          throw new Problem("Invalid transition");
      }
      if (simulated) log = "Simulation · " + log;
    }
  }
  if (session) {
    run(
      "UPDATE requests SET pin='' WHERE workspace=? AND pin!='' AND id IN (SELECT booking FROM pickup WHERE expires<=?)",
      w,
      now,
    );
    run("DELETE FROM pickup WHERE expires<=?", now);
    run(
      "INSERT INTO audit VALUES(?,?,?)",
      a.revision + 1,
      session.id,
      recipient,
    );
    if (recipient) notify.add(recipient);
    if (session.mail)
      for (const who of notify)
        run(
          "INSERT INTO outbox SELECT ?,member,?,0,0 FROM alerts WHERE member=?",
          crypto.randomUUID(),
          now,
          who,
        );
  }
  if (!db) {
    d.events.unshift({
      revision: ++d.revision,
      item: key,
      actor: a.actor,
      action: log,
      created: now,
    });
    d.events = d.events.slice(0, 60);
    return { data: d, message: log };
  }
  // A conflicting revision aborts the entire D1 transaction, including any queue changes.
  statements.unshift(
    db
      .prepare("INSERT INTO events VALUES (?,?,?,?,?,?)")
      .bind(w, d.revision + 1, key, a.actor, log, now),
  );
  try {
    await db.batch(statements);
  } catch (e) {
    if (/UNIQUE constraint/i.test(String(e)))
      throw new Problem("Inventory changed. Refresh and try again.", 409);
    throw e;
  }
  return { data: session ? undefined : await read(db, w), message: log };
}
