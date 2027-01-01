import { NETWORK, ensure } from "./service.ts";

// Only durable shared records. Omit issued codes, email preferences, retries,
// request throttles and individual practice workspaces.
const columns = {
  members: "member id email state created",
  providers: "id owner email name point status",
  payees: "owner vpa payee",
  equipment:
    "workspace id title kind area provider mode rate notes condition state created",
  custody: "item owner billing",
  rental_settings: "workspace item deposit",
  requests: "workspace id item borrower days status pin created picked",
  payment_log: "workspace booking action amount method created",
  receipts: "booking link amount mode paid",
  events: "workspace revision item actor action created",
  audit: "revision member recipient",
  saved: "workspace item",
};
type Table = keyof typeof columns;
type Row = Record<string, string | number | null>;
const tables = Object.keys(columns) as Table[];
const filter = (name: Table) =>
  name === "saved"
    ? " WHERE workspace LIKE 'member:%'"
    : columns[name].startsWith("workspace ")
      ? " WHERE workspace='" + NETWORK + "'"
      : "";
const names = (t: Table) => columns[t].split(" ");
export type Snapshot = {
  version: 1;
  created: number;
  revision: number;
  records: Record<Table, Row[]>;
};

// Scope is selected only inside trusted server code, never from a request.
type Scope = "network" | "drill";
const physical = (scope: Scope, name: string) =>
  scope === "drill" ? "drill_" + name : name;
export async function capture(
  db: D1Database,
  scope: Scope = "network",
): Promise<Snapshot> {
  const result = await db.batch(
    tables.map((t) =>
      db
        .prepare(
          "SELECT " +
            names(t)
              .map((k) => (k === "pin" ? "'' AS pin" : k))
              .join(",") +
            " FROM " +
            physical(scope, t) +
            filter(t) +
            " ORDER BY rowid",
        )
        .bind(),
    ),
  );
  const records = Object.fromEntries(
    tables.map((t, i) => [t, result[i].results]),
  ) as Record<Table, Row[]>;
  const revision = Number(records.events.at(-1)?.revision || 0);
  return { version: 1, created: Date.now(), revision, records };
}
export function validate(copy: Snapshot) {
  ensure(
    copy.version === 1 &&
      Number.isSafeInteger(copy.created) &&
      Number.isSafeInteger(copy.revision) &&
      !!copy.records,
    "Invalid backup.",
  );
  for (const t of tables) {
    const fields = names(t);
    ensure(
      Array.isArray(copy.records[t]) &&
        copy.records[t].every(
          (row) =>
            fields.every(
              (f) =>
                Object.hasOwn(row, f) &&
                (typeof row[f] === "string" ||
                  typeof row[f] === "number" ||
                  row[f] === null),
            ) &&
            (row.workspace === undefined ||
              (t === "saved"
                ? String(row.workspace).startsWith("member:")
                : row.workspace === NETWORK)) &&
            !row.pin,
        ),
      "Invalid records for " + t,
    );
  }
  const r = copy.records;
  ensure(
    r.events.length === copy.revision &&
      r.audit.length === copy.revision &&
      r.events.every(
        (e, i) => e.revision === i + 1 && r.audit[i].revision === e.revision,
      ),
    "Incomplete history.",
  );
  const items = new Set(r.equipment.map((row) => row.id)),
    bookings = new Set(r.requests.map((row) => row.id)),
    owners = new Set(r.providers.map((row) => row.owner));
  ensure(
    r.custody.length === items.size &&
      r.custody.every((row) => items.has(row.item) && owners.has(row.owner)) &&
      r.requests.every((row) => items.has(row.item)) &&
      [...r.payment_log, ...r.receipts].every((row) =>
        bookings.has(row.booking),
      ),
    "Incomplete inventory.",
  );
}
// Recovery is possible only in a blank shared database. A failed guard or
// constraint aborts every insert in the same transaction.
export async function restoreEmpty(
  db: D1Database,
  copy: Snapshot,
  scope: Scope = "network",
) {
  validate(copy);
  const occupied = [
    ...tables.map(
      (t) => "EXISTS(SELECT 1 FROM " + physical(scope, t) + filter(t) + ")",
    ),
    ...["pickup", "alerts", "outbox"].map(
      (t) => "EXISTS(SELECT 1 FROM " + physical(scope, t) + ")",
    ),
  ];
  const batch = [
    db
      .prepare(
        "SELECT CASE WHEN " +
          occupied.join(" OR ") +
          " THEN json('nonempty') ELSE 1 END",
      )
      .bind(),
  ];
  for (const t of tables) {
    const fields = names(t);
    const selection = fields
      .map((k) => "json_extract(value,'$." + k + "')")
      .join(",");
    const rows =
      t === "members"
        ? copy.records[t].map((r) => ({
            ...r,
            state: r.state === "approved" ? "pending" : r.state,
          }))
        : copy.records[t];
    for (let start = 0; start < rows.length; start += 200) {
      batch.push(
        db
          .prepare(
            "INSERT INTO " +
              physical(scope, t) +
              " (" +
              fields.join(",") +
              ") SELECT " +
              selection +
              " FROM json_each(?)",
          )
          .bind(JSON.stringify(rows.slice(start, start + 200))),
      );
    }
  }
  await db.batch(batch);
}

const prefix = "network/v1/";
const fixtureKey = "drill/v1/fixture.json";
export async function checkpoint(
  db: D1Database,
  bucket: R2Bucket,
  scope: Scope = "network",
) {
  const copy = await capture(db, scope);
  validate(copy);
  const key =
    scope === "drill"
      ? fixtureKey
      : prefix + (Math.floor(copy.created / 86400000) % 7) + ".json";
  const payload = JSON.stringify(copy);
  ensure(
    new TextEncoder().encode(payload).length < 12000000,
    "Snapshot exceeds the pilot limit.",
  );
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await bucket.head(key);
    if (current && Number(current.customMetadata?.revision) > copy.revision)
      return;
    const saved = await bucket.put(key, payload, {
      onlyIf: current
        ? { etagMatches: current.etag }
        : { etagDoesNotMatch: "*" },
      customMetadata: {
        revision: String(copy.revision),
        created: String(copy.created),
      },
    });
    if (saved) return key;
  }
  throw Error("Snapshot conflict");
}
export async function catalogue(bucket: R2Bucket) {
  const list = await bucket.list({ prefix });
  const entries = await Promise.all(
    list.objects.map((o) => bucket.head(o.key)),
  );
  return entries
    .flatMap((o) =>
      o
        ? [
            {
              key: o.key,
              created: Number(o.customMetadata?.created),
              revision: Number(o.customMetadata?.revision),
            },
          ]
        : [],
    )
    .sort((a, b) => b.created - a.created);
}
export async function verifiedCopy(
  bucket: R2Bucket,
  key: string,
  scope: Scope = "network",
) {
  ensure(
    scope === "drill"
      ? key === fixtureKey
      : /^network\/v1\/[0-6]\.json$/.test(key),
    "Unknown backup.",
    400,
  );
  const object = await bucket.get(key);
  ensure(object, "Backup missing.", 404);
  const copy = await object.json<Snapshot>();
  validate(copy);
  ensure(
    copy.revision === Number(object.customMetadata?.revision) &&
      copy.created === Number(object.customMetadata?.created),
    "Snapshot mismatch.",
  );
  return copy;
}
