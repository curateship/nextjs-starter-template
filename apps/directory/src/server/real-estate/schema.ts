import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core"

import { categories, directoryListings, directoryListingTypes } from "@/server/directory/schema"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * Each site's real estate (task real-estate/01). The matching SQL is
 * `drizzle/0176_cms_real_estate.sql`.
 *
 * One record is a "property" on screen. The tables and files say "real
 * estate", because `property-rows.tsx` already means a field's line.
 */

/** A photo sent with the public form: where it is stored, and what the library needs to know once it is approved. */
export type RealEstateUpload = { path: string; url: string; name: string; type: string; size: number }

/** A kind of property, such as House or Condo: a name and a colour, one list per site. */
export const realEstateKinds = pgTable(
  "real_estate_kinds",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 60 }).notNull(),
    color: varchar("color", { length: 20 }).notNull().default("slate"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("ux_real_estate_kinds_workspace_name").on(table.workspaceId, sql`lower(${table.name})`)]
)

/**
 * A property, or a poster's change to one. A change is a row of its own whose
 * `changesPropertyId` names the live property, so the live one stays exactly
 * as it was until an admin approves the change, and Waiting is one list.
 * **Every read that is about properties, and not about what waits, leaves
 * changes out** with `isNull(siteRealEstate.changesPropertyId)`; a public read
 * asks for `active` or `ended`, which the database never lets a change be.
 */
export const siteRealEstate = pgTable(
  "real_estate_properties",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** 'sale' or 'rent'. */
    deal: varchar("deal", { length: 10 }).notNull().default("sale"),
    title: varchar("title", { length: 200 }).notNull(),
    /** The address part after /real-estate/, unique per site. Empty on a change. */
    slug: varchar("slug", { length: 160 }).notNull().default(""),
    /** The write-up. Plain text. Blank lines make paragraphs. */
    description: text("description").notNull().default(""),
    kindId: varchar("kind_id", { length: 36 }).references(() => realEstateKinds.id, { onDelete: "set null" }),
    /**
     * Cents: the asking price, or one month's rent. A building's is its
     * cheapest free unit's rent, written whenever its units are saved. Null
     * for no price, which nobody can publish.
     */
    priceCents: bigint("price_cents", { mode: "number" }),
    /**
     * The price before the last drop, and when it dropped (Part 30). Both are
     * empty when the last change was not a drop. `price-changes.ts` writes them.
     */
    priceWasCents: bigint("price_was_cents", { mode: "number" }),
    priceDroppedAt: timestamp("price_dropped_at", { withTimezone: true }),
    /**
     * How many enquiries, viewing bookings and rental applications were deleted
     * after their days (Parts 32, 36 and 37). The people are gone and the
     * number stays.
     */
    enquiriesForgotten: integer("enquiries_forgotten").notNull().default(0),
    viewingsForgotten: integer("viewings_forgotten").notNull().default(0),
    applicationsForgotten: integer("applications_forgotten").notNull().default(0),
    /** 0 is a studio. Null for land, a shop, or nobody has said. */
    beds: integer("beds"),
    /** Halves count, such as 2.5. */
    baths: numeric("baths", { precision: 4, scale: 1, mode: "number" }),
    sizeSqft: integer("size_sqft"),
    /** The property's own street address, and its unit when it has one. */
    address: varchar("address", { length: 300 }).notNull().default(""),
    unit: varchar("unit", { length: 40 }).notNull().default(""),
    /** Where the address is, looked up once it is saved. */
    latitude: numeric("latitude", { precision: 9, scale: 6, mode: "number" }),
    longitude: numeric("longitude", { precision: 10, scale: 6, mode: "number" }),
    /** The address last looked up, found or not, so it is never asked twice. */
    locatedFor: varchar("located_for", { length: 300 }),
    /** One of the site's neighbourhoods, a child of the category Settings names for them (Part 18). */
    neighbourhoodId: varchar("neighbourhood_id", { length: 36 }).references(() => categories.id, { onDelete: "set null" }),
    /** "Hide the exact address" (Part 19): visitors read the street with no number. */
    hideAddress: boolean("hide_address").notNull().default(false),
    /** Where a hidden property's marker is drawn: near the door, never on it, and saved so it never moves. */
    shownLatitude: numeric("shown_latitude", { precision: 9, scale: 6, mode: "number" }),
    shownLongitude: numeric("shown_longitude", { precision: 10, scale: 6, mode: "number" }),
    /** Who listed it, when that is one of the site's listings. Deleting the listing deletes its properties. */
    listingId: varchar("listing_id", { length: 36 }).references(() => directoryListings.id, { onDelete: "cascade" }),
    /** Who listed it, typed, when that is not a listing. */
    listerName: varchar("lister_name", { length: 200 }).notNull().default(""),
    /** Where enquiries go. Never shown to a visitor. */
    enquiryEmail: varchar("enquiry_email", { length: 255 }).notNull().default(""),
    featuredImage: varchar("featured_image", { length: 600 }).notNull().default(""),
    /** Up to 30 photo addresses, in the order they were dragged into. */
    gallery: jsonb("gallery").$type<string[]>().notNull().default([]),
    /** Up to 6 pictures of the floor plans, in their order. */
    floorPlans: jsonb("floor_plans").$type<string[]>().notNull().default([]),
    /** One YouTube, TikTok or Instagram link, or empty. */
    videoUrl: varchar("video_url", { length: 600 }).notNull().default(""),
    /** A rental's own answers. Each stays empty until somebody gives it, and a sale never has one. */
    freeFrom: date("free_from", { mode: "string" }),
    leaseMonths: integer("lease_months"),
    leaseMonthly: boolean("lease_monthly").notNull().default(false),
    furnished: boolean("furnished"),
    pets: boolean("pets"),
    /** Whether a rental's page takes applications (Part 37). */
    applicationsOn: boolean("applications_on").notNull().default(false),
    /** What the rent covers: 'heat', 'water', 'electricity', 'internet', 'parking'. */
    includes: text("includes").array().notNull().default([]),
    /**
     * 'unconfirmed', 'draft', 'waiting', 'unpaid', 'active', 'ended' or
     * 'refused'. Unconfirmed is a property from the public form whose email
     * nobody has proved yet, and it is in no list an admin sees.
     */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    /** On an ended one: 'sold', 'rented', 'expired', 'poster' or 'admin'. */
    endReason: varchar("end_reason", { length: 20 }),
    /** On a sold or rented one: its page stays up saying so, with its photos. */
    showAsEnded: boolean("show_as_ended").notNull().default(false),
    /**
     * An admin's free Featured switch (Part 42). It counts only while the
     * property is active. Do not read this column to decide whether a
     * property is featured: an agent's paid spot is elsewhere. Use
     * `propertyIsFeatured` in `server/directory/featured.ts`.
     */
    featured: boolean("featured").notNull().default(false),
    /** When it last went into the review queue. */
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    /** When it went up, when its days end, and when it ended. */
    listedAt: timestamp("listed_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** The end date the reminder email went for, so one end date gets one reminder. */
    remindedFor: timestamp("reminded_for", { withTimezone: true }),
    createdByUserId: varchar("created_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    reviewedByUserId: varchar("reviewed_by_user_id", { length: 36 }).references(() => customShellUsers.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }).notNull().default(""),
    changesPropertyId: varchar("changes_property_id", { length: 36 }).references((): AnyPgColumn => siteRealEstate.id, {
      onDelete: "cascade",
    }),
    /** Who made it: 'admin' in the dashboard, 'listing' for an agent on the business dashboard, 'form' for anyone else. */
    source: varchar("source", { length: 10 }).notNull().default("admin"),
    /** The agent's account. A listing's next owner never sees these. */
    ownerUserId: varchar("owner_user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    /** The two lines Ontario asks of an agent's ad (Part 10). */
    brokerageName: varchar("brokerage_name", { length: 200 }).notNull().default(""),
    agentTitle: varchar("agent_title", { length: 30 }),
    /** When the poster ticked what their kind of ad needs. Null for an admin's own. */
    consentAt: timestamp("consent_at", { withTimezone: true }),
    /** Somebody with no account, through Post a property (Part 13). */
    posterName: varchar("poster_name", { length: 200 }).notNull().default(""),
    posterEmail: varchar("poster_email", { length: 255 }).notNull().default(""),
    /** The link that proves their email, kept scrambled, and when it runs out. */
    confirmTokenHash: varchar("confirm_token_hash", { length: 64 }),
    confirmExpiresAt: timestamp("confirm_expires_at", { withTimezone: true }),
    /**
     * What their private link is signed with. The link itself is never stored,
     * a new value ends every link sent before, and null means no link works.
     */
    manageKey: varchar("manage_key", { length: 64 }),
    /** Photos sent with the form, until an admin approves them into the library. */
    uploads: jsonb("uploads").$type<RealEstateUpload[]>().notNull().default([]),
    /** Whether its poster pays for it, the price fixed at approval, and the payment that put it up (Part 12). */
    pays: boolean("pays").notNull().default(false),
    feeCents: integer("fee_cents"),
    feeCurrency: varchar("fee_currency", { length: 3 }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** The payment page that is open, and the payment that last went through. */
    stripeSessionId: varchar("stripe_session_id", { length: 255 }),
    paidSessionId: varchar("paid_session_id", { length: 255 }),
    /** Answers to the site's own property fields. Cleaned by `lib/directory/custom-fields.ts`. */
    customValues: jsonb("custom_values").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_real_estate_workspace_slug")
      .on(table.workspaceId, table.slug)
      .where(sql`${table.changesPropertyId} IS NULL`),
    uniqueIndex("ux_real_estate_change").on(table.changesPropertyId).where(sql`${table.changesPropertyId} IS NOT NULL`),
    index("ix_real_estate_workspace_status").on(table.workspaceId, table.status, table.deal, table.listedAt),
    index("ix_real_estate_listing").on(table.listingId),
    index("ix_real_estate_kind").on(table.kindId),
    index("ix_real_estate_neighbourhood").on(table.neighbourhoodId),
    index("ix_real_estate_ending").on(table.endsAt).where(sql`${table.status} = 'active'`),
    index("ix_real_estate_ended").on(table.endedAt).where(sql`${table.status} = 'ended'`),
    index("ix_real_estate_owner").on(table.ownerUserId),
    uniqueIndex("ux_real_estate_confirm_token")
      .on(table.confirmTokenHash)
      .where(sql`${table.confirmTokenHash} IS NOT NULL`),
    check("real_estate_deal_check", sql`${table.deal} IN ('sale', 'rent')`),
    check(
      "real_estate_status_check",
      sql`${table.status} IN ('unconfirmed', 'draft', 'waiting', 'unpaid', 'active', 'ended', 'refused')`
    ),
    check("real_estate_source_check", sql`${table.source} IN ('admin', 'listing', 'form')`),
    check(
      "real_estate_agent_title_check",
      sql`${table.agentTitle} IS NULL OR ${table.agentTitle} IN ('salesperson', 'sales_representative', 'real_estate_agent', 'broker', 'broker_of_record')`
    ),
    check("real_estate_fee_check", sql`${table.feeCents} IS NULL OR ${table.feeCents} > 0`),
    check(
      "real_estate_unpaid_has_fee_check",
      sql`${table.status} <> 'unpaid' OR (${table.feeCents} IS NOT NULL AND ${table.feeCurrency} IS NOT NULL)`
    ),
    check(
      "real_estate_end_reason_check",
      sql`(${table.status} = 'ended') = (${table.endReason} IS NOT NULL) AND (${table.endReason} IS NULL OR ${table.endReason} IN ('sold', 'rented', 'expired', 'poster', 'admin'))`
    ),
    check(
      "real_estate_shown_as_ended_check",
      sql`NOT ${table.showAsEnded} OR coalesce(${table.endReason}, '') IN ('sold', 'rented')`
    ),
    check(
      "real_estate_active_has_dates_check",
      sql`${table.status} <> 'active' OR (${table.listedAt} IS NOT NULL AND ${table.endsAt} IS NOT NULL)`
    ),
    check(
      "real_estate_active_has_price_check",
      sql`${table.status} <> 'active' OR ${table.priceCents} IS NOT NULL`
    ),
    check(
      "real_estate_change_status_check",
      sql`${table.changesPropertyId} IS NULL OR ${table.status} IN ('waiting', 'refused')`
    ),
    check("real_estate_price_check", sql`${table.priceCents} IS NULL OR ${table.priceCents} > 0`),
    check(
      "real_estate_price_drop_pair_check",
      sql`(${table.priceWasCents} IS NULL) = (${table.priceDroppedAt} IS NULL)`
    ),
    check("real_estate_beds_check", sql`${table.beds} IS NULL OR ${table.beds} BETWEEN 0 AND 50`),
    check(
      "real_estate_baths_check",
      sql`${table.baths} IS NULL OR (${table.baths} BETWEEN 0 AND 50 AND ${table.baths} * 2 = floor(${table.baths} * 2))`
    ),
    check("real_estate_size_check", sql`${table.sizeSqft} IS NULL OR ${table.sizeSqft} > 0`),
    check(
      "real_estate_lease_check",
      sql`(${table.leaseMonths} IS NULL OR ${table.leaseMonths} BETWEEN 1 AND 120) AND NOT (${table.leaseMonthly} AND ${table.leaseMonths} IS NOT NULL)`
    ),
    check(
      "real_estate_includes_check",
      sql`${table.includes} <@ ARRAY['heat', 'water', 'electricity', 'internet', 'parking']::text[]`
    ),
    check(
      "real_estate_sale_has_no_rental_answers_check",
      sql`${table.deal} = 'rent' OR (${table.freeFrom} IS NULL AND ${table.leaseMonths} IS NULL AND NOT ${table.leaseMonthly} AND ${table.furnished} IS NULL AND ${table.pets} IS NULL AND ${table.includes} = '{}')`
    ),
    check("real_estate_applications_on_check", sql`NOT ${table.applicationsOn} OR ${table.deal} = 'rent'`),
    check("real_estate_position_pair_check", sql`(${table.latitude} IS NULL) = (${table.longitude} IS NULL)`),
    check("real_estate_shown_pair_check", sql`(${table.shownLatitude} IS NULL) = (${table.shownLongitude} IS NULL)`),
  ]
)

export type RealEstateRow = typeof siteRealEstate.$inferSelect

/**
 * Each price a property has had since it went up, with its day (Part 30). The
 * matching SQL is `drizzle/0179_cms_real_estate_property_page.sql`.
 */
export const realEstatePriceChanges = pgTable(
  "real_estate_price_changes",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 36 })
      .notNull()
      .references(() => siteRealEstate.id, { onDelete: "cascade" }),
    priceCents: bigint("price_cents", { mode: "number" }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_real_estate_price_changes_property").on(table.propertyId, table.changedAt),
    check("real_estate_price_changes_price_check", sql`${table.priceCents} > 0`),
  ]
)

/** Properties from owners, in the left ⋮ of Real estate, one row per site (Parts 10 and 12). */
export const realEstateSettings = pgTable(
  "real_estate_settings",
  {
    workspaceId: varchar("workspace_id", { length: 36 })
      .primaryKey()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    /** How many properties one listing has up or waiting before the next one costs. */
    freeProperties: integer("free_properties").notNull().default(2),
    /** What one more costs, for sale and for rent. Null means it cannot be bought. */
    saleFeeCents: integer("sale_fee_cents"),
    rentFeeCents: integer("rent_fee_cents"),
    currency: varchar("currency", { length: 3 }).notNull().default("cad"),
    /** The yearly rate the payment estimate starts from, in hundredths of a percent. Null leaves the estimate off (Part 28). */
    mortgageRateBps: integer("mortgage_rate_bps"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("real_estate_settings_free_check", sql`${table.freeProperties} BETWEEN 0 AND 100`),
    check(
      "real_estate_settings_rate_check",
      sql`${table.mortgageRateBps} IS NULL OR ${table.mortgageRateBps} BETWEEN 1 AND 3000`
    ),
    check(
      "real_estate_settings_fees_check",
      sql`(${table.saleFeeCents} IS NULL OR ${table.saleFeeCents} >= 50) AND (${table.rentFeeCents} IS NULL OR ${table.rentFeeCents} >= 50)`
    ),
  ]
)

/** "Who can add properties": the listing Types an admin ticked. A deleted Type leaves by itself. */
export const realEstatePosterTypes = pgTable(
  "real_estate_poster_types",
  {
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    typeId: varchar("type_id", { length: 36 })
      .notNull()
      .references(() => directoryListingTypes.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ name: "real_estate_poster_types_pk", columns: [table.workspaceId, table.typeId] })]
)

/**
 * One unit of a building for rent (Part 8). A building is one property with
 * units under it, and a property for sale never has one, which the code that
 * saves units checks because a check cannot look at another table.
 */
export const realEstateUnits = pgTable(
  "real_estate_units",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 36 })
      .notNull()
      .references(() => siteRealEstate.id, { onDelete: "cascade" }),
    /** Its name or number, such as "204". */
    name: varchar("name", { length: 60 }).notNull(),
    rentCents: bigint("rent_cents", { mode: "number" }).notNull(),
    beds: integer("beds"),
    baths: numeric("baths", { precision: 4, scale: 1, mode: "number" }),
    sizeSqft: integer("size_sqft"),
    freeFrom: date("free_from", { mode: "string" }),
    rented: boolean("rented").notNull().default(false),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_real_estate_units_property").on(table.propertyId, table.displayOrder),
    check("real_estate_units_rent_check", sql`${table.rentCents} > 0`),
    check("real_estate_units_beds_check", sql`${table.beds} IS NULL OR ${table.beds} BETWEEN 0 AND 50`),
    check(
      "real_estate_units_baths_check",
      sql`${table.baths} IS NULL OR (${table.baths} BETWEEN 0 AND 50 AND ${table.baths} * 2 = floor(${table.baths} * 2))`
    ),
    check("real_estate_units_size_check", sql`${table.sizeSqft} IS NULL OR ${table.sizeSqft} > 0`),
  ]
)

/** The Real estate dashboard's left page, one per site: the shape of `directory_job_pages`. */
export const directoryRealEstatePages = pgTable("directory_real_estate_pages", {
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

/**
 * Somebody who asked about a property (Part 32). An admin and the agent who
 * posted it can open one. The row is deleted 90 days after the property ends,
 * and the property keeps the number. The matching SQL for this table and the
 * five below is `drizzle/0180_cms_real_estate_enquiries.sql`.
 */
export const realEstateEnquiries = pgTable(
  "real_estate_enquiries",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 36 })
      .notNull()
      .references(() => siteRealEstate.id, { onDelete: "cascade" }),
    /** The account they were signed in to, for My enquiries. Usually null. */
    userId: varchar("user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    /** Lower case. */
    email: varchar("email", { length: 255 }).notNull(),
    message: varchar("message", { length: 3000 }).notNull(),
    /** The unit of a building they asked about, by its name as it was then. Empty for a property with no units. */
    unitName: varchar("unit_name", { length: 60 }).notNull().default(""),
    /** The "I'd like a viewing" tick. */
    wantsViewing: boolean("wants_viewing").notNull().default(false),
    /** 'new', 'replied', 'viewing_booked' or 'done'. The visitor never sees it. */
    stage: varchar("stage", { length: 20 }).notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_real_estate_enquiries_workspace_created").on(table.workspaceId, table.createdAt),
    index("ix_real_estate_enquiries_property").on(table.propertyId),
    index("ix_real_estate_enquiries_user").on(table.userId).where(sql`${table.userId} IS NOT NULL`),
    check("real_estate_enquiries_stage_check", sql`${table.stage} IN ('new', 'replied', 'viewing_booked', 'done')`),
  ]
)

/** An open house (Part 34): a day, a start and an end on the site's own clock, as events keep theirs. */
export const realEstateOpenHouses = pgTable(
  "real_estate_open_houses",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 36 })
      .notNull()
      .references(() => siteRealEstate.id, { onDelete: "cascade" }),
    /** "2027-01-09". */
    day: date("day", { mode: "string" }).notNull(),
    /** "14:00:00". */
    starts: time("starts").notNull(),
    ends: time("ends").notNull(),
    /** When it was added, so whoever saved the property hears once (Part 41). Empty on older ones. */
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => [
    index("ix_real_estate_open_houses_property").on(table.propertyId, table.day),
    index("ix_real_estate_open_houses_workspace_day").on(table.workspaceId, table.day),
    check("real_estate_open_houses_times_check", sql`${table.ends} > ${table.starts}`),
  ]
)

/** A time a visitor can book to see a property (Part 36). */
export const realEstateViewingTimes = pgTable(
  "real_estate_viewing_times",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 36 })
      .notNull()
      .references(() => siteRealEstate.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    starts: time("starts").notNull(),
    minutes: integer("minutes").notNull().default(30),
    /** How many bookings it takes. One unless the poster raises it. */
    places: integer("places").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("ix_real_estate_viewing_times_property").on(table.propertyId, table.day, table.starts),
    check("real_estate_viewing_times_minutes_check", sql`${table.minutes} BETWEEN 5 AND 480`),
    check("real_estate_viewing_times_places_check", sql`${table.places} BETWEEN 1 AND 50`),
  ]
)

/**
 * One booking of a viewing time. The link in the visitor's email cancels it,
 * and the link is signed, so nothing of it is stored. Deleted with the
 * enquiries, 90 days after the property ends.
 */
export const realEstateViewingBookings = pgTable(
  "real_estate_viewing_bookings",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 36 })
      .notNull()
      .references(() => siteRealEstate.id, { onDelete: "cascade" }),
    timeId: varchar("time_id", { length: 36 })
      .notNull()
      .references(() => realEstateViewingTimes.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_real_estate_viewing_bookings_time_email").on(table.timeId, table.email),
    index("ix_real_estate_viewing_bookings_workspace").on(table.workspaceId, table.createdAt),
    index("ix_real_estate_viewing_bookings_property").on(table.propertyId),
  ]
)

/**
 * Somebody who applied to rent (Part 37). An admin and the agent who posted
 * the rental can open one. The row and its files are deleted 30 days after the
 * property ends, and the property keeps the number.
 */
export const realEstateApplications = pgTable(
  "real_estate_applications",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 36 })
      .notNull()
      .references(() => siteRealEstate.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 }).references(() => customShellUsers.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 40 }).notNull(),
    /** "2027-02-01", the day they want to move in. */
    moveIn: date("move_in", { mode: "string" }).notNull(),
    people: integer("people").notNull(),
    rentedBefore: varchar("rented_before", { length: 2000 }).notNull().default(""),
    referencesText: varchar("references_text", { length: 2000 }).notNull().default(""),
    creditCheckOk: boolean("credit_check_ok").notNull().default(false),
    income: varchar("income", { length: 120 }).notNull().default(""),
    /** 'new', 'contacted', 'accepted' or 'not_going_ahead'. The applicant never sees it. */
    stage: varchar("stage", { length: 20 }).notNull().default("new"),
    /** When the "Not going ahead" email went, so it never goes twice. */
    refusalSentAt: timestamp("refusal_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_real_estate_applications_property_email").on(table.propertyId, table.email),
    index("ix_real_estate_applications_workspace_created").on(table.workspaceId, table.createdAt),
    check(
      "real_estate_applications_stage_check",
      sql`${table.stage} IN ('new', 'contacted', 'accepted', 'not_going_ahead')`
    ),
    check("real_estate_applications_people_check", sql`${table.people} BETWEEN 1 AND 20`),
  ]
)

/**
 * An application's files, kept encrypted in the site's storage. A database
 * trigger puts a deleted row's path in `job_files_to_delete`, the queue
 * résumés use, and the background pass deletes the file from storage.
 */
export const realEstateApplicationFiles = pgTable(
  "real_estate_application_files",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    applicationId: varchar("application_id", { length: 36 })
      .notNull()
      .references(() => realEstateApplications.id, { onDelete: "cascade" }),
    path: varchar("path", { length: 300 }).notNull().unique(),
    name: varchar("name", { length: 160 }).notNull(),
    type: varchar("type", { length: 100 }).notNull(),
    size: integer("size").notNull(),
  },
  (table) => [index("ix_real_estate_application_files_application").on(table.applicationId)]
)

/**
 * "Email me new ones" (Part 40): one tab of the Real estate page with the
 * filters that were in view, kept for one account. The matching SQL is
 * `drizzle/0181_cms_real_estate_saves_alerts_featured.sql`, which also holds
 * the index that makes the same tab and filters one alert.
 */
export const realEstateAlerts = pgTable(
  "real_estate_alerts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /** 'sale' or 'rent': the tab. */
    deal: varchar("deal", { length: 10 }).notNull(),
    /** Deleting the kind or the neighbourhood deletes the alert, so it never widens. */
    kindId: varchar("kind_id", { length: 36 }).references(() => realEstateKinds.id, { onDelete: "cascade" }),
    neighbourhoodId: varchar("neighbourhood_id", { length: 36 }).references(() => categories.id, { onDelete: "cascade" }),
    minCents: bigint("min_cents", { mode: "number" }),
    maxCents: bigint("max_cents", { mode: "number" }),
    /** 0 is a studio and nothing else. Anything more means at least that many. */
    beds: integer("beds"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("ux_real_estate_alerts_same").on(
      table.workspaceId,
      table.userId,
      table.deal,
      sql`coalesce(${table.kindId}, '')`,
      sql`coalesce(${table.neighbourhoodId}, '')`,
      sql`coalesce(${table.minCents}, 0)`,
      sql`coalesce(${table.maxCents}, 0)`,
      sql`coalesce(${table.beds}, -1)`
    ),
    check("real_estate_alerts_deal_check", sql`${table.deal} IN ('sale', 'rent')`),
    check(
      "real_estate_alerts_price_check",
      sql`(${table.minCents} IS NULL OR ${table.minCents} > 0) AND (${table.maxCents} IS NULL OR ${table.maxCents} > 0) AND (${table.minCents} IS NULL OR ${table.maxCents} IS NULL OR ${table.minCents} <= ${table.maxCents})`
    ),
    check("real_estate_alerts_beds_check", sql`${table.beds} IS NULL OR ${table.beds} BETWEEN 0 AND 50`),
  ]
)

/**
 * One row for each account that gets real estate email from a site (Parts 40
 * and 41). Every alert and every saved property of that account goes in the
 * same email, one a day at most, so the waiting and the "sent today" live
 * here and not on the alert.
 */
export const realEstateMailReaders = pgTable(
  "real_estate_mail_readers",
  {
    /** What the stop link in every email is signed over. */
    id: varchar("id", { length: 36 }).primaryKey(),
    workspaceId: varchar("workspace_id", { length: 36 })
      .notNull()
      .references(() => customShellWorkspaces.id, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => customShellUsers.id, { onDelete: "cascade" }),
    /**
     * "Email me when a saved property changes" (Part 41): since when, or null
     * while it is switched off. It starts on, at the first save or alert. A
     * change made while it was off is never emailed later.
     */
    savedChangesSince: timestamp("saved_changes_since", { withTimezone: true }),
    /** Everything up to here has been emailed, or came before the row. */
    toldThrough: timestamp("told_through", { withTimezone: true }).notNull(),
    /** The site's calendar day of the last email, or null before the first. */
    lastMailedDay: date("last_mailed_day", { mode: "string" }),
    /** Held while an email is going out; older than ten minutes means retry. */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("ux_real_estate_mail_readers_person").on(table.workspaceId, table.userId)]
)
