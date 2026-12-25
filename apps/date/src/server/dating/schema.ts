import { boolean, index, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

import type { AnyApp, AppButton, ButtonLabel, ScreenBoxes, StopReason } from "@/lib/dating/options"
import type { DatingMemberSettings, DatingRules } from "@/lib/dating/settings"
import { datePhones } from "@/server/phone/schema"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * One app set up by one member on one site: their Tinder, or their Facebook
 * Dating, or a chat app a lead's chat moved to (task "features/12"). A chat
 * app's row has the same pause, stop, phone, Rules, buttons and walks, and
 * none of the swiping; `accounts.ts` keeps the two kinds apart. A member has one account per app (Tyler, 23 Dec 2026),
 * which `drizzle/0152_date_one_account_per_app.sql` holds to. Its cards,
 * chats, walks, own profile and Rules are its own; what is the member's
 * across every app is on `dateMembers`. On screen it goes by the app's name.
 * The phone is null until one is paired for it. The SQL is
 * `drizzle/0108_date_profiles.sql`.
 */
export const dateAccounts = pgTable(
  "date_accounts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    app: varchar("app", { length: 10 }).$type<AnyApp>().notNull().default("tinder"),
    /** What the member once called it. Not shown since 23 Dec 2026: an account goes by its app's name. */
    name: varchar("name", { length: 80 }).notNull(),
    phoneId: varchar("phone_id", { length: 36 }).references(() => datePhones.id, { onDelete: "set null" }),
    /** This app's own pause: no swipes, no replies and no AI calls until Resume. Pause everything is on `dateMembers`. */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    /** The day, such as "2099-01-05", the pause ends by itself on the phone's clock, or "" for until Resume (0162). */
    pausedUntil: varchar("paused_until", { length: 10 }).notNull().default(""),
    /**
     * The swipe loop's state, the app's own so two apps share one
     * phone (`drizzle/0112_date_loop_per_profile.sql`, task "facebook/01"
     * part 2). Start and Stop on the dashboard: the AI swiping and drafting
     * with the phone in a pocket.
     */
    running: boolean("running").notNull().default(false),
    runningSince: timestamp("running_since", { withTimezone: true }),
    /** Why the loop last ended, in words, and when. Empty while it runs or before it ever has. */
    stopWhy: text("stop_why").notNull().default(""),
    stopWhyAt: timestamp("stop_why_at", { withTimezone: true }),
    /** Who started the loop running now: the member's Start, or the swiping schedule. */
    startedBy: varchar("started_by", { length: 10 }).$type<"member" | "schedule">(),
    /**
     * The swiping window, by the phone-clock day it opened, that the schedule
     * has already started or that Stop held. The schedule starts the loop once a
     * window, and again in it only after a limit's time has passed.
     */
    scheduleDay: varchar("schedule_day", { length: 10 }).notNull().default(""),
    /** The same for the second swiping window (0161). */
    scheduleDay2: varchar("schedule_day_2", { length: 10 }).notNull().default(""),
    /** A limit ended the loop and allows it again at this moment. The schedule may start it again then, inside its window. */
    resumeAt: timestamp("resume_at", { withTimezone: true }),
    /** The app's distance and ages need setting from Date's: a setting changed, or Resume was pressed. */
    discoveryOwed: boolean("discovery_owed").notNull().default(true),
    /** A screen of the app's that stops it until Resume. Null while nothing is stopping it. */
    stoppedReason: varchar("stopped_reason", { length: 40 }).$type<StopReason>(),
    stoppedAt: timestamp("stopped_at", { withTimezone: true }),
    /** The words on the screen that stopped it. */
    stoppedWords: text("stopped_words").notNull().default(""),
    stoppedPictureId: varchar("stopped_picture_id", { length: 36 }),
    /** Out of likes only (0160): when the app's own words said likes come back, and Date looks again by itself. */
    lookAgainAt: timestamp("look_again_at", { withTimezone: true }),
    /** Swiping was running when the app ran out of likes, so it starts again with them. Stop and Pause clear it (0160). */
    swipingAtStop: boolean("swiping_at_stop").notNull().default(false),
    /**
     * Facebook Dating's own break, as the phone last read it back: on, off,
     * or null before it ever read it (`drizzle/0123_date_app_break.sql`,
     * part 22). Pause turns it on and Resume turns it off.
     */
    appBreak: boolean("app_break"),
    appBreakAt: timestamp("app_break_at", { withTimezone: true }),
    /** A chat app only (0172): the version whose buttons were last found, when the member's test message was read back, and who it goes to where an app has no chat with yourself. */
    versionChecked: varchar("version_checked", { length: 60 }).notNull().default(""),
    testedAt: timestamp("tested_at", { withTimezone: true }),
    testAddress: varchar("test_address", { length: 80 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ix_date_accounts_user").on(table.userId, table.workspaceId, table.createdAt),
    uniqueIndex("ux_date_accounts_member_app").on(table.userId, table.workspaceId, table.app),
    uniqueIndex("ux_date_accounts_phone_app").on(table.phoneId, table.app).where(sql`${table.phoneId} is not null`),
  ]
)

/**
 * The member on one site, across every app: what they typed under You and the
 * one AI spend cap (`values`, read through `datingMemberShape`), and Pause
 * everything, which is a switch of its own beside each app's pause (Tyler,
 * 23 Dec 2026: "You once, Rules per app", "One cap for everything"). No row
 * is every value's default. The SQL is `drizzle/0153_date_one_dashboard.sql`.
 */
export const dateMembers = pgTable(
  "date_members",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    values: jsonb("values").$type<Partial<DatingMemberSettings>>().notNull().default({}),
    /** Pause everything: no app swipes, replies or calls the AI until Resume everything. */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    /** The day it ends by itself, as an app's own pause has it (0162). */
    pausedUntil: varchar("paused_until", { length: 10 }).notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.workspaceId] })]
)

/**
 * One of an app's buttons that a walk could not find, or that the member
 * taught Date by clicking its box on the picture (part 32 of "features/10").
 * While it can't be found the row holds the screen it was looked for on, and
 * once learned, that box's own label, tried before the ones in the code. The
 * SQL is `drizzle/0166_date_buttons.sql`.
 */
export const dateButtons = pgTable(
  "date_buttons",
  {
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    button: varchar("button", { length: 30 }).$type<AppButton>().notNull(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** When a walk last could not find it. Null once it is found or taught. */
    missingAt: timestamp("missing_at", { withTimezone: true }),
    pictureId: varchar("picture_id", { length: 36 }),
    screen: jsonb("screen").$type<ScreenBoxes>(),
    learned: jsonb("learned").$type<ButtonLabel>(),
    learnedAt: timestamp("learned_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.button] })]
)

/**
 * Each time an app's swiping stopped: why, when, and when it next started
 * (part 33 of "features/10"). The daily pass deletes rows older than 30 days.
 * The SQL is `drizzle/0167_date_stops.sql`.
 */
export const dateStops = pgTable(
  "date_stops",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    why: text("why").notNull(),
    stoppedAt: timestamp("stopped_at", { withTimezone: true }).notNull(),
    /** Swiping ran again from here. Null while it is still stopped. */
    startedAt: timestamp("started_at", { withTimezone: true }),
  },
  (table) => [index("ix_date_stops_account").on(table.accountId, table.stoppedAt.desc())]
)

/**
 * One app's Rules, one row per account. The values are one JSON object read
 * through `datingRulesShape`, so a value not saved yet takes its default. The
 * SQL is `drizzle/0098_date_settings.sql`, keyed by account since
 * `drizzle/0108_date_profiles.sql`; the values that are the member's own
 * moved to `dateMembers` in `drizzle/0153_date_one_dashboard.sql`.
 */
export const dateSettings = pgTable(
  "date_settings",
  {
    accountId: varchar("account_id", { length: 36 })
      .primaryKey()
      .references(() => dateAccounts.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    values: jsonb("values").$type<Partial<DatingRules>>().notNull().default({}),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  }
)

/**
 * The member's Google Calendar, one for every app, connected one way: Date
 * writes an event for each agreed date and never reads the calendar. The SQL
 * is `drizzle/0100_date_chats.sql`, keyed by member and site since
 * `drizzle/0153_date_one_dashboard.sql`.
 */
export const dateGoogleCalendars = pgTable(
  "date_google_calendars",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 320 }).notNull().default(""),
    /** Encrypted with the server's key, through `encryptSecret`. */
    refreshTokenEncrypted: text("refresh_token_encrypted").notNull(),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
    /** Why the last write to Google failed, in words, or empty. */
    lastError: text("last_error").notNull().default(""),
  },
  (table) => [primaryKey({ columns: [table.userId, table.workspaceId] })]
)

/**
 * The Dating dashboard's left page, one per member per site (Tyler, 18 Nov
 * 2026: "Revamp the dating dashboard to the new 3 panel design patters"), in
 * the shape of the shell's `automation_pages`: the editor document as JSON
 * text, its cover photo and cover pictures, its lock, the Overview's widget
 * layout, and the Dashboards block's hidden rows and order. "" is a page
 * nobody has written on, which shows the starting blocks; a null layout is
 * the starting widgets. The SQL is `drizzle/0153_date_one_dashboard.sql`.
 */
export const datePages = pgTable(
  "date_member_pages",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    body: text("body").notNull().default(""),
    coverUrl: text("cover_url"),
    coverImages: jsonb("cover_images").$type<string[]>().notNull().default([]),
    locked: boolean("locked").notNull().default(false),
    widgets: jsonb("widgets"),
    /** The Dashboards block's rows hidden from its ⋮, and their dragged order. */
    hiddenSections: jsonb("hidden_sections").$type<string[]>().notNull().default([]),
    sectionOrder: jsonb("section_order").$type<string[]>().notNull().default([]),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.workspaceId] })]
)
