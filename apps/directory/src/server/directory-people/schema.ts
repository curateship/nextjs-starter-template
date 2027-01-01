import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import { directoryListings } from "@/server/directory/schema"
import { siteEvents } from "@/server/events/schema"
import { sitePosts } from "@/server/posts/schema"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * Each site's people (task people/01). The matching SQL is
 * `drizzle/0187_cms_people.sql` and `0188_cms_people_around_the_site.sql`. "People" is also the CRM's word for contacts,
 * so everything here is called directory people.
 */

const site = () =>
  varchar("workspace_id", { length: 36 })
    .notNull()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" })

/** A person's neighbourhoods are kept in `category_relationships` under this. */
export const PERSON_CONTENT_TYPE = "directory_person"

/** A role, such as Dentist: one list per site, each with a page of its own at /people/role/<slug>. */
export const directoryPeopleRoles = pgTable(
  "directory_people_roles",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    /** "Dentist". */
    name: varchar("name", { length: 60 }).notNull(),
    /** "Dentists". */
    pluralName: varchar("plural_name", { length: 60 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull(),
    color: varchar("color", { length: 20 }).notNull().default("slate"),
    intro: varchar("intro", { length: 600 }).notNull().default(""),
    /** 'portrait', 'square' or 'list'. */
    cardStyle: varchar("card_style", { length: 20 }).notNull().default("square"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_people_roles_name").on(table.workspaceId, sql`lower(${table.name})`),
    uniqueIndex("ux_directory_people_roles_slug").on(table.workspaceId, table.slug),
    check("directory_people_roles_card_style_check", sql`${table.cardStyle} IN ('portrait', 'square', 'list')`),
  ]
)

export const directoryPeople = pgTable(
  "directory_people",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    /** The address part after /people/, unique per site. */
    slug: varchar("slug", { length: 160 }).notNull(),
    /** 'draft', 'published' or 'left': off the lists, with a page that still opens. */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    /** 'retired', 'moved', 'passed' or 'none', only while off the lists. */
    leftReason: varchar("left_reason", { length: 20 }),
    leftAt: timestamp("left_at", { withTimezone: true }),
    firstName: varchar("first_name", { length: 100 }).notNull().default(""),
    lastName: varchar("last_name", { length: 100 }).notNull().default(""),
    /** "Dr." and "DDS". No search and no sort reads them. */
    nameBefore: varchar("name_before", { length: 30 }).notNull().default(""),
    nameAfter: varchar("name_after", { length: 60 }).notNull().default(""),
    otherNames: jsonb("other_names").notNull().default([]),
    /** The names and other names in lower case, written with every save (`personSearchText`). */
    searchText: text("search_text").notNull().default(""),
    tagline: varchar("tagline", { length: 200 }).notNull().default(""),
    body: jsonb("body").notNull().default({ type: "doc", content: [] }),
    photo: varchar("photo", { length: 600 }).notNull().default(""),
    photoFocusX: smallint("photo_focus_x"),
    photoFocusY: smallint("photo_focus_y"),
    gallery: jsonb("gallery").notNull().default([]),
    phone: varchar("phone", { length: 60 }).notNull().default(""),
    website: varchar("website", { length: 2000 }).notNull().default(""),
    socialLinks: jsonb("social_links").notNull().default([]),
    /** For invitations only. **No public read may ever return it.** */
    privateEmail: varchar("private_email", { length: 255 }).notNull().default(""),
    /** 'none', 'book', 'call' or 'website'. */
    mainButton: varchar("main_button", { length: 20 }).notNull().default("none"),
    bookUrl: varchar("book_url", { length: 2000 }).notNull().default(""),
    /** Answers to the site's own fields, those of a role they no longer have included. */
    customValues: jsonb("custom_values").notNull().default({}),
    /** Never cleared, so the New tag never comes back. */
    firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
    /** An admin's free switch. A paid spot is elsewhere: ask `personIsFeatured` in `server/directory/featured.ts`. */
    featured: boolean("featured").notNull().default(false),
    /** When "This is me, take it down" was granted. Publishing again asks first. */
    takeDownGrantedAt: timestamp("take_down_granted_at", { withTimezone: true }),
    createdByUserId: varchar("created_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_people_slug").on(table.workspaceId, table.slug),
    index("ix_directory_people_status").on(table.workspaceId, table.status, table.firstPublishedAt),
    check("directory_people_status_check", sql`${table.status} IN ('draft', 'published', 'left')`),
    check(
      "directory_people_left_check",
      sql`(${table.status} = 'left') = (${table.leftReason} IS NOT NULL) AND (${table.leftReason} IS NULL OR ${table.leftReason} IN ('retired', 'moved', 'passed', 'none'))`
    ),
    check("directory_people_name_check", sql`${table.firstName} <> '' OR ${table.lastName} <> ''`),
    check("directory_people_button_check", sql`${table.mainButton} IN ('none', 'book', 'call', 'website')`),
    check(
      "directory_people_focus_check",
      sql`(${table.photoFocusX} IS NULL) = (${table.photoFocusY} IS NULL) AND (${table.photoFocusX} IS NULL OR (${table.photoFocusX} BETWEEN 0 AND 100 AND ${table.photoFocusY} BETWEEN 0 AND 100))`
    ),
  ]
)

export type DirectoryPersonRow = typeof directoryPeople.$inferSelect

/** A person's roles in order. The lowest position is the main one. */
export const directoryPersonRoles = pgTable(
  "directory_person_roles",
  {
    personId: varchar("person_id", { length: 36 })
      .notNull()
      .references(() => directoryPeople.id, { onDelete: "cascade" }),
    roleId: varchar("role_id", { length: 36 })
      .notNull()
      .references(() => directoryPeopleRoles.id, { onDelete: "cascade" }),
    workspaceId: site(),
    position: integer("position").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.roleId] }),
    index("ix_directory_person_roles_role").on(table.roleId),
  ]
)

/** Where a person works: one of the site's listings, or a typed place. The database allows exactly one of the two. */
export const directoryPersonPlaces = pgTable(
  "directory_person_places",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    personId: varchar("person_id", { length: 36 })
      .notNull()
      .references(() => directoryPeople.id, { onDelete: "cascade" }),
    /** Deleting the listing takes the link away and keeps the person. */
    listingId: varchar("listing_id", { length: 36 }).references(() => directoryListings.id, { onDelete: "cascade" }),
    placeName: varchar("place_name", { length: 200 }).notNull().default(""),
    placeAddress: varchar("place_address", { length: 300 }).notNull().default(""),
    /** Where a typed address is. A listing uses its own pin. */
    latitude: numeric("latitude", { precision: 9, scale: 6, mode: "number" }),
    longitude: numeric("longitude", { precision: 10, scale: 6, mode: "number" }),
    /** The address last looked up, found or not, so it is never asked twice. */
    locatedFor: varchar("located_for", { length: 300 }),
    /** The order of a person's places. */
    position: integer("position").notNull().default(0),
    /** The order of a listing's people, null until somebody drags them. */
    listingPosition: integer("listing_position"),
  },
  (table) => [
    uniqueIndex("ux_directory_person_places_listing").on(table.personId, table.listingId),
    index("ix_directory_person_places_person").on(table.personId, table.position),
    index("ix_directory_person_places_listing").on(table.listingId),
    check("directory_person_places_subject_check", sql`(${table.listingId} IS NULL) = (${table.placeName} <> '')`),
    check("directory_person_places_pin_check", sql`(${table.latitude} IS NULL) = (${table.longitude} IS NULL)`),
  ]
)

/** The People dashboard's left page, one per site: the shape of `directory_job_pages`. */
export const directoryPeoplePages = pgTable("directory_people_pages", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  body: text("body").notNull().default(""),
  coverUrl: text("cover_url"),
  coverImages: jsonb("cover_images").notNull().default([]),
  locked: boolean("locked").notNull().default(false),
  widgets: jsonb("widgets"),
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown; tabs?: unknown }>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})

/** People's settings, in its left ⋮. A site with no row has the starting answers. */
export const directoryPeopleSettings = pgTable("directory_people_settings", {
  workspaceId: varchar("workspace_id", { length: 36 })
    .primaryKey()
    .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
  settings: jsonb("settings").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})

const person = () =>
  varchar("person_id", { length: 36 })
    .notNull()
    .references(() => directoryPeople.id, { onDelete: "cascade" })

/** The people on an event, in the order an admin dragged them into (Part 43). */
export const directoryEventPeople = pgTable(
  "directory_event_people",
  {
    eventId: varchar("event_id", { length: 36 })
      .notNull()
      .references(() => siteEvents.id, { onDelete: "cascade" }),
    personId: person(),
    workspaceId: site(),
    position: integer("position").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.personId] }),
    index("ix_directory_event_people_person").on(table.personId),
  ]
)

/** The people whose cards are in a post's published words, written with the words (Part 45). */
export const directoryPostPeople = pgTable(
  "directory_post_people",
  {
    postId: varchar("post_id", { length: 36 })
      .notNull()
      .references(() => sitePosts.id, { onDelete: "cascade" }),
    personId: person(),
    workspaceId: site(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.personId] }),
    index("ix_directory_post_people_person").on(table.personId),
  ]
)

/** Who the Spotlight row shows in the week from this Monday, when nobody was picked (Part 47). */
export const directoryPeopleSpotlights = pgTable(
  "directory_people_spotlights",
  {
    workspaceId: site(),
    week: date("week", { mode: "string" }).notNull(),
    personId: person(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.week] })]
)

const reviewer = () =>
  varchar("reviewed_by_user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" })

/** "Is this you?" (Parts 49 and 51): the shape of `directory_claims`. */
export const directoryPersonClaims = pgTable(
  "directory_person_claims",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    personId: person(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** **Never shown to a visitor.** */
    contactEmail: varchar("contact_email", { length: 255 }).notNull(),
    message: varchar("message", { length: 1000 }).notNull().default(""),
    proofUrl: varchar("proof_url", { length: 2000 }).notNull().default(""),
    /** The listing whose approved claim proved this one, in place of an email (Part 51). */
    provedByListingId: varchar("proved_by_listing_id", { length: 36 }).references(() => directoryListings.id, {
      onDelete: "set null",
    }),
    emailDomainMatches: boolean("email_domain_matches").notNull().default(false),
    /** Whether visitors may write to them. Theirs to switch off, at once (Part 54). */
    takesMessages: boolean("takes_messages").notNull().default(true),
    status: varchar("status", { length: 30 }).notNull().default("pending_verification"),
    verifyTokenHash: varchar("verify_token_hash", { length: 128 }),
    verifyExpiresAt: timestamp("verify_expires_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    reviewedByUserId: reviewer(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_person_claims_approved").on(table.personId).where(sql`${table.status} = 'approved'`),
    index("ix_directory_person_claims_status").on(table.workspaceId, table.status),
    index("ix_directory_person_claims_user").on(table.userId, table.status),
    index("ix_directory_person_claims_token").on(table.verifyTokenHash),
    check(
      "directory_person_claims_status_check",
      sql`${table.status} IN ('pending_verification', 'pending_review', 'approved', 'rejected')`
    ),
  ]
)

export type DirectoryPersonClaimRow = typeof directoryPersonClaims.$inferSelect

/** What somebody with a claimed page asked to change. One waits at a time (Part 49). */
export const directoryPersonEdits = pgTable(
  "directory_person_edits",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    personId: person(),
    claimId: varchar("claim_id", { length: 36 })
      .notNull()
      .references(() => directoryPersonClaims.id, { onDelete: "cascade" }),
    changes: jsonb("changes").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    reviewedByUserId: reviewer(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_person_edits_pending").on(table.personId).where(sql`${table.status} = 'pending'`),
    index("ix_directory_person_edits_status").on(table.workspaceId, table.status),
    check("directory_person_edits_status_check", sql`${table.status} IN ('pending', 'approved', 'rejected')`),
  ]
)

/** What came in through /add-person (Part 52). */
export const directoryPersonSuggestions = pgTable(
  "directory_person_suggestions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    firstName: varchar("first_name", { length: 100 }).notNull().default(""),
    lastName: varchar("last_name", { length: 100 }).notNull().default(""),
    roleId: varchar("role_id", { length: 36 }).references(() => directoryPeopleRoles.id, { onDelete: "set null" }),
    listingId: varchar("listing_id", { length: 36 }).references(() => directoryListings.id, { onDelete: "set null" }),
    placeName: varchar("place_name", { length: 200 }).notNull().default(""),
    placeAddress: varchar("place_address", { length: 300 }).notNull().default(""),
    website: varchar("website", { length: 2000 }).notNull().default(""),
    tagline: varchar("tagline", { length: 200 }).notNull().default(""),
    contactEmail: varchar("contact_email", { length: 255 }).notNull(),
    thisIsMe: boolean("this_is_me").notNull().default(false),
    /** Only from somebody writing about themselves, as the phone is. */
    photo: varchar("photo", { length: 600 }).notNull().default(""),
    phone: varchar("phone", { length: 60 }).notNull().default(""),
    status: varchar("status", { length: 30 }).notNull().default("pending_verification"),
    verifyTokenHash: varchar("verify_token_hash", { length: 128 }),
    verifyExpiresAt: timestamp("verify_expires_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    reviewedByUserId: reviewer(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    /** What it became. */
    personId: varchar("person_id", { length: 36 }).references(() => directoryPeople.id, { onDelete: "set null" }),
    /** When an account with the proven email took over the page. */
    handedOverAt: timestamp("handed_over_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_directory_person_suggestions_status").on(table.workspaceId, table.status),
    index("ix_directory_person_suggestions_token").on(table.verifyTokenHash),
    index("ix_directory_person_suggestions_person").on(table.personId).where(sql`${table.personId} IS NOT NULL`),
    check(
      "directory_person_suggestions_status_check",
      sql`${table.status} IN ('pending_verification', 'pending_review', 'approved', 'rejected')`
    ),
    check("directory_person_suggestions_name_check", sql`${table.firstName} <> '' OR ${table.lastName} <> ''`),
    check("directory_person_suggestions_me_check", sql`${table.thisIsMe} OR (${table.photo} = '' AND ${table.phone} = '')`),
  ]
)

export type DirectoryPersonSuggestionRow = typeof directoryPersonSuggestions.$inferSelect

/** Invitations sent, one per address for each page (Part 53). */
export const directoryPersonInvitations = pgTable(
  "directory_person_invitations",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: site(),
    personId: person(),
    email: varchar("email", { length: 255 }).notNull(),
    sentByUserId: varchar("sent_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("ux_directory_person_invitations_once").on(table.personId, sql`lower(${table.email})`)]
)
