import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import { directoryListings } from "@/server/directory/schema"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * A festival: one page at /festivals/<address> that gathers many events (task
 * events/38, `drizzle/0183_cms_event_festivals.sql`). It has no dates and no
 * place of its own. Both come from the events whose `festivalId` names it.
 */
export const eventFestivals = pgTable(
  "event_festivals",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    /** The address part after /festivals/, unique per site. */
    slug: varchar("slug", { length: 160 }).notNull(),
    summary: varchar("summary", { length: 300 }).notNull().default(""),
    /** The write-up. Plain text, where an empty line starts a new paragraph. */
    body: text("body").notNull().default(""),
    /** A media-library URL, or empty. */
    coverImage: varchar("cover_image", { length: 600 }).notNull().default(""),
    /** 'draft' or 'published'. A draft is in no list and has no page. */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    /** Switched on by an admin, free. It counts until the last event is over. */
    featured: boolean("featured").notNull().default(false),
    /** The first publish, which the feed orders by. Later ones keep it. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_event_festivals_workspace_slug").on(
      table.workspaceId,
      table.slug
    ),
    check(
      "event_festivals_status_check",
      sql`${table.status} IN ('draft', 'published')`
    ),
    check(
      "event_festivals_published_at_check",
      sql`${table.status} <> 'published' OR ${table.publishedAt} IS NOT NULL`
    ),
  ]
)

/**
 * Each site's events. The matching SQL is `drizzle/0083_cms_events.sql`,
 * `drizzle/0084_cms_events_visibility.sql` for `visibility`,
 * `drizzle/0085_cms_event_repeats.sql` for the repeat columns,
 * `drizzle/0086_cms_event_listing.sql` for `listing_id`,
 * `drizzle/0087_cms_event_position.sql` for the map position,
 * `drizzle/0091_cms_event_source_link.sql` for `source_url`,
 * `drizzle/0093_cms_featured_events.sql` for `featured`,
 * `drizzle/0094_cms_event_sign_ups.sql` for `takes_sign_ups` and `seats`, and
 * `drizzle/0183_cms_event_festivals.sql` for `festival_id`.
 *
 * The start and end are a date plus the site's own clock time, never one
 * moment, so a daylight-saving change or a new site time zone never moves an
 * event. Categories are not a column: an event is filed through the
 * directory's shared `categoryRelationships` table under `EVENT_CONTENT_TYPE`.
 */
export const siteEvents = pgTable(
  "events",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    /** The address part after /events/, unique per site. */
    slug: varchar("slug", { length: 160 }).notNull(),
    /** A media-library URL, or empty. */
    coverImage: varchar("cover_image", { length: 600 }).notNull().default(""),
    summary: varchar("summary", { length: 300 }).notNull().default(""),
    /** The editor's document tree, cleaned by `lib/posts/post-body.ts`. */
    body: jsonb("body").notNull(),
    /** 'draft' or 'published'. Drafts never reach a visitor. */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    /**
     * 'public' or 'private'. A private event's page opens from its link, but
     * no public list shows it. See `listedEventsOnSite` in `public.ts`.
     */
    visibility: varchar("visibility", { length: 20 })
      .notNull()
      .default("public"),
    /**
     * Switched on by an admin, free, from `drizzle/0093_cms_featured_events.sql`.
     * Only a main event's counts: its dates follow it.
     */
    featured: boolean("featured").notNull().default(false),
    /** Set on first publish and kept. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** "2026-09-27", the day it starts on the site's calendar. */
    startDate: date("start_date", { mode: "string" }).notNull(),
    /** "18:00:00", the site's own clock. */
    startTime: time("start_time").notNull(),
    /** Null when the event has no end. */
    endDate: date("end_date", { mode: "string" }),
    /** Null for no end time; never set without an end date. */
    endTime: time("end_time"),
    /**
     * The place, when it is one of the site's listings. Public pages show the
     * listing's current name and address; the two columns below keep the
     * last of them, for when the listing is deleted.
     */
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "set null" }
    ),
    placeName: varchar("place_name", { length: 200 }).notNull().default(""),
    placeAddress: varchar("place_address", { length: 300 })
      .notNull()
      .default(""),
    /**
     * Where a typed address is, looked up when it was saved. A whole pair or
     * null. An event held at a listing uses the listing's position instead.
     */
    latitude: numeric("latitude", { precision: 9, scale: 6, mode: "number" }),
    longitude: numeric("longitude", {
      precision: 10,
      scale: 6,
      mode: "number",
    }),
    /** The address last looked up, found or not, so it is never asked twice. */
    locatedFor: varchar("located_for", { length: 300 }),
    /**
     * A main event's repeat, read by `parseRepeatRule` in
     * `lib/events/event-repeat.ts`. Null on every other event.
     */
    repeatRule: jsonb("repeat_rule"),
    /** The last day the rule has been worked through, so none is made twice. */
    repeatMadeUntil: date("repeat_made_until", { mode: "string" }),
    /** On a date a repeat made: its main event. Deleting that deletes this. */
    seriesId: varchar("series_id", { length: 36 }).references(
      (): AnyPgColumn => siteEvents.id,
      { onDelete: "cascade" }
    ),
    /** The day the rule made this date for. Set with `seriesId`. */
    seriesDate: date("series_date", { mode: "string" }),
    /** Saved by itself, so changes to the main event skip it. */
    editedAlone: boolean("edited_alone").notNull().default(false),
    /**
     * The page the Draft events automation step read to write this event, so
     * the admin can check it against the page. Empty for anything a person
     * made. Never shown to a visitor.
     */
    sourceUrl: varchar("source_url", { length: 600 }).notNull().default(""),
    /** Whether the event page has a sign-up box. See `server/events/sign-ups.ts`. */
    takesSignUps: boolean("takes_sign_ups").notNull().default(false),
    /** How many can sign up, or null for no limit. */
    seats: integer("seats"),
    /**
     * How many hours before the start sign-ups close, from 0156. Null closes
     * them when the event starts.
     */
    signUpsCloseHours: integer("sign_ups_close_hours"),
    /** One question under Email on the sign-up box. Empty asks none. */
    signUpQuestion: varchar("sign_up_question", { length: 200 })
      .notNull()
      .default(""),
    /** Whether the question must be answered before Sign up works. */
    signUpQuestionRequired: boolean("sign_up_question_required")
      .notNull()
      .default(false),
    /** Where tickets are sold, drawn as "Get tickets". Empty for none. */
    ticketsUrl: varchar("tickets_url", { length: 600 }).notNull().default(""),
    /**
     * Answers to the site's own event fields, from 0158, in the shape of
     * `directory_listings.custom_values`. Cleaned against the site's event
     * sections every way in and out, by `lib/directory/custom-fields.ts`.
     */
    customValues: jsonb("custom_values").notNull().default({}),
    /**
     * Whether it is going ahead, from 0159: 'scheduled', 'cancelled' or
     * 'postponed'. Apart from `status`: a published event can be cancelled
     * and stays on the site with a banner. See `server/events/schedule.ts`.
     */
    scheduleStatus: varchar("schedule_status", { length: 20 })
      .notNull()
      .default("scheduled"),
    /** Where it was before the admin gave it a new date. Null otherwise. */
    rescheduledFromDate: date("rescheduled_from_date", { mode: "string" }),
    rescheduledFromTime: time("rescheduled_from_time"),
    /**
     * What everybody on its list must be told about the latest change:
     * 'cancelled', 'postponed', 'rescheduled' or 'back-on'. Null before any.
     */
    notice: varchar("notice", { length: 20 }),
    /** Goes up by one on each real change; a sign-up behind it is emailed. */
    noticeNumber: integer("notice_number").notNull().default(0),
    /**
     * The festival it is part of, one at most, from 0183. Saved by
     * `festivals.ts` alone, never by the event's own save, and never copied to
     * a repeat's dates: on a main event it means that one date.
     */
    festivalId: varchar("festival_id", { length: 36 }).references(
      () => eventFestivals.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_events_workspace_slug").on(table.workspaceId, table.slug),
    index("ix_events_workspace_status_start").on(
      table.workspaceId,
      table.status,
      table.startDate
    ),
    uniqueIndex("ux_events_series_date").on(table.seriesId, table.seriesDate),
    index("ix_events_listing").on(table.listingId),
    index("ix_events_festival").on(table.festivalId),
    check(
      "events_series_date_check",
      sql`(${table.seriesId} IS NULL) = (${table.seriesDate} IS NULL)`
    ),
    check(
      "events_series_rule_check",
      sql`${table.seriesId} IS NULL OR ${table.repeatRule} IS NULL`
    ),
    check(
      "events_position_pair_check",
      sql`(${table.latitude} IS NULL) = (${table.longitude} IS NULL)`
    ),
    check(
      "events_seats_check",
      sql`${table.seats} IS NULL OR ${table.seats} BETWEEN 1 AND 100000`
    ),
    check(
      "events_sign_ups_close_hours_check",
      sql`${table.signUpsCloseHours} IS NULL OR ${table.signUpsCloseHours} BETWEEN 1 AND 720`
    ),
    check(
      "events_status_check",
      sql`${table.status} IN ('draft', 'published')`
    ),
    check(
      "events_visibility_check",
      sql`${table.visibility} IN ('public', 'private')`
    ),
    check(
      "events_published_has_date_check",
      sql`${table.status} <> 'published' OR ${table.publishedAt} IS NOT NULL`
    ),
    check(
      "events_end_time_has_date_check",
      sql`${table.endTime} IS NULL OR ${table.endDate} IS NOT NULL`
    ),
    check(
      "events_end_after_start_check",
      sql`${table.endDate} IS NULL OR ${table.endDate} > ${table.startDate} OR (${table.endDate} = ${table.startDate} AND (${table.endTime} IS NULL OR ${table.endTime} > ${table.startTime}))`
    ),
  ]
)

export type EventRow = typeof siteEvents.$inferSelect

/** An event's rows in `categoryRelationships`. Posts use 'post'. */
export const EVENT_CONTENT_TYPE = "event"

/**
 * Events the public suggested on the Suggest an event page, from
 * `drizzle/0089_cms_event_submissions.sql`, and from a listing's owner on My
 * listings, from `drizzle/0090_cms_owner_event_submissions.sql`. A row is what somebody typed,
 * never an event, until an admin approves it into a draft.
 */
export const eventSubmissions = pgTable(
  "event_submissions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    /** The site whose page this was sent from. It becomes an event on no other. */
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** 'pending', 'approved' or 'rejected'. */
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    title: varchar("title", { length: 200 }).notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    startTime: time("start_time").notNull(),
    /** Earlier than the start time means the next day. */
    endTime: time("end_time"),
    placeName: varchar("place_name", { length: 200 }).notNull().default(""),
    placeAddress: varchar("place_address", { length: 300 })
      .notNull()
      .default(""),
    description: varchar("description", { length: 2000 }).notNull().default(""),
    /** The photo's key in the site's file storage, held until the decision. */
    photoPath: varchar("photo_path", { length: 300 }),
    photoName: varchar("photo_name", { length: 255 }),
    photoType: varchar("photo_type", { length: 100 }),
    photoSize: integer("photo_size"),
    submitterName: varchar("submitter_name", { length: 120 })
      .notNull()
      .default(""),
    submitterEmail: varchar("submitter_email", { length: 255 }).notNull(),
    /** Sent by the listing's owner from the business dashboard, from 0090. */
    fromOwner: boolean("from_owner").notNull().default(false),
    /** The owner's account, so the business dashboard shows them their own events only. */
    ownerUserId: varchar("owner_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    /** The owner's listing, which is always the place. */
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "set null" }
    ),
    /** An owner's photo, a Media library address. Empty for the public. */
    coverImage: varchar("cover_image", { length: 600 }).notNull().default(""),
    reviewedByUserId: varchar("reviewed_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    /**
     * An owner's change to an event they sent, from 0156: approving writes
     * these fields onto that event instead of making a new one.
     */
    changesEventId: varchar("changes_event_id", { length: 36 }).references(
      (): AnyPgColumn => siteEvents.id,
      { onDelete: "cascade" }
    ),
    /** The draft it became. Set once, so approving twice makes no twin. */
    eventId: varchar("event_id", { length: 36 }).references(
      () => siteEvents.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_event_submissions_owner").on(
      table.ownerUserId,
      table.listingId,
      table.createdAt
    ),
    index("ix_event_submissions_workspace_status").on(
      table.workspaceId,
      table.status,
      table.createdAt
    ),
    check(
      "event_submissions_status_check",
      sql`${table.status} IN ('pending', 'approved', 'rejected')`
    ),
    check(
      "event_submissions_photo_check",
      sql`(${table.photoPath} IS NULL) = (${table.photoName} IS NULL) AND (${table.photoPath} IS NULL) = (${table.photoType} IS NULL) AND (${table.photoPath} IS NULL) = (${table.photoSize} IS NULL)`
    ),
  ]
)

export type EventSubmissionRow = typeof eventSubmissions.$inferSelect

/**
 * People who signed up for an event, from `drizzle/0094_cms_event_sign_ups.sql`,
 * plus the waiting list from `drizzle/0109_cms_event_waiting_list.sql`.
 * Removing someone marks the row cancelled, which frees the seat and lets the
 * same email sign up again.
 */
export const eventSignUps = pgTable(
  "event_sign_ups",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    eventId: varchar("event_id", { length: 36 })
      .notNull()
      .references(() => siteEvents.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    /** Stored in lower case, so one person is one email. */
    email: varchar("email", { length: 255 }).notNull(),
    /**
     * 'confirmed', 'waiting', 'offered', 'expired' or 'cancelled'. A confirmed
     * row and an offered row each hold a seat; the other three hold none.
     */
    status: varchar("status", { length: 20 }).notNull().default("confirmed"),
    /**
     * The claim link's secret, hashed. Kept after the offer is claimed or
     * runs out, so an old link in an inbox is answered with what happened
     * rather than "we do not recognise this link". Only an 'offered' row can
     * be claimed.
     */
    offerTokenHash: varchar("offer_token_hash", { length: 64 }),
    /** When the held seat passes to the next person. Set with the token. */
    offerExpiresAt: timestamp("offer_expires_at", { withTimezone: true }),
    /** The answer to the event's own sign-up question, from 0156. */
    answer: varchar("answer", { length: 500 }).notNull().default(""),
    /**
     * Whether the box told this person the host sees their name and email,
     * from 0157. A listing's owner sees only the sign-ups that were told.
     */
    hostTold: boolean("host_told").notNull().default(false),
    /**
     * The event's `noticeNumber` this person was last emailed about, from
     * 0159. A new sign-up starts at the event's number, having seen the page.
     */
    toldNotice: integer("told_notice").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("ux_event_sign_ups_live_email")
      .on(table.eventId, table.email)
      .where(sql`${table.status} IN ('confirmed', 'waiting', 'offered')`),
    index("ix_event_sign_ups_event").on(
      table.eventId,
      table.status,
      table.createdAt
    ),
    index("ix_event_sign_ups_offer_expiry")
      .on(table.offerExpiresAt)
      .where(sql`${table.status} = 'offered'`),
    index("ix_event_sign_ups_waiting")
      .on(table.eventId, table.createdAt)
      .where(sql`${table.status} = 'waiting'`),
    check(
      "event_sign_ups_status_check",
      sql`${table.status} IN ('confirmed', 'waiting', 'offered', 'expired', 'cancelled')`
    ),
    check(
      "event_sign_ups_cancelled_check",
      sql`(${table.status} = 'cancelled') = (${table.cancelledAt} IS NOT NULL)`
    ),
    check(
      "event_sign_ups_offer_check",
      sql`(${table.offerTokenHash} IS NULL) = (${table.offerExpiresAt} IS NULL) AND (${table.status} <> 'offered' OR ${table.offerTokenHash} IS NOT NULL)`
    ),
  ]
)

/**
 * The Events dashboard's left page, one per site, from
 * `drizzle/0157_cms_event_pages.sql`: the same shape as the Listings
 * dashboard's `directory_listing_pages`.
 */
export const directoryEventPages = pgTable("directory_event_pages", {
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
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown; tabs?: unknown }>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})
