import { sql } from "drizzle-orm"
import { bigint, boolean, check, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import { DEFAULT_LONG_CPM, DEFAULT_SHORTS_CPM, type KindTotals, type TallyReadBy, type TallyVideoDetail, type VideoKind } from "@/lib/content-app/channel-tracker/tally"
import { customShellUsers } from "@/server/schema"
import { promoProfiles } from "@/server/browser/schema"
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
    /** Starts at `DEFAULT_LONG_CPM` and `DEFAULT_SHORTS_CPM` (`drizzle/0264`); empty means that side has no money. */
    longCpm: doublePrecision("long_cpm").default(DEFAULT_LONG_CPM),
    shortsCpm: doublePrecision("shorts_cpm").default(DEFAULT_SHORTS_CPM),
    watchedOutOf100: integer("watched_out_of_100").notNull().default(5),
    isSample: boolean("is_sample").notNull().default(false),
    savedAt: timestamp("saved_at", { withTimezone: true }),
    /** Empty until the first read: a followed creator turned into a tally on 29 Nov 2026 waits for the weekly run. */
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    runningSince: timestamp("running_since", { withTimezone: true }),
    /** A read without a key waiting for the worker (`drizzle/0263`). */
    readWantedAt: timestamp("read_wanted_at", { withTimezone: true }),
    /** What was pasted, read by the worker while the channel's id is still unknown (`channelId` is empty then). */
    readInput: varchar("read_input", { length: 300 }),
    /** How far the read without a key under way has got, out of 100 (`drizzle/0267`); 0 when none is. */
    readProgress: integer("read_progress").notNull().default(0),
    /** Why the last read without a key failed, said on the tally. */
    readError: text("read_error"),
    readErrorAt: timestamp("read_error_at", { withTimezone: true }),
    /** How many of the newest videos the newest run reads one by one; 0 for a run with the key. */
    exactTarget: integer("exact_target").notNull().default(0),
    /** When one of its videos was last read in full, so tallies take turns. */
    exactReadAt: timestamp("exact_read_at", { withTimezone: true }),
    /** Whether the channel's page showed a Join button at the last read that could read it (`drizzle/0265`). */
    joinButton: boolean("join_button"),
    /** The saved tally a pasted channel turned out to be; the screen moves there. */
    movedToId: varchar("moved_to_id", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("content_channel_tallies_owner_idx").on(table.ownerId),
    index("content_channel_tallies_read_wanted_idx").on(table.readWantedAt).where(sql`${table.readWantedAt} IS NOT NULL`),
  ]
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
    /** With the YouTube key, or without one through yt-dlp (Part 43). */
    readBy: varchar("read_by", { length: 10 }).$type<TallyReadBy>().notNull().default("key"),
  },
  (table) => [
    index("content_channel_tally_runs_tally_idx").on(table.tallyId, table.ranAt),
    check("content_channel_tally_runs_read_by_check", sql`${table.readBy} IN ('key', 'scrape')`),
  ]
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
    /**
     * How much is known: everything, the quick read's while it waits to be read in full, the quick read's alone,
     * its month from the read videos around it (`month`), or none because YouTube would not show it (`skipped`).
     */
    detail: varchar("detail", { length: 10 }).$type<TallyVideoDetail>().notNull().default("exact"),
    /** Its place on its tab, newest first, from a read without a key (`drizzle/0268`); null otherwise. */
    tabPlace: integer("tab_place"),
  },
  (table) => [
    primaryKey({ columns: [table.tallyId, table.videoId] }),
    index("content_channel_tally_videos_waiting_idx").on(table.tallyId, table.postedAt).where(sql`${table.detail} = 'waiting'`),
    check("content_channel_tally_videos_detail_check", sql`${table.detail} IN ('exact', 'waiting', 'rough', 'month', 'skipped')`),
  ]
)

/** The sample tally is made once per person (`channel-tracker/sample.ts`). */
export const contentChannelSampleMade = pgTable("content_channel_sample_made", {
  ownerId: varchar("owner_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
})

/**
 * IG Research's reading accounts (`drizzle/0269_content_ig_research.sql`,
 * `workspace/docs/ig-research.md`): a browser profile signed in to a
 * throwaway Instagram account that only ever reads (Tyler, 30 Nov 2026:
 * "Spare account in a browser"). Each counts the posts it was shown today,
 * in UTC, and stops for the day when Instagram gets in the way.
 */
export const contentIgReaders = pgTable(
  "content_ig_readers",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    profileId: varchar("profile_id", { length: 36 })
      .notNull()
      .references(() => promoProfiles.id, { onDelete: "cascade" }),
    /** Who Instagram says the profile is signed in as, from the last look. "" when signed out. */
    handle: varchar("handle", { length: 40 }).notNull().default(""),
    viewsOn: date("views_on"),
    views: integer("views").notNull().default(0),
    stoppedOn: date("stopped_on"),
    stopReason: text("stop_reason").notNull().default(""),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_content_ig_readers_profile").on(table.profileId)]
)

/** How many posts a reading account may see in a day (Tyler: "200 a day"). */
export const contentIgSettings = pgTable("content_ig_settings", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  postsPerDay: integer("posts_per_day").notNull().default(200),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

/** The sample research project is given once per person (`ig-research/sample.ts`). */
export const contentIgSampleMade = pgTable("content_ig_sample_made", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull().defaultNow(),
})
