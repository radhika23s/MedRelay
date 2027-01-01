import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

// The drill uses the same constraints and columns, with separate physical tables.
function model(prefix: "" | "drill_") {
  const equipment = sqliteTable(
    prefix + "equipment",
    {
      workspace: text().notNull(),
      id: text().notNull(),
      title: text().notNull(),
      kind: integer().notNull(),
      area: text().notNull(),
      provider: text().notNull(),
      mode: text().notNull(),
      rate: integer().notNull(),
      notes: text().notNull(),
      condition: text().notNull(),
      state: text().notNull(),
      created: integer().notNull(),
    },
    (t) => [primaryKey({ columns: [t.workspace, t.id] })],
  );

  const requests = sqliteTable(
    prefix + "requests",
    {
      workspace: text().notNull(),
      id: text().notNull(),
      item: text().notNull(),
      borrower: text().notNull(),
      days: integer().notNull(),
      status: text().notNull(),
      pin: text().notNull(),
      created: integer().notNull(),
      picked: integer(),
    },
    (t) => [
      primaryKey({ columns: [t.workspace, t.id] }),
      uniqueIndex(prefix + "single_reservation")
        .on(t.workspace, t.item)
        .where(sql`status IN ('requested','approved','active')`),
      uniqueIndex(prefix + "single_request")
        .on(t.workspace, t.item, t.borrower)
        .where(sql`status IN ('requested','approved','active','waiting')`),
    ],
  );

  const saved = sqliteTable(
    prefix + "saved",
    {
      workspace: text().notNull(),
      item: text().notNull(),
    },
    (t) => [primaryKey({ columns: [t.workspace, t.item] })],
  );

  const events = sqliteTable(
    prefix + "events",
    {
      workspace: text().notNull(),
      revision: integer().notNull(),
      item: text().notNull(),
      actor: text().notNull(),
      action: text().notNull(),
      created: integer().notNull(),
    },
    (t) => [
      primaryKey({ columns: [t.workspace, t.revision] }),
      index(prefix + "activity").on(t.workspace, t.created),
    ],
  );
  const providers = sqliteTable(prefix + "providers", {
    id: text().primaryKey(),
    owner: text().notNull().unique(),
    email: text().notNull(),
    name: text().notNull(),
    point: text().notNull(),
    status: text().notNull(),
  });
  const custody = sqliteTable(prefix + "custody", {
    item: text().primaryKey(),
    owner: text().notNull(),
    billing: text().notNull(),
  });
  const pickup = sqliteTable(prefix + "pickup", {
    booking: text().primaryKey(),
    expires: integer().notNull(),
  });
  const audit = sqliteTable(prefix + "audit", {
    revision: integer().primaryKey(),
    member: text().notNull(),
    recipient: text(),
  });
  const limits = sqliteTable(prefix + "limits", {
    key: text().primaryKey(),
    start: integer().notNull(),
    hits: integer().notNull(),
  });
  const receipts = sqliteTable(prefix + "receipts", {
    booking: text().primaryKey(),
    link: text().notNull().unique(),
    amount: integer().notNull(),
    mode: text().notNull(),
    paid: integer().notNull(),
  });
  const alerts = sqliteTable(prefix + "alerts", {
    member: text().primaryKey(),
    email: text().notNull(),
  });
  const outbox = sqliteTable(prefix + "outbox", {
    id: text().primaryKey(),
    member: text().notNull(),
    created: integer().notNull(),
    tried: integer().notNull(),
    attempts: integer().notNull(),
  });

  const rentalSettings = sqliteTable(
    prefix + "rental_settings",
    {
      workspace: text().notNull(),
      item: text().notNull(),
      deposit: integer().notNull(),
    },
    (t) => [primaryKey({ columns: [t.workspace, t.item] })],
  );

  const payees = sqliteTable(prefix + "payees", {
    owner: text().primaryKey(),
    vpa: text().notNull(),
    payee: text().notNull(),
  });

  const paymentLog = sqliteTable(
    prefix + "payment_log",
    {
      workspace: text().notNull(),
      booking: text().notNull(),
      action: text().notNull(),
      amount: integer().notNull(),
      method: text().notNull(),
      created: integer().notNull(),
    },
    (t) => [primaryKey({ columns: [t.workspace, t.booking, t.action] })],
  );

  const members = sqliteTable(prefix + "members", {
    member: text().primaryKey(),
    id: text().notNull().unique(),
    email: text().notNull(),
    state: text().notNull(),
    created: integer().notNull(),
  });

  return {
    equipment,
    requests,
    saved,
    events,
    providers,
    custody,
    pickup,
    audit,
    limits,
    receipts,
    alerts,
    outbox,
    rentalSettings,
    payees,
    paymentLog,
    members,
  };
}
export const {
  equipment,
  requests,
  saved,
  events,
  providers,
  custody,
  pickup,
  audit,
  limits,
  receipts,
  alerts,
  outbox,
  rentalSettings,
  payees,
  paymentLog,
  members,
} = model("");
export const {
  equipment: drillEquipment,
  requests: drillRequests,
  saved: drillSaved,
  events: drillEvents,
  providers: drillProviders,
  custody: drillCustody,
  pickup: drillPickup,
  audit: drillAudit,
  limits: drillLimits,
  receipts: drillReceipts,
  alerts: drillAlerts,
  outbox: drillOutbox,
  rentalSettings: drillRentalSettings,
  payees: drillPayees,
  paymentLog: drillPaymentLog,
  members: drillMembers,
} = model("drill_");

export const drillRuns = sqliteTable("drill_runs", {
  release: text().primaryKey(),
  started: integer().notNull(),
  completed: integer(),
  status: text().notNull(),
  phase: text().notNull(),
  verified: integer().notNull(),
});
