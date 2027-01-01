import { z } from "zod";
import {
  type Data,
  type Item,
  type Booking,
  type EventRow,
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
    ]),
    item: id.optional(),
    booking: id.optional(),
    checked: z.literal(true).optional(),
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
function ensure(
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
export async function read(db: D1Database, w: string): Promise<Data> {
  ensure(w, "Sign in required", 401);
  const query = (q: string) => db.prepare(q).bind(w);
  const [i, b, e, s] = await db.batch([
    query(
      "SELECT id,title,kind,area,provider,mode,rate,notes,condition,state,created FROM equipment WHERE workspace=? ORDER BY created DESC,id",
    ),
    query(
      "SELECT id,item,borrower,days,status,CASE WHEN status='approved' THEN pin ELSE '' END AS pin,created,picked FROM requests WHERE workspace=? ORDER BY created DESC,id DESC",
    ),
    query(
      "SELECT revision,item,actor,action,created FROM events WHERE workspace=? ORDER BY revision DESC LIMIT 60",
    ),
    query("SELECT item FROM saved WHERE workspace=?"),
  ]);
  if (!i.results.length) {
    const items = seed();
    await db.batch(items.map((it) => itemSQL(db, w, it)));
    return { items, requests: [], events: [], saved: [], revision: 0 };
  }
  const events = e.results as unknown as EventRow[];
  return {
    items: i.results as unknown as Item[],
    requests: b.results as unknown as Booking[],
    events,
    saved: (s.results as { item: string }[]).map((t) => t.item),
    revision: events[0]?.revision ?? 0,
  };
}
function code() {
  const v = crypto.getRandomValues(new Uint32Array(1))[0];
  return String(100000 + (v % 900000));
}
export async function change(db: D1Database, w: string, body: unknown) {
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
  ].includes(a.action);
  ensure(
    a.actor === (provider ? "Provider" : "Borrower"),
    "Use the correct workspace view.",
    403,
  );
  const d = await read(db, w),
    now = Date.now();
  ensure(
    d.revision === a.revision,
    "Inventory changed. Check the latest status and retry.",
  );
  ensure(
    d.events.filter((e) => now - e.created < 60000).length < 50,
    "Too many updates. Wait a minute.",
    429,
  );
  const statements: D1PreparedStatement[] = [];
  function run(q: string, ...values: (number | string | null)[]) {
    statements.push(db.prepare(q).bind(...values));
  }
  let key = a.item || "";
  let log = "";
  if (a.action === "add") {
    const l = a.listing;
    ensure(
      l && (l.mode === "Rental" ? l.rate > 0 : l.rate === 0),
      "Check your rate and listing details.",
      400,
    );
    key = crypto.randomUUID();
    statements.push(
      itemSQL(db, w, { ...l, id: key, state: "ready", created: now }),
    );
    log = "Listed equipment";
  } else {
    const it = d.items.find((x) => x.id === key);
    ensure(it, "Equipment not found.", 404);
    const bookings = d.requests.filter((b) => b.item === key);
    const active = bookings.find(occupied);
    const set = (s: Item["state"]) =>
      run("UPDATE equipment SET state=? WHERE workspace=? AND id=?", s, w, key);
    function next() {
      const first = bookings.filter((b) => b.status === "waiting").pop();
      if (first) {
        run(
          "UPDATE requests SET status='requested' WHERE workspace=? AND id=?",
          w,
          first.id,
        );
        log += " · Next request promoted";
      }
    }
    if (a.action === "save") {
      if (d.saved.includes(key)) {
        run("DELETE FROM saved WHERE workspace=? AND item=?", w, key);
        log = "Removed from saved";
      } else {
        run("INSERT INTO saved VALUES (?,?)", w, key);
        log = "Saved equipment";
      }
    } else if (a.action === "request" || a.action === "queue") {
      ensure(it.state !== "donated", "This equipment was donated.");
      const waiting = !!active || it.state !== "ready";
      ensure(
        !(waiting && it.mode === "Donation"),
        "This donation is already reserved.",
      );
      const borrower = provider ? "Demo neighbour" : "You";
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
      run(
        "INSERT INTO requests (workspace,id,item,borrower,days,status,pin,created) VALUES (?,?,?,?,?,?,?,?)",
        w,
        crypto.randomUUID(),
        key,
        borrower,
        days,
        waiting ? "waiting" : "requested",
        code(),
        now,
      );
      log = waiting ? borrower + " joined the waitlist" : "Requested equipment";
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
      const move = (s: Booking["status"], time: number | null = b.picked) =>
        run(
          "UPDATE requests SET status=?, picked=? WHERE workspace=? AND id=?",
          s,
          time,
          w,
          b.id,
        );
      switch (a.action) {
        case "cancel":
          ensure(
            b.borrower === "You" &&
              ["requested", "approved", "waiting"].includes(b.status),
          );
          move("cancelled");
          log = "Cancelled request";
          if (b.status !== "waiting") next();
          break;
        case "decline":
          ensure(["requested", "approved", "waiting"].includes(b.status));
          move("declined");
          log = "Declined request";
          if (b.status !== "waiting") next();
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
          if (it.mode === "Donation") {
            move("donated", now);
            set("donated");
            log = "Donation handed over";
          } else {
            move("active", now);
            log = "Handed over equipment";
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
    }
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
  return { data: await read(db, w), message: log };
}
