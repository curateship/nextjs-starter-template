import type { PictureCrop } from "@/lib/content-app/record-picture"
import type { CommentingNetwork } from "@/lib/social/sides"
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

import type { AccountStatus } from "@/lib/social/account-status"
import type { AccountImportance } from "@/lib/social/importance"
import type { Network } from "@/lib/social/networks"
import type { LinkedinSeen } from "@/lib/social/linkedin/options"
import type { XReach } from "@/lib/social/x/options"
import type {
  InboxKind,
  InboxLine,
  InboxStatus,
  PhoneAppMediaKind,
  PhoneAppPostStatus,
  ProfileEditStatus,
} from "@/lib/social/phone-apps"
import {
  type DraftRewrite,
  type DraftStatus,
  type FindStatus,
  type ProfileCheck,
  type FindThread,
  type IncomingReply,
  type LinkPage,
  type JobKind,
  type JobStatus,
  type OwnPostKind,
  type SearchStatus,
  type SubredditRule,
  type SubredditRulesStatus,
  type VisitRecord,
} from "@/lib/social/options"
import {
  type RedditSort,
  type RedditWindow,
} from "@/lib/social/reddit/options"
import { promoEmails } from "@/server/account-emails/schema"
import { promoPhoneNumbers } from "@/server/phone-numbers/schema"
import { promoProfiles } from "@/server/browser/schema"
import { promoPhones } from "@/server/phones/schema"
import { customShellUsers } from "@/server/schema"

/**
 * Promo's own social tables. This file belongs to the app, not the shell — the
 * shell's tables live in `@/server/schema`, which an app never edits, so the
 * app's tables get a schema module of their own. The matching SQL is
 * `drizzle/0190_promo_reddit.sql`, with the account's link to its browser
 * profile added by `drizzle/0192_promo_browser_profiles.sql`.
 *
 * The shape follows one decision. Reddit answers a plain request with a 403,
 * answers its own search page with a JavaScript puzzle instead of results, and
 * closes its public API in March 2027. So every read and every post goes
 * through an isolated browser. The browser's own tables, the proxies, the
 * profiles and the open browsers, are in `@/server/browser/schema`, because
 * they belong to no network. These describe the accounts, the posts found and
 * what was written back.
 *
 * Everything is scoped by user id rather than workspace: promo is one site.
 */

/**
 * How the AI should write: the voice and the rules. Any number of accounts on
 * any network may share one. The SQL is `drizzle/0194_promo_voices.sql`.
 *
 * The table still has `product`, the "what you make" box, from before the
 * project description replaced it (`drizzle/0206_promo_projects.sql`). It is
 * kept, as every stored column is, and nothing reads it any more, which is why
 * it is not listed here.
 */
export const promoVoices = pgTable(
  "promo_voices",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    voice: text("voice").notNull().default(""),
    commentRules: text("comment_rules").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("ix_promo_voices_user").on(table.userId)]
)

/**
 * One thing being promoted: its description, its Reddit accounts and its
 * keywords. The description is what the AI is told about what you make, in
 * place of the voice's old product box. Tyler, 12 Oct 2026: keywords belong to
 * the project, and an account belongs to one project only. The SQL is
 * `drizzle/0206_promo_projects.sql`.
 */
export const promoProjects = pgTable(
  "promo_projects",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    /**
     * The editor's document as JSON, or "" for none, written in place at the
     * top of the project's left column (`src/lib/social/project-description.ts`).
     * Plain text until `drizzle/0230_promo_project_column.sql`.
     */
    description: text("description").notNull().default(""),
    /**
     * Lock description in the project's ⋮ menu: the description reads only,
     * for everyone, until unlocked. Added by `drizzle/0138`.
     */
    descriptionLocked: boolean("description_locked").notNull().default(false),
    /** When it was pinned, which puts it first in the Projects table; null is not pinned. Added by `drizzle/0138`. */
    pinnedAt: timestamp("pinned_at", { withTimezone: true }),
    /**
     * The project's cover: "" for none, "sky" for the drawn sky, or a media
     * address. Added by `drizzle/0209_promo_project_image.sql`; Sky since
     * 12 Nov 2026, picked with the shell's Cover photo row.
     */
    imageUrl: varchar("image_url", { length: 2048 }).notNull().default(""),
    /** The pictures the cover has had, each a tile to pick again. Added by `drizzle/0158`. */
    coverImages: jsonb("cover_images").$type<string[]>().notNull().default([]),
    /**
     * The square part of `imageUrl` that shows as the project's picture, as
     * shares of the picture's width and height; null is the middle square.
     * Added by `drizzle/0275` (`src/lib/content-app/record-picture.ts`).
     */
    imageCrop: jsonb("image_crop").$type<PictureCrop>(),
    /**
     * The networks the project uses, in the order they were added, each a
     * row in its dashboard's left column (`src/lib/social/networks.ts`).
     * Added by `drizzle/0216_promo_project_networks.sql`, which gave every
     * project made before it Reddit.
     */
    networks: jsonb("networks").$type<Network[]>().notNull().default([]),
    /**
     * When the whole project was paused: none of its accounts posts, warms
     * up or takes a health reading until it is resumed. Null is running.
     * Added by `drizzle/0208_promo_new_features.sql`.
     */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    /**
     * The networks paused on their own while the rest of the project runs:
     * their accounts do not post or warm up until resumed. Added by
     * `drizzle/0222_promo_medium.sql`.
     */
    pausedNetworks: jsonb("paused_networks").$type<Network[]>().notNull().default([]),
    /**
     * The networks whose commenting is paused on this project, from the
     * Commenting (part 20 of
     * `workspace/tasks/Projects/commenting-dashboard.md`). Comments wait; the
     * project's own posts keep going out.
     */
    pausedCommenting: jsonb("paused_commenting").$type<Network[]>().notNull().default([]),
    /**
     * The networks it comments on, ticked under Commenting in New project or
     * switched in its ⋮'s Networks tab; only these show it in the Commenting
     * block's lists (`drizzle/0259_content_project_commenting.sql`).
     */
    commentingNetworks: jsonb("commenting_networks").$type<CommentingNetwork[]>().notNull().default([]),
    /**
     * The networks left out of Promote's tabs on the project's page, from
     * the project's ⋮, Networks (Tyler, 14 Nov 2026, of the Networks block
     * those tabs replaced: "i should be able to hide and drag and drop
     * networks here"). They stay on the project and keep running.
     * Added by `drizzle/0237_promo_hidden_networks.sql`.
     */
    hiddenNetworks: jsonb("hidden_networks").$type<Network[]>().notNull().default([]),
    /**
     * The most the project may spend on AI in a calendar month, in whole
     * cents, from AI spend cap in its ⋮; null is no cap (`spend-cap.ts`).
     * Added by `drizzle/0238_promo_project_ai_cap.sql`.
     */
    aiCapCents: integer("ai_cap_cents"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("ix_promo_projects_user").on(table.userId)]
)

/**
 * The account posts go out from.
 *
 * The account owns neither its browser nor its words. It points at a browser
 * profile, which holds the proxy, the identity and the cookies, or at a phone
 * on the rack, and at a voice, which holds what the AI is told. The table still has `proxy_id`,
 * `fingerprint`, `voice`, `product` and `comment_rules` from before those
 * moves. They are kept, as every stored column is, and nothing reads them any
 * more, which is why they are not listed here.
 */
export const promoAccounts = pgTable(
  "promo_accounts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /**
     * 'reddit', 'instagram', 'tiktok' or 'medium' (`src/lib/social/networks.ts`).
     * Instagram and TikTok accounts run on a phone only.
     */
    platform: varchar("platform", { length: 30 }).notNull().default("reddit"),
    /**
     * The handle without the u/ prefix. Written by the browser program after
     * every job it runs on this network, so a dashboard reads it here instead
     * of asking a browser. Empty means signed out, or never read.
     */
    handle: varchar("handle", { length: 120 }).notNull().default(""),
    /**
     * The browser profile this account signs in inside. Null when the profile
     * was deleted, which leaves the account and refuses its jobs with a reason
     * a person can act on.
     */
    profileId: varchar("profile_id", { length: 36 }).references(
      () => promoProfiles.id,
      { onDelete: "set null" }
    ),
    /**
     * The phone this account runs on, in place of a browser profile. Never
     * both: the database refuses an account with the two set. Added by
     * `drizzle/0212_promo_phones.sql`.
     */
    phoneId: varchar("phone_id", { length: 36 }).references(() => promoPhones.id, {
      onDelete: "set null",
    }),
    /**
     * The authenticator secret, encrypted with the server's key, or empty for
     * none. Never sent to a page: only the current code is. Added by
     * `drizzle/0213_promo_phone_jobs.sql`.
     */
    totpSecretEncrypted: text("totp_secret_encrypted").notNull().default(""),
    /**
     * The account's own password, encrypted with the server's key, or empty
     * for none. Sent to a page only when the eye beside it is clicked. A
     * YouTube channel keeps none: it signs in with its Google email's. Added
     * by `drizzle/0320_content_account_passwords.sql`, as are the two below.
     */
    passwordEncrypted: text("password_encrypted").notNull().default(""),
    /**
     * When the first password saved for it stopped being the one on record: a
     * different one was saved over it, or it was removed. Null while that
     * first one is still there, which on a bought account is the seller's.
     */
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    /**
     * A keyed fingerprint of the password, or empty for none. Two accounts
     * have the same password when theirs match (`account-passwords.ts`).
     */
    passwordFingerprint: varchar("password_fingerprint", { length: 64 }).notNull().default(""),
    /**
     * 'important' or 'throwaway'. Every account starts as throwaway until a
     * person marks it, and important is one way: an important account only
     * ever runs on a phone, and is never marked throwaway again (Tyler, 14
     * Oct 2026). Promo keeps the two groups apart (`apart.ts`). Added by
     * `drizzle/0215_promo_phone_identity.sql`, as is the column below.
     */
    importance: varchar("importance", { length: 12 }).$type<AccountImportance>().notNull().default("throwaway"),
    /**
     * The phone a throwaway is being moved to from its browser profile. The
     * move finishes when that phone reads the account signed in.
     */
    movingToPhoneId: varchar("moving_to_phone_id", { length: 36 }).references(() => promoPhones.id, {
      onDelete: "set null",
    }),
    /** True when the site was last seen asking the browser something only a person can answer. */
    blocked: boolean("blocked").notNull().default(false),
    /** What it was asking, in the browser's words. Empty when not blocked. */
    blockedReason: text("blocked_reason").notNull().default(""),
    /**
     * When a phone found the app showing a suspended, locked or "confirm
     * it's you" screen. The account's jobs are refused until a person lets
     * it run again; `blockedReason` holds the screen's own words. Added by
     * `drizzle/0214_promo_phone_health.sql`.
     */
    banScreenAt: timestamp("ban_screen_at", { withTimezone: true }),
    /** When the browser program last read the handle and the block. Null means never. */
    stateReadAt: timestamp("state_read_at", { withTimezone: true }),
    /** What the AI writes with. Null when its voice was deleted, or none was picked. */
    voiceId: varchar("voice_id", { length: 36 }).references(() => promoVoices.id, {
      onDelete: "set null",
    }),
    /**
     * Last karma reading, or null when nothing has read it. Never 0 as a
     * stand-in: no karma and unknown karma are different answers.
     */
    karma: integer("karma"),
    /**
     * When Reddit says the account was made, and when that and the karma were
     * last read. Both null until a reading. Added by
     * `drizzle/0197_promo_account_health.sql`.
     */
    redditCreatedAt: timestamp("reddit_created_at", { withTimezone: true }),
    karmaReadAt: timestamp("karma_read_at", { withTimezone: true }),
    /** The profile read signed in and signed out. Null until one is taken. */
    profileCheck: jsonb("profile_check").$type<ProfileCheck | null>(),
    lastPostedAt: timestamp("last_posted_at", { withTimezone: true }),
    /**
     * Instagram's and TikTok's daily health reading, all null until one is
     * taken: followers, following and posts as the profile shows them, and
     * whether the app's own Account status page says its posts may be shown
     * to people who do not follow it. `shadowbanned` is null when that page
     * could not be read, which is not the same as "not shadowbanned". Added
     * by `drizzle/0218_promo_instagram_tiktok.sql`, as are the two below.
     */
    followers: integer("followers"),
    following: integer("following"),
    postCount: integer("post_count"),
    shadowbanned: boolean("shadowbanned"),
    /** The Account status page's own words, kept to show beside the line. */
    shadowbanWords: text("shadowban_words").notNull().default(""),
    appHealthReadAt: timestamp("app_health_read_at", { withTimezone: true }),
    /**
     * When the phone first read the account signed in, after it was last
     * read signed out. A profile is not changed in the day after
     * (`PROFILE_EDIT_WAIT_HOURS`). Null until a phone reads it signed in.
     */
    signedInAt: timestamp("signed_in_at", { withTimezone: true }),
    /**
     * The subreddits the daily warm-up joined, lower case, so it never asks to
     * join one twice. Added by `drizzle/0204_promo_behaviour.sql`.
     */
    joinedSubreddits: jsonb("joined_subreddits").$type<string[]>().notNull().default([]),
    /**
     * The project it comments for, or null for none. Deleting a project is
     * refused while it holds accounts in use. Added by
     * `drizzle/0206_promo_projects.sql`, as are the two below.
     */
    projectId: varchar("project_id", { length: 36 }).references(() => promoProjects.id, {
      onDelete: "set null",
    }),
    /**
     * A status a person chose on the Reddit accounts dashboard, outranking the
     * one the app works out. Null lets the app decide. It is only shown: Post
     * and the warm-up go by the account's age, never by this.
     */
    statusOverride: varchar("status_override", { length: 20 }).$type<AccountStatus>(),
    /** When it was retired: out of every list and picker, never posts, never warms up. */
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    /**
     * When it was paused: it stays in every list, and does not post, warm up
     * or take a health reading until it is resumed. Unlike retiring, a pause
     * is meant to end. Added by `drizzle/0208_promo_new_features.sql`.
     */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    /**
     * When Promo last asked the phone to open this account's inbox of its
     * own accord. An iPhone hands no notifications to the rack, so in waking
     * hours each inbox is opened once an hour (Tyler, 18 Oct 2026). Null on
     * an Android account. Added by `drizzle/0220_promo_iphone_promo_side.sql`.
     */
    inboxAskedAt: timestamp("inbox_asked_at", { withTimezone: true }),
    /**
     * When Medium says the account joined, read off its own profile after
     * every Medium job. The 7-day warm-up and the young days count from here.
     * Null until read. Added by `drizzle/0222_promo_medium.sql`.
     */
    mediumJoinedAt: timestamp("medium_joined_at", { withTimezone: true }),
    /**
     * X's own columns, added by `drizzle/0223_promo_x.sql`: when X says the
     * account joined (its 7-day warm-up counts from here), whether it is a
     * paid account, the daily search-ban look and when it was taken ('' until
     * read, then 'seen', 'hidden' or 'folded'), whether it follows the people
     * it replies to, and every how-many-th reply starts as Help only (0 never).
     */
    xJoinedAt: timestamp("x_joined_at", { withTimezone: true }),
    xPaid: boolean("x_paid").notNull().default(false),
    xReach: varchar("x_reach", { length: 10 }).$type<XReach | "">().notNull().default(""),
    xReachAt: timestamp("x_reach_at", { withTimezone: true }),
    xFollowBack: boolean("x_follow_back").notNull().default(false),
    xHelpEvery: integer("x_help_every").notNull().default(0),
    /**
     * LinkedIn's own columns, added by `drizzle/0224_promo_linkedin.sql`:
     * whether the account pays for Premium (part 8), the weekly look at
     * whether its comments still show to someone else and when it was taken
     * ('' until read, then 'seen' or 'hidden', part 46), and when LinkedIn
     * last asked it for the code it emails at sign-in (part 4), null when it
     * is not asking.
     */
    linkedinPremium: boolean("linkedin_premium").notNull().default(false),
    linkedinSeen: varchar("linkedin_seen", { length: 10 }).$type<LinkedinSeen | "">().notNull().default(""),
    linkedinSeenAt: timestamp("linkedin_seen_at", { withTimezone: true }),
    linkedinCodeAskedAt: timestamp("linkedin_code_asked_at", { withTimezone: true }),
    /**
     * The Bans task's columns, added by `drizzle/0225_promo_bans.sql`: why it
     * was retired ('' for one retired before reasons were kept, then banned,
     * sold, given_up or other, with a note for other, part 15), where it came
     * from ('' not said, 'made' or 'bought', the seller and the price in
     * cents, part 16), half pace until this moment after "Let it run again"
     * (part 23).
     */
    retiredReason: varchar("retired_reason", { length: 10 }).notNull().default(""),
    retiredNote: varchar("retired_note", { length: 200 }).notNull().default(""),
    source: varchar("source", { length: 10 }).notNull().default(""),
    seller: varchar("seller", { length: 120 }).notNull().default(""),
    priceCents: integer("price_cents"),
    slowUntil: timestamp("slow_until", { withTimezone: true }),
    /**
     * The Emails task's columns, added by `drizzle/0266_promo_account_emails.sql`:
     * the email the account is signed up with (part 1), and when the browser
     * last read which email that is (part 2). Null until one is typed or read.
     */
    emailId: varchar("email_id", { length: 36 }).references(() => promoEmails.id, { onDelete: "set null" }),
    emailReadAt: timestamp("email_read_at", { withTimezone: true }),
    /**
     * The phone number it signed up with, bought from a number service
     * (Numbers task, part 1; `drizzle/0311_promo_phone_numbers.sql`). Null
     * for an account with none, and for one on a SIM phone.
     */
    phoneNumberId: varchar("phone_number_id", { length: 36 }).references(() => promoPhoneNumbers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ix_promo_accounts_user").on(table.userId),
    index("ix_promo_accounts_project").on(table.projectId),
    index("ix_promo_accounts_email").on(table.emailId),
    index("ix_promo_accounts_phone_number").on(table.phoneNumberId),
    /** Finding the accounts that share a password, by its fingerprint. */
    index("ix_promo_accounts_password_fingerprint")
      .on(table.userId, table.passwordFingerprint)
      .where(sql`${table.passwordFingerprint} <> ''`),
    /**
     * One account per network inside a profile. Two Reddit accounts in one
     * browser would be signed in over each other; a Reddit account and an
     * Instagram account sharing one is fine.
     */
    uniqueIndex("ux_promo_accounts_profile_platform")
      .on(table.profileId, table.platform)
      .where(sql`${table.profileId} IS NOT NULL`),
    /** The same rule on a phone: one account per network per phone. */
    uniqueIndex("ux_promo_accounts_phone_platform")
      .on(table.phoneId, table.platform)
      .where(sql`${table.phoneId} IS NOT NULL`),
  ]
)

/**
 * A saved search. Running it again adds whatever is new and leaves every
 * decision already made about the old posts alone.
 */
export const promoKeywords = pgTable(
  "promo_keywords",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /**
     * The project it searches for. Every account in the project sees its
     * posts. A project holding keywords cannot be deleted.
     */
    projectId: varchar("project_id", { length: 36 })
      .notNull()
      .references(() => promoProjects.id, { onDelete: "restrict" }),
    /** The words. Empty for a watch, which names one subreddit instead. */
    term: varchar("term", { length: 200 }).notNull(),
    /** Subreddits to search inside, or an empty list for all of Reddit. */
    subreddits: jsonb("subreddits").$type<string[]>().notNull().default([]),
    /**
     * 'relevance' by default, which was measured rather than guessed. Against
     * "project management tool" over one week on 5 Oct 2026, relevance put 25
     * of 25 posts on topic with a typical 8 comments; 'new' put 0 of 25 on
     * topic; 'comments' and 'top' were on topic but typically 538 and 301
     * replies deep, where nobody reads a new comment. `rank.ts` reorders what
     * relevance returns.
     */
    sort: varchar("sort", { length: 20 })
      .$type<RedditSort>()
      .notNull()
      .default("relevance"),
    timeWindow: varchar("time_window", { length: 10 })
      .$type<RedditWindow>()
      .notNull()
      .default("week"),
    enabled: boolean("enabled").notNull().default(true),
    /**
     * "you" when the words are the product's own name, which rings the bell
     * when a search finds new posts under it (`named-you.ts`); "" for
     * ordinary words. Added by `drizzle/0239_promo_reddit_keyword_mark.sql`.
     */
    mark: varchar("mark", { length: 10 }).$type<"" | "you">().notNull().default(""),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ix_promo_keywords_project").on(table.projectId),
    /**
     * One saved search per set of words in a project, compared without case.
     * Two projects may search the same words. Per project since
     * `drizzle/0206_promo_projects.sql`.
     */
    uniqueIndex("ux_promo_keywords_project_term")
      .on(table.projectId, sql`lower(${table.term})`)
      .where(sql`${table.term} <> ''`),
    /**
     * A watch: no words and exactly one subreddit, listing its new posts. One
     * per subreddit in a project.
     */
    uniqueIndex("ux_promo_keywords_project_watch")
      .on(table.projectId, sql`lower(${table.subreddits}->>0)`)
      .where(sql`${table.term} = ''`),
  ]
)

/**
 * Subreddits never shown again, across every keyword. A blocked subreddit's
 * stored posts stay in `promo_finds` and are left out when the list is read,
 * so unblocking brings them back. The SQL is
 * `drizzle/0198_promo_blocked_subreddits.sql`.
 */
export const promoBlockedSubreddits = pgTable(
  "promo_blocked_subreddits",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** Without the r/ prefix. Compared without case, as Reddit does. */
    subreddit: varchar("subreddit", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_promo_blocked_subreddits_user_name").on(
      table.userId,
      sql`lower(${table.subreddit})`
    ),
  ]
)

/**
 * The rules a subreddit has posted, read once and kept, so they are shown
 * before a comment is written and handed to the AI. Rules barely change, so a
 * reading stands for weeks. The SQL is `drizzle/0201_promo_subreddit_rules.sql`.
 */
export const promoSubredditRules = pgTable(
  "promo_subreddit_rules",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** Without the r/ prefix. Compared without case, as Reddit does. */
    subreddit: varchar("subreddit", { length: 120 }).notNull(),
    status: varchar("status", { length: 20 }).$type<SubredditRulesStatus>().notNull(),
    rules: jsonb("rules").$type<SubredditRule[]>().notNull().default([]),
    /** Why Reddit would not answer. Empty unless the status is 'failed'. */
    lastError: text("last_error").notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ux_promo_subreddit_rules_user_name").on(
      table.userId,
      sql`lower(${table.subreddit})`
    ),
  ]
)

/**
 * The Reddit settings that belong to the person rather than to one account.
 * No row means the defaults. The SQL is `drizzle/0202_promo_tidy_old_posts.sql`.
 */
export const promoRedditSettings = pgTable("promo_reddit_settings", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  /**
   * Days a post can go unseen by any search before the tidy-up deletes it if
   * skipped, or clears its stored replies if still open. 0 switches it off.
   */
  tidyAfterDays: integer("tidy_after_days").notNull().default(30),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

/**
 * How every account behaves, whatever network it is on: the signed-out reader
 * browser that searches for it, its waking hours, its warm-up, and the pace
 * for young accounts. No row means the defaults and no reader. The SQL is
 * `drizzle/0204_promo_behaviour.sql`; the bounds are `BEHAVIOUR_RANGES`.
 */
export const promoBehaviourSettings = pgTable("promo_behaviour_settings", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  /** The profile signed in to nobody that runs every search. Null means none picked. */
  readerProfileId: varchar("reader_profile_id", { length: 36 }).references(
    () => promoProfiles.id,
    { onDelete: "set null" }
  ),
  /** Minutes past midnight, in the account's own time zone. */
  wakeFromMinute: integer("wake_from_minute").notNull().default(480),
  wakeUntilMinute: integer("wake_until_minute").notNull().default(1380),
  /** Days from the day Reddit made the account before it may comment. 0 is off. */
  warmUpDays: integer("warm_up_days").notNull().default(3),
  /** Younger than this many days, the per-hour and per-day limits refuse Post. */
  youngDays: integer("young_days").notNull().default(90),
  youngPerHour: integer("young_per_hour").notNull().default(2),
  youngPerDay: integer("young_per_day").notNull().default(6),
  /** Past this many comments in an hour, any account's composer warns. It never refuses. */
  warnPerHour: integer("warn_per_hour").notNull().default(4),
  /**
   * Every keyword searches again by itself this many hours after its last
   * search, inside the reader's waking hours. 0 is never. Added by
   * `drizzle/0208_promo_new_features.sql`.
   */
  searchEveryHours: integer("search_every_hours").notNull().default(4),
  /** Days a new Instagram or TikTok account warms up before it posts. Added by `drizzle/0225_promo_bans.sql`. */
  appWarmUpDays: integer("app_warm_up_days").notNull().default(7),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

/**
 * One run of one keyword. Kept so that "nothing found" and "the search
 * failed" stay different answers on screen.
 */
export const promoSearches = pgTable(
  "promo_searches",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    keywordId: varchar("keyword_id", { length: 36 })
      .notNull()
      .references(() => promoKeywords.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 20 })
      .$type<SearchStatus>()
      .notNull()
      .default("running"),
    seenCount: integer("seen_count").notNull().default(0),
    newCount: integer("new_count").notNull().default(0),
    lastError: text("last_error").notNull().default(""),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("ix_promo_searches_keyword").on(
      table.keywordId,
      table.startedAt.desc()
    ),
  ]
)

/**
 * A Reddit post worth looking at, and what was decided about it.
 *
 * Most are found by a keyword. Two kinds belong to no keyword, and each has
 * exactly one of the two columns after it set: a post in an account's own
 * everyday subreddits, to answer with help and no product, and a subreddit's
 * self-promotion thread found for a project. Added by
 * `drizzle/0208_promo_new_features.sql`.
 */
export const promoFinds = pgTable(
  "promo_finds",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** Null for a help-only post or a self-promotion thread. */
    keywordId: varchar("keyword_id", { length: 36 }).references(() => promoKeywords.id, {
      onDelete: "cascade",
    }),
    /** The account whose everyday subreddits this post came from. Only that account answers it. */
    helpAccountId: varchar("help_account_id", { length: 36 }).references(
      (): AnyPgColumn => promoAccounts.id,
      { onDelete: "cascade" }
    ),
    /** The project this self-promotion thread was found for. */
    threadProjectId: varchar("thread_project_id", { length: 36 }).references(
      () => promoProjects.id,
      { onDelete: "cascade" }
    ),
    /** The run that first saw it. A later run updates the figures, not this. */
    firstSearchId: varchar("first_search_id", { length: 36 }).references(
      () => promoSearches.id,
      { onDelete: "set null" }
    ),
    /** Reddit's own id for the post, like "t3_1abc234". */
    redditId: varchar("reddit_id", { length: 40 }).notNull(),
    /** The path after reddit.com, so the full address is built in one place. */
    permalink: varchar("permalink", { length: 600 }).notNull(),
    /** Without the r/ prefix. */
    subreddit: varchar("subreddit", { length: 120 }).notNull().default(""),
    title: varchar("title", { length: 600 }).notNull().default(""),
    /** The post's own words. Empty for a link or image post. */
    body: text("body").notNull().default(""),
    author: varchar("author", { length: 120 }).notNull().default(""),
    score: integer("score").notNull().default(0),
    commentCount: integer("comment_count").notNull().default(0),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    /**
     * Where Reddit put it in its own relevance order, 0 being first. The only
     * measure of relevance there is, and the ranking leans on it because
     * upvotes turned out to measure subreddit size instead. Added by
     * `drizzle/0191_promo_reddit_relevance.sql`.
     */
    redditPosition: integer("reddit_position").notNull().default(0),
    /** How worth commenting it looked when last read. See `rank.ts`. */
    rank: numeric("rank", { precision: 10, scale: 4, mode: "number" })
      .notNull()
      .default(0),
    status: varchar("status", { length: 20 })
      .$type<FindStatus>()
      .notNull()
      .default("new"),
    /**
     * Null until the thread has been opened, which is how the screen tells
     * "not read yet" from "read, and it had no replies".
     */
    thread: jsonb("thread").$type<FindThread | null>(),
    threadReadAt: timestamp("thread_read_at", { withTimezone: true }),
    /**
     * Where a link post points, outside Reddit. Empty for a post with words of
     * its own, a picture, a video or a link back into Reddit. The SQL for this
     * and the three below is `drizzle/0205_promo_link_pages.sql`.
     */
    linkUrl: varchar("link_url", { length: 2000 }).notNull().default(""),
    /**
     * The linked page's title and opening paragraph, read so a post with no
     * words still has something to answer. Never the post's own words.
     */
    linkPage: jsonb("link_page").$type<LinkPage | null>(),
    /** Null until the page has been tried, so "not read yet" stays its own answer. */
    linkReadAt: timestamp("link_read_at", { withTimezone: true }),
    /** Why the page could not be read, including an address inside the network. */
    linkError: text("link_error").notNull().default(""),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    /** One post appears once per keyword, so a re-run updates rather than duplicates. */
    uniqueIndex("ux_promo_finds_keyword_post").on(
      table.keywordId,
      table.redditId
    ),
    index("ix_promo_finds_keyword_rank").on(table.keywordId, table.rank.desc()),
    uniqueIndex("ux_promo_finds_help_post")
      .on(table.helpAccountId, table.redditId)
      .where(sql`${table.helpAccountId} IS NOT NULL`),
    uniqueIndex("ux_promo_finds_thread_post")
      .on(table.threadProjectId, table.redditId)
      .where(sql`${table.threadProjectId} IS NOT NULL`),
    index("ix_promo_finds_user_status").on(table.userId, table.status),
    /** What the tidy-up walks, oldest first. */
    index("ix_promo_finds_status_seen").on(table.status, table.lastSeenAt),
  ]
)

/**
 * What the AI wrote. Kept after posting, so what was asked for and what went
 * out can be compared later.
 */
export const promoDrafts = pgTable(
  "promo_drafts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    findId: varchar("find_id", { length: 36 })
      .notNull()
      .references(() => promoFinds.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    /** Straight off the shell's fixed lists in `@/lib/ai/ai-models`. */
    provider: varchar("provider", { length: 30 }).notNull().default(""),
    model: varchar("model", { length: 120 }).notNull().default(""),
    status: varchar("status", { length: 20 })
      .$type<DraftStatus>()
      .notNull()
      .default("draft"),
    /**
     * The Reddit id of the reply this draft answers, or "" for a draft of a
     * comment on the post itself, so neither shows in the other's list.
     * Added by `drizzle/0207_promo_reply_to_a_reply.sql`.
     */
    replyToId: varchar("reply_to_id", { length: 20 }).notNull().default(""),
    /**
     * How the words in the box were rewritten to make this draft, or "" for
     * one from Write with AI. A rewrite is never offered as a draft tile.
     * Added by `drizzle/0208_promo_new_features.sql`.
     */
    rewrite: varchar("rewrite", { length: 20 }).$type<DraftRewrite | "">().notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ix_promo_drafts_find").on(table.findId, table.createdAt.desc()),
  ]
)

/**
 * A comment that went out, or tried to. One row per attempt, so a failure
 * leaves a record instead of disappearing.
 */
export const promoComments = pgTable(
  "promo_comments",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    findId: varchar("find_id", { length: 36 })
      .notNull()
      .references(() => promoFinds.id, { onDelete: "cascade" }),
    /** Null when the text was written by hand rather than from a draft. */
    draftId: varchar("draft_id", { length: 36 }).references(
      () => promoDrafts.id,
      { onDelete: "set null" }
    ),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => promoAccounts.id, { onDelete: "cascade" }),
    /** Exactly what was sent, which may differ from the draft after an edit. */
    text: text("text").notNull(),
    status: varchar("status", { length: 20 })
      .$type<"posted" | "failed">()
      .notNull()
      .default("posted"),
    /** Where it landed on Reddit. Empty on a failure. */
    commentUrl: varchar("comment_url", { length: 600 }).notNull().default(""),
    lastError: text("last_error").notNull().default(""),
    /**
     * True when a person marked it as not a good example of how they write,
     * so drafts stop copying its voice. The record itself stays. Added by
     * `drizzle/0199_promo_comment_examples.sql`.
     */
    notExample: boolean("not_example").notNull().default(false),
    /**
     * The last reading of the comment on Reddit, all null until one is taken.
     * Null is "not read yet", never 0 or "gone": a comment nobody has checked
     * must not read as one with no replies. Upvotes stay null after a reading
     * while Reddit hides the score. `checkedAs` is whose view decided whether
     * it is still there: "stranger", which shows a moderator's removal, or
     * "you" when Reddit refused the stranger. Added by
     * `drizzle/0203_promo_comment_checks.sql`.
     */
    upvotes: integer("upvotes"),
    replyCount: integer("reply_count"),
    stillVisible: boolean("still_visible"),
    checkedAs: varchar("checked_as", { length: 10 }).$type<"stranger" | "you">(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    /**
     * The visit around the comment as the browser reported it: feed time
     * before and after, posts opened, and how it reached the post. Null on a
     * failure and on comments from before visits. Added by
     * `drizzle/0204_promo_behaviour.sql`.
     */
    visit: jsonb("visit").$type<VisitRecord | null>(),
    /**
     * The replies directly under this comment, as the last check read them.
     * Null until a check has read them, which is not the same as none.
     * Added by `drizzle/0207_promo_reply_to_a_reply.sql`.
     */
    incomingReplies: jsonb("incoming_replies").$type<IncomingReply[] | null>(),
    /**
     * Set on a reply the app sent: the app's own comment it sits under, and
     * the reply it answers as that reply read when the answer was written.
     * Both null on a comment on the post itself.
     */
    parentId: varchar("parent_id", { length: 36 }).references(
      (): AnyPgColumn => promoComments.id,
      { onDelete: "cascade" }
    ),
    replyTo: jsonb("reply_to").$type<IncomingReply | null>(),
    /**
     * When the app deleted the comment from Reddit on a person's press. When
     * the app edited it, and the words it first went out with, null until
     * the first edit. All added by `drizzle/0208_promo_new_features.sql`.
     */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    originalText: text("original_text"),
    /**
     * "Sam via Project" when a guest sent from Project pressed Post; null
     * when the owner did (`drizzle/0221_promo_project_guests.sql`).
     */
    sentBy: text("sent_by"),
    postedAt: timestamp("posted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ix_promo_comments_find").on(table.findId, table.postedAt.desc()),
    index("ix_promo_comments_account").on(
      table.accountId,
      table.postedAt.desc()
    ),
    index("ix_promo_comments_parent").on(table.parentId),
  ]
)

/**
 * The work queue. A search through a real browser takes tens of seconds, far
 * too long to ride the shell's fifteen-second ticker, so the browser runs in a
 * process of its own and claims jobs from here.
 *
 * The claiming shape copies the shell's own, proved in
 * `@/server/automations/engine`: a claim token, a `claimedAt` that expires so
 * a worker that vanished hands its job back, and an attempt counter so an
 * abandoned job stops rather than being reclaimed forever in silence.
 */
export const promoJobs = pgTable(
  "promo_jobs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 30 }).$type<JobKind>().notNull(),
    /**
     * The profile the job works in, or `phone:` and the phone's id. Jobs in
     * one lane run one at a time, in order; jobs in different lanes run side
     * by side. Null on jobs from before lanes, each of which is its own.
     * Widened to 64 by `drizzle/0213_promo_phone_jobs.sql` for the phones.
     */
    lane: varchar("lane", { length: 64 }),
    /** A keyword id, a find id, or a find id plus the text to post. */
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    status: varchar("status", { length: 20 })
      .$type<JobStatus>()
      .notNull()
      .default("queued"),
    claimToken: varchar("claim_token", { length: 36 }),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error").notNull().default(""),
    /**
     * Not started before this time. A comment pressed outside the account's
     * waking hours waits for its morning; the daily warm-up waits for a time
     * picked inside them. Null starts at once. Added by
     * `drizzle/0204_promo_behaviour.sql`.
     */
    runAfter: timestamp("run_after", { withTimezone: true }),
    /**
     * A failed comment or post a person has dealt with, so it leaves the
     * Comments screen's Failed tab. Added by
     * `drizzle/0208_promo_new_features.sql`.
     */
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    /** Oldest queued first, which is also the order the buttons were pressed. */
    index("ix_promo_jobs_claimable").on(table.status, table.createdAt),
  ]
)

/**
 * Each running copy of the browser program, by the claim token it takes jobs
 * under. It writes `seenAt` every 15 seconds, so a stale one means the
 * program stopped and the jobs are only piling up. Machine-wide, not a
 * person's. The SQL is `drizzle/0210_promo_browser_program.sql`.
 */
export const promoBrowserProgram = pgTable("promo_browser_program", {
  id: varchar("id", { length: 36 }).primaryKey(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  /** How many jobs it may run side by side right now: the open-browser limit. */
  lanes: integer("lanes").notNull().default(0),
  /**
   * When this copy started building the browser image, or null when it is not
   * building. Only the live server builds one, after a deploy that changed it
   * (`src/server/browser/image.ts`). Added by
   * `drizzle/0318_content_browser_image_build.sql`.
   */
  imageBuildingSince: timestamp("image_building_since", { withTimezone: true }),
})

/**
 * A post of your own, sent to a subreddit from one account because a person
 * pressed Post. One row per attempt, like a comment, so a failure leaves a
 * record. The SQL is `drizzle/0208_promo_new_features.sql`.
 */
export const promoPosts = pgTable(
  "promo_posts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => promoAccounts.id, { onDelete: "cascade" }),
    /** The project it was written for, when the account was in one. */
    projectId: varchar("project_id", { length: 36 }).references(() => promoProjects.id, {
      onDelete: "set null",
    }),
    /** Without the r/ prefix. */
    subreddit: varchar("subreddit", { length: 120 }).notNull(),
    title: varchar("title", { length: 300 }).notNull(),
    body: text("body").notNull().default(""),
    status: varchar("status", { length: 20 }).$type<"posted" | "failed">().notNull().default("posted"),
    /** Where it landed on Reddit. Empty on a failure. */
    postUrl: varchar("post_url", { length: 600 }).notNull().default(""),
    lastError: text("last_error").notNull().default(""),
    visit: jsonb("visit").$type<VisitRecord | null>(),
    /** "Sam via Project" when a guest sent from Project posted it; null for the owner. */
    sentBy: text("sent_by"),
    /**
     * `viral:<idea id>` when New post opened with a post the Viral app wrote,
     * so Promo tells Viral once it lands; "" otherwise. Added by
     * `drizzle/0232_promo_reddit_post_source.sql`.
     */
    source: varchar("source", { length: 80 }).notNull().default(""),
    /**
     * "text", "picture" or "link" (`OWN_POST_KINDS`). A picture post's picture
     * is one of the person's own media library uploads, and a link post's
     * link an https address; both "" for a text post. Added by
     * `drizzle/0241_promo_post_kinds.sql`.
     */
    kind: varchar("kind", { length: 10 }).$type<OwnPostKind>().notNull().default("text"),
    imageUrl: varchar("image_url", { length: 2048 }).notNull().default(""),
    linkUrl: varchar("link_url", { length: 2048 }).notNull().default(""),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull().defaultNow(),
    /**
     * The post as a stranger last saw it on a press of Check: its upvotes, how
     * many comments, and up to 20 comments directly under it. Null until a
     * check has read them, which is not the same as none
     * (`reddit/post-numbers.ts`). Added by `drizzle/0240_promo_post_numbers.sql`.
     */
    upvotes: integer("upvotes"),
    commentCount: integer("comment_count"),
    comments: jsonb("comments").$type<OwnPostComment[] | null>(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    /** Why the last check could not read the numbers. Empty after one that did. */
    checkError: text("check_error").notNull().default(""),
  },
  (table) => [index("ix_promo_posts_user").on(table.userId, table.postedAt.desc())]
)

/** A comment directly under one of your own posts, as a check read it. */
export type OwnPostComment = {
  author: string
  text: string
  score: number
  /** Its own address on Reddit, which an answer is sent to. */
  url: string
}

/**
 * An answer the app sent to a comment under one of your own posts, from the
 * account that posted it (part 6 of
 * `workspace/tasks/New features/new-features-18-nov.md`). A row of its own so
 * it counts toward the account's pace. Added by `drizzle/0166`.
 */
export const promoPostAnswers = pgTable(
  "promo_post_answers",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    postId: varchar("post_id", { length: 36 })
      .notNull()
      .references(() => promoPosts.id, { onDelete: "cascade" }),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => promoAccounts.id, { onDelete: "cascade" }),
    /** The comment it answers. */
    commentUrl: varchar("comment_url", { length: 600 }).notNull(),
    text: text("text").notNull(),
    /** Where the answer landed. */
    answerUrl: varchar("answer_url", { length: 600 }).notNull().default(""),
    /** "Sam via Project" when a guest sent from Project answered; null for the owner. */
    sentBy: text("sent_by"),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ix_promo_post_answers_post").on(table.postId),
    uniqueIndex("ux_promo_post_answers_comment").on(table.postId, table.commentUrl),
  ]
)

/**
 * Where each of Promo's bell notices opens. The notice is the shell's own
 * row; this only remembers its address, because a notice's id is worked out
 * from what it is about and so cannot carry one. The SQL is
 * `drizzle/0208_promo_new_features.sql`.
 */
export const promoNotices = pgTable("promo_notices", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 })
    .notNull()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 30 }).notNull(),
  href: varchar("href", { length: 600 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

/**
 * A photo or video posted on Instagram or TikTok from a phone, because a
 * person pressed Post. One row per press, like a comment, so a failure leaves
 * a record. Tried once and never again. The numbers are read once a day on
 * the health visit, all null until then. The SQL is
 * `drizzle/0218_promo_instagram_tiktok.sql`.
 */
export const promoAppPosts = pgTable(
  "promo_app_posts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => promoAccounts.id, { onDelete: "cascade" }),
    /** The project it was posted for, when the account was in one. */
    projectId: varchar("project_id", { length: 36 }).references(() => promoProjects.id, {
      onDelete: "set null",
    }),
    platform: varchar("platform", { length: 30 }).notNull(),
    /** The media library file, by its address, as it was when Post was pressed. */
    mediaUrl: varchar("media_url", { length: 2048 }).notNull(),
    mediaKind: varchar("media_kind", { length: 10 }).$type<PhoneAppMediaKind>().notNull(),
    /**
     * "feed", or "story" for an Instagram Story of one picture or video, which
     * has no caption and no link. Added by
     * `drizzle/0242_promo_app_post_placement.sql`.
     */
    placement: varchar("placement", { length: 10 }).$type<"feed" | "story">().notNull().default("feed"),
    /** The file's own name, so the list says which one it was. */
    mediaName: varchar("media_name", { length: 255 }).notNull().default(""),
    /** Exactly what was posted, which may differ from the AI's draft after an edit. */
    caption: text("caption").notNull().default(""),
    /** What the AI wrote before any edit, or "" when it was written by hand. */
    draftCaption: text("draft_caption").notNull().default(""),
    status: varchar("status", { length: 20 }).$type<PhoneAppPostStatus>().notNull().default("waiting"),
    /** Where it landed in the app, or "" until the link was read. */
    postUrl: varchar("post_url", { length: 600 }).notNull().default(""),
    lastError: text("last_error").notNull().default(""),
    /** The job carrying it to the phone. */
    jobId: varchar("job_id", { length: 36 }),
    views: integer("views"),
    likes: integer("likes"),
    comments: integer("comments"),
    numbersReadAt: timestamp("numbers_read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    /**
     * The archive item it was made from, or null. Added by
     * `drizzle/0226_promo_archive.sql`, which also sets it to null when the
     * item is deleted for good.
     */
    archiveItemId: varchar("archive_item_id", { length: 36 }),
    /**
     * A carousel's pictures in order (part 40), the first also in
     * `mediaUrl`; [] on a photo or video post. Added by
     * `drizzle/0227_promo_archive_posts.sql`.
     */
    mediaUrls: jsonb("media_urls").$type<string[]>().notNull().default([]),
    /**
     * A Threads thread's posts in order (Features task Part 10), the first
     * also in `caption`; [] on every other post. Added by
     * `drizzle/0281_content_threads_post_kinds.sql`.
     */
    threadPosts: jsonb("thread_posts").$type<string[]>().notNull().default([]),
  },
  (table) => [
    index("ix_promo_app_posts_account").on(table.accountId, table.createdAt.desc()),
    index("ix_promo_app_posts_project").on(table.projectId, table.createdAt.desc()),
  ]
)

/**
 * A change to an Instagram or TikTok account's profile, applied in the app
 * by its phone because a person pressed Apply. A null field is left as it
 * is. One row per press. The SQL is `drizzle/0218_promo_instagram_tiktok.sql`.
 */
export const promoProfileEdits = pgTable(
  "promo_profile_edits",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => promoAccounts.id, { onDelete: "cascade" }),
    displayName: varchar("display_name", { length: 60 }),
    bio: text("bio"),
    link: varchar("link", { length: 300 }),
    /** A media library picture's address. */
    pictureUrl: varchar("picture_url", { length: 2048 }),
    status: varchar("status", { length: 20 }).$type<ProfileEditStatus>().notNull().default("waiting"),
    lastError: text("last_error").notNull().default(""),
    jobId: varchar("job_id", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [index("ix_promo_profile_edits_account").on(table.accountId, table.createdAt.desc())]
)

/**
 * What somebody wrote to a phone account, read off the phone after the app's
 * notification said it arrived (Tyler, 16 Oct 2026): a direct message on
 * Reddit, Instagram or TikTok, or a comment under one of the account's own
 * Instagram or TikTok posts. A conversation is one row, its newest lines
 * kept; a comment is one row. Nothing answers by itself: a person sends the
 * reply, edits it, or skips it.
 *
 * A conversation is kept only while it is open in Promo. Answering or
 * skipping it deletes the row, words and all, leaving only `promo_inbox_seen`
 * so the same lines are never listed twice. Comments are public and are kept.
 * The SQL is `drizzle/0218_promo_instagram_tiktok.sql`.
 */
export const promoInbox = pgTable(
  "promo_inbox",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => promoAccounts.id, { onDelete: "cascade" }),
    platform: varchar("platform", { length: 30 }).notNull(),
    kind: varchar("kind", { length: 10 }).$type<InboxKind>().notNull(),
    /**
     * A conversation's name as the inbox lists it, or for a comment the
     * opening words of the post it is under, so the phone can find it again.
     */
    thread: varchar("thread", { length: 200 }).notNull(),
    /** Who wrote the newest line, or the comment. */
    author: varchar("author", { length: 120 }).notNull().default(""),
    /** The conversation's newest lines, or the one comment. */
    lines: jsonb("lines").$type<InboxLine[]>().notNull().default([]),
    status: varchar("status", { length: 20 }).$type<InboxStatus>().notNull().default("open"),
    /** The AI's suggestion, "" until one is asked for. */
    draft: text("draft").notNull().default(""),
    /** What was sent, exactly, once a person pressed Send. */
    replyText: text("reply_text").notNull().default(""),
    /** Why the last reply did not go out. */
    lastError: text("last_error").notNull().default(""),
    jobId: varchar("job_id", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** When a new line last arrived, which orders the list. */
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ix_promo_inbox_user").on(table.userId, table.status, table.updatedAt.desc()),
    /** One open row per conversation per account, so new lines join it. */
    uniqueIndex("ux_promo_inbox_thread")
      .on(table.accountId, table.kind, table.thread)
      .where(sql`${table.kind} = 'message'`),
  ]
)

/**
 * The lines already listed, by a hash of the account, conversation, author
 * and words, so a conversation answered and deleted is not listed again the
 * next time the phone reads the same lines. Holds no words. The SQL is
 * `drizzle/0218_promo_instagram_tiktok.sql`.
 */
export const promoInboxSeen = pgTable(
  "promo_inbox_seen",
  {
    accountId: varchar("account_id", { length: 36 })
      .notNull()
      .references(() => promoAccounts.id, { onDelete: "cascade" }),
    key: varchar("key", { length: 64 }).notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ux_promo_inbox_seen").on(table.accountId, table.key)]
)

/**
 * The one-time id of every note Project has sent here that was used, so a
 * copied handoff address fails (`drizzle/0221_promo_project_guests.sql`).
 */
export const promoHandoffNotes = pgTable("promo_handoff_notes", {
  noteId: varchar("note_id", { length: 64 }).primaryKey(),
  usedAt: timestamp("used_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
})

/**
 * A guest sent from Project: signed in to one Promo project for 12 hours,
 * with no account here. Only the cookie token's SHA-256 is kept. How it works
 * is in `workspace/docs/project-guests.md`.
 */
export const promoProjectGuests = pgTable(
  "promo_project_guests",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    projectId: varchar("project_id", { length: 36 })
      .notNull()
      .references(() => promoProjects.id, { onDelete: "cascade" }),
    /** Who they are in Project: their id there, name and email. */
    personId: varchar("person_id", { length: 36 }).notNull(),
    personName: text("person_name").notNull(),
    personEmail: text("person_email").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("ix_promo_project_guests_project").on(table.projectId)]
)

export type PromoProjectGuestRow = typeof promoProjectGuests.$inferSelect

/**
 * Each person's left page on the Projects dashboard (Tyler, 12 Nov 2026: "We
 * need to consolidate projects, voices, accounts, archive and messages into
 * one cohesive 3 panel design"): what is written there, its cover and its
 * lock, the layout of Overview's widgets, and the Dashboards block's hidden
 * sections and their order. A person with no row sees the page's starting
 * blocks and the starting widgets. The SQL is
 * `drizzle/0233_promo_projects_dashboard.sql`.
 */
export const promoProjectsPages = pgTable("promo_projects_pages", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  /** The editor's own document as JSON text, or "". */
  body: text("body").notNull(),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull(),
  locked: boolean("locked").notNull(),
  /** Overview's widget layout as the shell's grid stores it, or null for the starting one. */
  widgets: jsonb("widgets"),
  /**
   * The Dashboards block's sections left out and their dragged order
   * (`ProjectsSections`); the Commenting, Research (stored as Tools) and
   * Editors blocks already put on the page once (`commentingBlockAdded`,
   * `toolsBlockAdded`, `editorsBlockAdded`), and the networks whose commenting
   * is paused on every project (`pausedCommenting`), and the page Projects
   * goes back to (`lastPage`, coming-back.md), in `projects-dashboard.ts`.
   */
  sections: jsonb("sections")
    .$type<{
      hidden?: unknown
      order?: unknown
      commentingBlockAdded?: unknown
      toolsBlockAdded?: unknown
      editorsBlockAdded?: unknown
      pausedCommenting?: unknown
      lastPage?: unknown
    }>()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})

/**
 * Each person's left page on the Anti Detect dashboard (Tyler, 12 Nov 2026:
 * "now comebine the 4 antidect dashboard into one 3 panel dashboard like we
 * did here"), in the same shape as `promoProjectsPages`: what is written
 * there, its cover and lock, Overview's widget layout, and the Dashboards
 * block's hidden sections and order. The SQL is
 * `drizzle/0235_promo_anti_detect_dashboard.sql`.
 */
export const promoAntiDetectPages = pgTable("promo_anti_detect_pages", {
  userId: varchar("user_id", { length: 36 })
    .primaryKey()
    .references(() => customShellUsers.id, { onDelete: "cascade" }),
  /** The editor's own document as JSON text, or "". */
  body: text("body").notNull(),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull(),
  locked: boolean("locked").notNull(),
  /** Overview's widget layout as the shell's grid stores it, or null for the starting one. */
  widgets: jsonb("widgets"),
  /** The Dashboards block's sections left out and their dragged order. */
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown }>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})
