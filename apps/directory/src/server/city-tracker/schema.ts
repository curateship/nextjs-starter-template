import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import { directoryPeople } from "@/server/directory-people/schema"
import { directoryListings } from "@/server/directory/schema"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * What is opening, open, closed and being built in a site's city (task
 * city-tracker/01). The matching SQL is `drizzle/0189_cms_city_tracker.sql`.
 * "Place" already means where somebody works or an event is held, so one of
 * these is called a tracker place in code, and "a place" on screen.
 */

const site = () =>
  varchar("workspace_id", { length: 36 })
    .notNull()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" })

/** A place's neighbourhood and categories are kept in `category_relationships` under this. */
export const TRACKER_CONTENT_TYPE = "city_tracker_place"

/** A kind, such as Condo: one list per site, each with a page of its own at /city-tracker/kind/<slug>. */
export const cityTrackerKinds = pgTable(
  "city_tracker_kinds",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    /** "Condo". */
    name: varchar("name", { length: 60 }).notNull(),
    /** "Condos". */
    pluralName: varchar("plural_name", { length: 60 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull(),
    /** One of `TRACKER_ICONS`. */
    icon: varchar("icon", { length: 30 }).notNull().default("building"),
    color: varchar("color", { length: 20 }).notNull().default("slate"),
    intro: varchar("intro", { length: 600 }).notNull().default(""),
    /** 'photo', 'square' or 'list'. */
    cardStyle: varchar("card_style", { length: 20 }).notNull().default("photo"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_city_tracker_kinds_name").on(table.workspaceId, sql`lower(${table.name})`),
    uniqueIndex("ux_city_tracker_kinds_slug").on(table.workspaceId, table.slug),
    check("city_tracker_kinds_card_style_check", sql`${table.cardStyle} IN ('photo', 'square', 'list')`),
  ]
)

export const cityTrackerPlaces = pgTable(
  "city_tracker_places",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    /** The address part after /city-tracker/, unique per site. */
    slug: varchar("slug", { length: 160 }).notNull(),
    /** 'draft' or 'published': whether visitors see it at all. */
    state: varchar("state", { length: 20 }).notNull().default("draft"),
    name: varchar("name", { length: 200 }).notNull(),
    /** 'soon', 'building', 'open' or 'closed'. Null only on a draft nobody has given one yet. */
    status: varchar("status", { length: 20 }),
    /** 'planned', 'approved', 'building' or 'finishing', only while under construction. */
    stage: varchar("stage", { length: 20 }),
    /** Closed before it ever opened. */
    cancelled: boolean("cancelled").notNull().default(false),
    /**
     * The date that goes with the status, as its first day and how exact it is
     * ('day', 'month', 'season' or 'year'): the opening expected, the day it
     * opened, or the day it closed. For Open and Closed it is a copy of the
     * step's date. **Only `server/city-tracker/steps.ts` writes these six.**
     */
    dateStart: date("date_start", { mode: "string" }),
    dateExact: varchar("date_exact", { length: 10 }),
    /** An open place's announced last day. Read the status through `status-now.ts`, which counts it as closed the day after. */
    lastDay: date("last_day", { mode: "string" }),
    lastDaySetAt: timestamp("last_day_set_at", { withTimezone: true }),
    /** The last change of status, stage or date visitors could see. Null until there is one. */
    changedAt: timestamp("changed_at", { withTimezone: true }),
    kindId: varchar("kind_id", { length: 36 }).references(() => cityTrackerKinds.id, { onDelete: "set null" }),
    address: varchar("address", { length: 300 }).notNull().default(""),
    /** `duplicateAddressKey` of the address, written with it. */
    addressKey: varchar("address_key", { length: 300 }).notNull().default(""),
    summary: varchar("summary", { length: 300 }).notNull().default(""),
    body: jsonb("body").notNull().default({ type: "doc", content: [] }),
    photo: varchar("photo", { length: 600 }).notNull().default(""),
    photoFocusX: smallint("photo_focus_x"),
    photoFocusY: smallint("photo_focus_y"),
    photoCredit: varchar("photo_credit", { length: 120 }).notNull().default(""),
    photoCreditUrl: varchar("photo_credit_url", { length: 600 }).notNull().default(""),
    /** Up to 12 of `{ url, credit, creditUrl }`. */
    gallery: jsonb("gallery").notNull().default([]),
    website: varchar("website", { length: 2000 }).notNull().default(""),
    /** Up to ten of `{ url, title, source, date }`. */
    news: jsonb("news").notNull().default([]),
    /** Answers to the site's own fields, those of a kind it no longer has included. */
    customValues: jsonb("custom_values").notNull().default({}),
    /** Deleting the listing keeps the place. */
    listingId: varchar("listing_id", { length: 36 }).references(() => directoryListings.id, { onDelete: "set null" }),
    /** What was here before: another place, a listing or a typed name, never two. */
    beforePlaceId: varchar("before_place_id", { length: 36 }).references((): AnyPgColumn => cityTrackerPlaces.id, {
      onDelete: "set null",
    }),
    beforeListingId: varchar("before_listing_id", { length: 36 }).references(() => directoryListings.id, {
      onDelete: "set null",
    }),
    beforeName: varchar("before_name", { length: 200 }).notNull().default(""),
    firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
    createdByUserId: varchar("created_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_city_tracker_places_slug").on(table.workspaceId, table.slug),
    uniqueIndex("ux_city_tracker_places_listing").on(table.listingId).where(sql`${table.listingId} IS NOT NULL`),
    index("ix_city_tracker_places_state").on(table.workspaceId, table.state, table.status),
    index("ix_city_tracker_places_address").on(table.workspaceId, table.addressKey),
    index("ix_city_tracker_places_last_day").on(table.lastDay).where(sql`${table.lastDay} IS NOT NULL`),
    index("ix_city_tracker_places_before_place").on(table.beforePlaceId).where(sql`${table.beforePlaceId} IS NOT NULL`),
    index("ix_city_tracker_places_before_listing")
      .on(table.beforeListingId)
      .where(sql`${table.beforeListingId} IS NOT NULL`),
    check("city_tracker_places_state_check", sql`${table.state} IN ('draft', 'published')`),
    check("city_tracker_places_status_check", sql`${table.status} IN ('soon', 'building', 'open', 'closed')`),
    check(
      "city_tracker_places_stage_check",
      sql`(${table.stage} IS NOT NULL) = (${table.status} IS NOT DISTINCT FROM 'building') AND (${table.stage} IS NULL OR ${table.stage} IN ('planned', 'approved', 'building', 'finishing'))`
    ),
    check(
      "city_tracker_places_cancelled_check",
      sql`NOT ${table.cancelled} OR ${table.status} IS NOT DISTINCT FROM 'closed'`
    ),
    check(
      "city_tracker_places_date_check",
      sql`(${table.dateStart} IS NULL) = (${table.dateExact} IS NULL) AND (${table.dateExact} IS NULL OR ${table.dateExact} IN ('day', 'month', 'season', 'year')) AND (${table.status} IS DISTINCT FROM 'closed' OR ${table.dateStart} IS NOT NULL)`
    ),
    check(
      "city_tracker_places_last_day_check",
      sql`(${table.lastDay} IS NULL) = (${table.lastDaySetAt} IS NULL) AND (${table.lastDay} IS NULL OR ${table.status} IS NOT DISTINCT FROM 'open')`
    ),
    check(
      "city_tracker_places_published_check",
      sql`${table.name} <> '' AND (${table.state} = 'draft' OR (${table.status} IS NOT NULL AND ${table.address} <> ''))`
    ),
    check(
      "city_tracker_places_before_check",
      sql`num_nonnulls(${table.beforePlaceId}, ${table.beforeListingId}, nullif(${table.beforeName}, '')) <= 1 AND ${table.beforePlaceId} IS DISTINCT FROM ${table.id}`
    ),
    check(
      "city_tracker_places_focus_check",
      sql`(${table.photoFocusX} IS NULL) = (${table.photoFocusY} IS NULL) AND (${table.photoFocusX} IS NULL OR (${table.photoFocusX} BETWEEN 0 AND 100 AND ${table.photoFocusY} BETWEEN 0 AND 100))`
    ),
  ]
)

export type CityTrackerPlaceRow = typeof cityTrackerPlaces.$inferSelect

/** The timeline: one row each time a place's status, stage or expected opening changed, and the ones typed by hand. */
export const cityTrackerSteps = pgTable(
  "city_tracker_steps",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    placeId: varchar("place_id", { length: 36 })
      .notNull()
      .references(() => cityTrackerPlaces.id, { onDelete: "cascade" }),
    /** What changed: 'status', 'stage' or 'date', the expected opening. */
    what: varchar("what", { length: 10 }).notNull(),
    /** How the place stood after it. */
    status: varchar("status", { length: 20 }).notNull(),
    stage: varchar("stage", { length: 20 }),
    cancelled: boolean("cancelled").notNull().default(false),
    /** When it happened, which is what the month and year pages read. */
    happenedStart: date("happened_start", { mode: "string" }).notNull(),
    happenedExact: varchar("happened_exact", { length: 10 }).notNull(),
    /** The opening expected after it, while it hasn't opened. */
    expectedStart: date("expected_start", { mode: "string" }),
    expectedExact: varchar("expected_exact", { length: 10 }),
    /** How the place stood just before (`StepBefore`), so a change put back can be undone. Null on a place's first step. */
    before: jsonb("before"),
    byHand: boolean("by_hand").notNull().default(false),
    /** Whether the place was on the site then. A change to a draft is no news. */
    wasPublic: boolean("was_public").notNull().default(false),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_city_tracker_steps_place").on(table.placeId, table.savedAt),
    index("ix_city_tracker_steps_happened").on(table.workspaceId, table.happenedStart),
    check("city_tracker_steps_what_check", sql`${table.what} IN ('status', 'stage', 'date')`),
    check("city_tracker_steps_status_check", sql`${table.status} IN ('soon', 'building', 'open', 'closed')`),
    check(
      "city_tracker_steps_stage_check",
      sql`(${table.stage} IS NOT NULL) = (${table.status} = 'building') AND (${table.stage} IS NULL OR ${table.stage} IN ('planned', 'approved', 'building', 'finishing'))`
    ),
    check("city_tracker_steps_cancelled_check", sql`NOT ${table.cancelled} OR ${table.status} = 'closed'`),
    check(
      "city_tracker_steps_dates_check",
      sql`${table.happenedExact} IN ('day', 'month', 'season', 'year') AND (${table.expectedStart} IS NULL) = (${table.expectedExact} IS NULL) AND (${table.expectedExact} IS NULL OR ${table.expectedExact} IN ('day', 'month', 'season', 'year'))`
    ),
  ]
)

export type CityTrackerStepRow = typeof cityTrackerSteps.$inferSelect

/** The people behind a place, in the order an admin dragged them into (Part 25). */
export const cityTrackerPlacePeople = pgTable(
  "city_tracker_place_people",
  {
    placeId: varchar("place_id", { length: 36 })
      .notNull()
      .references(() => cityTrackerPlaces.id, { onDelete: "cascade" }),
    personId: varchar("person_id", { length: 36 })
      .notNull()
      .references(() => directoryPeople.id, { onDelete: "cascade" }),
    workspaceId: site(),
    position: integer("position").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.placeId, table.personId] }),
    index("ix_city_tracker_place_people_person").on(table.personId),
  ]
)

/** The City tracker dashboard's left page, one per site: the shape of `directory_people_pages`. */
export const cityTrackerPages = pgTable("city_tracker_pages", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  body: text("body").notNull().default(""),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull().default([]),
  locked: boolean("locked").notNull().default(false),
  widgets: jsonb("widgets"),
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown }>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})

/** City tracker's settings, in its left ⋮. A site with no row has the starting answers. */
export const cityTrackerSettings = pgTable("city_tracker_settings", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  settings: jsonb("settings").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})

/** What came in through /send-a-tip (Part 12). */
export const cityTrackerTips = pgTable(
  "city_tracker_tips",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    /** What happened, as a place's status. */
    what: varchar("what", { length: 20 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    address: varchar("address", { length: 300 }).notNull(),
    dateStart: date("date_start", { mode: "string" }),
    dateExact: varchar("date_exact", { length: 10 }),
    link: varchar("link", { length: 2000 }).notNull().default(""),
    words: varchar("words", { length: 1000 }).notNull().default(""),
    /** A stored file's path, never an address, until an admin uses it. */
    photo: varchar("photo", { length: 600 }).notNull().default(""),
    /** **Never shown to a visitor.** */
    contactEmail: varchar("contact_email", { length: 255 }).notNull(),
    status: varchar("status", { length: 30 }).notNull().default("pending_verification"),
    verifyTokenHash: varchar("verify_token_hash", { length: 128 }),
    verifyExpiresAt: timestamp("verify_expires_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    reviewedByUserId: varchar("reviewed_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    /** The place it became, or was added to. */
    placeId: varchar("place_id", { length: 36 }).references(() => cityTrackerPlaces.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_city_tracker_tips_status").on(table.workspaceId, table.status),
    index("ix_city_tracker_tips_token").on(table.verifyTokenHash),
    index("ix_city_tracker_tips_place").on(table.placeId).where(sql`${table.placeId} IS NOT NULL`),
    check("city_tracker_tips_what_check", sql`${table.what} IN ('soon', 'building', 'open', 'closed')`),
    check(
      "city_tracker_tips_status_check",
      sql`${table.status} IN ('pending_verification', 'pending_review', 'approved', 'rejected')`
    ),
    check("city_tracker_tips_needed_check", sql`${table.name} <> '' AND ${table.address} <> ''`),
    check(
      "city_tracker_tips_date_check",
      sql`(${table.dateStart} IS NULL) = (${table.dateExact} IS NULL) AND (${table.dateExact} IS NULL OR ${table.dateExact} IN ('day', 'month', 'season', 'year'))`
    ),
  ]
)

export type CityTrackerTipRow = typeof cityTrackerTips.$inferSelect
