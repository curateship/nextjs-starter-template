import { sql } from "drizzle-orm"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

/**
 * The directory content type's tables. This file belongs to the app, not the
 * shell — the shell's own tables live in `@/server/schema`, which an app never
 * edits, so the app's tables get a schema module of their own. The matching
 * base SQL is `drizzle/0044_cms_directory_listings.sql`; later columns stay in
 * their numbered migrations, including the rich listing fields in `0067`.
 *
 * A listing is a plain record: fixed columns, contact links and one written
 * body. There is deliberately no template or block table — that layer of the
 * directory app was cut on purpose, and a listing that needs more gets a
 * column, not a block system.
 *
 * `directory_custom_sections` is not that layer coming back. It lets a site
 * name extra *fields* for its listings; it decides nothing about where they
 * are drawn, which stays fixed in the page.
 */

/**
 * What kind of place a listing is, such as Restaurant or Dentist, one list per
 * site (Tyler, 21 Dec 2026). A name and a colour, nothing more: a listing with
 * none is ordinary. See `workspace/docs/listing-types.md`.
 */
export const directoryListingTypes = pgTable(
  "directory_listing_types",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 60 }).notNull(),
    /** One of `LISTING_TYPE_COLORS`, read through `readListingTypeColor`. */
    color: varchar("color", { length: 20 }).notNull().default("slate"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    // "Dentist" and "dentist" are one type, so the name is compared in lower case.
    uniqueIndex("ux_directory_listing_types_workspace_name").on(
      table.workspaceId,
      sql`lower(${table.name})`
    ),
  ]
)

export const directoryListings = pgTable(
  "directory_listings",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    /** The site this listing is on. Its address is only its own within that. */
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    /** The address part after /directory/, unique per listing on its site. */
    slug: varchar("slug", { length: 160 }).notNull(),
    /** What a search result shows under the title. May be empty. */
    metaDescription: varchar("meta_description", { length: 300 })
      .notNull()
      .default(""),
    /** An optional admin-set score. Null means the listing has no rating. */
    rating: numeric("rating", { precision: 2, scale: 1, mode: "number" }),
    /**
     * 'draft', 'published' or 'closed'. Drafts never reach a visitor. A closed
     * listing keeps its page and is in no list; see `listing-status.ts`.
     */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    /** Hand-set ordering for the public list. Ties fall back to newest-first. */
    displayOrder: integer("display_order").notNull().default(0),
    /** A media-library URL, or empty. */
    featuredImage: varchar("featured_image", { length: 600 })
      .notNull()
      .default(""),
    /** Additional media-library photos, cleaned and capped at twelve. */
    gallery: jsonb("gallery").notNull().default([]),
    /** One optional open/close pair per weekday; missing means closed. */
    hours: jsonb("hours").notNull().default({}),
    /** A map pin is a complete pair or null, never a made-up 0,0 default. */
    latitude: numeric("latitude", { precision: 9, scale: 6, mode: "number" }),
    longitude: numeric("longitude", {
      precision: 10,
      scale: 6,
      mode: "number",
    }),
    /** The address the pin was looked up from. Empty beside a pin means it was placed by hand. */
    locatedFor: varchar("located_for", { length: 300 }),
    /**
     * { address, menuLinks, socialLinks } — the checked shape from
     * `lib/directory/contact-links.ts`. Every href is sanitized before it is
     * stored and again on the way out.
     */
    contactLinks: jsonb("contact_links").notNull(),
    /**
     * The written body as the editor's document tree, never HTML — cleaned by
     * the same `lib/pages/written-page-body.ts` the shell's written pages use.
     */
    body: jsonb("body").notNull(),
    /**
     * Answers to the fields this site invented, as
     * `{ [section slug]: { [field key]: value } }`. Cleaned against the site's
     * own section definitions every way in and out, so a field the site no
     * longer defines has no value — see `lib/directory/custom-fields.ts`.
     */
    customValues: jsonb("custom_values").notNull().default({}),
    /** What kind of place it is, or null for none. Empties itself when the type is deleted. */
    typeId: varchar("type_id", { length: 36 }).references(
      () => directoryListingTypes.id,
      { onDelete: "set null" }
    ),
    /** The one-off importer uses these to update the same old listing on reruns. */
    sourceType: varchar("source_type", { length: 60 }),
    sourceId: varchar("source_id", { length: 255 }),
    /**
     * Set the first time it is published and kept, so a newsletter can tell a
     * new listing from one made long ago (`drizzle/0191_cms_newsletters.sql`).
     * Null for a draft, and for one a script put in: `listingWentUpAt` reads both.
     */
    firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    // One address, one listing — **within a site**. Two sites each having a
    // `joes-diner` is ordinary, and refusing it is what stopped one deployment
    // running two directories.
    uniqueIndex("ux_directory_listings_workspace_slug").on(
      table.workspaceId,
      table.slug
    ),
    uniqueIndex("ux_directory_listings_workspace_source")
      .on(table.workspaceId, table.sourceType, table.sourceId)
      .where(
        sql`${table.sourceType} IS NOT NULL AND ${table.sourceId} IS NOT NULL`
      ),
    index("ix_directory_listings_workspace_status").on(
      table.workspaceId,
      table.status
    ),
    index("ix_directory_listings_created_at").on(table.createdAt),
    index("ix_directory_listings_first_published").on(
      table.workspaceId,
      table.status,
      table.firstPublishedAt
    ),
    index("ix_directory_listings_workspace_updated").on(
      table.workspaceId,
      table.updatedAt
    ),
    index("ix_directory_listings_title").on(table.title),
    index("ix_directory_listings_type").on(table.typeId),
    check(
      "directory_listings_status_check",
      sql`${table.status} IN ('draft', 'published', 'closed')`
    ),
    check(
      "directory_listings_rating_check",
      sql`${table.rating} IS NULL OR ${table.rating} BETWEEN 0 AND 5`
    ),
    check(
      "directory_listings_coordinates_check",
      sql`(${table.latitude} IS NULL AND ${table.longitude} IS NULL) OR (${table.latitude} IS NOT NULL AND ${table.longitude} IS NOT NULL AND ${table.latitude} BETWEEN -90 AND 90 AND ${table.longitude} BETWEEN -180 AND 180)`
    ),
    index("ix_directory_listings_workspace_coordinates")
      .on(table.workspaceId, table.latitude, table.longitude)
      .where(
        sql`${table.latitude} IS NOT NULL AND ${table.longitude} IS NOT NULL`
      ),
  ]
)

export type DirectoryListingRow = typeof directoryListings.$inferSelect

/**
 * Extra fields a site invented for its own listings, one row per section.
 *
 * The fields live in the row's own jsonb rather than a table of their own:
 * they are only ever read as a whole section, never queried across sections,
 * and a table would buy nothing but a join. What they may contain is decided
 * in one place, `lib/directory/custom-fields.ts`.
 */
export const directoryCustomSections = pgTable(
  "directory_custom_sections",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 80 }).notNull(),
    /**
     * Set once, from the name, and never changed after that. Every listing's
     * answers are stored under it, so a slug that moved would orphan them —
     * which is exactly what renaming a section must not do.
     */
    slug: varchar("slug", { length: 80 }).notNull(),
    /**
     * Whose fields these are, 'listing', 'event' (from 0158), 'job' (from
     * 0175), 'property' (from 0176) or 'post' (from 0184). Each kind is a list of its own, so a
     * listing's "Cuisine" never shows on an event.
     */
    kind: varchar("kind", { length: 20 }).notNull().default("listing"),
    /** 'stack', 'card' or 'two-column' — how this section's fields sit. */
    layout: varchar("layout", { length: 20 }).notNull().default("stack"),
    /** The section's field definitions. Cleaned on the way in and out. */
    fields: jsonb("fields").notNull().default([]),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_custom_sections_workspace_slug").on(
      table.workspaceId,
      table.slug
    ),
    index("ix_directory_custom_sections_workspace_order").on(
      table.workspaceId,
      table.displayOrder
    ),
    check(
      "directory_custom_sections_layout_check",
      sql`${table.layout} IN ('stack', 'card', 'two-column')`
    ),
    check(
      "directory_custom_sections_kind_check",
      sql`${table.kind} IN ('listing', 'event', 'job', 'property', 'post', 'person', 'tracker')`
    ),
  ]
)

export type DirectoryCustomSectionRow =
  typeof directoryCustomSections.$inferSelect

/**
 * Categories organise listings for browsing and filtering. One tree: a
 * category may sit under another, and deleting a parent re-hangs its children
 * on the deleted one's parent rather than orphaning them.
 */
export const categories = pgTable(
  "categories",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    /** The site whose tree this category is part of. */
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    /** Unique across this site's tree, so a category page has one address. */
    slug: varchar("slug", { length: 160 }).notNull(),
    description: varchar("description", { length: 500 }).notNull().default(""),
    /** The sentence search engines show under the category page's title. */
    metaDescription: varchar("meta_description", { length: 300 })
      .notNull()
      .default(""),
    /** A media-library URL, or empty. */
    featuredImage: varchar("featured_image", { length: 600 })
      .notNull()
      .default(""),
    /**
     * Null for a top-level category. No FK delete action on purpose: the
     * server re-parents children in the same transaction as the delete.
     */
    parentId: varchar("parent_id", { length: 36 }).$type<string | null>(),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_categories_workspace_slug").on(
      table.workspaceId,
      table.slug
    ),
    index("ix_categories_workspace_parent").on(
      table.workspaceId,
      table.parentId
    ),
  ]
)

export type CategoryRow = typeof categories.$inferSelect

/**
 * Which categories a piece of content is in. Polymorphic on purpose:
 * `contentType` is 'directory_listing' for a listing and 'post' for a
 * post (`server/posts/schema.ts`), so every content type shares this table
 * instead of getting a twin. Every count of a category's listings filters on
 * the listing type, so filing posts never changes those counts. `isPrimary` marks
 * the one category a listing's breadcrumb names; the server keeps it to at
 * most one per piece of content.
 */
export const categoryRelationships = pgTable(
  "category_relationships",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    /**
     * The site this row is on — the same one its category is on.
     *
     * Not strictly needed to keep sites apart: every read reaches these rows
     * through a listing or a category that has already named its site. It is
     * here so a site's rows are directly selectable and directly removable,
     * rather than only ever reachable by joining back through one of those.
     */
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    categoryId: varchar("category_id", { length: 36 })
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    contentType: varchar("content_type", { length: 40 }).notNull(),
    contentId: varchar("content_id", { length: 36 }).notNull(),
    isPrimary: boolean("is_primary").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("category_relationships_unique_key").on(
      table.categoryId,
      table.contentType,
      table.contentId
    ),
    index("ix_category_relationships_workspace_content").on(
      table.workspaceId,
      table.contentType,
      table.contentId
    ),
  ]
)

/** A listing's rows in this table. Posts use `POST_CONTENT_TYPE`. */
export const LISTING_CONTENT_TYPE = "directory_listing"

/**
 * A listing the public asked for, before an admin has agreed to it.
 *
 * Nothing here is a listing yet. It becomes one only when an admin approves it,
 * and the row then remembers which listing it turned into — so approving twice
 * cannot make two.
 *
 * The two-step status is the whole anti-spam design: a submission arrives as
 * `pending_verification` and is invisible to the admin until somebody clicks
 * the link in the email, which is what makes the address real. Only then does
 * it become `pending_review` and appear in the queue.
 */
export const directorySubmissions = pgTable(
  "directory_submissions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    /** The site whose form this was filled in on. It can become a listing on no other. */
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    businessName: varchar("business_name", { length: 200 }).notNull(),
    contactEmail: varchar("contact_email", { length: 255 }).notNull(),
    address: varchar("address", { length: 300 }).notNull().default(""),
    phone: varchar("phone", { length: 60 }).notNull().default(""),
    /** Capped at 2000, not 300: a maps or booking address is long and truncating one breaks it silently. */
    website: varchar("website", { length: 2000 }).notNull().default(""),
    description: varchar("description", { length: 2000 }).notNull().default(""),
    /** The categories the submitter picked, as ids — checked against this site's tree on approval. */
    categoryIds: jsonb("category_ids").notNull(),
    status: varchar("status", { length: 30 })
      .notNull()
      .default("pending_verification"),
    /**
     * The verification link's token, hashed. The plain token only ever exists
     * in the email — a database somebody can read must not let them verify
     * other people's submissions.
     */
    verifyTokenHash: varchar("verify_token_hash", { length: 128 }),
    verifyExpiresAt: timestamp("verify_expires_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    reviewedByUserId: varchar("reviewed_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    /** What it became. Set once, and the reason approving twice cannot make twins. */
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_directory_submissions_workspace_status").on(
      table.workspaceId,
      table.status
    ),
    index("ix_directory_submissions_workspace_created").on(
      table.workspaceId,
      table.createdAt
    ),
    // The verification link looks a row up by this and nothing else, so it is
    // the one column that has to be indexed on its own.
    index("ix_directory_submissions_verify_token").on(table.verifyTokenHash),
    check(
      "directory_submissions_status_check",
      sql`${table.status} IN ('pending_verification', 'pending_review', 'approved', 'rejected')`
    ),
  ]
)

export type DirectorySubmissionRow = typeof directorySubmissions.$inferSelect

/**
 * A business saying a listing is theirs.
 *
 * Claiming needs an account, so `userId` is not optional: an approved claim
 * hands somebody the ability to change a public page, and "whoever has this
 * email" is not a thing to hand that to. The address in `contactEmail` is the
 * *business's* address being proved, which is often not the account's.
 */
export const directoryClaims = pgTable(
  "directory_claims",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    /** The account that will own the listing. Gone with the account. */
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    contactEmail: varchar("contact_email", { length: 255 }).notNull(),
    claimantName: varchar("claimant_name", { length: 200 }).notNull(),
    roleTitle: varchar("role_title", { length: 120 }).notNull().default(""),
    phone: varchar("phone", { length: 60 }).notNull().default(""),
    message: varchar("message", { length: 1000 }).notNull().default(""),
    proofUrl: varchar("proof_url", { length: 2000 }).notNull().default(""),
    /**
     * Whether the address they are proving is at the same domain as the
     * listing's own website — worked out once, when the claim is made, so the
     * admin reads an answer instead of comparing two strings by eye.
     *
     * **A mismatch is not a refusal.** Plenty of real owners use a Gmail
     * address. It is a flag, not a gate.
     */
    emailDomainMatches: boolean("email_domain_matches")
      .notNull()
      .default(false),
    status: varchar("status", { length: 30 })
      .notNull()
      .default("pending_verification"),
    verifyTokenHash: varchar("verify_token_hash", { length: 128 }),
    verifyExpiresAt: timestamp("verify_expires_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    reviewedByUserId: varchar("reviewed_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    // **One approved claim per listing, enforced by the database.** Two people
    // both being told they own a page is not something to leave to a check the
    // application does before writing.
    uniqueIndex("ux_directory_claims_approved_listing")
      .on(table.listingId)
      .where(sql`${table.status} = 'approved'`),
    index("ix_directory_claims_workspace_status").on(
      table.workspaceId,
      table.status
    ),
    index("ix_directory_claims_user").on(table.userId, table.status),
    index("ix_directory_claims_verify_token").on(table.verifyTokenHash),
    check(
      "directory_claims_status_check",
      sql`${table.status} IN ('pending_verification', 'pending_review', 'approved', 'rejected')`
    ),
  ]
)

export type DirectoryClaimRow = typeof directoryClaims.$inferSelect

/**
 * A change an owner wants made to their listing, waiting for an admin.
 *
 * The proposed values are held here rather than written to the listing, which
 * is the whole point: an owner never edits the public page directly. `changes`
 * holds only the fields they are allowed to touch, cleaned by the same cleaners
 * the admin form uses before it is ever applied.
 */
export const directoryOwnerEditRequests = pgTable(
  "directory_owner_edit_requests",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    claimId: varchar("claim_id", { length: 36 })
      .notNull()
      .references(() => directoryClaims.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    /** { title?, metaDescription?, featuredImage?, gallery?, contactLinks?, body?, hours?, customValues?, categoryId? } and nothing else. */
    changes: jsonb("changes").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    reviewedByUserId: varchar("reviewed_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_directory_edit_requests_workspace_status").on(
      table.workspaceId,
      table.status
    ),
    index("ix_directory_edit_requests_listing").on(table.listingId),
    check(
      "directory_edit_requests_status_check",
      sql`${table.status} IN ('pending', 'approved', 'rejected')`
    ),
  ]
)

export type DirectoryOwnerEditRequestRow =
  typeof directoryOwnerEditRequests.$inferSelect

/**
 * What a site says to the public about claiming, and whether it offers it.
 *
 * One row per site, and a site with no row gets the defaults — which is every
 * site until an admin saves something, so this ships changing nothing that is
 * already written down.
 *
 * **It is a table of this app's own and not `WorkspaceSettings`.** That type
 * lives in a shell file, and an app that adds a field to it has forked the
 * shell and will conflict on every future merge.
 */
export const directorySettings = pgTable(
  "directory_settings",
  {
    /** One row per site, so the site is the key. */
    workspaceId: varchar("workspace_id", { length: 36 })
      .primaryKey()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** Whether a visitor is offered the claim button at all. */
    claimsEnabled: boolean("claims_enabled").notNull().default(true),
    /** Whether owners may publish this site's listing badge on other websites. */
    badgesEnabled: boolean("badges_enabled").notNull().default(false),
    /** Empty means "use the built-in wording", so a cleared box is not a blank page. */
    claimButtonLabel: varchar("claim_button_label", { length: 80 })
      .notNull()
      .default(""),
    claimPendingMessage: varchar("claim_pending_message", { length: 300 })
      .notNull()
      .default(""),
    claimApprovedMessage: varchar("claim_approved_message", { length: 300 })
      .notNull()
      .default(""),
    /** Null means the reader supplies the current built-in directory default. */
    pageSize: integer("page_size"),
    defaultSort: varchar("default_sort", { length: 20 }),
    browseTitle: varchar("browse_title", { length: 120 }),
    browseIntro: varchar("browse_intro", { length: 500 }),
    featuredFirst: boolean("featured_first"),
    geocodingApiKeyEncrypted: varchar("geocoding_api_key_encrypted", {
      length: 700,
    }),
    /** Whether the browse page offers the map view at all. Off to start with. */
    mapEnabled: boolean("map_enabled").notNull().default(false),
    /**
     * Whether a row of category cards sits at the top of the browse page. Off
     * to start with, so no existing site gains one by this shipping.
     */
    browseCategoriesEnabled: boolean("browse_categories_enabled")
      .notNull()
      .default(false),
    /** 'top-level' or 'picked' — which categories that row shows. */
    browseCategorySource: varchar("browse_category_source", { length: 20 })
      .notNull()
      .default("top-level"),
    /** The chosen categories for that row, in the admin's order. */
    browsePickedCategoryIds: jsonb("browse_picked_category_ids")
      .notNull()
      .default([]),
    /**
     * The parent category whose children are a listing's neighbourhood label.
     *
     * Null for every site that has not picked one, and a site with none draws
     * no labels. Deleting that category empties this rather than leaving a
     * pointer to something that is gone.
     */
    neighbourhoodCategoryId: varchar("neighbourhood_category_id", {
      length: 36,
    }).references(() => categories.id, { onDelete: "set null" }),
    /**
     * The Google key the visitor's browser uses to draw the map. Separate from
     * the geocoding key above on purpose: a browser key is restricted to a
     * website address, and a key restricted that way is refused by the
     * server-side Geocoding API, so one key would have to be left unrestricted.
     */
    mapDisplayKeyEncrypted: varchar("map_display_key_encrypted", {
      length: 700,
    }),
    /**
     * Whether a post's own page draws its cover image. The cards that lead to
     * the post draw it either way, so turning this off removes one picture
     * from one page rather than the post's photo.
     */
    postCoverImage: boolean("post_cover_image").notNull().default(true),
    /**
     * Whether a listing that somebody looks after shows "Message the owner".
     * Off until an admin switches it on, from migration 0127.
     */
    ownerMessagesEnabled: boolean("owner_messages_enabled")
      .notNull()
      .default(false),
    /**
     * The zone an event's clock times are read in, like 'America/Toronto'.
     * Events store "Saturday 6pm", and this says where that 6pm is.
     */
    timeZone: varchar("time_zone", { length: 64 })
      .notNull()
      .default("America/Toronto"),
    /** Whether a job must show its pay before it can be sent or published, from 0175. */
    jobPayRequired: boolean("job_pay_required").notNull().default(true),
    /** The titles and intros typed for the pages in `lib/directory/page-words.ts`, from 0193. */
    pageWords: jsonb("page_words").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      "directory_settings_browse_category_source_check",
      sql`${table.browseCategorySource} IN ('top-level', 'picked')`
    ),
  ]
)

export type DirectorySettingsRow = typeof directorySettings.$inferSelect

/** A named folder of listings saved by one account on one site. */
export const directorySaveCollections = pgTable(
  "directory_save_collections",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 80 }).notNull(),
    /** Private until its owner explicitly shares this one list. */
    isPublic: boolean("is_public").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_save_collections_site_user_name").on(
      table.workspaceId,
      table.userId,
      sql`lower(${table.name})`
    ),
    index("ix_directory_save_collections_user_created").on(
      table.userId,
      table.createdAt
    ),
  ]
)

export type DirectorySaveCollectionRow =
  typeof directorySaveCollections.$inferSelect

/**
 * One listing, or one property, in one saved collection. The repeated site
 * and user keep every read direct. Exactly one of `listingId` and
 * `propertyId` is set, and a check in the database holds it. The property's
 * foreign key lives in `drizzle/0181_cms_real_estate_saves_alerts_featured.sql`
 * only, because the real estate schema already imports this file.
 */
export const directorySaveItems = pgTable(
  "directory_save_items",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    collectionId: varchar("collection_id", { length: 36 })
      .notNull()
      .references(() => directorySaveCollections.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "cascade" }
    ),
    /** A saved property (real estate, Part 39). Deleting the property deletes this row. */
    propertyId: varchar("property_id", { length: 36 }),
    /** A saved person (people, Part 37). Deleting them deletes this row. */
    personId: varchar("person_id", { length: 36 }),
    /** A saved City tracker place (city-tracker, Part 46). Deleting it deletes this row. */
    trackerPlaceId: varchar("tracker_place_id", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_save_items_collection_listing").on(
      table.collectionId,
      table.listingId
    ),
    uniqueIndex("ux_directory_save_items_collection_property").on(
      table.collectionId,
      table.propertyId
    ),
    uniqueIndex("ux_directory_save_items_collection_person").on(
      table.collectionId,
      table.personId
    ),
    uniqueIndex("ux_directory_save_items_collection_tracker_place").on(
      table.collectionId,
      table.trackerPlaceId
    ),
    index("ix_directory_save_items_tracker_place")
      .on(table.trackerPlaceId)
      .where(sql`${table.trackerPlaceId} IS NOT NULL`),
    index("ix_directory_save_items_person")
      .on(table.personId)
      .where(sql`${table.personId} IS NOT NULL`),
    index("ix_directory_save_items_property")
      .on(table.propertyId)
      .where(sql`${table.propertyId} IS NOT NULL`),
    check(
      "directory_save_items_subject_check",
      sql`num_nonnulls(${table.listingId}, ${table.propertyId}, ${table.personId}, ${table.trackerPlaceId}) = 1`
    ),
    index("ix_directory_save_items_site_listing").on(
      table.workspaceId,
      table.listingId
    ),
    index("ix_directory_save_items_user_created").on(
      table.userId,
      table.createdAt
    ),
  ]
)

/**
 * A site's one-time paid placement offer. Stripe receives the price from this
 * row. `kind` says whether it sells spots on listings or on events, from
 * `drizzle/0093_cms_featured_events.sql`, or on deals since
 * `drizzle/0168_cms_featured_deals.sql`. An event's spot lasts until the
 * event ends, so an event plan has no days. A deal plan has days, and its
 * spot also ends when the deal does, whichever comes first. A property plan,
 * since `drizzle/0181_cms_real_estate_saves_alerts_featured.sql`, has days
 * the same way, and its spot also ends when the property does.
 *
 * `categoryId` names the one category the plan puts a listing at the top of,
 * from `drizzle/0111_cms_featured_category.sql`. Null is the whole directory,
 * which is what every plan sold before that file.
 */
export const directoryFeaturedPlans = pgTable(
  "directory_featured_plans",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** 'listing', 'event', 'deal', 'property' or 'person'. Fixed when the plan is made. */
    kind: varchar("kind", { length: 20 }).notNull().default("listing"),
    name: varchar("name", { length: 120 }).notNull(),
    description: varchar("description", { length: 500 }).notNull().default(""),
    priceCents: integer("price_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("usd"),
    /** A listing, deal, property or person plan's days. Null on an event plan. */
    durationDays: integer("duration_days"),
    /**
     * The one category this plan sells the top of, or null for the whole
     * directory. No foreign key: see `drizzle/0111_cms_featured_category.sql`
     * for why a delete must not reach this column.
     */
    categoryId: varchar("category_id", { length: 36 }).$type<string | null>(),
    /** How many spots that category sells at once. Null when there is no category. */
    categorySpots: integer("category_spots"),
    priority: integer("priority").notNull().default(0),
    active: boolean("active").notNull().default(true),
    /**
     * Charges every month until the owner cancels, instead of once. A
     * monthly plan has no days. Listing plans only.
     */
    renewsMonthly: boolean("renews_monthly").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_directory_featured_plans_site_active").on(
      table.workspaceId,
      table.active,
      table.createdAt
    ),
    check("directory_featured_plans_price_check", sql`${table.priceCents} > 0`),
    check(
      "directory_featured_plans_duration_check",
      sql`(${table.kind} = 'listing' AND ${table.renewsMonthly} AND ${table.durationDays} IS NULL) OR (${table.kind} = 'listing' AND NOT ${table.renewsMonthly} AND ${table.durationDays} BETWEEN 1 AND 3650) OR (${table.kind} = 'event' AND NOT ${table.renewsMonthly} AND ${table.durationDays} IS NULL) OR (${table.kind} IN ('deal', 'property', 'person') AND NOT ${table.renewsMonthly} AND ${table.durationDays} BETWEEN 1 AND 3650)`
    ),
    check(
      "directory_featured_plans_kind_check",
      sql`${table.kind} IN ('listing', 'event', 'deal', 'property', 'person')`
    ),
    index("ix_directory_featured_plans_category").on(
      table.workspaceId,
      table.categoryId
    ),
    check(
      "directory_featured_plans_category_check",
      sql`(${table.categoryId} IS NULL AND ${table.categorySpots} IS NULL) OR (${table.kind} IN ('listing', 'property') AND ${table.categoryId} IS NOT NULL AND ${table.categorySpots} IS NOT NULL AND ${table.categorySpots} BETWEEN 1 AND 100)`
    ),
  ]
)

export type DirectoryFeaturedPlanRow =
  typeof directoryFeaturedPlans.$inferSelect

/**
 * One Stripe Checkout reservation for a listing, for an event since
 * `drizzle/0093_cms_featured_events.sql`, or for a deal since
 * `drizzle/0168_cms_featured_deals.sql`, or for a property since
 * `drizzle/0181_cms_real_estate_saves_alerts_featured.sql`. Exactly one of
 * `listingId`, `eventId`, `promotionId` and `propertyId` is set, and a
 * check in the database holds it. The event's, the deal's and the property's
 * foreign keys live in the SQL only, because those schemas already import
 * this file.
 *
 * It is written before Stripe is called. Parallel requests therefore share
 * one idempotency key and one session, while the snapshots keep a retry
 * byte-for-byte stable if the first request stopped before saving Stripe's ID.
 */
export const directoryFeaturedCheckouts = pgTable(
  "directory_featured_checkouts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "restrict" }
    ),
    /** Deleting the event is refused while this row is open. */
    eventId: varchar("event_id", { length: 36 }),
    /** The deal. Deleting it is refused while this row is open. */
    promotionId: varchar("promotion_id", { length: 36 }),
    /** The property (real estate). Deleting it is refused while this row is open. */
    propertyId: varchar("property_id", { length: 36 }),
    /** The person, with their own claim. Their foreign keys live in the SQL. */
    personId: varchar("person_id", { length: 36 }),
    /** The listing's claim it was bought through. Null on a person's, which has `personClaimId`. */
    claimId: varchar("claim_id", { length: 36 }).references(
      () => directoryClaims.id,
      { onDelete: "cascade" }
    ),
    personClaimId: varchar("person_claim_id", { length: 36 }),
    buyerUserId: varchar("buyer_user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    planId: varchar("plan_id", { length: 36 })
      .notNull()
      .references(() => directoryFeaturedPlans.id, { onDelete: "restrict" }),
    priceCents: integer("price_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    /** Null for an event, whose spot ends when the event does. */
    durationDays: integer("duration_days"),
    /**
     * The category this reservation is holding a spot in, or null for the
     * whole directory. Copied from the plan when the row is written, so a
     * later edit to the plan cannot move a payment to another category.
     */
    categoryId: varchar("category_id", { length: 36 }).$type<string | null>(),
    /** Copied from the plan, so a switched plan cannot change a sale already started. */
    renewsMonthly: boolean("renews_monthly").notNull().default(false),
    productName: varchar("product_name", { length: 400 }).notNull(),
    customerEmail: varchar("customer_email", { length: 255 }).notNull(),
    successUrl: varchar("success_url", { length: 2000 }).notNull(),
    cancelUrl: varchar("cancel_url", { length: 2000 }).notNull(),
    stripeSessionId: varchar("stripe_session_id", { length: 255 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_featured_checkouts_listing").on(
      table.workspaceId,
      table.listingId
    ),
    uniqueIndex("ux_directory_featured_checkouts_event").on(
      table.workspaceId,
      table.eventId
    ),
    uniqueIndex("ux_directory_featured_checkouts_promotion").on(
      table.workspaceId,
      table.promotionId
    ),
    uniqueIndex("ux_directory_featured_checkouts_property").on(
      table.workspaceId,
      table.propertyId
    ),
    uniqueIndex("ux_directory_featured_checkouts_session").on(
      table.stripeSessionId
    ),
    index("ix_directory_featured_checkouts_plan").on(table.planId),
    check(
      "directory_featured_checkouts_subject_check",
      sql`num_nonnulls(${table.listingId}, ${table.eventId}, ${table.promotionId}, ${table.propertyId}, ${table.personId}) = 1`
    ),
    uniqueIndex("ux_directory_featured_checkouts_person").on(
      table.workspaceId,
      table.personId
    ),
    check(
      "directory_featured_checkouts_claim_check",
      sql`num_nonnulls(${table.claimId}, ${table.personClaimId}) = 1 AND (${table.personId} IS NULL) = (${table.personClaimId} IS NULL)`
    ),
    index("ix_directory_featured_checkouts_category").on(
      table.workspaceId,
      table.categoryId,
      table.createdAt
    ),
    check(
      "directory_featured_checkouts_category_check",
      sql`${table.categoryId} IS NULL OR ${table.listingId} IS NOT NULL OR ${table.propertyId} IS NOT NULL`
    ),
  ]
)

/**
 * A completed paid placement. Expiry is always checked against the clock when
 * read. Exactly one of `listingId`, `eventId`, `promotionId` and `propertyId`
 * is set. An event's `endsAt` is the moment the event ends, moved with it
 * when its day or time changes. A deal's `endsAt` is the earlier of
 * `paidEndsAt` and the moment the deal ends, worked out again whenever the
 * deal's end moves. A property's is the earlier of `paidEndsAt` and the
 * property's own end, set again by the real estate background step.
 */
export const directoryFeaturedEntitlements = pgTable(
  "directory_featured_entitlements",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "cascade" }
    ),
    /** Deleting the event deletes this row, the same as a listing's. */
    eventId: varchar("event_id", { length: 36 }),
    /** The deal. Deleting it deletes this row, the same as an event's. */
    promotionId: varchar("promotion_id", { length: 36 }),
    /** The property (real estate). Deleting it deletes this row. */
    propertyId: varchar("property_id", { length: 36 }),
    /**
     * A deal's or a property's spot only: when its paid days alone run out.
     * `endsAt` is this or the end of the deal or the property, whichever
     * comes first. Null on every other spot.
     */
    paidEndsAt: timestamp("paid_ends_at", { withTimezone: true }),
    /** The person, with their own claim. Their foreign keys live in the SQL. */
    personId: varchar("person_id", { length: 36 }),
    /** The listing's claim it was bought through. Null on a person's, which has `personClaimId`. */
    claimId: varchar("claim_id", { length: 36 }).references(
      () => directoryClaims.id,
      { onDelete: "cascade" }
    ),
    personClaimId: varchar("person_claim_id", { length: 36 }),
    buyerUserId: varchar("buyer_user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    planId: varchar("plan_id", { length: 36 })
      .notNull()
      .references(() => directoryFeaturedPlans.id, { onDelete: "restrict" }),
    stripeSessionId: varchar("stripe_session_id", { length: 255 }).notNull(),
    stripePaymentIntentId: varchar("stripe_payment_intent_id", { length: 255 }),
    amountTotal: integer("amount_total").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    /**
     * The category this spot was bought for, or null for the whole directory.
     * Read by every public sort: a category spot leads that category's page
     * and sorts normally everywhere else.
     */
    categoryId: varchar("category_id", { length: 36 }).$type<string | null>(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    reminderThresholdDays: integer("reminder_threshold_days"),
    reminderClaimedAt: timestamp("reminder_claimed_at", { withTimezone: true }),
    revokedByUserId: varchar("revoked_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokeNote: varchar("revoke_note", { length: 500 }).notNull().default(""),
    /** A monthly spot's Stripe subscription. Null on a one-off spot. */
    stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
    /**
     * When a monthly spot's last paid month runs out. `endsAt` is three days
     * later while it still renews, which is the grace a declined card gets.
     */
    paidThrough: timestamp("paid_through", { withTimezone: true }),
    /**
     * Where a monthly spot's renewal stands: 'on', 'cancelled' (runs to
     * `paidThrough`, then stops) or 'ended'. Null on a one-off spot.
     */
    renewal: varchar("renewal", { length: 20 }).$type<FeaturedRenewal | null>(),
    /** When the background check last asked Stripe about it. */
    renewalCheckedAt: timestamp("renewal_checked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_featured_entitlements_session").on(
      table.stripeSessionId
    ),
    uniqueIndex("ux_directory_featured_entitlements_payment_intent")
      .on(table.stripePaymentIntentId)
      .where(sql`${table.stripePaymentIntentId} IS NOT NULL`),
    index("ix_directory_featured_entitlements_listing_active").on(
      table.workspaceId,
      table.listingId,
      table.status,
      table.endsAt
    ),
    index("ix_directory_featured_entitlements_event_active").on(
      table.eventId,
      table.status,
      table.endsAt
    ),
    index("ix_directory_featured_entitlements_promotion_active").on(
      table.promotionId,
      table.status,
      table.endsAt
    ),
    index("ix_directory_featured_entitlements_property_active").on(
      table.propertyId,
      table.status,
      table.endsAt
    ),
    check(
      "directory_featured_entitlements_subject_check",
      sql`num_nonnulls(${table.listingId}, ${table.eventId}, ${table.promotionId}, ${table.propertyId}, ${table.personId}) = 1`
    ),
    check(
      "directory_featured_entitlements_claim_check",
      sql`num_nonnulls(${table.claimId}, ${table.personClaimId}) = 1 AND (${table.personId} IS NULL) = (${table.personClaimId} IS NULL)`
    ),
    index("ix_directory_featured_entitlements_person_active").on(
      table.personId,
      table.status,
      table.endsAt
    ),
    check(
      "directory_featured_entitlements_paid_ends_check",
      sql`(${table.promotionId} IS NULL AND ${table.propertyId} IS NULL) = (${table.paidEndsAt} IS NULL)`
    ),
    index("ix_directory_featured_entitlements_category_active").on(
      table.workspaceId,
      table.categoryId,
      table.status,
      table.endsAt
    ),
    check(
      "directory_featured_entitlements_category_check",
      sql`${table.categoryId} IS NULL OR ${table.listingId} IS NOT NULL OR ${table.propertyId} IS NOT NULL`
    ),
    check(
      "directory_featured_entitlements_status_check",
      sql`${table.status} IN ('active', 'revoked')`
    ),
    uniqueIndex("ux_directory_featured_entitlements_subscription")
      .on(table.stripeSubscriptionId)
      .where(sql`${table.stripeSubscriptionId} IS NOT NULL`),
    index("ix_directory_featured_entitlements_renewal")
      .on(table.renewal, table.paidThrough)
      .where(sql`${table.renewal} IN ('on', 'cancelled')`),
    check(
      "directory_featured_entitlements_renewal_check",
      sql`(${table.stripeSubscriptionId} IS NULL AND ${table.renewal} IS NULL AND ${table.paidThrough} IS NULL) OR (${table.stripeSubscriptionId} IS NOT NULL AND ${table.renewal} IN ('on', 'cancelled', 'ended') AND ${table.paidThrough} IS NOT NULL AND ${table.listingId} IS NOT NULL)`
    ),
  ]
)

/** Where a monthly featured spot's renewal stands. */
export type FeaturedRenewal = "on" | "cancelled" | "ended"

/** One outreach attempt. The unique listing/address pair makes a second send impossible. */
export const directoryClaimOutreach = pgTable(
  "directory_claim_outreach",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    toEmail: varchar("to_email", { length: 255 }).notNull(),
    /** 'claim' asks them to claim the listing, 'property' to post its properties (`real-estate.md`). */
    kind: varchar("kind", { length: 10 }).notNull().default("claim"),
    status: varchar("status", { length: 20 }).notNull(),
    error: varchar("error", { length: 500 }).notNull().default(""),
    sentByUserId: varchar("sent_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_claim_outreach_listing_email").on(
      table.listingId,
      table.toEmail,
      table.kind
    ),
    index("ix_directory_claim_outreach_site_created").on(
      table.workspaceId,
      table.createdAt
    ),
    check(
      "directory_claim_outreach_status_check",
      sql`${table.status} IN ('sending', 'sent', 'failed')`
    ),
    check(
      "directory_claim_outreach_kind_check",
      sql`${table.kind} IN ('claim', 'property')`
    ),
  ]
)

/** An address that opted out stays out across every site in this deployment. */
export const directoryClaimOutreachOptOuts = pgTable(
  "directory_claim_outreach_opt_outs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_claim_outreach_opt_out_email").on(
      sql`lower(${table.email})`
    ),
  ]
)

/**
 * A problem a visitor spotted on a listing, an event, a deal or a job. Exactly
 * one of their ids is set, and a check in the database holds it.
 *
 * A report is a tip-off and nothing more. It is never shown to the public, it
 * never changes the listing by itself, and it needs no account — the person
 * who drove to a bakery the site said was open on Sunday is the one most
 * likely to know, and they have no reason to have signed up.
 *
 * `reporterEmail` is optional and exists so an admin can ask a follow-up
 * question by hand. Nothing is sent to it automatically, so a report is never
 * a way of making the site's sender email a stranger.
 *
 * Every foreign key cascades. A report about a listing or event that has been
 * deleted, or on a site that has been deleted, is a row nobody can act on.
 */
export const directoryListingReports = pgTable(
  "directory_listing_reports",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "cascade" }
    ),
    /**
     * The event, for a report about one. Its foreign key to `events` lives in
     * migration 0092 rather than here, because the events schema imports this
     * file and a reference back would make the two import each other.
     */
    eventId: varchar("event_id", { length: 36 }),
    /**
     * The deal, for a report about one, from migration 0100. Its foreign key
     * to `promotions` lives in the SQL for the same reason as the event's.
     */
    promotionId: varchar("promotion_id", { length: 36 }),
    /** The job, for a report about one, from migration 0175, linked in the SQL as the two above are. */
    jobId: varchar("job_id", { length: 36 }),
    /** The property, for a report about one, from migration 0179, linked in the SQL as the three above are. */
    propertyId: varchar("property_id", { length: 36 }),
    /** The person, for a report about one, from migration 0187, linked in the SQL as the four above are. */
    personId: varchar("person_id", { length: 36 }),
    /** The City tracker place, for a report about one, from migration 0189, linked in the SQL as the five above are. */
    trackerPlaceId: varchar("tracker_place_id", { length: 36 }),
    /** One of the fixed reasons in `lib/directory/report-reasons.ts`. */
    reason: varchar("reason", { length: 30 }).notNull(),
    note: varchar("note", { length: 1000 }).notNull().default(""),
    /** Empty unless they chose to give one, which is most of the time. */
    reporterEmail: varchar("reporter_email", { length: 255 })
      .notNull()
      .default(""),
    /** 'open', 'fixed' or 'dismissed'. */
    status: varchar("status", { length: 20 }).notNull().default("open"),
    closedByUserId: varchar("closed_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /** Sent by the listing's own owner, who can only say it closed for good (0197). One open at a time. */
    fromOwner: boolean("from_owner").notNull().default(false),
    /** When the owner said the page is right as it is (0197). The report stays open for the admin. */
    ownerSaysRightAt: timestamp("owner_says_right_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_listing_reports_owner_closed")
      .on(table.listingId)
      .where(sql`${table.fromOwner} AND ${table.status} = 'open'`),
    index("ix_directory_listing_reports_workspace_status").on(
      table.workspaceId,
      table.status
    ),
    index("ix_directory_listing_reports_workspace_created").on(
      table.workspaceId,
      table.createdAt
    ),
    index("ix_directory_listing_reports_listing").on(table.listingId),
    index("ix_directory_listing_reports_event").on(table.eventId),
    index("ix_directory_listing_reports_promotion").on(table.promotionId),
    index("ix_directory_listing_reports_job").on(table.jobId),
    index("ix_directory_listing_reports_property").on(table.propertyId),
    index("ix_directory_listing_reports_person").on(table.personId),
    index("ix_directory_listing_reports_tracker_place").on(table.trackerPlaceId),
    check(
      "directory_listing_reports_subject_check",
      sql`num_nonnulls(${table.listingId}, ${table.eventId}, ${table.promotionId}, ${table.jobId}, ${table.propertyId}, ${table.personId}, ${table.trackerPlaceId}) = 1`
    ),
    check(
      "directory_listing_reports_reason_check",
      sql`(${table.listingId} IS NOT NULL AND ${table.reason} IN ('wrong_hours', 'wrong_contact', 'closed', 'other')) OR (${table.eventId} IS NOT NULL AND ${table.reason} IN ('wrong_time', 'cancelled', 'wrong_place', 'other')) OR (${table.promotionId} IS NOT NULL AND ${table.reason} IN ('not_honoured', 'ended', 'wrong_details', 'other')) OR (${table.jobId} IS NOT NULL AND ${table.reason} IN ('filled', 'wrong_details', 'fake', 'other')) OR (${table.propertyId} IS NOT NULL AND ${table.reason} IN ('gone', 'wrong_details', 'fake', 'unfair_wording', 'other')) OR (${table.personId} IS NOT NULL AND ${table.reason} IN ('wrong_details', 'not_here', 'take_down', 'other')) OR (${table.trackerPlaceId} IS NOT NULL AND ${table.reason} IN ('wrong_details', 'has_opened', 'not_closed', 'other'))`
    ),
    check(
      "directory_listing_reports_status_check",
      sql`${table.status} IN ('open', 'fixed', 'dismissed')`
    ),
  ]
)

export type DirectoryListingReportRow =
  typeof directoryListingReports.$inferSelect

/**
 * One message a visitor sent through the site to a listing's owner, from
 * migration 0127, or to a job's employer ("Ask about this job"), from 0175.
 * Exactly one of `listingId` and `jobId` is set.
 *
 * The site passes the message on by email and keeps this row as the record
 * that it did. The visitor's name, address and words are emptied 30 days after
 * the message was sent, and `textClearedAt` says when; the row stays.
 */
export const directoryOwnerMessages = pgTable(
  "directory_owner_messages",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 }).references(
      () => directoryListings.id,
      { onDelete: "cascade" }
    ),
    /** Its foreign key to `jobs` lives in the SQL, because the jobs schema imports this file. */
    jobId: varchar("job_id", { length: 36 }),
    /** Somebody with a claimed page (people, Part 54). Its foreign key lives in the SQL too. */
    personId: varchar("person_id", { length: 36 }),
    senderName: varchar("sender_name", { length: 120 }).notNull().default(""),
    senderEmail: varchar("sender_email", { length: 255 })
      .notNull()
      .default(""),
    message: varchar("message", { length: 2000 }).notNull().default(""),
    /** 'sent' or 'failed'. */
    status: varchar("status", { length: 10 }).notNull(),
    /** The email provider's own words when the send failed. Never shown to the visitor. */
    error: varchar("error", { length: 500 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    textClearedAt: timestamp("text_cleared_at", { withTimezone: true }),
    /** When whoever it is for marked it answered (0197). Null is still to answer. */
    answeredAt: timestamp("answered_at", { withTimezone: true }),
  },
  (table) => [
    index("ix_directory_owner_messages_workspace_created").on(
      table.workspaceId,
      table.createdAt
    ),
    index("ix_directory_owner_messages_listing").on(table.listingId),
    index("ix_directory_owner_messages_job").on(table.jobId),
    check(
      "directory_owner_messages_subject_check",
      sql`num_nonnulls(${table.listingId}, ${table.jobId}, ${table.personId}) = 1`
    ),
    check(
      "directory_owner_messages_status_check",
      sql`${table.status} IN ('sent', 'failed')`
    ),
  ]
)

/**
 * An address a listing, event, post, deal, job, property, category,
 * festival, post series or kind of post used to have, and the one it has now. Written by
 * `server/directory/old-addresses.ts` whenever a record's address changes; read
 * by the public pages only after the address they were asked for found nothing.
 * Migration 0129.
 */
export const oldAddresses = pgTable(
  "old_addresses",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** 'listing', 'event', 'post', 'promotion', 'job', 'property', 'category', 'festival', 'series', 'post-kind', 'person', 'person-role', 'tracker-place' or 'tracker-kind'. */
    kind: varchar("kind", { length: 20 }).notNull(),
    oldSlug: varchar("old_slug", { length: 160 }).notNull(),
    /** The record's address today, so every old address is one hop away. */
    currentSlug: varchar("current_slug", { length: 160 }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_old_addresses_site_kind_old").on(
      table.workspaceId,
      table.kind,
      table.oldSlug
    ),
    index("ix_old_addresses_site_kind_current").on(
      table.workspaceId,
      table.kind,
      table.currentSlug
    ),
    check(
      "old_addresses_kind_check",
      sql`${table.kind} IN ('listing', 'event', 'post', 'promotion', 'job', 'property', 'category', 'festival', 'series', 'post-kind', 'person', 'person-role', 'tracker-place', 'tracker-kind')`
    ),
    check(
      "old_addresses_not_itself_check",
      sql`${table.oldSlug} <> ${table.currentSlug}`
    ),
  ]
)

/**
 * The Listings dashboard's left page, one per site (Tyler, 18 Nov 2026:
 * "Cosolidate listings into one 3 panel dashboard"): what is written there,
 * its cover and its lock, the layout of Overview's widgets, and the
 * Dashboards block's hidden rows and their order. Shaped as the shell's
 * `automation_pages`, since every admin of the site shares it. The SQL is
 * `drizzle/0155_cms_listing_pages.sql`.
 */
export const directoryListingPages = pgTable("directory_listing_pages", {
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
  /** The Dashboards block's rows left out and their dragged order, and the header's dragged tabs (`ListingsSections`). */
  sections: jsonb("sections").$type<{ hidden?: unknown; order?: unknown; tabs?: unknown }>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
})

/**
 * Two listings an admin said are not the same place, so the Duplicates row
 * stops showing them. Stored once, the smaller id first. Migration 0163.
 */
export const directoryListingNotDuplicates = pgTable(
  "directory_listing_not_duplicates",
  {
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    firstListingId: varchar("first_listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    secondListingId: varchar("second_listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    decidedByUserId: varchar("decided_by_user_id", { length: 36 }).references(
      () => customShellUsers.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.workspaceId, table.firstListingId, table.secondListingId],
    }),
    index("ix_directory_listing_not_duplicates_second").on(table.secondListingId),
    check(
      "directory_listing_not_duplicates_order_check",
      sql`${table.firstListingId} < ${table.secondListingId}`
    ),
  ]
)

/**
 * The readers' choice vote (directory task 50; Tyler's picks, 13 Dec 2026):
 * an awards event such as "Best of Toronto 2026". Voting opens and closes at
 * a day and clock time in the site's time zone. The three stamps are claimed
 * by the background job before it acts, so two processes never do one step
 * twice. Migration 0169; the rules are `src/server/directory/awards.ts`.
 */
export const directoryAwards = pgTable(
  "directory_awards",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    /** The address part after /awards/, unique per vote on its site. */
    slug: varchar("slug", { length: 160 }).notNull(),
    /** A sentence or two under the title. Plain text. */
    intro: varchar("intro", { length: 1000 }).notNull().default(""),
    /** 'draft' or 'published'. A draft has no page and takes no ballots. */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    opensDate: varchar("opens_date", { length: 10 }).notNull(),
    opensTime: varchar("opens_time", { length: 5 }).notNull(),
    closesDate: varchar("closes_date", { length: 10 }).notNull(),
    closesTime: varchar("closes_time", { length: 5 }).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** When the "voting is open" emails to owners were claimed. */
    openingMailAt: timestamp("opening_mail_at", { withTimezone: true }),
    /** When the winners and finalists were written. Set once. */
    resultsAt: timestamp("results_at", { withTimezone: true }),
    /** When the result emails to owners were claimed. */
    resultsMailAt: timestamp("results_mail_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_awards_workspace_slug").on(table.workspaceId, table.slug),
    index("ix_directory_awards_workspace_status").on(table.workspaceId, table.status),
    check("directory_awards_status_check", sql`${table.status} IN ('draft', 'published')`),
    check(
      "directory_awards_closes_after_opens_check",
      sql`(${table.closesDate} || 'T' || ${table.closesTime}) > (${table.opensDate} || 'T' || ${table.opensTime})`
    ),
  ]
)

/**
 * One question of a vote, "Best patio", on one category: every published
 * listing in that category is on its ballot. A deleted category leaves the
 * question with nothing to vote for.
 */
export const directoryAwardQuestions = pgTable(
  "directory_award_questions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    awardId: varchar("award_id", { length: 36 })
      .notNull()
      .references(() => directoryAwards.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    categoryId: varchar("category_id", { length: 36 }).references(() => categories.id, {
      onDelete: "set null",
    }),
    /** Zero first, in the order the admin put them. */
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_directory_award_questions_award").on(table.awardId, table.position),
    check("directory_award_questions_position_check", sql`${table.position} >= 0`),
  ]
)

/** What a ballot holds: one listing picked in each question answered. */
export type AwardBallotPick = { questionId: string; listingId: string }

/**
 * A ballot sent and waiting for its email link. Nothing on it counts until
 * the link is tapped; the token's hash is cleared when it is.
 */
export const directoryAwardBallots = pgTable(
  "directory_award_ballots",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    awardId: varchar("award_id", { length: 36 })
      .notNull()
      .references(() => directoryAwards.id, { onDelete: "cascade" }),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    picks: jsonb("picks").$type<AwardBallotPick[]>().notNull(),
    /** The newsletter box, ticked. The contact is added when the link is tapped. */
    newsletter: boolean("newsletter").notNull().default(false),
    tokenHash: varchar("token_hash", { length: 128 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_award_ballots_token").on(table.tokenHash),
    index("ix_directory_award_ballots_award").on(table.awardId),
  ]
)

/**
 * A vote that counts, written when its ballot's link is tapped. One per email
 * per question, which the unique index holds: the first one confirmed stands.
 */
export const directoryAwardVotes = pgTable(
  "directory_award_votes",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    awardId: varchar("award_id", { length: 36 })
      .notNull()
      .references(() => directoryAwards.id, { onDelete: "cascade" }),
    questionId: varchar("question_id", { length: 36 })
      .notNull()
      .references(() => directoryAwardQuestions.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    ballotId: varchar("ballot_id", { length: 36 }).references(() => directoryAwardBallots.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_award_votes_question_email").on(table.questionId, table.email),
    index("ix_directory_award_votes_question_listing").on(table.questionId, table.listingId),
  ]
)

/**
 * The winner and finalists of each question, written once at closing. They
 * are the badges and are kept for good. `votes` is the count at closing,
 * which only the admin sees.
 */
export const directoryAwardPlaces = pgTable(
  "directory_award_places",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    awardId: varchar("award_id", { length: 36 })
      .notNull()
      .references(() => directoryAwards.id, { onDelete: "cascade" }),
    questionId: varchar("question_id", { length: 36 })
      .notNull()
      .references(() => directoryAwardQuestions.id, { onDelete: "cascade" }),
    listingId: varchar("listing_id", { length: 36 })
      .notNull()
      .references(() => directoryListings.id, { onDelete: "cascade" }),
    /** 'winner' or 'finalist'. */
    place: varchar("place", { length: 20 }).notNull(),
    votes: integer("votes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_directory_award_places_question_listing").on(table.questionId, table.listingId),
    index("ix_directory_award_places_listing").on(table.workspaceId, table.listingId),
    check("directory_award_places_place_check", sql`${table.place} IN ('winner', 'finalist')`),
    check("directory_award_places_votes_check", sql`${table.votes} > 0`),
  ]
)
