import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import {
  customShellBroadcasts,
  customShellBroadcastTemplates,
  customShellUsers,
  customShellWorkspaces,
} from "@/server/schema"

/**
 * What Newsletters keeps beside the shell's own tables (task newsletters/01).
 * The SQL, with why each column is there, is `drizzle/0191_cms_newsletters.sql`.
 *
 * A draft and a sent newsletter are rows in `broadcasts` and a template is a
 * row in `broadcast_templates`, both marked with `NEWSLETTER_AREA`.
 */

const site = () =>
  varchar("workspace_id", { length: 36 })
    .notNull()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" })

const at = (name: string) => timestamp(name, { withTimezone: true })

/** The Newsletters dashboard's left page, one per site: the shape of `city_tracker_pages`. */
export const newsletterPages = pgTable("newsletter_pages", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  body: text("body").notNull().default(""),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull().default([]),
  locked: boolean("locked").notNull().default(false),
  widgets: jsonb("widgets"),
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown }>().notNull().default({}),
  updatedAt: at("updated_at").notNull(),
})

/** The newsletters' settings, in the left ⋮ of Newsletters. A site with no row has the starting answers. */
export const newsletterSettings = pgTable("newsletter_settings", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  settings: jsonb("settings").notNull().default({}),
  /** When the starting template and flow were made, so a site that deletes them never gets them again. */
  startedAt: at("started_at"),
  updatedAt: at("updated_at").notNull(),
})

/** What a newsletter has beside its broadcast. */
export const newsletterDrafts = pgTable(
  "newsletter_drafts",
  {
    broadcastId: varchar("broadcast_id", { length: 36 })
      .primaryKey()
      .references(() => customShellBroadcasts.id, { onDelete: "cascade" }),
    workspaceId: site(),
    templateId: varchar("template_id", { length: 36 }).references(() => customShellBroadcastTemplates.id, { onDelete: "set null" }),
    templateName: varchar("template_name", { length: 255 }).notNull().default(""),
    coversFrom: at("covers_from").notNull(),
    coversTo: at("covers_to").notNull(),
    /** 'admin', 'automation' or 'copy'. */
    writtenBy: varchar("written_by", { length: 20 }).notNull().default("admin"),
    testRun: boolean("test_run").notNull().default(false),
    leftOut: jsonb("left_out").notNull().default([]),
    /** Why it was written without the AI, or null when the AI wrote it. */
    withoutAi: varchar("without_ai", { length: 20 }),
    skippedAt: at("skipped_at"),
    writtenAt: at("written_at").notNull(),
  },
  (table) => [index("ix_newsletter_drafts_site").on(table.workspaceId, table.writtenAt)]
)

/** A draft being written, or one that failed and says why. */
export const newsletterJobs = pgTable(
  "newsletter_jobs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    templateId: varchar("template_id", { length: 36 }).references(() => customShellBroadcastTemplates.id, { onDelete: "cascade" }),
    /** Whose AI allowance pays. */
    userId: varchar("user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    writtenBy: varchar("written_by", { length: 20 }).notNull().default("admin"),
    /** Both empty means since the last sent newsletter. */
    coversFrom: date("covers_from", { mode: "string" }),
    coversTo: date("covers_to", { mode: "string" }),
    testRun: boolean("test_run").notNull().default(false),
    /** An automation's run and step, so a step asked twice writes one draft. */
    runKey: varchar("run_key", { length: 120 }),
    status: varchar("status", { length: 20 }).notNull().default("writing"),
    error: text("error"),
    broadcastId: varchar("broadcast_id", { length: 36 }).references(() => customShellBroadcasts.id, { onDelete: "set null" }),
    leaseToken: varchar("lease_token", { length: 36 }),
    leaseUntil: at("lease_until"),
    attempts: integer("attempts").notNull().default(0),
    createdAt: at("created_at").notNull(),
    updatedAt: at("updated_at").notNull(),
  },
  (table) => [
    check("newsletter_jobs_status_check", sql`${table.status} IN ('writing', 'done', 'failed')`),
    uniqueIndex("ux_newsletter_jobs_writing")
      .on(table.workspaceId)
      .where(sql`${table.status} = 'writing'`),
    uniqueIndex("ux_newsletter_jobs_run")
      .on(table.runKey)
      .where(sql`${table.runKey} IS NOT NULL`),
  ]
)

/** "Put in the next newsletter" and "Keep out of newsletters", one row a record. */
export const newsletterPicks = pgTable(
  "newsletter_picks",
  {
    workspaceId: site(),
    /** A key of the block that shows it, from `PLACE_KINDS`. */
    kind: varchar("kind", { length: 30 }).notNull(),
    recordId: varchar("record_id", { length: 36 }).notNull(),
    /** 'in' or 'out'. */
    choice: varchar("choice", { length: 10 }).notNull(),
    createdAt: at("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.kind, table.recordId] }),
    check("newsletter_picks_choice_check", sql`${table.choice} IN ('in', 'out')`),
  ]
)
