import { sql } from "drizzle-orm"
import { bigint, boolean, check, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core"

import type { EffortFacts } from "@/lib/content-app/channel-tracker/effort"
import type { DailyTracker } from "@/lib/content-app/channel-tracker/new-videos"
import { DEFAULT_LONG_CPM, DEFAULT_SHORTS_CPM, type KindTotals, type TallyReadBy, type TallyVideoDetail, type VideoKind } from "@/lib/content-app/channel-tracker/tally"
import type { IgFormats, IgKindTotals, IgProfile, IgReadKind, IgRunKind, PostKind, TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import type { ViewDayNetwork } from "@/lib/content-app/post-view-days"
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
    /** The waiting read gets new videos only, stopping at the first the tally has (Run again → Get new videos, `drizzle/0284`). */
    readNewOnly: boolean("read_new_only").notNull().default(false),
    /**
     * When its new videos were asked for with the rest of its project's (`drizzle/0321`, `new-videos.ts`); empty
     * once read, or once it waits for a read without a key.
     */
    newVideosWantedAt: timestamp("new_videos_wanted_at", { withTimezone: true }),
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
    /** Pinned to the top of the list, and the notes typed about it (`drizzle/0317`). No run writes either. */
    pinnedAt: timestamp("pinned_at", { withTimezone: true }),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("content_channel_tallies_owner_idx").on(table.ownerId),
    index("content_channel_tallies_read_wanted_idx").on(table.readWantedAt).where(sql`${table.readWantedAt} IS NOT NULL`),
    index("content_channel_tallies_new_videos_wanted_idx").on(table.newVideosWantedAt).where(sql`${table.newVideosWantedAt} IS NOT NULL`),
  ]
)

export type ContentChannelTallyRow = typeof contentChannelTallies.$inferSelect

/** The time each day a project is read for what is new (`drizzle/0321`, `channel-tracker/daily-reads.ts`), a row per project that has one in each tracker. */
export const contentChannelDailyReads = pgTable(
  "content_channel_daily_reads",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    ownerId: varchar("owner_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** YT Channel Tracker's time, or the account trackers' (`drizzle/0325`). */
    tracker: varchar("tracker", { length: 20 }).$type<DailyTracker>().notNull().default("youtube"),
    /** Empty for the channels or accounts filed under no project. */
    projectId: varchar("project_id", { length: 36 }).references(() => promoProjects.id, { onDelete: "cascade" }),
    /** Minutes past midnight on `timeZone`'s clock. */
    minuteOfDay: integer("minute_of_day").notNull(),
    timeZone: varchar("time_zone", { length: 64 }).notNull(),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("content_channel_daily_reads_tracker_project_idx").on(table.ownerId, table.tracker, sql`COALESCE(${table.projectId}, '')`),
    index("content_channel_daily_reads_next_idx").on(table.nextRunAt),
    check("content_channel_daily_reads_minute_check", sql`${table.minuteOfDay} BETWEEN 0 AND 1439`),
    check("content_channel_daily_reads_tracker_check", sql`${table.tracker} IN ('youtube', 'instagram', 'tiktok')`),
  ]
)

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
    /** The sums its Effort is worked out from (`drizzle/0295`); null for runs from before Effort. */
    effort: jsonb("effort").$type<EffortFacts>(),
  },
  (table) => [
    index("content_channel_tally_runs_tally_idx").on(table.tallyId, table.ranAt),
    check("content_channel_tally_runs_read_by_check", sql`${table.readBy} IN ('key', 'scrape')`),
  ]
)

/**
 * The videos pinned to the top of a tally's list (`drizzle/0317`). Apart from
 * the videos themselves, which every run deletes and writes again.
 */
export const contentChannelTallyPins = pgTable(
  "content_channel_tally_pins",
  {
    tallyId: varchar("tally_id", { length: 36 })
      .notNull()
      .references(() => contentChannelTallies.id, { onDelete: "cascade" }),
    videoId: varchar("video_id", { length: 20 }).notNull(),
    pinnedAt: timestamp("pinned_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.tallyId, table.videoId] })]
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
    /**
     * Its effort facts (`drizzle/0295`, `effort.ts`), each null until known: the lines of the subtitle file the
     * channel uploaded and how many languages it uploaded (0 with none), and the description's timestamps.
     */
    subtitleLines: integer("subtitle_lines"),
    subtitleLanguages: integer("subtitle_languages"),
    timestamps: integer("timestamps"),
    /** When it was read in full for its effort facts, or tried and YouTube would not show it. */
    effortReadAt: timestamp("effort_read_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.tallyId, table.videoId] }),
    index("content_channel_tally_videos_waiting_idx").on(table.tallyId, table.postedAt).where(sql`${table.detail} = 'waiting'`),
    index("content_channel_tally_videos_effort_owed_idx")
      .on(table.tallyId, table.postedAt)
      .where(sql`${table.kind} = 'long' AND ${table.effortReadAt} IS NULL AND (${table.subtitleLines} IS NULL OR ${table.timestamps} IS NULL)`),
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
    /** Of `views`, the posts IG Account Tracker read, on the same day (`drizzle/0271`). */
    trackerViews: integer("tracker_views").notNull().default(0),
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
  /** IG Account Tracker's share of each reading account's day (`drizzle/0271`; Tyler, 1 Dec 2026: "Tracker gets its own number"). */
  trackerPostsPerDay: integer("tracker_posts_per_day").notNull().default(100),
  /**
   * IG Account Tracker's reads with no account (`drizzle/0322`; Tyler, 24 Dec 2026): the proxy they go out through
   * ('auto' until one is picked, 'none', or a proxy's id), the most pages a day, today's count, and when Instagram may
   * be asked again after it refused.
   */
  signedOutProxy: varchar("signed_out_proxy", { length: 36 }).notNull().default("auto"),
  signedOutPostsPerDay: integer("signed_out_posts_per_day").notNull().default(500),
  signedOutViews: integer("signed_out_views").notNull().default(0),
  signedOutViewsOn: date("signed_out_views_on"),
  signedOutPausedUntil: timestamp("signed_out_paused_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

/** The sample research project is given once per person (`ig-research/sample.ts`). */
export const contentIgSampleMade = pgTable("content_ig_sample_made", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull().defaultNow(),
})

/**
 * IG Account Tracker's tallies (`drizzle/0271_content_ig_account_tracker.sql`,
 * `workspace/docs/ig-account-tracker.md`): one Instagram account tallied by
 * one person, kept once Save is pressed (`savedAt`). Tyler, 1 Dec 2026: "I
 * want to same channel tracker for youtube but for IG".
 */
export const contentIgTallies = pgTable(
  "content_ig_tallies",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    ownerId: varchar("owner_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    projectId: varchar("project_id", { length: 36 }).references(() => promoProjects.id, { onDelete: "set null" }),
    /** Instagram, or TikTok for TikTok Account Tracker (`drizzle/0277`). */
    network: varchar("network", { length: 20 }).$type<TrackerNetwork>().notNull().default("instagram"),
    /** Lower case, without the @. */
    handle: varchar("handle", { length: 30 }).notNull(),
    /** Instagram's own number for the account, once a read found it. */
    userPk: varchar("user_pk", { length: 40 }),
    name: varchar("name", { length: 200 }).notNull().default(""),
    avatarUrl: text("avatar_url"),
    bio: text("bio").notNull().default(""),
    link: text("link").notNull().default(""),
    category: varchar("category", { length: 200 }).notNull().default(""),
    followers: bigint("followers", { mode: "number" }),
    following: bigint("following", { mode: "number" }),
    mediaCount: integer("media_count"),
    isPrivate: boolean("is_private").notNull().default(false),
    isSample: boolean("is_sample").notNull().default(false),
    savedAt: timestamp("saved_at", { withTimezone: true }),
    /** The Daily check switch (Part 16). */
    dailyCheck: boolean("daily_check").notNull().default(false),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    weeklyRunAt: timestamp("weekly_run_at", { withTimezone: true }),
    /** Where reading the older posts got to (Part 3), and whether the oldest is read. */
    fillCursor: text("fill_cursor"),
    fillDone: boolean("fill_done").notNull().default(false),
    /** The same place for reads with no account, whose page keys mean nothing to a reading account (`drizzle/0322`). */
    signedOutCursor: text("signed_out_cursor"),
    /** Instagram shows this account's posts to nobody signed out, so a reading account reads it until then. */
    hiddenUntil: timestamp("hidden_until", { withTimezone: true }),
    /**
     * What the read under way is, and who has it: a reading account's job, or the worker's own mark on a read with no
     * account. A kind with no id waits for the worker.
     */
    readJobId: varchar("read_job_id", { length: 36 }),
    readKind: varchar("read_kind", { length: 10 }).$type<IgReadKind>(),
    readError: text("read_error"),
    readErrorAt: timestamp("read_error_at", { withTimezone: true }),
    /** The tick leaves the tally alone until then: an hour after a failed read, a week after "no such account" or "private". */
    readWaitUntil: timestamp("read_wait_until", { withTimezone: true }),
    /** Its new posts were asked for along with the rest of its project's (`drizzle/0325`, `new-posts.ts`); empty once a read that finds them is queued. */
    newPostsWantedAt: timestamp("new_posts_wanted_at", { withTimezone: true }),
    /** TikTok: the last read was a phone's, which sees no new video. */
    phoneRead: boolean("phone_read").notNull().default(false),
    formats: jsonb("formats").$type<IgFormats>(),
    formatsAt: timestamp("formats_at", { withTimezone: true }),
    /** Pinned to the top of the list, and the notes typed about it (`drizzle/0317`). No run writes either. */
    pinnedAt: timestamp("pinned_at", { withTimezone: true }),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("content_ig_tallies_owner_idx").on(table.ownerId),
    index("content_ig_tallies_new_posts_wanted_idx").on(table.newPostsWantedAt).where(sql`${table.newPostsWantedAt} IS NOT NULL`),
    check("content_ig_tallies_network_check", sql`${table.network} IN ('instagram', 'tiktok')`),
    check("content_ig_tallies_read_kind_check", sql`${table.readKind} IS NULL OR ${table.readKind} IN ('first', 'again', 'weekly', 'daily', 'fill')`),
  ]
)

export type ContentIgTallyRow = typeof contentIgTallies.$inferSelect

/** What each run of an IG tally counted, with followers and the profile's words; every run is kept. */
export const contentIgTallyRuns = pgTable(
  "content_ig_tally_runs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    tallyId: varchar("tally_id", { length: 36 })
      .notNull()
      .references(() => contentIgTallies.id, { onDelete: "cascade" }),
    ranAt: timestamp("ran_at", { withTimezone: true }).notNull(),
    kind: varchar("kind", { length: 10 }).$type<IgRunKind>().notNull(),
    followers: bigint("followers", { mode: "number" }),
    following: bigint("following", { mode: "number" }),
    mediaCount: integer("media_count"),
    totals: jsonb("totals").$type<IgKindTotals>().notNull(),
    profile: jsonb("profile").$type<IgProfile>().notNull(),
    postsRead: integer("posts_read").notNull().default(0),
  },
  (table) => [
    index("content_ig_tally_runs_tally_idx").on(table.tallyId, table.ranAt),
    check("content_ig_tally_runs_kind_check", sql`${table.kind} IN ('first', 'again', 'weekly', 'daily')`),
  ]
)

/** Every post the tracker has read of an account, with the numbers of its last read. */
export const contentIgTallyPosts = pgTable(
  "content_ig_tally_posts",
  {
    tallyId: varchar("tally_id", { length: 36 })
      .notNull()
      .references(() => contentIgTallies.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 20 }).notNull(),
    kind: varchar("kind", { length: 10 }).$type<PostKind>().notNull(),
    caption: text("caption").notNull().default(""),
    thumbnailUrl: text("thumbnail_url"),
    slides: jsonb("slides").$type<string[]>().notNull().default([]),
    plays: bigint("plays", { mode: "number" }),
    likes: bigint("likes", { mode: "number" }),
    comments: bigint("comments", { mode: "number" }),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull(),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    soundId: varchar("sound_id", { length: 64 }),
    soundName: text("sound_name"),
    soundArtist: text("sound_artist"),
    soundOriginal: boolean("sound_original").notNull().default(false),
    pinned: boolean("pinned").notNull().default(false),
    paid: boolean("paid").notNull().default(false),
    sponsors: jsonb("sponsors").$type<string[]>().notNull().default([]),
    coauthors: jsonb("coauthors").$type<string[]>().notNull().default([]),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
    /** Set once the bell named it as a new outlier (Part 26). */
    outlierRungAt: timestamp("outlier_rung_at", { withTimezone: true }),
    /** Pinned to the top of the tracker's list by the person tracking it (`drizzle/0317`). `pinned` is the profile's own pin. */
    keptOnTopAt: timestamp("kept_on_top_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.tallyId, table.code] }),
    index("content_ig_tally_posts_posted_idx").on(table.tallyId, table.postedAt),
    check("content_ig_tally_posts_kind_check", sql`${table.kind} IN ('reel', 'carousel', 'photo')`),
  ]
)

export type ContentIgTallyPostRow = typeof contentIgTallyPosts.$inferSelect

/** A post's numbers at each run that read it (Part 22). */
export const contentIgTallyPostPlays = pgTable(
  "content_ig_tally_post_plays",
  {
    runId: varchar("run_id", { length: 36 })
      .notNull()
      .references(() => contentIgTallyRuns.id, { onDelete: "cascade" }),
    tallyId: varchar("tally_id", { length: 36 })
      .notNull()
      .references(() => contentIgTallies.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 20 }).notNull(),
    plays: bigint("plays", { mode: "number" }),
    likes: bigint("likes", { mode: "number" }),
    comments: bigint("comments", { mode: "number" }),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.runId, table.code] }), index("content_ig_tally_post_plays_post_idx").on(table.tallyId, table.code)]
)

/** The sample TikTok tally is made once per person, apart from the IG one (`drizzle/0277`). */
export const contentTiktokTallySampleMade = pgTable("content_tiktok_tally_sample_made", {
  ownerId: varchar("owner_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
})

/** The sample IG tally is made once per person (`ig-tracker/sample.ts`). */
export const contentIgTallySampleMade = pgTable("content_ig_tally_sample_made", {
  ownerId: varchar("owner_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
})

/**
 * A post's views, one reading a day (`drizzle/0276_content_post_view_days.sql`,
 * `workspace/docs/post-views-over-time.md`). `postId` is the post's row in its
 * network's own table, so it carries no reference.
 */
export const contentPostViewDays = pgTable(
  "content_post_view_days",
  {
    network: varchar("network", { length: 20 }).$type<ViewDayNetwork>().notNull(),
    postId: varchar("post_id", { length: 36 }).notNull(),
    day: date("day").notNull(),
    views: integer("views").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.network, table.postId, table.day] })]
)

/**
 * Claude's key (`workspace/docs/claude-key.md`): one per admin, for reading
 * and saving that admin's drafts from outside the app. Only the hash is kept.
 */
export const contentClaudeKeys = pgTable("content_claude_keys", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  keyHash: varchar("key_hash", { length: 64 }).notNull().unique(),
  madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
})
