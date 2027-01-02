import { and, asc, count, desc, eq, inArray, ne, or, sql, type SQL } from "drizzle-orm"
import { alias, type PgUpdateSetSource } from "drizzle-orm/pg-core"

import { countBulkChange, noBulkChange, type BulkChange } from "@/lib/bulk-change"
import { copyName } from "@/lib/directory/copy-name"
import { cleanCustomValues, type CustomValues } from "@/lib/directory/custom-fields"
import {
  cleanListingGallery,
  MAX_REAL_ESTATE_FLOOR_PLANS,
  MAX_REAL_ESTATE_GALLERY_IMAGES,
} from "@/lib/directory/listing-details"
import { lastMomentOf, siteDay } from "@/lib/directory/last-day"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import { readListingTypeColor } from "@/lib/directory/listing-types"
import type { PropertyReportReason } from "@/lib/directory/report-reasons"
import type { RealEstateKindChip } from "@/lib/real-estate/real-estate-kinds"
import { slugFromTitle } from "@/lib/directory/slugs"
import {
  copyOfDetails,
  emptyRealEstateDetails,
  PAIRED_REAL_ESTATE_DETAILS,
  publishProblem,
  readAgentTitle,
  readDeal,
  readEndReason,
  readRealEstateSource,
  readRealEstateStatus,
  readRentIncludes,
  REAL_ESTATE_ADDRESS_MAX,
  REAL_ESTATE_DAYS,
  REAL_ESTATE_DETAIL_KEYS,
  REAL_ESTATE_LISTER_NAME_MAX,
  REAL_ESTATE_REVIEW_NOTE_MAX,
  REAL_ESTATE_TITLE_MAX,
  RESERVED_REAL_ESTATE_SLUGS,
  type Deal,
  type EndReason,
  type RealEstateDetails,
  type RealEstateSource,
  type RealEstateStatus,
  type RealEstateUnit,
} from "@/lib/real-estate/real-estate-fields"
import { cleanRealEstateDetails } from "@/lib/real-estate/real-estate-input"
import {
  realEstateSortDirection,
  WAITING_STATUSES,
  type RealEstateSortColumn,
  type RealEstateTab,
} from "@/lib/real-estate/real-estate-sort"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { REAL_ESTATE_PATH_PREFIX } from "@/server/real-estate/views"
import { listCustomSections } from "@/server/directory/custom-sections"
import { locateAddress } from "@/server/directory/geocode"
import { pageViewsOf } from "@/server/directory/page-views"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { siteTimeZone } from "@/server/directory/settings"
import { noteRealEstatePrice } from "@/server/real-estate/price-changes"
import { categories, directoryListings } from "@/server/directory/schema"
import { firstFreeSlug as firstFreeSlugRule, requireFreeSlug as requireFreeSlugRule } from "@/server/directory/slug-rules"
import { listingChoice } from "@/server/posts/posts"
import { requireRealEstateKind } from "@/server/real-estate/kinds"
import {
  hiddenSpotNear,
  neighbourhoodNamed,
  requireNeighbourhood,
  siteNeighbourhoods,
  spotBelongsTo,
  type RealEstateNeighbourhood,
} from "@/server/real-estate/neighbourhoods"
import { realEstateNeedingYou, urgentPropertyReports } from "@/server/real-estate/needs-you"
import { closeOpenCheckouts, feeAtApproval, type PostingStripe } from "@/server/real-estate/posting-fee"
import { deleteUploads, keepUploads } from "@/server/real-estate/uploads"
import { isAProperty, listingOfRealEstate, narrowedRealEstate, type RealEstateNarrowing, realEstateListerName } from "@/server/real-estate/lister"
import {
  realEstateApplications,
  realEstateEnquiries,
  realEstateKinds,
  type RealEstateRow,
  realEstateUnits,
  realEstateViewingBookings,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { customShellUsers } from "@/server/schema"

/**
 * The admin's side of properties (task real-estate/01, Parts 1 to 8). Every
 * read and write takes the site first and filters on it, so one site's
 * properties never reach another's.
 *
 * A poster's change to a live property is a row here too, waiting beside new
 * properties (`schema.ts` says why). The dashboard shows one list for both,
 * and `isAProperty` leaves changes out everywhere they are not meant.
 */

export const REAL_ESTATE_ERRORS = {
  gone: "That property no longer exists.",
  dealtWith: "Somebody has already dealt with this one.",
  notEditable:
    "This property is waiting for an answer, so it can't be changed here. Approve it, turn it down or delete it.",
  listingClosed: "That listing is closed for good, so it can't have an active property.",
  reservedSlug: "That address part is kept for one of the Real estate pages. Pick another one.",
  notActive: "That property is not active any more.",
  paidDays: "These days were paid for, so they can't be made fewer. Pick a later day.",
  buildingIsRental: "A building with units is for rent. Delete its units before making it for sale.",
  buildingPrice: "A building's rent comes from its units. Change it under Units.",
} as const

/** The words a change carries when its property ended before anybody read it. */
const ENDED_CHANGE_NOTES: Record<EndReason, string> = {
  sold: "The property was sold before this change was read.",
  rented: "The property was rented before this change was read.",
  expired: "The property's days ended before this change was read.",
  poster: "The property was taken down before this change was read.",
  admin: "The property was taken down before this change was read.",
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Who listed a property: one of the site's listings, or a typed name. */
export type RealEstateLister = {
  listingId: string | null
  listingSlug: string | null
  listingStatus: string | null
  image: string
  name: string
}

export type { RealEstateKindChip }

/** One property as the dashboard, a poster and the public page all start from. */
export type SiteRealEstate = RealEstateDetails & {
  id: string
  workspaceId: string
  slug: string
  status: RealEstateStatus
  endReason: EndReason | null
  /** On a sold or rented one: its page stays up saying so. */
  showAsEnded: boolean
  submittedAt: Date | null
  listedAt: Date | null
  endsAt: Date | null
  endedAt: Date | null
  createdByUserId: string | null
  /** Who made it: an admin, an agent on the business dashboard, or somebody through the public form. */
  source: RealEstateSource
  /** The agent's account, for a property from the business dashboard. */
  ownerUserId: string | null
  /** Somebody with no account, through Post a property. */
  posterName: string
  posterEmail: string
  /** Whether the poster ticked what their kind of ad needs. */
  consented: boolean
  /** Whether its poster pays for it, and the price fixed when it was approved. */
  pays: boolean
  feeCents: number | null
  feeCurrency: string | null
  paidAt: Date | null
  reviewNote: string
  reviewedAt: Date | null
  changesPropertyId: string | null
  createdAt: Date
  updatedAt: Date
  kind: RealEstateKindChip | null
  /** The neighbourhood it is in, while that is still one of the site's categories. */
  neighbourhood: RealEstateNeighbourhood | null
  lister: RealEstateLister
  latitude: number | null
  longitude: number | null
  /** Where the marker of a property with a hidden address is drawn. Null until its address is found. */
  shownLatitude: number | null
  shownLongitude: number | null
  /** The price before its last drop and when it dropped, or both null (Part 30). */
  priceWasCents: number | null
  priceDroppedAt: Date | null
  /** A building's units, in their order. Empty for a single property. */
  units: RealEstateUnit[]
}

/** The columns every full read of a property takes. The query left-joins the listing and the kind. */
const realEstateColumns = {
  property: siteRealEstate,
  kindName: realEstateKinds.name,
  kindColor: realEstateKinds.color,
  neighbourhoodName: categories.name,
  neighbourhoodSlug: categories.slug,
  listingSlug: directoryListings.slug,
  listingStatus: directoryListings.status,
  listingImage: directoryListings.featuredImage,
  listerName: realEstateListerName,
}

type RealEstateColumnsRow = {
  property: RealEstateRow
  kindName: string | null
  kindColor: string | null
  neighbourhoodName: string | null
  neighbourhoodSlug: string | null
  listingSlug: string | null
  listingStatus: string | null
  listingImage: string | null
  listerName: string
}

function toDetails(row: RealEstateRow): Omit<RealEstateDetails, "customValues"> {
  return {
    deal: readDeal(row.deal),
    title: row.title,
    description: row.description,
    kindId: row.kindId,
    priceCents: row.priceCents,
    beds: row.beds,
    baths: row.baths,
    sizeSqft: row.sizeSqft,
    address: row.address,
    unit: row.unit,
    neighbourhoodId: row.neighbourhoodId,
    hideAddress: row.hideAddress,
    featuredImage: row.featuredImage,
    gallery: cleanListingGallery(row.gallery, MAX_REAL_ESTATE_GALLERY_IMAGES),
    floorPlans: cleanListingGallery(row.floorPlans, MAX_REAL_ESTATE_FLOOR_PLANS),
    videoUrl: row.videoUrl,
    enquiryEmail: row.enquiryEmail,
    brokerageName: row.brokerageName,
    agentTitle: readAgentTitle(row.agentTitle),
    freeFrom: row.freeFrom,
    leaseMonths: row.leaseMonths,
    leaseMonthly: row.leaseMonthly,
    furnished: row.furnished,
    pets: row.pets,
    includes: readRentIncludes(row.includes),
    applicationsOn: row.applicationsOn,
  }
}

function toRealEstate(row: RealEstateColumnsRow, units: RealEstateUnit[]): SiteRealEstate {
  const { property } = row
  return {
    ...toDetails(property),
    customValues: property.customValues as CustomValues,
    id: property.id,
    workspaceId: property.workspaceId,
    slug: property.slug,
    status: readRealEstateStatus(property.status),
    endReason: readEndReason(property.endReason),
    showAsEnded: property.showAsEnded,
    submittedAt: property.submittedAt,
    listedAt: property.listedAt,
    endsAt: property.endsAt,
    endedAt: property.endedAt,
    createdByUserId: property.createdByUserId,
    source: readRealEstateSource(property.source),
    ownerUserId: property.ownerUserId,
    posterName: property.posterName,
    posterEmail: property.posterEmail,
    consented: property.consentAt !== null,
    pays: property.pays,
    feeCents: property.feeCents,
    feeCurrency: property.feeCurrency,
    paidAt: property.paidAt,
    reviewNote: property.reviewNote,
    reviewedAt: property.reviewedAt,
    changesPropertyId: property.changesPropertyId,
    createdAt: property.createdAt,
    updatedAt: property.updatedAt,
    kind:
      property.kindId && row.kindName !== null
        ? { id: property.kindId, name: row.kindName, color: readListingTypeColor(row.kindColor) }
        : null,
    neighbourhood:
      property.neighbourhoodId && row.neighbourhoodName !== null && row.neighbourhoodSlug !== null
        ? { id: property.neighbourhoodId, name: row.neighbourhoodName, slug: row.neighbourhoodSlug }
        : null,
    lister: {
      listingId: row.listingSlug === null ? null : property.listingId,
      listingSlug: row.listingSlug,
      listingStatus: row.listingStatus,
      image: row.listingImage ?? "",
      name: row.listerName,
    },
    latitude: property.latitude,
    longitude: property.longitude,
    shownLatitude: property.shownLatitude,
    shownLongitude: property.shownLongitude,
    priceWasCents: property.priceWasCents,
    priceDroppedAt: property.priceDroppedAt,
    units,
  }
}

/** The units of these properties, each property's in its own order. */
async function unitsOf(
  propertyIds: string[],
  database: Pick<CustomShellDb, "select"> = db
): Promise<Map<string, RealEstateUnit[]>> {
  const byProperty = new Map<string, RealEstateUnit[]>()
  if (!propertyIds.length) return byProperty
  const rows = await database
    .select()
    .from(realEstateUnits)
    .where(inArray(realEstateUnits.propertyId, propertyIds))
    .orderBy(asc(realEstateUnits.displayOrder), asc(realEstateUnits.createdAt), asc(realEstateUnits.id))
  for (const row of rows) {
    const list = byProperty.get(row.propertyId) ?? []
    list.push({
      id: row.id,
      name: row.name,
      rentCents: row.rentCents,
      beds: row.beds,
      baths: row.baths,
      sizeSqft: row.sizeSqft,
      freeFrom: row.freeFrom,
      rented: row.rented,
    })
    byProperty.set(row.propertyId, list)
  }
  return byProperty
}

/**
 * A property's neighbourhood, while that category is still one of the site's
 * neighbourhoods. One whose category was moved, or a site that no longer
 * names a neighbourhood category, reads as having none, so no card or page
 * links to a neighbourhood page that does not exist. Every column is written
 * with its table, because the settings row is read inside the join.
 */
const neighbourhoodOfRealEstate = sql`"categories"."id" = "real_estate_properties"."neighbourhood_id" and "categories"."parent_id" = (
  select "directory_settings"."neighbourhood_category_id" from "directory_settings"
  where "directory_settings"."workspace_id" = "real_estate_properties"."workspace_id"
)`

/** Full properties matching `where`, in `order`. Every caller's `where` names the site. */
export async function readRealEstate(
  where: SQL | undefined,
  database: CustomShellDb = db,
  options: { order?: SQL[]; limit?: number; offset?: number } = {}
): Promise<SiteRealEstate[]> {
  let query = database
    .select(realEstateColumns)
    .from(siteRealEstate)
    .leftJoin(directoryListings, listingOfRealEstate)
    .leftJoin(realEstateKinds, eq(realEstateKinds.id, siteRealEstate.kindId))
    .leftJoin(categories, neighbourhoodOfRealEstate)
    .where(where)
    .orderBy(...(options.order ?? [desc(siteRealEstate.createdAt)]), asc(siteRealEstate.id))
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  const rows = await query
  const units = await unitsOf(
    rows.map((row) => row.property.id),
    database
  )
  return rows.map((row) => toRealEstate(row, units.get(row.property.id) ?? []))
}

export async function findRealEstate(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<SiteRealEstate | null> {
  const [property] = await readRealEstate(
    and(eq(siteRealEstate.workspaceId, workspaceId), eq(siteRealEstate.id, id)),
    database,
    { limit: 1 }
  )
  return property ?? null
}

export function thisRealEstate(workspaceId: string, id: string) {
  return and(eq(siteRealEstate.id, id), eq(siteRealEstate.workspaceId, workspaceId))
}

function theseRealEstate(workspaceId: string, ids: string[]) {
  return and(eq(siteRealEstate.workspaceId, workspaceId), inArray(siteRealEstate.id, ids))
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

/** With no tab, every property. A poster's change is a second copy of one, so it is not a property of its own. */
function onTab(tab: RealEstateTab | undefined): SQL {
  if (!tab) return isAProperty
  return tab === "waiting" ? inArray(siteRealEstate.status, [...WAITING_STATUSES]) : eq(siteRealEstate.status, tab)
}

const TAB_DATE: Record<RealEstateTab, SQL> = {
  active: sql`${siteRealEstate.endsAt}`,
  waiting: sql`${siteRealEstate.submittedAt}`,
  ended: sql`${siteRealEstate.endedAt}`,
  draft: sql`${siteRealEstate.updatedAt}`,
}

function sortBy(workspaceId: string, { tab, viewDays }: RealEstateQuery, column: RealEstateSortColumn, database: CustomShellDb): SQL {
  switch (column) {
    case "title":
      return sql`lower(${siteRealEstate.title})`
    case "kind":
      return sql`lower(${realEstateKinds.name})`
    case "price":
      return sql`${siteRealEstate.priceCents}`
    case "views":
      return pageViewsOf(REAL_ESTATE_PATH_PREFIX, workspaceId, siteRealEstate.slug, viewDays ?? "all", database)
    case "date":
      return TAB_DATE[tab ?? "draft"]
  }
}

export type RealEstateQuery = RealEstateNarrowing & {
  tab?: RealEstateTab
  /** The days Views are counted over, when the list is sorted by them. */
  viewDays?: ListingViewRange
  sort?: RealEstateSortColumn
  direction?: "asc" | "desc"
  limit?: number
  offset?: number
}

/** One tab of the Properties list, a page of it, with the total. */
export async function listRealEstate(
  workspaceId: string,
  query: RealEstateQuery,
  database: CustomShellDb = db
): Promise<{ properties: SiteRealEstate[]; total: number }> {
  const where = and(eq(siteRealEstate.workspaceId, workspaceId), onTab(query.tab), narrowedRealEstate(query))
  const sort = query.sort ?? "date"
  const by = sortBy(workspaceId, query, sort, database)
  const direction = query.direction ?? realEstateSortDirection(sort, query.tab ?? "draft")
  const order = [
    // What waits for the admin stands above what waits for the owner.
    ...(query.tab === "waiting" ? [sql`${siteRealEstate.status} = 'unpaid'`] : []),
    direction === "desc" ? sql`${by} desc nulls last` : sql`${by} asc nulls last`,
  ]
  const [properties, [found]] = await Promise.all([
    readRealEstate(where, database, { order, limit: query.limit ?? 50, offset: query.offset ?? 0 }),
    database.select({ total: count() }).from(siteRealEstate).leftJoin(directoryListings, listingOfRealEstate).where(where),
  ])
  return { properties, total: found?.total ?? 0 }
}

/** Every property the tab, the search and the filters find, over all the pages, for Select. */
export async function matchingRealEstateIds(
  workspaceId: string,
  query: RealEstateNarrowing & { tab?: RealEstateTab },
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .leftJoin(directoryListings, listingOfRealEstate)
    .where(and(eq(siteRealEstate.workspaceId, workspaceId), onTab(query.tab), narrowedRealEstate(query)))
  return rows.map((row) => row.id)
}

/** How many properties on this tab each of Filter's choices would leave, with the other filters kept on. */
export async function realEstateFilterCounts(
  workspaceId: string,
  query: RealEstateNarrowing & { tab?: RealEstateTab },
  database: CustomShellDb = db
): Promise<{ kind: Record<string, number>; deal: Record<string, number> }> {
  const by = async (column: typeof siteRealEstate.kindId | typeof siteRealEstate.deal, others: RealEstateNarrowing) => {
    const rows = await database
      .select({ value: column, total: count() })
      .from(siteRealEstate)
      .leftJoin(directoryListings, listingOfRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, workspaceId), onTab(query.tab), narrowedRealEstate(others)))
      .groupBy(column)
    return Object.fromEntries(rows.map((row) => [row.value ?? "", row.total]))
  }
  const [kind, deal] = await Promise.all([
    by(siteRealEstate.kindId, { ...query, kindId: undefined }),
    by(siteRealEstate.deal, { ...query, deal: undefined }),
  ])
  return { kind, deal }
}

/**
 * A report that cannot wait, as a row of Needs you: the property it is about,
 * under the report's own id, for one property can have two.
 */
export type ReportedProperty = SiteRealEstate & { report: { reason: PropertyReportReason; at: Date } }

export async function reportedProperties(
  workspaceId: string,
  query: RealEstateNarrowing,
  database: CustomShellDb = db
): Promise<ReportedProperty[]> {
  const reports = await urgentPropertyReports(workspaceId, query, database)
  if (!reports.length) return []
  const properties = await readRealEstate(theseRealEstate(workspaceId, [...new Set(reports.map((report) => report.propertyId))]), database)
  return reports.flatMap(({ id, reason, createdAt, propertyId }) => {
    const property = properties.find((each) => each.id === propertyId)
    return property ? [{ ...property, id, report: { reason, at: createdAt } }] : []
  })
}

/**
 * How many properties each tab holds, among those the search and Filter
 * leave. Needs you counts the properties and
 * changes that wait for an admin, never for the owner, and the reports that
 * cannot wait.
 */
export async function realEstateTabCounts(
  workspaceId: string,
  narrowing: RealEstateNarrowing = {},
  database: CustomShellDb = db
): Promise<Record<RealEstateTab, number>> {
  const [rows, needs] = await Promise.all([
    database
      .select({ status: siteRealEstate.status, total: count() })
      .from(siteRealEstate)
      .leftJoin(directoryListings, listingOfRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, workspaceId), narrowedRealEstate(narrowing)))
      .groupBy(siteRealEstate.status),
    realEstateNeedingYou(workspaceId, narrowing, database),
  ])
  const of = (status: string) => rows.find((row) => row.status === status)?.total ?? 0
  return {
    active: of("active"),
    waiting: needs.total,
    ended: of("ended"),
    draft: of("draft"),
  }
}

// ---------------------------------------------------------------------------
// Addresses and pins
// ---------------------------------------------------------------------------

const REAL_ESTATE_NOUN = { one: "property", many: "properties" }

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  if (RESERVED_REAL_ESTATE_SLUGS.includes(slug)) return true
  const [row] = await database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.workspaceId, workspaceId),
        eq(siteRealEstate.slug, slug),
        isAProperty,
        exceptId ? ne(siteRealEstate.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** The first free address for a title. A title with no letters an address can hold starts at "property". */
export function freeRealEstateSlug(workspaceId: string, title: string, database: CustomShellDb): Promise<string> {
  return firstFreeSlugRule(
    slugFromTitle(title) || "property",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    REAL_ESTATE_NOUN
  )
}

/** One of this site's listings as who listed a property, or a refusal in words. */
async function requireListerListing(workspaceId: string, listingId: string, database: CustomShellDb) {
  const listing = await listingChoice(workspaceId, listingId, database)
  if (!listing) throw new Error("That listing is not on this site any more.")
  return listing
}

/**
 * Looks a property's street address up once it is saved, for its map pin.
 * Nothing is asked twice about one address, and a failure is not an error: the
 * next save tries again. Run after the save has committed, so a slow answer
 * never holds the database.
 */
export async function locateRealEstate(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [row] = await database
    .select({
      address: siteRealEstate.address,
      locatedFor: siteRealEstate.locatedFor,
      neighbourhoodId: siteRealEstate.neighbourhoodId,
    })
    .from(siteRealEstate)
    .where(thisRealEstate(workspaceId, id))
    .limit(1)
  const address = row?.address.trim().slice(0, REAL_ESTATE_ADDRESS_MAX) ?? ""
  if (!row) return
  if (address === (row.locatedFor ?? "")) return settleHiddenSpot(workspaceId, id, database)
  const found = address ? await locateAddress(workspaceId, address, database) : null
  // No key or no answer, and nothing was known before: there is nothing to write.
  if (found && !found.found && found.reason === "unavailable" && row.locatedFor === null) return
  // The neighbourhood fills in by itself when Google names one of the site's
  // (Part 18), and only while the property has none, so a poster's own pick stays.
  const neighbourhood =
    found?.found && row.neighbourhoodId === null && found.areas.length
      ? neighbourhoodNamed(await siteNeighbourhoods(workspaceId, database), found.areas)
      : null
  await database
    .update(siteRealEstate)
    .set(
      found?.found
        ? {
            latitude: found.latitude,
            longitude: found.longitude,
            locatedFor: address,
            ...(neighbourhood ? { neighbourhoodId: neighbourhood.id } : {}),
          }
        : {
            latitude: null,
            longitude: null,
            locatedFor: found && !found.found && found.reason === "not-found" ? address : null,
          }
    )
    // Somebody may have changed the address while Google was answering.
    .where(
      and(
        thisRealEstate(workspaceId, id),
        eq(siteRealEstate.address, row.address),
        sql`${siteRealEstate.locatedFor} is not distinct from ${row.locatedFor}::varchar`
      )
    )
  await settleHiddenSpot(workspaceId, id, database)
  clearPublicDirectoryCache(workspaceId)
}

/**
 * Keeps the marker of a property with a hidden address (Part 19) near its door
 * and never on it. The spot is picked once and saved, so loading the page again
 * never narrows down where the door is. It is picked again only when the door
 * itself moved, and it goes when the address has no pin.
 */
async function settleHiddenSpot(workspaceId: string, id: string, database: CustomShellDb): Promise<void> {
  const [row] = await database
    .select({
      hideAddress: siteRealEstate.hideAddress,
      latitude: siteRealEstate.latitude,
      longitude: siteRealEstate.longitude,
      shownLatitude: siteRealEstate.shownLatitude,
      shownLongitude: siteRealEstate.shownLongitude,
    })
    .from(siteRealEstate)
    .where(thisRealEstate(workspaceId, id))
    .limit(1)
  if (!row?.hideAddress) return
  const door = row.latitude !== null && row.longitude !== null ? { latitude: row.latitude, longitude: row.longitude } : null
  const spot =
    row.shownLatitude !== null && row.shownLongitude !== null
      ? { latitude: row.shownLatitude, longitude: row.shownLongitude }
      : null
  if (door && spot && spotBelongsTo(spot, door)) return
  if (!door && !spot) return
  const next = door ? hiddenSpotNear(door) : null
  await database
    .update(siteRealEstate)
    .set({ shownLatitude: next?.latitude ?? null, shownLongitude: next?.longitude ?? null })
    .where(thisRealEstate(workspaceId, id))
  clearPublicDirectoryCache(workspaceId)
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** A property's details ready for its columns: checked, and its kind and own fields this site's. */
export async function detailsForSave(
  workspaceId: string,
  details: RealEstateDetails,
  database: CustomShellDb
): Promise<RealEstateDetails> {
  const cleaned = cleanRealEstateDetails(details)
  return {
    ...cleaned,
    kindId: await requireRealEstateKind(workspaceId, cleaned.kindId, database),
    neighbourhoodId: await requireNeighbourhood(workspaceId, cleaned.neighbourhoodId, database),
    customValues: cleanCustomValues(await listCustomSections(workspaceId, database, "property"), cleaned.customValues),
  }
}

/**
 * Why this property cannot be sent or shown yet, or null. The one door every
 * send, publish and approval goes through, and every save of an active one.
 */
export function realEstatePublishProblem(
  property: Pick<SiteRealEstate, "title" | "priceCents" | "address" | "enquiryEmail"> & {
    lister: Pick<RealEstateLister, "listingStatus">
  },
  options: { active?: boolean } = {}
): string | null {
  if (property.lister.listingStatus === "closed") return REAL_ESTATE_ERRORS.listingClosed
  return publishProblem(property, options)
}

/**
 * A new property from the dashboard's New dropdown: a title, for sale or for
 * rent, and who listed it. Always a draft. Enquiries go to the admin who made
 * it until they say otherwise.
 */
export async function createRealEstate(
  workspaceId: string,
  input: { title: string; deal: Deal; listingId: string | null; listerName?: string; kindId?: string | null },
  by: { userId: string; email: string },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const { title } = cleanRealEstateDetails({ ...emptyRealEstateDetails(), title: input.title })
  if (input.listingId) await requireListerListing(workspaceId, input.listingId, database)
  const kindId = await requireRealEstateKind(workspaceId, input.kindId ?? null, database)
  const at = now()
  const slug = await freeRealEstateSlug(workspaceId, title, database)
  const id = uuid()
  await database.insert(siteRealEstate).values({
    id,
    workspaceId,
    deal: input.deal,
    title,
    slug,
    kindId,
    listingId: input.listingId,
    listerName: cleanListerName(input.listerName ?? ""),
    enquiryEmail: by.email.toLowerCase(),
    createdByUserId: by.userId,
    createdAt: at,
    updatedAt: at,
  })
  await releaseAddress(database, workspaceId, "property", [slug])
  return { id }
}

const cleanListerName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, REAL_ESTATE_LISTER_NAME_MAX)

export type RealEstatePatch = Partial<RealEstateDetails> & {
  slug?: string
  /** One of this site's listings as who listed it, or null for a typed name. */
  listingId?: string | null
  listerName?: string
  /** The last day an active property is up, as "2027-01-14" on the site's clock. */
  endsOn?: string
}

/** The statuses an admin may change a property in. One that waits was sent by somebody, and is answered instead. */
const EDITABLE: readonly RealEstateStatus[] = ["draft", "active", "ended"]

/**
 * Saves some of a property's fields. The dashboard saves by itself, so a patch
 * holds only what changed. An active property is checked again as a whole,
 * because taking its price away would leave a published property without one.
 */
export async function updateRealEstate(
  workspaceId: string,
  id: string,
  patch: RealEstatePatch,
  database: CustomShellDb = db,
  options: { client?: PostingStripe } = {}
): Promise<SiteRealEstate> {
  // A Keep it up page that is open asks money for days from the old end. One paid for a moment ago counts first.
  if (patch.endsOn !== undefined) await closeOpenCheckouts(workspaceId, { ids: [id] }, { database, ...options })
  const before = await findRealEstate(workspaceId, id, database)
  if (!before || before.changesPropertyId) throw new Error(REAL_ESTATE_ERRORS.gone)
  if (!EDITABLE.includes(before.status)) throw new Error(REAL_ESTATE_ERRORS.notEditable)

  const { slug: wantedSlug, listingId, listerName, endsOn, ...details } = patch
  const at = now()
  const values: PgUpdateSetSource<typeof siteRealEstate> = { updatedAt: at }
  if (endsOn !== undefined) {
    if (before.status !== "active" || !before.endsAt) throw new Error(REAL_ESTATE_ERRORS.notActive)
    const timeZone = await siteTimeZone(workspaceId, database)
    const day = siteDay(timeZone, before.endsAt)
    if (before.pays && before.paidAt && endsOn < day) throw new Error(REAL_ESTATE_ERRORS.paidDays)
    // The day it has already keeps its own hour. A new one is reminded about again, seven days before it.
    if (endsOn !== day) values.endsAt = lastMomentOf(endsOn, timeZone, at)
  }
  const touched = REAL_ESTATE_DETAIL_KEYS.filter((key) => details[key] !== undefined)
  if (touched.length) {
    if (before.units.length) {
      if (details.deal === "sale") throw new Error(REAL_ESTATE_ERRORS.buildingIsRental)
      if (details.priceCents !== undefined && details.priceCents !== before.priceCents) {
        throw new Error(REAL_ESTATE_ERRORS.buildingPrice)
      }
    }
    const next = await detailsForSave(workspaceId, { ...before, ...details }, database)
    // Asked before the write, so an active property that would lose its price
    // is refused in words. The same is asked again after it, for two saves at once.
    if (before.status === "active") {
      const problem = realEstatePublishProblem({ ...before, ...next }, { active: true })
      if (problem) throw new Error(problem)
    }
    // The whole property is checked, and only what was sent is written, so two
    // admins on two fields never undo each other. The pairs go together.
    const write = new Set<keyof RealEstateDetails>(touched)
    for (const pair of PAIRED_REAL_ESTATE_DETAILS) {
      if (pair.some((key) => write.has(key))) for (const key of pair) write.add(key)
    }
    for (const key of write) Object.assign(values, { [key]: next[key] })
  }
  if (listingId !== undefined) {
    if (listingId) await requireListerListing(workspaceId, listingId, database)
    values.listingId = listingId
  }
  if (listerName !== undefined) values.listerName = cleanListerName(listerName)
  if (wantedSlug !== undefined) {
    const slug = wantedSlug.trim()
    if (RESERVED_REAL_ESTATE_SLUGS.includes(slug)) throw new Error(REAL_ESTATE_ERRORS.reservedSlug)
    await requireFreeSlugRule(slug, (candidate) => slugIsTaken(workspaceId, candidate, id, database), REAL_ESTATE_NOUN)
    values.slug = slug
  }

  const saved = await database.transaction(async (tx) => {
    const row = await saveKeepingOldAddress(
      tx,
      { siteId: workspaceId, kind: "property", changesAddress: values.slug !== undefined },
      async (inner) => {
        const [found] = await inner
          .select({ slug: siteRealEstate.slug })
          .from(siteRealEstate)
          .where(thisRealEstate(workspaceId, id))
        return found?.slug ?? null
      },
      async (inner) => {
        const [updated] = await inner
          .update(siteRealEstate)
          .set(values)
          .where(
            and(
              thisRealEstate(workspaceId, id),
              inArray(siteRealEstate.status, endsOn === undefined ? [...EDITABLE] : ["active"]),
              // Days that were paid for while this was being saved are never written over.
              endsOn === undefined ? undefined : sql`${siteRealEstate.endsAt} = ${before.endsAt!.toISOString()}::timestamptz`,
              isAProperty
            )
          )
          .returning()
        return updated
      }
    )
    if (!row) throw new Error(REAL_ESTATE_ERRORS.gone)
    const after = (await findRealEstate(workspaceId, id, tx))!
    if (after.status === "active") {
      const problem = realEstatePublishProblem(after, { active: true })
      // Thrown inside the transaction, so nothing of this save is kept.
      if (problem) throw new Error(problem)
    }
    return after
  })
  clearPublicDirectoryCache(workspaceId)
  if (details.address !== undefined || details.hideAddress !== undefined) {
    await locateRealEstate(workspaceId, id, database)
  }
  if (details.priceCents !== undefined) await noteRealEstatePrice(workspaceId, id, database)
  return saved
}

/** An active property's columns: up from now for its days, 90 for a sale and 30 for a rental. */
function activeFrom(deal: Deal, at: Date) {
  return {
    status: "active" as const,
    listedAt: at,
    endsAt: new Date(at.getTime() + REAL_ESTATE_DAYS[deal] * DAY_MS),
    endedAt: null,
    endReason: null,
    showAsEnded: false,
    remindedFor: null,
  }
}

/** Puts a draft up for its days. */
export async function publishRealEstate(
  workspaceId: string,
  id: string,
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const property = await findRealEstate(workspaceId, id, database)
  if (!property || property.changesPropertyId) throw new Error(REAL_ESTATE_ERRORS.gone)
  const problem = realEstatePublishProblem(property)
  if (problem) throw new Error(problem)
  const [row] = await database
    .update(siteRealEstate)
    .set({ ...activeFrom(property.deal, at), reviewedByUserId: adminId, reviewedAt: at, updatedAt: at })
    .where(and(thisRealEstate(workspaceId, id), eq(siteRealEstate.status, "draft")))
    .returning({ id: siteRealEstate.id })
  if (!row) throw new Error(REAL_ESTATE_ERRORS.dealtWith)
  clearPublicDirectoryCache(workspaceId)
  await locateRealEstate(workspaceId, id, database)
  await noteRealEstatePrice(workspaceId, id, database, at)
}

/**
 * A new draft with another property's details, who listed it, its pin and its
 * units. `again` keeps the title, for an ended property posted again;
 * otherwise it ends with "(copy)".
 */
export async function copyRealEstate(
  workspaceId: string,
  id: string,
  by: { userId: string },
  options: { again?: boolean } = {},
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const source = await findRealEstate(workspaceId, id, database)
  if (!source || source.changesPropertyId) throw new Error(REAL_ESTATE_ERRORS.gone)
  if (options.again && source.status !== "ended") {
    throw new Error("That property has not ended, so there is nothing to post again.")
  }
  const [own] = await database
    .select({
      listerName: siteRealEstate.listerName,
      latitude: siteRealEstate.latitude,
      longitude: siteRealEstate.longitude,
      locatedFor: siteRealEstate.locatedFor,
    })
    .from(siteRealEstate)
    .where(thisRealEstate(workspaceId, id))
  const title = options.again ? source.title : copyName(source.title, REAL_ESTATE_TITLE_MAX)
  const slug = await freeRealEstateSlug(workspaceId, title, database)
  const at = now()
  const copyId = uuid()
  await database.transaction(async (tx) => {
    await tx.insert(siteRealEstate).values({
      ...copyOfDetails(source),
      ...own,
      id: copyId,
      workspaceId,
      title,
      slug,
      listingId: source.lister.listingId,
      createdByUserId: by.userId,
      createdAt: at,
      updatedAt: at,
    })
    if (source.units.length) {
      await tx.insert(realEstateUnits).values(
        source.units.map(({ id: _id, ...unit }, index) => ({
          ...unit,
          id: uuid(),
          workspaceId,
          propertyId: copyId,
          displayOrder: index,
          createdAt: at,
          updatedAt: at,
        }))
      )
    }
  })
  await releaseAddress(database, workspaceId, "property", [slug])
  return { id: copyId }
}

/** What deleting these takes with it, said before anything goes. */
export async function realEstateDeleteImpact(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ properties: number; changes: number; enquiries: number; viewings: number; applications: number }> {
  if (!ids.length) return { properties: 0, changes: 0, enquiries: 0, viewings: 0, applications: 0 }
  // The people go by foreign key, so what is counted is what is on file now.
  const [[rows], enquiries, viewings, applications] = await Promise.all([
    database
      .select({
        properties: sql<number>`count(*) filter (where ${siteRealEstate.changesPropertyId} is null)::int`,
        // A change ticked by itself, and one that goes with the property it is to.
        changes: sql<number>`count(*) filter (where ${siteRealEstate.changesPropertyId} is not null)::int`,
      })
      .from(siteRealEstate)
      .where(
        and(
          eq(siteRealEstate.workspaceId, workspaceId),
          or(inArray(siteRealEstate.id, ids), inArray(siteRealEstate.changesPropertyId, ids))
        )
      ),
    database.$count(
      realEstateEnquiries,
      and(eq(realEstateEnquiries.workspaceId, workspaceId), inArray(realEstateEnquiries.propertyId, ids))
    ),
    database.$count(
      realEstateViewingBookings,
      and(eq(realEstateViewingBookings.workspaceId, workspaceId), inArray(realEstateViewingBookings.propertyId, ids))
    ),
    database.$count(
      realEstateApplications,
      and(eq(realEstateApplications.workspaceId, workspaceId), inArray(realEstateApplications.propertyId, ids))
    ),
  ])
  return { properties: rows?.properties ?? 0, changes: rows?.changes ?? 0, enquiries, viewings, applications }
}

/** How many changes wait to these active properties. Ending a property drops the one that waits to it. */
export async function changesDroppedByEnding(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<number> {
  if (!ids.length) return 0
  const change = alias(siteRealEstate, "change")
  const [found] = await database
    .select({ total: count() })
    .from(siteRealEstate)
    .innerJoin(change, and(eq(change.changesPropertyId, siteRealEstate.id), eq(change.status, "waiting")))
    .where(and(theseRealEstate(workspaceId, ids), eq(siteRealEstate.status, "active")))
  return found?.total ?? 0
}

/**
 * Deletes these rows, with the old addresses that led to them and the photos
 * a form sent. Their units and any waiting change go by foreign key. Answers
 * the ids that went.
 */
async function deleteRealEstateRows(workspaceId: string, which: SQL | undefined, database: CustomShellDb): Promise<string[]> {
  const gone = await database.transaction(async (tx) => {
    const deleted = await tx
      .delete(siteRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, workspaceId), which))
      .returning({ id: siteRealEstate.id, slug: siteRealEstate.slug, uploads: siteRealEstate.uploads })
    await forgetAddressesOf(
      tx,
      workspaceId,
      "property",
      deleted.map((row) => row.slug).filter(Boolean)
    )
    return deleted
  })
  // After the delete, and never undoing it: a file left behind is the smaller harm.
  await deleteUploads(gone.flatMap((row) => row.uploads))
  return gone.map((row) => row.id)
}

/** Deletes properties, or changes to them. */
export async function deleteRealEstate(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  const done = await deleteRealEstateRows(workspaceId, theseRealEstate(workspaceId, ids), database)
  if (done.length) clearPublicDirectoryCache(workspaceId)
  const doneSet = new Set(done)
  return { done, kept: ids.filter((id) => !doneSet.has(id)) }
}

/**
 * Withdraw: takes back what a poster sent while it still waits for an answer,
 * a new property or a change to one that is up, which stays as it is. Whose
 * it is and that it waits are part of the delete, so an approval and a
 * withdraw at the same moment never both happen. False means there was
 * nothing left to take back.
 */
export async function withdrawRealEstate(
  workspaceId: string,
  what: { propertyId: string } | { changeTo: string },
  sentBy: { userId: string } | "form",
  database: CustomShellDb = db
): Promise<boolean> {
  const gone = await deleteRealEstateRows(
    workspaceId,
    and(
      "changeTo" in what
        ? eq(siteRealEstate.changesPropertyId, what.changeTo)
        : and(eq(siteRealEstate.id, what.propertyId), isAProperty),
      sentBy === "form" ? eq(siteRealEstate.source, "form") : eq(siteRealEstate.ownerUserId, sentBy.userId),
      eq(siteRealEstate.status, "waiting")
    ),
    database
  )
  return gone.length > 0
}

/** Gives a whole selection one kind, or none. */
export async function setRealEstateKind(
  workspaceId: string,
  ids: string[],
  kindId: string | null,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const kind = await requireRealEstateKind(workspaceId, kindId, database)
  const asked = and(theseRealEstate(workspaceId, ids), inArray(siteRealEstate.status, [...EDITABLE]), isAProperty)
  const found = await database
    .select({ id: siteRealEstate.id, kindId: siteRealEstate.kindId })
    .from(siteRealEstate)
    .where(asked)
  const same = found.filter((row) => row.kindId === kind).map((row) => row.id)
  const changed =
    found.length > same.length
      ? await database
          .update(siteRealEstate)
          .set({ kindId: kind, updatedAt: now() })
          .where(and(asked, sql`${siteRealEstate.kindId} is distinct from ${kind}`))
          .returning({ id: siteRealEstate.id })
      : []
  if (changed.length) clearPublicDirectoryCache(workspaceId)
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

// ---------------------------------------------------------------------------
// Ending
// ---------------------------------------------------------------------------

/**
 * Stops showing a sold or rented property as Sold on the site (Part 23). It
 * leaves the Recently sold page, and its own page says "No longer available"
 * and loses its photos. An admin, the agent and the person who posted it can
 * all do this before the 12 months are up, because an owner's consent to
 * advertise a sale can end. False when it was not being shown.
 */
export async function stopShowingAsEnded(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<boolean> {
  const [row] = await database
    .update(siteRealEstate)
    .set({ showAsEnded: false, updatedAt: at })
    .where(and(thisRealEstate(workspaceId, id), eq(siteRealEstate.status, "ended"), eq(siteRealEstate.showAsEnded, true)))
    .returning({ id: siteRealEstate.id })
  // Its page is kept for two minutes, and consent that has ended cannot wait that long.
  if (row) clearPublicDirectoryCache(workspaceId)
  return Boolean(row)
}

/**
 * Ends every active property that matches, and answers any change still
 * waiting on one. A property past its days ended the moment they ran out,
 * however late the background step was.
 *
 * `showAsEnded` is "Show it as Sold on the site", and only a sold or rented
 * property can have it: its page stays up saying so and keeps its photos.
 * Without it the page says "No longer available".
 */
export async function endActiveRealEstate(
  where: SQL | undefined,
  reason: EndReason,
  database: CustomShellDb = db,
  at: Date = now(),
  showAsEnded = false
): Promise<{ id: string; workspaceId: string }[]> {
  const ended = await database.transaction(async (tx) => {
    const rows = await tx
      .update(siteRealEstate)
      .set({
        status: "ended",
        endReason: reason,
        // An admin's Featured switch ends with the property, so one put back up starts with it off (Part 42).
        featured: false,
        showAsEnded: showAsEnded && (reason === "sold" || reason === "rented"),
        endedAt: reason === "expired" ? sql`${siteRealEstate.endsAt}` : at,
        updatedAt: at,
      })
      .where(and(eq(siteRealEstate.status, "active"), where))
      .returning({ id: siteRealEstate.id, workspaceId: siteRealEstate.workspaceId })
    if (rows.length) {
      await tx
        .update(siteRealEstate)
        .set({ status: "refused", reviewNote: ENDED_CHANGE_NOTES[reason], reviewedAt: at, updatedAt: at })
        .where(
          and(
            inArray(
              siteRealEstate.changesPropertyId,
              rows.map((row) => row.id)
            ),
            eq(siteRealEstate.status, "waiting")
          )
        )
    }
    return rows
  })
  for (const site of new Set(ended.map((row) => row.workspaceId))) clearPublicDirectoryCache(site)
  return ended
}

/**
 * End, on Select's action bar: taken down by an admin. A Keep it up payment
 * page still open for one of them is closed, so nobody pays to keep up a
 * property that has ended.
 */
export async function endRealEstate(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db,
  options: { client?: PostingStripe } = {}
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const same = await database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(and(theseRealEstate(workspaceId, ids), eq(siteRealEstate.status, "ended")))
  const ended = await endActiveRealEstate(theseRealEstate(workspaceId, ids), "admin", database)
  await closeOpenCheckouts(workspaceId, { ids: ended.map((row) => row.id) }, { database, ...options })
  return countBulkChange(
    ids,
    ended.map((row) => row.id),
    same.map((row) => row.id)
  )
}

/**
 * `Mark as sold`, `Mark as rented` and `Take it down`, on one active property.
 * It ends at once, with no review. A property for sale is sold and a rental is
 * rented, so the word always matches the property. A Keep it up payment page
 * still open for it is closed, so nobody pays to keep up a property that has
 * ended.
 */
export async function markRealEstateEnded(
  workspaceId: string,
  id: string,
  input: { how: "done" | "down"; showAsEnded?: boolean; by: "admin" | "poster" },
  database: CustomShellDb = db,
  at: Date = now(),
  options: { client?: PostingStripe } = {}
): Promise<EndReason> {
  const [row] = await database
    .select({ deal: siteRealEstate.deal })
    .from(siteRealEstate)
    .where(and(thisRealEstate(workspaceId, id), isAProperty))
    .limit(1)
  if (!row) throw new Error(REAL_ESTATE_ERRORS.gone)
  const reason: EndReason = input.how === "down" ? input.by : readDeal(row.deal) === "rent" ? "rented" : "sold"
  const ended = await endActiveRealEstate(thisRealEstate(workspaceId, id), reason, database, at, input.showAsEnded === true)
  if (!ended.length) throw new Error(REAL_ESTATE_ERRORS.notActive)
  await closeOpenCheckouts(workspaceId, { ids: [id] }, { database, at, ...options })
  return reason
}

/**
 * The listing closed for good, so its active properties end with it, and
 * anything waiting from it is answered. Run inside the save that closes it.
 */
export async function endRealEstateAtListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb,
  at: Date = now()
): Promise<void> {
  if (!listingIds.length) return
  const here = and(eq(siteRealEstate.workspaceId, workspaceId), inArray(siteRealEstate.listingId, listingIds))
  await endActiveRealEstate(here, "admin", database, at)
  await database
    .update(siteRealEstate)
    .set({ status: "refused", reviewNote: "The listing was closed for good.", reviewedAt: at, updatedAt: at })
    .where(and(here, inArray(siteRealEstate.status, [...WAITING_STATUSES])))
}

/** How many properties go when these listings are deleted, for the warning. */
export async function realEstateAtListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db
): Promise<number> {
  if (!listingIds.length) return 0
  const [row] = await database
    .select({ properties: count() })
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.workspaceId, workspaceId), inArray(siteRealEstate.listingId, listingIds), isAProperty))
  return row?.properties ?? 0
}

/** The listings' properties go by foreign key when they are deleted; their old addresses have none, so they go here. */
export async function forgetRealEstateAddressesAtListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb
): Promise<void> {
  if (!listingIds.length) return
  const rows = await database
    .select({ slug: siteRealEstate.slug })
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.workspaceId, workspaceId), inArray(siteRealEstate.listingId, listingIds), isAProperty))
  await forgetAddressesOf(
    database,
    workspaceId,
    "property",
    rows.map((row) => row.slug)
  )
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

export type RealEstateDecision = {
  /** The live property after an approval, the sent row after a refusal. */
  propertyId: string
  change: boolean
  approved: boolean
  /** Approved, and waiting for its poster to pay before it goes up (Part 12). */
  unpaid: boolean
}

/**
 * Approves a property, which puts it up for its days from now, or a change,
 * which goes onto the live property and adds no days. The check that it is
 * still waiting is part of the write, so two admins never answer twice.
 */
export async function approveRealEstate(
  workspaceId: string,
  id: string,
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateDecision> {
  const sent = await findRealEstate(workspaceId, id, database)
  if (!sent) throw new Error(REAL_ESTATE_ERRORS.gone)
  if (sent.status !== "waiting") throw new Error(REAL_ESTATE_ERRORS.dealtWith)
  const problem = realEstatePublishProblem(sent)
  if (problem) throw new Error(problem)

  if (!sent.changesPropertyId) {
    // A property its poster pays for waits for the payment, at the price
    // Settings has today. With nothing left to charge, it goes up free.
    const fee = await feeAtApproval(workspaceId, sent, database)
    const [row] = await database
      .update(siteRealEstate)
      .set({
        ...(fee
          ? { status: "unpaid" as const, feeCents: fee.cents, feeCurrency: fee.currency, stripeSessionId: null }
          : { ...activeFrom(sent.deal, at), pays: false }),
        reviewNote: "",
        reviewedByUserId: adminId,
        reviewedAt: at,
        updatedAt: at,
      })
      .where(and(thisRealEstate(workspaceId, id), eq(siteRealEstate.status, "waiting")))
      .returning({ id: siteRealEstate.id })
    if (!row) throw new Error(REAL_ESTATE_ERRORS.dealtWith)
    // An admin has read it, so nothing forwards away from its address now.
    // The public form leaves this to the approval: what a stranger types must
    // not be able to take an old address's forward away.
    await releaseAddress(database, workspaceId, "property", [sent.slug])
    await keepUploads(workspaceId, id, adminId, database, at)
    clearPublicDirectoryCache(workspaceId)
    await locateRealEstate(workspaceId, id, database)
    // Nothing is written while it waits for its payment. The payment does it.
    await noteRealEstatePrice(workspaceId, id, database, at)
    return { propertyId: id, change: false, approved: true, unpaid: fee !== null }
  }

  const liveId = sent.changesPropertyId
  await database.transaction(async (tx) => {
    // The live property is held first, the order ending a property takes them
    // in, so an approval and an ending at the same moment wait for each other.
    await tx.select({ id: siteRealEstate.id }).from(siteRealEstate).where(thisRealEstate(workspaceId, liveId)).for("update")
    // A poster's form sends the whole list of units with every change, so the
    // change's units take the place of the live ones. Moved before the change
    // is deleted, because its units would go with it.
    await tx.delete(realEstateUnits).where(eq(realEstateUnits.propertyId, liveId))
    await tx.update(realEstateUnits).set({ propertyId: liveId }).where(eq(realEstateUnits.propertyId, id))
    // Then the change: whoever deletes it is the one who answers it.
    const [gone] = await tx
      .delete(siteRealEstate)
      .where(and(thisRealEstate(workspaceId, id), eq(siteRealEstate.status, "waiting")))
      .returning({ id: siteRealEstate.id })
    if (!gone) throw new Error(REAL_ESTATE_ERRORS.dealtWith)
    // A change carries the property's details only, so who listed it stays.
    const [live] = await tx
      .update(siteRealEstate)
      .set({ ...copyOfDetails(sent), reviewedByUserId: adminId, reviewedAt: at, updatedAt: at })
      .where(and(thisRealEstate(workspaceId, liveId), eq(siteRealEstate.status, "active")))
      .returning({ id: siteRealEstate.id })
    if (!live) throw new Error("That property is not active any more, so the change can't go onto it.")
  })
  clearPublicDirectoryCache(workspaceId)
  await locateRealEstate(workspaceId, liveId, database)
  // An approved change counts as a price change like an admin's own edit (Part 30).
  await noteRealEstatePrice(workspaceId, liveId, database, at)
  return { propertyId: liveId, change: true, approved: true, unpaid: false }
}

/** Turns a property or a change down with a note. A live property stays as it was. */
export async function rejectRealEstate(
  workspaceId: string,
  id: string,
  note: string,
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateDecision> {
  const [row] = await database
    .update(siteRealEstate)
    .set({
      status: "refused",
      reviewNote: note.trim().slice(0, REAL_ESTATE_REVIEW_NOTE_MAX),
      reviewedByUserId: adminId,
      reviewedAt: at,
      updatedAt: at,
    })
    .where(and(thisRealEstate(workspaceId, id), eq(siteRealEstate.status, "waiting")))
    .returning({ id: siteRealEstate.id, changesPropertyId: siteRealEstate.changesPropertyId })
  if (!row) throw new Error(REAL_ESTATE_ERRORS.dealtWith)
  return { propertyId: row.id, change: row.changesPropertyId !== null, approved: false, unpaid: false }
}

// ---------------------------------------------------------------------------
// The open record
// ---------------------------------------------------------------------------

/** Another property at the same street address and unit, active or waiting (Part 11). It warns and never stops anything. */
export type SameRealEstate = { id: string; title: string; status: RealEstateStatus }

const plainText = (column: SQL) => sql`lower(regexp_replace(btrim(${column}), '\\s+', ' ', 'g'))`

/**
 * The same property posted twice: same street address and same unit, capitals
 * and spacing ignored. A unit of a building is not a property of its own, so
 * it never warns against its building.
 */
async function sameRealEstatePostedTwice(
  workspaceId: string,
  property: Pick<SiteRealEstate, "id" | "address" | "unit" | "changesPropertyId">,
  database: CustomShellDb
): Promise<SameRealEstate | null> {
  if (!property.address.trim()) return null
  const [found] = await database
    .select({ id: siteRealEstate.id, title: siteRealEstate.title, status: siteRealEstate.status })
    .from(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.workspaceId, workspaceId),
        ne(siteRealEstate.id, property.id),
        // A change is never its own property's twin.
        property.changesPropertyId ? ne(siteRealEstate.id, property.changesPropertyId) : undefined,
        isAProperty,
        inArray(siteRealEstate.status, ["active", ...WAITING_STATUSES]),
        sql`${plainText(sql`${siteRealEstate.address}`)} = ${plainText(sql`${property.address}::text`)}`,
        sql`${plainText(sql`${siteRealEstate.unit}`)} = ${plainText(sql`${property.unit}::text`)}`
      )
    )
    // An active one first: that is the one visitors can already see.
    .orderBy(sql`${siteRealEstate.status} = 'active' desc`, asc(siteRealEstate.createdAt))
    .limit(1)
  return found ? { ...found, status: readRealEstateStatus(found.status) } : null
}

export type RealEstateRecord = {
  property: SiteRealEstate
  /** The lister's typed name, kept under a listing for when it is taken off. */
  typedListerName: string
  postedBy: { name: string; email: string } | null
  /** For a change: the live property as visitors see it now. */
  live: SiteRealEstate | null
  /** For a live property: whether a poster's change to it waits. */
  waitingChangeId: string | null
  /** For one that waits: another property at the same address and unit. */
  same: SameRealEstate | null
}

export async function getRealEstateRecord(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<RealEstateRecord | null> {
  const property = await findRealEstate(workspaceId, id, database)
  if (!property) return null
  const poster = alias(customShellUsers, "poster")
  const change = alias(siteRealEstate, "change")
  const [[extra], live, same] = await Promise.all([
    database
      .select({
        listerName: siteRealEstate.listerName,
        name: poster.name,
        email: poster.email,
        changeId: change.id,
      })
      .from(siteRealEstate)
      // An agent's property is posted by the agent, whoever typed it in.
      .leftJoin(poster, sql`${poster.id} = coalesce(${siteRealEstate.ownerUserId}, ${siteRealEstate.createdByUserId})`)
      .leftJoin(change, and(eq(change.changesPropertyId, siteRealEstate.id), eq(change.status, "waiting")))
      .where(thisRealEstate(workspaceId, id))
      .limit(1),
    property.changesPropertyId ? findRealEstate(workspaceId, property.changesPropertyId, database) : null,
    property.status === "waiting" ? sameRealEstatePostedTwice(workspaceId, property, database) : null,
  ])
  return {
    property,
    typedListerName: extra?.listerName ?? "",
    postedBy:
      property.source === "form"
        ? { name: property.posterName, email: property.posterEmail }
        : extra?.email
          ? { name: extra.name ?? "", email: extra.email }
          : null,
    live,
    waitingChangeId: extra?.changeId ?? null,
    same,
  }
}
