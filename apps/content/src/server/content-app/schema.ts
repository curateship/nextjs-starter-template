import { bigint, boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core"

import type { KindTotals, VideoKind } from "@/lib/content-app/channel-tracker/tally"
import { customShellUsers } from "@/server/schema"
import { promoProjects } from "@/server/social/schema"

/**
 * Content's own tables (`drizzle/0257_content_app.sql`). Everything else
 * Content keeps is in Video's, Promo's and Viral's tables, under their own
 * names (`workspace/docs/content-app.md`).
 */

/** The sample project is made once per person (`sample.ts`). */
export const contentSampleMade = pgTable("content_sample_made", {
  ownerId: varchar("owner_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
})

/** The menus Content's left menu was written into, once each (`navigation.ts`). */
export const contentNavigationAdded = pgTable("content_navigation_added", {
  scope: varchar("scope", { length: 120 }).primaryKey(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
})

/**
 * YT Channel Tracker's tallies (`drizzle/0261_content_channel_tracker.sql`,
 * `workspace/docs/tools.md`): one channel tallied by one person, kept once
 * Save is pressed (`savedAt`).
 */
export const contentChannelTallies = pgTable(
  "content_channel_tallies",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    ownerId: varchar("owner_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    projectId: varchar("project_id", { length: 36 }).references(() => promoProjects.id, { onDelete: "set null" }),
    channelId: varchar("channel_id", { length: 40 }).notNull(),
    handle: varchar("handle", { length: 100 }),
    title: varchar("title", { length: 200 }).notNull(),
    avatarUrl: text("avatar_url"),
    subscribers: bigint("subscribers", { mode: "number" }),
    channelVideos: integer("channel_videos"),
    longCpm: doublePrecision("long_cpm"),
    shortsCpm: doublePrecision("shorts_cpm"),
    watchedOutOf100: integer("watched_out_of_100").notNull().default(5),
    isSample: boolean("is_sample").notNull().default(false),
    savedAt: timestamp("saved_at", { withTimezone: true }),
    /** Empty until the first read: a followed creator turned into a tally on 29 Nov 2026 waits for the weekly run. */
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    runningSince: timestamp("running_since", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("content_channel_tallies_owner_idx").on(table.ownerId)]
)

export type ContentChannelTallyRow = typeof contentChannelTallies.$inferSelect

/** What each run of a tally counted; every run is kept. */
export const contentChannelTallyRuns = pgTable(
  "content_channel_tally_runs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    tallyId: varchar("tally_id", { length: 36 })
      .notNull()
      .references(() => contentChannelTallies.id, { onDelete: "cascade" }),
    ranAt: timestamp("ran_at", { withTimezone: true }).notNull(),
    subscribers: bigint("subscribers", { mode: "number" }),
    totals: jsonb("totals").$type<KindTotals>().notNull(),
    counted: integer("counted").notNull(),
    capped: boolean("capped").notNull().default(false),
    split: varchar("split", { length: 10 }).$type<"lists" | "length">().notNull(),
    units: integer("units").notNull(),
  },
  (table) => [index("content_channel_tally_runs_tally_idx").on(table.tallyId, table.ranAt)]
)

/** The channel's videos as the newest run read them. */
export const contentChannelTallyVideos = pgTable(
  "content_channel_tally_videos",
  {
    tallyId: varchar("tally_id", { length: 36 })
      .notNull()
      .references(() => contentChannelTallies.id, { onDelete: "cascade" }),
    videoId: varchar("video_id", { length: 20 }).notNull(),
    title: text("title").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    kind: varchar("kind", { length: 10 }).$type<VideoKind>().notNull(),
    durationSeconds: integer("duration_seconds").notNull(),
    views: bigint("views", { mode: "number" }).notNull(),
    likes: bigint("likes", { mode: "number" }),
    comments: bigint("comments", { mode: "number" }),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.tallyId, table.videoId] })]
)

/** The sample tally is made once per person (`channel-tracker/sample.ts`). */
export const contentChannelSampleMade = pgTable("content_channel_sample_made", {
  ownerId: varchar("owner_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
})
