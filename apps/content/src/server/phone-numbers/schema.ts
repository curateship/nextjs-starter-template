import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import type { NumberApp, NumberKind, NumberService, NumberStatus } from "@/lib/phone-numbers/options"
import { customShellUsers } from "@/server/schema"

/**
 * The Numbers task's tables (workspace/tasks/Numbers/01-texted-code-numbers.md).
 * The SQL is `drizzle/0311_promo_phone_numbers.sql`. An account points at the
 * number it signed up with through `promo_accounts.phone_number_id`, and a ban
 * copies the number it happened on with `promo_bans.phone_number_id` and
 * `promo_bans.phone_number`.
 */

/**
 * One real phone number (part 1), bought from TextVerified or SMSPool. One
 * row per number: the services hand the same number to buyer after buyer, so
 * a number bought again comes back to its old row with its old bans.
 *
 * The purchase columns (`service`, `external_id`, `kind`, `status`,
 * `ends_at`, `renewing`) are the latest purchase's; `cost_cents` adds up
 * every purchase of it.
 */
export const promoPhoneNumbers = pgTable(
  "promo_phone_numbers",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** The whole number in digits with its country code, "14155550123". */
    digits: varchar("digits", { length: 20 }).notNull(),
    /** The two letters of its country, taken from the account's proxy when it was bought. */
    country: varchar("country", { length: 2 }).notNull(),
    service: varchar("service", { length: 12 }).$type<NumberService>().notNull(),
    /** The service's own id for the purchase: a verification or order id, a rental id or code. */
    externalId: varchar("external_id", { length: 80 }).notNull(),
    kind: varchar("kind", { length: 10 }).$type<NumberKind>().notNull(),
    status: varchar("status", { length: 12 }).$type<NumberStatus>().notNull(),
    /** The apps it was bought for, such as `["instagram"]`. */
    apps: jsonb("apps").$type<NumberApp[]>().notNull().default([]),
    /** Every purchase of it added up, in cents. */
    costCents: integer("cost_cents").notNull().default(0),
    /** When the one-time number runs out, or the rental's month ends. Null when the service did not say. */
    endsAt: timestamp("ends_at", { withTimezone: true }),
    /** A rental the service renews each month. False for a one-time number. */
    renewing: boolean("renewing").notNull().default(false),
    /** The newest code it received, '' until one comes. */
    lastCode: varchar("last_code", { length: 12 }).notNull().default(""),
    lastCodeAt: timestamp("last_code_at", { withTimezone: true }),
    /** The service's id for the newest text handled, so a code is never handled twice. */
    lastSmsId: varchar("last_sms_id", { length: 80 }).notNull().default(""),
    /** Where the newest code was sent to be typed: the browser, the phone, or '' (part 4). */
    codeTypedTo: varchar("code_typed_to", { length: 10 }).notNull().default(""),
    /** When the service was last asked about it. */
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_promo_phone_numbers_user_digits").on(table.userId, table.digits),
    index("ix_promo_phone_numbers_status").on(table.status),
  ]
)

/**
 * Each service's key and balance (parts 2 and 8), one row per service for
 * the whole install, like the other keys in Settings. The key is scrambled
 * with the server's key; TextVerified also needs the email its account was
 * made with.
 */
export const promoNumberServices = pgTable("promo_number_services", {
  service: varchar("service", { length: 12 }).$type<NumberService>().primaryKey(),
  username: varchar("username", { length: 254 }).notNull().default(""),
  keyEncrypted: text("key_encrypted").notNull().default(""),
  /** The balance as last read, in cents. Null until read. */
  balanceCents: integer("balance_cents"),
  balanceReadAt: timestamp("balance_read_at", { withTimezone: true }),
  /** Rung "balance under $5" since the balance was last above it (part 8). */
  lowWarned: boolean("low_warned").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})
