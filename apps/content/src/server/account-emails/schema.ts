import { sql } from "drizzle-orm"
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import type { EmailTaskKind, EmailTaskState } from "@/lib/account-emails/tasks"
import type { MailFindingKind, MailFindingState } from "@/lib/account-emails/mail"
import type { WebInbox } from "@/lib/account-emails/mailbox"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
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
    /**
     * Where it was made (workspace/tasks/Emails/02-make-and-manage-emails.md,
     * part 1): the profile, the proxy and the proxy's outside address then.
     * `madeAt` is null on an email typed in by hand or made before this. The
     * names are copies, so a deleted proxy still reads right.
     */
    madeAt: timestamp("made_at", { withTimezone: true }),
    madeProfileId: varchar("made_profile_id", { length: 36 }).references(() => promoProfiles.id, { onDelete: "set null" }),
    madeProfileName: text("made_profile_name").notNull().default(""),
    madeProxyId: varchar("made_proxy_id", { length: 36 }).references(() => promoProxies.id, { onDelete: "set null" }),
    madeProxyName: text("made_proxy_name").notNull().default(""),
    madeProxyIp: varchar("made_proxy_ip", { length: 45 }).notNull().default(""),
    madeProxyCountry: varchar("made_proxy_country", { length: 2 }).notNull().default(""),
    /** The last mailbox read that worked, the last one asked for, and why the last one failed (part 12). */
    mailReadAt: timestamp("mail_read_at", { withTimezone: true }),
    mailAskedAt: timestamp("mail_asked_at", { withTimezone: true }),
    mailError: text("mail_error").notNull().default(""),
    /** Google's or Microsoft's own last warning in the mailbox (part 21). */
    warnedAt: timestamp("warned_at", { withTimezone: true }),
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
export const EMAIL_EVENT_KINDS = ["added", "joined", "left", "banned", "disabled", "working", "password", "recovery", "read", "made", "mail", "warning"] as const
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

/**
 * Something a person is doing for an email in a profile's browser (task 02,
 * parts 3 to 5, 10, 24 and 25). One row per profile; it fills the strip over
 * the browser and survives a reload. The password is encrypted, goes onto the
 * email only when it is saved, and the row is deleted once it is over.
 */
export const promoEmailTasks = pgTable(
  "promo_email_tasks",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 20 }).$type<EmailTaskKind>().notNull(),
    profileId: varchar("profile_id", { length: 36 })
      .notNull()
      .references(() => promoProfiles.id, { onDelete: "cascade" }),
    /** Null while a sign-up has no address yet. */
    emailId: varchar("email_id", { length: 36 }).references(() => promoEmails.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 10 }).$type<WebInbox>().notNull(),
    /** The network it is for, or the one picked after Save. '' for none yet. */
    network: varchar("network", { length: 20 }).notNull().default(""),
    state: varchar("state", { length: 20 }).$type<EmailTaskState>().notNull(),
    passwordEncrypted: text("password_encrypted").notNull().default(""),
    /** `promo_phone_numbers.id`, kept in SQL: importing that schema here would be a circle. */
    numberId: varchar("number_id", { length: 36 }),
    /** The proxy the browser really opened with, copied when it opened. */
    proxyId: varchar("proxy_id", { length: 36 }).references(() => promoProxies.id, { onDelete: "set null" }),
    proxyName: text("proxy_name").notNull().default(""),
    proxyIp: varchar("proxy_ip", { length: 45 }).notNull().default(""),
    proxyCountry: varchar("proxy_country", { length: 2 }).notNull().default(""),
    /** What the check before sign-up warned about. */
    notes: jsonb("notes").$type<string[]>().notNull().default([]),
    /** What was read off the provider's page, waiting for Save. */
    foundAddress: varchar("found_address", { length: 254 }).notNull().default(""),
    foundPhone: varchar("found_phone", { length: 40 }).notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }),
    error: text("error").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_promo_email_tasks_profile").on(table.profileId)]
)

/** The newest messages of a mailbox's last read (task 02, part 12). No full text is ever kept. */
export const promoMailRows = pgTable(
  "promo_mail_rows",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    emailId: varchar("email_id", { length: 36 })
      .notNull()
      .references(() => promoEmails.id, { onDelete: "cascade" }),
    messageKey: varchar("message_key", { length: 300 }).notNull(),
    position: integer("position").notNull().default(0),
    senderName: text("sender_name").notNull().default(""),
    senderAddress: varchar("sender_address", { length: 254 }).notNull().default(""),
    subject: text("subject").notNull().default(""),
    preview: text("preview").notNull().default(""),
    unread: boolean("unread").notNull().default(false),
    receivedAt: timestamp("received_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("ux_promo_mail_rows_key").on(table.emailId, table.messageKey)]
)

/** What a read found, one row per message and kind, so a message is acted on once (task 02, parts 17 to 22). */
export const promoMailFindings = pgTable(
  "promo_mail_findings",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    emailId: varchar("email_id", { length: 36 })
      .notNull()
      .references(() => promoEmails.id, { onDelete: "cascade" }),
    /** `promo_accounts.id`, kept in SQL: importing that schema here would be a circle. */
    accountId: varchar("account_id", { length: 36 }),
    messageKey: varchar("message_key", { length: 300 }).notNull(),
    kind: varchar("kind", { length: 20 }).$type<MailFindingKind>().notNull(),
    network: varchar("network", { length: 20 }).notNull().default(""),
    state: varchar("state", { length: 20 }).$type<MailFindingState>().notNull().default("waiting"),
    /** Who sent it: a confirm link may go to the sender's own site only. */
    senderAddress: varchar("sender_address", { length: 254 }).notNull().default(""),
    subject: text("subject").notNull().default(""),
    /** The sentence it was found by, never the whole message. */
    words: text("words").notNull().default(""),
    /** Why its link did not open, or ''. */
    error: text("error").notNull().default(""),
    /** Encrypted, and wiped by the upkeep once it is too old to use. */
    codeEncrypted: text("code_encrypted").notNull().default(""),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_promo_mail_findings_message").on(table.emailId, table.messageKey, table.kind),
    index("ix_promo_mail_findings_user").on(table.userId, table.receivedAt.desc()),
  ]
)

/** An answer on its way from the browser program to a waiting page: encrypted, and deleted once the page has it. */
export const promoMailAnswers = pgTable("promo_mail_answers", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 10 }).$type<"waiting" | "ready" | "failed">().notNull().default("waiting"),
  answerEncrypted: text("answer_encrypted").notNull().default(""),
  error: text("error").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})
