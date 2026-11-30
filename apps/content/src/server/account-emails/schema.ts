import { sql } from "drizzle-orm"
import { boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import { promoProfiles } from "@/server/browser/schema"
import { customShellUsers } from "@/server/schema"

/**
 * The Emails dashboard's tables (workspace/tasks/Emails/01-emails-dashboard.md).
 * The SQL is `drizzle/0266_promo_account_emails.sql`. An account points at its
 * email with `promo_accounts.email_id`, and a ban copies the email it was on
 * with `promo_bans.email_id` and `promo_bans.email`.
 */

/** A folder emails can be put in (part 16). Deleting it leaves the emails. Apart from the profiles' folders. */
export const promoEmailFolders = pgTable(
  "promo_email_folders",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_promo_email_folders_user_name").on(table.userId, sql`lower(${table.name})`)]
)

/** Where an email has got to, in a word of a person's own (part 16). */
export const promoEmailLabels = pgTable(
  "promo_email_labels",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_promo_email_labels_user_name").on(table.userId, sql`lower(${table.name})`)]
)

/**
 * One mailbox (part 1). `address` is as it was first typed or read;
 * `mailbox` is the one compared (`mailboxOf`), so `a.b+x@gmail.com` and
 * `ab@gmail.com` are one row.
 */
export const promoEmails = pgTable(
  "promo_emails",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    address: varchar("address", { length: 254 }).notNull(),
    mailbox: varchar("mailbox", { length: 254 }).notNull(),
    /** When a person marked the mailbox itself shut by its provider (part 6). Null while it works. */
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    /** Its recovery email and phone, '' for none (part 7). */
    recoveryEmail: varchar("recovery_email", { length: 254 }).notNull().default(""),
    recoveryPhone: varchar("recovery_phone", { length: 40 }).notNull().default(""),
    /** The mailbox's password and authenticator secret, encrypted with the server's key, '' for none (part 8). */
    passwordEncrypted: text("password_encrypted").notNull().default(""),
    totpSecretEncrypted: text("totp_secret_encrypted").notNull().default(""),
    /**
     * The country it was made in: two letters, taken from the proxy of the
     * first account that used it (part 17; Tyler, 29 Nov 2026: "First
     * account's proxy"). '' until one with a known country joins.
     */
    country: varchar("country", { length: 2 }).notNull().default(""),
    folderId: varchar("folder_id", { length: 36 }).references(() => promoEmailFolders.id, { onDelete: "set null" }),
    labelId: varchar("label_id", { length: 36 }).references(() => promoEmailLabels.id, { onDelete: "set null" }),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_promo_emails_user_mailbox").on(table.userId, table.mailbox),
    index("ix_promo_emails_user").on(table.userId, table.createdAt),
  ]
)

/**
 * An email's own history (part 14): added, an account joining or leaving,
 * a ban, marked disabled or working, the password or the recovery changed.
 */
export const EMAIL_EVENT_KINDS = ["added", "joined", "left", "banned", "disabled", "working", "password", "recovery", "read"] as const
export type EmailEventKind = (typeof EMAIL_EVENT_KINDS)[number]

export const promoEmailEvents = pgTable(
  "promo_email_events",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    emailId: varchar("email_id", { length: 36 })
      .notNull()
      .references(() => promoEmails.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 20 }).$type<EmailEventKind>().notNull(),
    detail: text("detail").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ix_promo_email_events_email").on(table.emailId, table.createdAt.desc())]
)

/**
 * A browser profile the mailbox itself was seen open in (part 18), written
 * each time the account's profile opens the inbox for a code (part 9). One
 * mailbox open in two profiles ties the two together.
 */
export const promoEmailSignIns = pgTable(
  "promo_email_sign_ins",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    emailId: varchar("email_id", { length: 36 })
      .notNull()
      .references(() => promoEmails.id, { onDelete: "cascade" }),
    profileId: varchar("profile_id", { length: 36 })
      .notNull()
      .references(() => promoProfiles.id, { onDelete: "cascade" }),
    /** Whether the inbox opened signed in that time. */
    signedIn: boolean("signed_in").notNull().default(true),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_promo_email_sign_ins_email_profile").on(table.emailId, table.profileId)]
)
