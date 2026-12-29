import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import { categories } from "@/server/directory/schema"
import { customShellWorkspaces } from "@/server/schema"

/** The site a row belongs to. Deleting the site deletes the row. */
const siteId = () =>
  varchar("workspace_id", { length: 36 })
    .notNull()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" })

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull()
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull()

/**
 * A site's kinds of post, such as News or Interview. Each has an address for
 * its own page, `/posts/kind/<address>`. The SQL for this and every table
 * below but `posts` is `drizzle/0184_cms_posts_dashboard.sql`.
 */
export const postKinds = pgTable(
  "post_kinds",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: siteId(),
    name: varchar("name", { length: 60 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull(),
    color: varchar("color", { length: 20 }).notNull().default("slate"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("ux_post_kinds_workspace_name").on(table.workspaceId, sql`lower(${table.name})`),
    uniqueIndex("ux_post_kinds_workspace_slug").on(table.workspaceId, table.slug),
  ]
)

/** Several posts told in order. A post is in one at most, by `posts.series_id`. */
export const postSeries = pgTable(
  "post_series",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: siteId(),
    title: varchar("title", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull(),
    intro: text("intro").notNull().default(""),
    coverImage: varchar("cover_image", { length: 600 }).notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("ux_post_series_workspace_slug").on(table.workspaceId, table.slug)]
)

/**
 * Each site's posts. The matching SQL is `drizzle/0080_cms_posts.sql`,
 * `drizzle/0131_cms_featured_posts.sql` for `featured`, and
 * `drizzle/0184_cms_posts_dashboard.sql` for everything from `stage` down.
 *
 * Categories are not a column: a post is filed through the directory's shared
 * `categoryRelationships` table under `POST_CONTENT_TYPE`.
 */
export const sitePosts = pgTable(
  "posts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    /** The address part after /posts/, unique per site. */
    slug: varchar("slug", { length: 160 }).notNull(),
    /** A media-library URL, or empty. */
    coverImage: varchar("cover_image", { length: 600 }).notNull().default(""),
    summary: varchar("summary", { length: 300 }).notNull().default(""),
    /** The editor's document tree, cleaned by `lib/posts/post-body.ts`. */
    body: jsonb("body").notNull(),
    /**
     * How long the body takes to read, in whole minutes, worked out on every
     * save by `lib/posts/read-time.ts`. Kept here so a page of cards does not
     * fetch twelve article bodies to print twelve small numbers.
     */
    readMinutes: integer("read_minutes").notNull().default(1),
    /** 'draft' or 'published'. Drafts never reach a visitor. */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    /**
     * The admin's free featured switch. A featured post goes to the top of the
     * Posts page and first in a front page row. Nothing is bought: featured
     * listings and events are paid placements in their own tables, and a post
     * has none.
     */
    featured: boolean("featured").notNull().default(false),
    /** Set on first publish and kept, so republishing does not re-date a post. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** 'idea', 'writing' or 'ready'. A published post is kept at 'ready', where it goes when it is taken down. */
    stage: varchar("stage", { length: 20 }).notNull().default("writing"),
    /**
     * What has been typed on a published post and not put up yet: only the
     * parts that differ from the live post (`PostContent`). **No public read
     * may ever return this**, which is why every one names its columns.
     */
    pending: jsonb("pending"),
    kindId: varchar("kind_id", { length: 36 }).references(() => postKinds.id, { onDelete: "set null" }),
    seriesId: varchar("series_id", { length: 36 }).references(() => postSeries.id, { onDelete: "set null" }),
    /** Its place among the series' posts, drafts included. */
    seriesPosition: integer("series_position").notNull().default(0),
    /** Answers to the site's own post fields, cleaned by `lib/directory/custom-fields.ts`. */
    customValues: jsonb("custom_values").notNull().default({}),
    coverCredit: varchar("cover_credit", { length: 120 }).notNull().default(""),
    coverCreditUrl: varchar("cover_credit_url", { length: 600 }).notNull().default(""),
    /** The spot every crop of the cover keeps in view, in percent from the left and the top. */
    coverFocusX: smallint("cover_focus_x").notNull().default(50),
    coverFocusY: smallint("cover_focus_y").notNull().default(50),
    /** 'wide', 'tall' or 'full', on the post's own page. Cards never change shape. */
    coverShape: varchar("cover_shape", { length: 20 }).notNull().default("wide"),
    /** A YouTube, TikTok or Instagram address that plays in the photo's place. */
    coverVideo: varchar("cover_video", { length: 300 }).notNull().default(""),
    /** Titles of its own for cards and for Google. Empty means the post's title. */
    cardTitle: varchar("card_title", { length: 80 }).notNull().default(""),
    seoTitle: varchar("seo_title", { length: 200 }).notNull().default(""),
    seoDescription: varchar("seo_description", { length: 300 }).notNull().default(""),
    keepOffHome: boolean("keep_off_home").notNull().default(false),
    /** The last day it is featured, in the site's time zone. Null has no end. */
    featuredUntil: date("featured_until", { mode: "string" }),
    /** Featured between these days every year, as 'MM-DD'. Both set or neither. */
    featuredFromDay: varchar("featured_from_day", { length: 5 }),
    featuredToDay: varchar("featured_to_day", { length: 5 }),
    /** When Update last changed what readers see. `updatedAt` moves on every save. */
    revisedAt: timestamp("revised_at", { withTimezone: true }),
    /** When somebody last said "Still right". */
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    /** Worked out from the live words on every save, so a list never opens a body. */
    firstSentence: varchar("first_sentence", { length: 300 }).notNull().default(""),
    /** Every address the live words link to. */
    links: jsonb("links").$type<string[]>().notNull().default([]),
    /** The listings on the live post's cards. */
    listingIds: jsonb("listing_ids").$type<string[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("ux_posts_workspace_slug").on(table.workspaceId, table.slug),
    index("ix_posts_workspace_status_published").on(
      table.workspaceId,
      table.status,
      table.publishedAt
    ),
    check("posts_status_check", sql`${table.status} IN ('draft', 'published')`),
    check(
      "posts_published_has_date_check",
      sql`${table.status} <> 'published' OR ${table.publishedAt} IS NOT NULL`
    ),
    index("ix_posts_kind").on(table.kindId),
    index("ix_posts_series").on(table.seriesId, table.seriesPosition),
    check("posts_stage_check", sql`${table.stage} IN ('idea', 'writing', 'ready')`),
    check("posts_cover_shape_check", sql`${table.coverShape} IN ('wide', 'tall', 'full')`),
    check(
      "posts_cover_focus_check",
      sql`${table.coverFocusX} BETWEEN 0 AND 100 AND ${table.coverFocusY} BETWEEN 0 AND 100`
    ),
    check("posts_pending_check", sql`${table.pending} IS NULL OR ${table.status} = 'published'`),
  ]
)

export type PostRow = typeof sitePosts.$inferSelect

/** A post's rows in `categoryRelationships`. Listings use 'directory_listing'. */
export const POST_CONTENT_TYPE = "post"

/** Headings, and any words under them, that a new post can start from. */
export const postTemplates = pgTable(
  "post_templates",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: siteId(),
    name: varchar("name", { length: 80 }).notNull(),
    /** A post body, copied into the new post. The post never changes when its template does. */
    body: jsonb("body").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("ix_post_templates_workspace").on(table.workspaceId, table.displayOrder)]
)

/**
 * Every address a post has had and the days it held each one, so its views
 * follow it to a new address (`server/posts/addresses.ts`). Days are the
 * tracker's own (`trafficDay`).
 */
export const postAddresses = pgTable(
  "post_addresses",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: siteId(),
    postId: varchar("post_id", { length: 36 })
      .notNull()
      .references(() => sitePosts.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 160 }).notNull(),
    /** The day it took the address. Null means for as long as anybody counted. */
    fromDay: date("from_day", { mode: "string" }),
    /** The day another post took it over, which is that post's day. Null while nobody has. */
    untilDay: date("until_day", { mode: "string" }),
  },
  (table) => [
    uniqueIndex("ux_post_addresses_held").on(table.workspaceId, table.slug).where(sql`${table.untilDay} IS NULL`),
    index("ix_post_addresses_post").on(table.postId),
  ]
)

/** The post pinned first under one category. The category is the key, so it has one pin. */
export const postCategoryPins = pgTable(
  "post_category_pins",
  {
    categoryId: varchar("category_id", { length: 36 })
      .primaryKey()
      .references(() => categories.id, { onDelete: "cascade" }),
    workspaceId: siteId(),
    postId: varchar("post_id", { length: 36 })
      .notNull()
      .references(() => sitePosts.id, { onDelete: "cascade" }),
  },
  (table) => [index("ix_post_category_pins_post").on(table.postId)]
)

/** How a site's posts look to readers. Read through `server/posts/settings.ts`, which fills in what is missing. */
export const postSettings = pgTable("post_settings", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  settings: jsonb("settings").notNull().default({}),
  updatedAt: updatedAt(),
})

/** The Posts dashboard's left page, one per site, the same shape as `directoryEventPages`. */
export const directoryPostPages = pgTable("directory_post_pages", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  /** The editor's own document as JSON text, or "". */
  body: text("body").notNull(),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull(),
  locked: boolean("locked").notNull(),
  /** Overview's widget layout as the shell's grid stores it, or null for the starting one. */
  widgets: jsonb("widgets"),
  /** The Dashboards block's rows left out and their dragged order. */
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown }>().notNull(),
  updatedAt: updatedAt(),
})
