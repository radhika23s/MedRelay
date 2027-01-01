import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const equipment = sqliteTable(
  "equipment",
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

export const requests = sqliteTable(
  "requests",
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
    uniqueIndex("single_reservation")
      .on(t.workspace, t.item)
      .where(sql`status IN ('requested','approved','active')`),
    uniqueIndex("single_request")
      .on(t.workspace, t.item, t.borrower)
      .where(sql`status IN ('requested','approved','active','waiting')`),
  ],
);

export const saved = sqliteTable(
  "saved",
  {
    workspace: text().notNull(),
    item: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspace, t.item] })],
);

export const events = sqliteTable(
  "events",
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
    index("activity").on(t.workspace, t.created),
  ],
);
export const providers = sqliteTable("providers", {
  id: text().primaryKey(),
  owner: text().notNull().unique(),
  email: text().notNull(),
  name: text().notNull(),
  point: text().notNull(),
  status: text().notNull(),
});
export const custody = sqliteTable("custody", {
  item: text().primaryKey(),
  owner: text().notNull(),
  billing: text().notNull(),
});
export const pickup = sqliteTable("pickup", {
  booking: text().primaryKey(),
  expires: integer().notNull(),
});
export const audit = sqliteTable("audit", {
  revision: integer().primaryKey(),
  member: text().notNull(),
  recipient: text(),
});
export const limits = sqliteTable("limits", {
  key: text().primaryKey(),
  start: integer().notNull(),
  hits: integer().notNull(),
});
export const receipts = sqliteTable("receipts", {
  booking: text().primaryKey(),
  link: text().notNull().unique(),
  amount: integer().notNull(),
  mode: text().notNull(),
  paid: integer().notNull(),
});
export const alerts = sqliteTable("alerts", {
  member: text().primaryKey(),
  email: text().notNull(),
});
export const outbox = sqliteTable("outbox", {
  id: text().primaryKey(),
  member: text().notNull(),
  created: integer().notNull(),
  tried: integer().notNull(),
  attempts: integer().notNull(),
});

export const rentalSettings = sqliteTable(
  "rental_settings",
  {
    workspace: text().notNull(),
    item: text().notNull(),
    deposit: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspace, t.item] })],
);

export const payees = sqliteTable("payees", {
  owner: text().primaryKey(),
  vpa: text().notNull(),
  payee: text().notNull(),
});

export const paymentLog = sqliteTable(
  "payment_log",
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

export const members = sqliteTable("members", {
  member: text().primaryKey(),
  id: text().notNull().unique(),
  email: text().notNull(),
  state: text().notNull(),
  created: integer().notNull(),
});
