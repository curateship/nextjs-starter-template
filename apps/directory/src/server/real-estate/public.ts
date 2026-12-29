import { and, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm"

import {
  cleanCustomValues,
  customSectionsForDisplay,
  type CustomSection,
  type CustomSectionView,
} from "@/lib/directory/custom-fields"
import {
  countedFieldFilters,
  fieldFilterBoxes,
  fieldFilterConditions,
  fieldFilterToken,
  readDirectoryFieldFilters,
  type DirectoryFieldFilter,
  type FieldFilterCondition,
} from "@/lib/directory/field-filters"
import {
  formatDirectoryDistance,
  parseDirectoryNearPoint,
  type DirectoryNearPoint,
} from "@/lib/directory/public-search"
import { listingShareImageVersion } from "@/lib/directory/listing-share-image"
import { LISTING_PAGE_STATUSES, readListingStatus } from "@/lib/directory/listing-status"
import { wallClockAt } from "@/lib/events/event-time"
import { eventDateWindow } from "@/lib/events/events-page"
import { readVideoLink, type VideoLink } from "@/lib/notes/video-links"
import {
  addressWithoutNumber,
  bedsText,
  brokerageText,
  dayText,
  freeFromText,
  includesText,
  leaseText,
  NEW_TAG_DAYS,
  priceText,
  reducedFromCents,
  shortPriceText,
  shownAddressText,
  sizeText,
  specsText,
  unitsFreeText,
  yesNoText,
  type Deal,
} from "@/lib/real-estate/real-estate-fields"
import {
  dealOfSearch,
  REAL_ESTATE_MAP_LIMIT,
  REAL_ESTATE_PAGE_SIZE,
  type RealEstatePageSearch,
} from "@/lib/real-estate/real-estate-page"
import type { PublicRealEstateCard } from "@/lib/real-estate/real-estate-card"
import type { PublicOpenHouse, PublicViewingTime } from "@/lib/real-estate/real-estate-times"
import { realEstateShareLine } from "@/lib/real-estate/real-estate-share-image"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"
import { distanceKmFrom } from "@/server/directory/distance"
import { featuredPropertyIds, propertyIsFeatured } from "@/server/directory/featured"
import { listingsNearSpot, type PublicListingCard, type PublicSite, type VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { directoryListings } from "@/server/directory/schema"
import { directoryMapDisplayKey, directorySettingsFor, siteTimeZone } from "@/server/directory/settings"
import { listRealEstateKinds } from "@/server/real-estate/kinds"
import { isAProperty } from "@/server/real-estate/lister"
import { siteNeighbourhoods } from "@/server/real-estate/neighbourhoods"
import {
  activeRealEstateOnSite,
  realEstateMatching,
  realEstateOrder,
  visibleLatitude,
  visibleLongitude,
  type RealEstateFilters,
} from "@/server/real-estate/public-filters"
import { readRealEstate, type RealEstateKindChip, type SiteRealEstate } from "@/server/real-estate/real-estate"
import { rentalFilesTaken } from "@/server/real-estate/rental-applications"
import { publicTimesOf, siteClock, tagOpenHouses } from "@/server/real-estate/times"
import { siteRealEstate } from "@/server/real-estate/schema"
import { readMortgageRateBps } from "@/server/real-estate/settings"

/**
 * What a visitor may read of a site's properties (task real-estate/01, Parts
 * 1 to 8). Every read takes the site from the visited address.
 *
 * A list only ever shows properties that are active and whose days have not
 * ended, so a background step that runs late never shows one that is over. An
 * ended property's own page still opens: it says Sold or Rented and keeps its
 * photos when its poster ticked "Show it as Sold on the site", and otherwise
 * says "No longer available" and drops its photos, floor plans, video and
 * street number. A draft, a property waiting for an answer, one that was
 * turned down and a poster's waiting change have no public page at all.
 *
 * The address enquiries go to, and who posted a property, never leave the
 * server.
 */

/** Properties with a page of their own: active ones, and those that were active once. */
export function realEstatePagesOnSite(siteId: string) {
  return and(eq(siteRealEstate.workspaceId, siteId), isAProperty, inArray(siteRealEstate.status, ["active", "ended"]))
}

/** The minute, for a cache key: a property never stays in a remembered list past the minute it ended. */
const minuteOf = (at: Date) => Math.floor(at.getTime() / 60_000)

/** Whether this visitor may read the site's properties. `isSignedIn` is only asked while the page is kept for members. */
export async function realEstateAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<boolean> {
  const visibility = await readPageVisibility(siteId, "/real-estate", database)
  return visibility === "everyone" || (visibility === "members" && (await isSignedIn()))
}

/**
 * A property a visitor can read right now, by id, for Report a problem (Part
 * 31). Only one that is up: an ended page has no report link, and a draft is
 * not found at all, so nobody learns one exists by guessing ids.
 */
export async function findReportableRealEstate(
  siteId: string,
  id: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ id: string; title: string } | null> {
  const [row] = await database
    .select({ id: siteRealEstate.id, title: siteRealEstate.title })
    .from(siteRealEstate)
    .where(and(activeRealEstateOnSite(siteId, at), eq(siteRealEstate.id, id)))
    .limit(1)
  return row ?? null
}

/** Which of these addresses open a property's page, for old addresses deciding where to forward. */
export async function realEstatePagesThatExist(
  siteId: string,
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ slug: siteRealEstate.slug })
    .from(siteRealEstate)
    .where(and(realEstatePagesOnSite(siteId), inArray(siteRealEstate.slug, slugs)))
  return rows.map((row) => row.slug)
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

export type { PublicRealEstateCard }

const DAY_MS = 24 * 60 * 60 * 1000

export function cardOf(property: SiteRealEstate, at: Date, distanceKm: number | null = null): PublicRealEstateCard {
  return {
    id: property.id,
    slug: property.slug,
    title: property.title,
    deal: property.deal,
    kind: property.kind,
    price: priceText(property),
    specs: property.units.length ? unitsFreeText(property.units) : specsText(property),
    address: shownAddressText(property),
    neighbourhood: property.neighbourhood?.name ?? "",
    image: property.featuredImage || property.gallery[0] || "",
    building: property.units.length > 0,
    // From the day it first went up. Keeping it up and approving a change leave that day alone.
    isNew: property.listedAt !== null && at.getTime() - property.listedAt.getTime() < NEW_TAG_DAYS * DAY_MS,
    // A building's price is its cheapest free unit's, which moves when a unit is rented.
    priceReduced: property.units.length === 0 && reducedFromCents(property, at) !== null,
    // Filled in for a whole list at once, by `tagOpenHouses`.
    openHouse: "",
    distance: formatDirectoryDistance(distanceKm),
    // Said by the Real estate page's own read, which knows which list it is.
    featured: false,
  }
}

/** One property on the map: where its marker goes, what the marker says, and the card behind it. */
export type RealEstatePin = {
  id: string
  title: string
  latitude: number
  longitude: number
  /** "$899K", "$2,400" or "From $2,100". */
  label: string
  /** Its poster hid the exact address, so this is a spot near the door and is drawn as a circle. */
  approximate: boolean
  card: PublicRealEstateCard
}

export type RealEstateMap = {
  apiKey: string
  pins: RealEstatePin[]
  /** Matching properties that have a place on the map, before the cap. */
  total: number
  /** Matching properties with no place, which the map cannot draw. */
  unplaced: number
}

/** What the filter panel offers on this site. */
export type RealEstateFilterChoices = {
  kinds: { id: string; name: string }[]
  /**
   * The site's neighbourhoods that hold a property right now, so no chip
   * leads to an empty list on a site with seventy of them. Empty on a site
   * that named no neighbourhood category.
   */
  neighbourhoods: { slug: string; name: string }[]
  /** The site's own property fields that are ticked "Use as a filter", counted under the other filters. */
  fields: DirectoryFieldFilter[]
}

export type OpenRealEstate = {
  site: PublicSite
  deal: Deal
  /** How many properties each tab holds under the filters both tabs share, for its pill. */
  counts: Record<Deal, number>
  properties: PublicRealEstateCard[]
  total: number
  page: number
  pageSize: number
  choices: RealEstateFilterChoices
  /** The neighbourhood the list is narrowed to, when the address names one of the site's. */
  area: { slug: string; name: string } | null
  /** The listing whose properties these are, when the address names one. */
  lister: { slug: string; name: string } | null
  /** Whether the site's map is switched on and has its key. */
  mapAvailable: boolean
  /** The same properties as markers. Null on the cards view, and when the site has no map. */
  map: RealEstateMap | null
  /** How many active properties have an open house this weekend, on both tabs together (Part 35). */
  openHousesThisWeekend: number
}

/** A marker's words: a building reads "From $2,100". */
function pinLabel(property: SiteRealEstate): string {
  if (property.priceCents === null) return ""
  const price = shortPriceText(property.priceCents)
  return property.units.length ? `From ${price}` : price
}

/**
 * The field filters with their counts. Each box is counted under every other
 * filter that is on, and a field's own boxes are counted without that field,
 * so ticking "Pool" never empties the count beside "Garage".
 */
async function countedFields(
  siteId: string,
  sections: CustomSection[],
  filters: RealEstateFilters,
  ticked: readonly string[],
  at: Date,
  database: CustomShellDb
): Promise<DirectoryFieldFilter[]> {
  const fields = fieldFilterBoxes(sections)
  if (!fields.length) return []
  const conditions = filters.fieldConditions ?? []
  type Field = (typeof fields)[number]
  const isOwn = (field: Field, condition: FieldFilterCondition) =>
    condition.section === field.section && condition.key === field.key
  const batches = [
    fields.filter((field) => !conditions.some((condition) => isOwn(field, condition))),
    ...fields.filter((field) => conditions.some((condition) => isOwn(field, condition))).map((field) => [field]),
  ].filter((batch) => batch.length > 0)

  const counts = new Map<string, number>()
  await Promise.all(
    batches.map(async (batch) => {
      const where = realEstateMatching(
        siteId,
        { ...filters, fieldConditions: conditions.filter((condition) => !batch.some((field) => isOwn(field, condition))) },
        at
      )
      const result = await database.execute(sql`
        SELECT
          wanted.section AS "section",
          wanted.key AS "key",
          jsonb_typeof(real_estate_properties.custom_values -> wanted.section -> wanted.key) AS "kind",
          real_estate_properties.custom_values -> wanted.section ->> wanted.key AS "answer",
          count(*)::int AS "count"
        FROM real_estate_properties
        CROSS JOIN (VALUES ${sql.join(
          batch.map((field) => sql`(${field.section}::text, ${field.key}::text)`),
          sql`, `
        )}) AS wanted(section, key)
        WHERE ${where}
          AND real_estate_properties.custom_values -> wanted.section ->> wanted.key IS NOT NULL
        GROUP BY 1, 2, 3, 4
      `)
      for (const row of result.rows as { section: string; key: string; kind: string; answer: string; count: number }[]) {
        // A yes is the JSON `true`, and an answer is a string. Anything else matches neither box.
        if (row.kind === "boolean" && row.answer === "true") counts.set(fieldFilterToken(row.section, row.key), row.count)
        else if (row.kind === "string") counts.set(fieldFilterToken(row.section, row.key, row.answer), row.count)
      }
    })
  )
  return countedFieldFilters(fields, (token) => counts.get(token) ?? 0, ticked)
}

/** How many properties match, in one number. */
async function countMatching(where: SQL, database: CustomShellDb): Promise<number> {
  const [row] = await database.select({ total: sql<number>`count(*)::int` }).from(siteRealEstate).where(where)
  return row?.total ?? 0
}

/** A published listing of this site by its address part, for "the properties this listing posted". */
async function listerBySlug(siteId: string, slug: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryListings.id, slug: directoryListings.slug, name: directoryListings.title })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, siteId),
        eq(directoryListings.slug, slug),
        inArray(directoryListings.status, [...LISTING_PAGE_STATUSES])
      )
    )
    .limit(1)
  return row ?? null
}

async function readOpenRealEstateUncached(
  site: VisitorSite,
  search: RealEstatePageSearch,
  database: CustomShellDb,
  at: Date
) {
  const deal = dealOfSearch(search)
  const page = search.page ?? 1
  const [clock, kinds, neighbourhoods, sections, settings, lister, inUse] = await Promise.all([
    siteClock(site.id, database, at),
    listRealEstateKinds(site.id, database),
    siteNeighbourhoods(site.id, database),
    listCustomSections(site.id, database, "property"),
    directorySettingsFor(site.id, database),
    search.by ? listerBySlug(site.id, search.by, database) : null,
    database
      .selectDistinct({ id: siteRealEstate.neighbourhoodId })
      .from(siteRealEstate)
      .where(activeRealEstateOnSite(site.id, at)),
  ])
  const held = new Set(inUse.map((row) => row.id))
  // A stale link still shows properties: a kind, a neighbourhood or a listing
  // the site no longer has is dropped, never an error.
  const kind = kinds.find((each) => each.id === search.kind) ?? null
  const area = neighbourhoods.find((each) => each.slug === search.area) ?? null
  const near = parseDirectoryNearPoint(search.near) ?? undefined
  const tokens = readDirectoryFieldFilters(search.filter)
  const shared: RealEstateFilters = {
    q: search.q,
    beds: search.beds,
    baths: search.baths,
    kindId: kind?.id,
    neighbourhoodId: area?.id,
    listingId: lister?.id,
    near,
    radiusKm: near ? search.radius : undefined,
    fieldConditions: fieldFilterConditions(sections, tokens),
    // On both tabs, so a click on the other tab keeps "Open house this weekend".
    openHouse: search.open ? { ...weekendOf(clock.today), wallClock: clock.wallClock } : undefined,
  }
  const filters: RealEstateFilters = {
    ...shared,
    deal,
    minCents: search.min === undefined ? undefined : search.min * 100,
    maxCents: search.max === undefined ? undefined : search.max * 100,
    freeBy: search.free,
    furnished: search.furnished === "yes" ? true : undefined,
    pets: search.pets === "yes" ? true : undefined,
  }
  const where = realEstateMatching(site.id, filters, at)
  const other: Deal = deal === "sale" ? "rent" : "sale"
  const mapAvailable = settings.mapEnabled && settings.hasMapKey
  const onMap = search.view === "map" && mapAvailable
  const placed = and(where, sql`${visibleLatitude} is not null`)!
  const sort = search.sort ?? "newest"
  // A neighbourhood's spot counts wherever the list is narrowed to that neighbourhood.
  const spots = { neighbourhoodId: area?.id ?? null }

  const [rows, total, otherTotal, fields, placedTotal, openHouses] = await Promise.all([
    readRealEstate(onMap ? placed : where, database, {
      order: realEstateOrder(sort, near, propertyIsFeatured(spots)),
      limit: onMap ? REAL_ESTATE_MAP_LIMIT : REAL_ESTATE_PAGE_SIZE,
      offset: onMap ? 0 : (page - 1) * REAL_ESTATE_PAGE_SIZE,
    }),
    countMatching(where, database),
    // The other tab is counted under what both tabs share, which is what a click on it keeps.
    countMatching(realEstateMatching(site.id, { ...shared, deal: other }, at), database),
    countedFields(site.id, sections, filters, tokens, at, database),
    onMap ? countMatching(placed, database) : 0,
    // Whether any active property has an open house this weekend, which is what offers the chip.
    countMatching(
      realEstateMatching(site.id, { openHouse: { ...weekendOf(clock.today), wallClock: clock.wallClock } }, at),
      database
    ),
  ])
  const ids = rows.map((row) => row.id)
  const [distances, featured] = await Promise.all([
    near && rows.length ? distancesOf(ids, near, database) : new Map<string, number>(),
    featuredPropertyIds(ids, spots, database),
  ])
  const cards = await tagOpenHouses(
    site.id,
    rows.map((row) => ({ ...cardOf(row, at, distances.get(row.id) ?? null), featured: featured.has(row.id) })),
    database,
    at
  )
  const pins: RealEstatePin[] = onMap
    ? rows.flatMap((row, index) => {
        const spot = visibleSpot(row)
        return spot
          ? [{ id: row.slug, title: row.title, ...spot, label: pinLabel(row), approximate: row.hideAddress, card: cards[index]! }]
          : []
      })
    : []
  return {
    deal,
    counts: { [deal]: total, [other]: otherTotal } as Record<Deal, number>,
    cards: onMap ? [] : cards,
    total,
    page,
    choices: {
      kinds: kinds.map((each) => ({ id: each.id, name: each.name })),
      // The one the list is narrowed to stays, so its chip can be taken off again.
      neighbourhoods: neighbourhoods
        .filter((each) => held.has(each.id) || each.id === area?.id)
        .map((each) => ({ slug: each.slug, name: each.name })),
      fields,
    },
    area: area ? { slug: area.slug, name: area.name } : null,
    lister: lister ? { slug: lister.slug, name: lister.name } : null,
    mapAvailable,
    map: onMap ? { pins, total: placedTotal, unplaced: total - placedTotal } : null,
    openHousesThisWeekend: openHouses,
  }
}

/** Saturday and Sunday as the Events page reads "this weekend" (`eventDateWindow`): the coming two, or what is left of them. */
function weekendOf(today: string): { from: string; to: string } {
  const days = eventDateWindow({ when: "weekend" }, today)
  return { from: days?.from ?? today, to: days?.to ?? today }
}

/** Where a visitor may be told this property is: its moved spot when the address is hidden, never its door. */
function visibleSpot(property: SiteRealEstate): { latitude: number; longitude: number } | null {
  const latitude = property.hideAddress ? property.shownLatitude : property.latitude
  const longitude = property.hideAddress ? property.shownLongitude : property.longitude
  return latitude === null || longitude === null ? null : { latitude, longitude }
}

/** How far each of these properties is from the picked place, in kilometres. */
async function distancesOf(ids: string[], near: DirectoryNearPoint, database: CustomShellDb) {
  const rows = await database
    .select({ id: siteRealEstate.id, km: distanceKmFrom(near, visibleLatitude, visibleLongitude) })
    .from(siteRealEstate)
    .where(inArray(siteRealEstate.id, ids))
  return new Map(rows.map((row) => [row.id, row.km === null ? null : Number(row.km)]))
}

/**
 * One page of the site's active properties on one tab, narrowed and ordered by
 * what the address says. `search` is read with the route's own rule first.
 */
export async function readOpenRealEstate(
  site: VisitorSite,
  search: RealEstatePageSearch = {},
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<OpenRealEstate> {
  const found = await cachedPublicDirectoryRead(site.id, "open-real-estate", { ...search, minute: minuteOf(at) }, () =>
    readOpenRealEstateUncached(site, search, database, at)
  )
  // Read after the cache, as every key handed to a browser is: a key pasted a
  // minute ago reaches the next visitor.
  const apiKey = found.map ? await directoryMapDisplayKey(site.id, database) : null
  return {
    site: { name: site.name, url: site.url },
    deal: found.deal,
    counts: found.counts,
    properties: found.cards,
    total: found.total,
    page: found.page,
    pageSize: REAL_ESTATE_PAGE_SIZE,
    choices: found.choices,
    area: found.area,
    lister: found.lister,
    mapAvailable: found.mapAvailable,
    map: found.map && apiKey ? { apiKey, ...found.map } : null,
    openHousesThisWeekend: found.openHousesThisWeekend,
  }
}

// ---------------------------------------------------------------------------
// One property
// ---------------------------------------------------------------------------

/** A line of facts on a property's page: "Lease", "12 months". Only answers somebody gave are sent. */
export type PublicFact = { label: string; text: string }

export type PublicUnit = {
  name: string
  /** "$2,100 a month". */
  rent: string
  /** "1 bd · 1 ba · 620 sq ft". */
  specs: string
  /** "Now", "Feb 1, 2027", or empty. */
  free: string
  rented: boolean
}

/** A property's page. The email enquiries go to is deliberately not here. */
export type PublicRealEstate = {
  id: string
  title: string
  slug: string
  deal: Deal
  description: string
  kind: RealEstateKindChip | null
  price: string
  /** The price it came down from, for 14 days after a drop: "$1,199,000". Empty otherwise (Part 30). */
  priceWas: string
  /**
   * What a visitor may read of where it is. Without its street number once it
   * is no longer available, or when its poster hid the exact address.
   */
  address: string
  /** The neighbourhood it is in, with the address part of that neighbourhood's page. */
  neighbourhood: { slug: string; name: string } | null
  /** Up for less than seven days. */
  isNew: boolean
  facts: PublicFact[]
  /** A rental's own answers. Empty on a sale. */
  rentalFacts: PublicFact[]
  customSections: CustomSectionView[]
  featuredImage: string
  gallery: string[]
  floorPlans: string[]
  video: VideoLink | null
  units: PublicUnit[]
  /** "3 units free" or "Fully rented", or empty for a single property. */
  unitsLine: string
  listerName: string
  /** The lister's listing page, or null when there is none to open. */
  listerSlug: string | null
  listerImage: string
  /** An agent's brokerage and title, as "Harbour Realty Inc., Brokerage · Broker". Empty for anyone else. */
  brokerage: string
}

/** What a property's page says about itself right now. */
export type PublicRealEstateState = "active" | "sold" | "rented" | "gone"

export type PublicRealEstatePage = {
  site: PublicSite
  property: PublicRealEstate
  state: PublicRealEstateState
  /** "Listed Dec 22, 2026" while it is active, "Sold Jan 4, 2027" after. Empty when it is just gone. */
  dateLine: string
  /**
   * What a link preview says under the title: "$899,000 · 3 bd · 2 ba ·
   * Leslieville" while it is up, and "Sold", "Rented" or "No longer
   * available" after, with no price.
   */
  shareLine: string
  /** Which drawing of the share card this is, so a changed property gets a new picture. */
  shareImageVersion: string
  updatedAt: Date
  /** The site's own listings near it, closest first (Part 25). Empty once it is no longer available. */
  nearby: PublicListingCard[]
  /** Up to three active properties like it, on the same tab (Part 26). */
  similar: PublicRealEstateCard[]
  /**
   * What the monthly payment estimate starts from (Part 28): the asking price
   * and the site's rate. Null on a rental, a building, an ended property, and
   * a site that saved no rate.
   */
  estimate: { priceCents: number; rateBps: number } | null
  /** Its open houses still to come, soonest first (Part 34). Empty once it is no longer up. */
  openHouses: PublicOpenHouse[]
  /** The times a visitor can book to see it (Part 36). Empty once it is no longer up. */
  viewingTimes: PublicViewingTime[]
  /** The zone its times are in, for the Add to calendar links. */
  timeZone: string
  /** What Add to calendar writes as the place: the address a visitor may read. */
  calendarAddress: string
  /** Whether the page has its Apply to rent form (Part 37), and whether that form takes files. */
  takesApplications: boolean
  takesApplicationFiles: boolean
}

function unitFor(unit: SiteRealEstate["units"][number], today: string): PublicUnit {
  return {
    name: unit.name,
    rent: priceText({ deal: "rent", priceCents: unit.rentCents }),
    specs: specsText(unit),
    free: unit.rented ? "" : freeFromText(unit.freeFrom, today),
    rented: unit.rented,
  }
}

const said = (facts: PublicFact[]) => facts.filter((fact) => fact.text)

async function readRealEstateUncached(site: VisitorSite, slug: string, database: CustomShellDb) {
  const [property] = await readRealEstate(and(realEstatePagesOnSite(site.id), eq(siteRealEstate.slug, slug)), database, {
    limit: 1,
  })
  if (!property) return null
  const [timeZone, directoryVisibility, sections] = await Promise.all([
    siteTimeZone(site.id, database),
    readPageVisibility(site.id, "/directory", database),
    listCustomSections(site.id, database, "property"),
  ])
  return { property, timeZone, directoryVisibility, sections }
}

/** How many properties the Similar row holds (Part 26). */
const SIMILAR_REAL_ESTATE_COUNT = 3

/** Where a visitor may be told a property is, or null with no pin. */
function visibleSpotOf(property: SiteRealEstate): DirectoryNearPoint | null {
  const latitude = property.hideAddress ? property.shownLatitude : property.latitude
  const longitude = property.hideAddress ? property.shownLongitude : property.longitude
  return latitude !== null && longitude !== null ? { latitude, longitude } : null
}

/**
 * Up to three active properties like this one (Part 26): the same tab and
 * kind, nearest first. With none of its kind, the newest on the same tab. A
 * sale is never offered beside a rental. Remembered for the minute, so a
 * property that ended is not offered past it.
 */
async function readSimilarRealEstate(
  siteId: string,
  to: { id: string; deal: Deal; kindId: string | null; spot: DirectoryNearPoint | null },
  database: CustomShellDb,
  at: Date
): Promise<PublicRealEstateCard[]> {
  return cachedPublicDirectoryRead(siteId, "similar-real-estate", { ...to, minute: minuteOf(at) }, async () => {
    const others = and(activeRealEstateOnSite(siteId, at), eq(siteRealEstate.deal, to.deal), ne(siteRealEstate.id, to.id))
    const newest = desc(siteRealEstate.listedAt)
    const sameKind = to.kindId
      ? await readRealEstate(and(others, eq(siteRealEstate.kindId, to.kindId)), database, {
          order: to.spot
            ? [sql`${distanceKmFrom(to.spot, visibleLatitude, visibleLongitude)} asc nulls last`, newest]
            : [newest],
          limit: SIMILAR_REAL_ESTATE_COUNT,
        })
      : []
    const rows = sameKind.length
      ? sameKind
      : await readRealEstate(others, database, { order: [newest], limit: SIMILAR_REAL_ESTATE_COUNT })
    return tagOpenHouses(
      siteId,
      rows.map((row) => cardOf(row, at)),
      database,
      at
    )
  })
}

/**
 * One property by its address, or null. Whether it is still up is worked out
 * on every visit, after the cache, so a property past its days never shows as
 * active. What a page that is no longer available leaves out is left out here,
 * on the server, so it never reaches a browser.
 */
export async function readPublicRealEstate(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicRealEstatePage | null> {
  const found = await cachedPublicDirectoryRead(site.id, "real-estate", { slug }, () =>
    readRealEstateUncached(site, slug, database)
  )
  if (!found) return null
  const { property, timeZone, sections } = found
  const active = property.status === "active" && property.endsAt !== null && property.endsAt > at
  const shown = !active && property.showAsEnded && (property.endReason === "sold" || property.endReason === "rented")
  const state: PublicRealEstateState = active ? "active" : shown ? (property.endReason as "sold" | "rented") : "gone"
  const gone = state === "gone"
  const today = wallClockAt(timeZone, at).slice(0, 10)
  const dayOf = (moment: Date | null) => (moment ? dayText(wallClockAt(timeZone, moment).slice(0, 10)) : "")
  const rent = property.deal === "rent"
  const building = property.units.length > 0
  const { lister } = property
  const reducedCents = building ? null : reducedFromCents(property, at)
  // Where a visitor may be told it is: the moved spot of a hidden address, never its door.
  const spot = visibleSpotOf(property)
  const [similar, nearby, rateBps] = await Promise.all([
    readSimilarRealEstate(site.id, { id: property.id, deal: property.deal, kindId: property.kindId, spot }, database, at),
    // A page that is no longer available has lost its street number, and
    // distances from its door would give it back. A directory kept from
    // visitors has no listing page to open either.
    gone || found.directoryVisibility !== "everyone"
      ? []
      : cachedPublicDirectoryRead(site.id, "real-estate-nearby", { id: property.id }, () =>
          listingsNearSpot(site.id, spot, property.neighbourhood?.id ?? "", database)
        ),
    active && !rent && !building ? readMortgageRateBps(site.id, database) : null,
  ])
  // Read on every visit: a time that has passed or been taken must not come out of a cache.
  const times = active ? await publicTimesOf(site.id, property.id, database, at) : { openHouses: [], viewingTimes: [] }
  const takesApplications = active && rent && property.applicationsOn

  const shownProperty: PublicRealEstate = {
    id: property.id,
    title: property.title,
    slug: property.slug,
    deal: property.deal,
    description: property.description,
    kind: property.kind,
    // An ended property shows no price, whatever it sold or rented for, so none leaves the server.
    price: active ? priceText(property) : "",
    priceWas: active && reducedCents !== null ? priceText({ deal: property.deal, priceCents: reducedCents }) : "",
    address: gone ? addressWithoutNumber(property.address) : shownAddressText(property),
    neighbourhood: property.neighbourhood ? { slug: property.neighbourhood.slug, name: property.neighbourhood.name } : null,
    isNew: active && property.listedAt !== null && at.getTime() - property.listedAt.getTime() < NEW_TAG_DAYS * DAY_MS,
    facts: building
      ? []
      : said([
          // The label beside each says what is counted, so these are the bare number.
          { label: "Bedrooms", text: bedsText(property.beds) },
          { label: "Bathrooms", text: property.baths === null ? "" : String(property.baths) },
          { label: "Size", text: sizeText(property.sizeSqft) },
        ]),
    rentalFacts: rent
      ? said([
          // Nothing is free once it has been rented or taken down.
          { label: "Free from", text: building || !active ? "" : freeFromText(property.freeFrom, today) },
          { label: "Lease", text: leaseText(property) },
          { label: "Furnished", text: yesNoText(property.furnished) },
          { label: "Pets", text: yesNoText(property.pets) },
          { label: "Rent includes", text: includesText(property.includes) },
        ])
      : [],
    customSections: customSectionsForDisplay(sections, cleanCustomValues(sections, property.customValues)),
    featuredImage: gone ? "" : property.featuredImage,
    gallery: gone ? [] : property.gallery,
    floorPlans: gone ? [] : property.floorPlans,
    video: gone || !property.videoUrl ? null : readVideoLink(property.videoUrl),
    // Units, their rents and "2 units free" belong to a building that is still up.
    units: active ? property.units.map((unit) => unitFor(unit, today)) : [],
    unitsLine: building && active ? unitsFreeText(property.units) : "",
    listerName: lister.name,
    // A draft listing, or a directory kept from visitors, is never linked.
    listerSlug:
      lister.listingStatus !== null &&
      LISTING_PAGE_STATUSES.includes(readListingStatus(lister.listingStatus)) &&
      found.directoryVisibility === "everyone"
        ? lister.listingSlug
        : null,
    listerImage: lister.image,
    brokerage: brokerageText(property),
  }
  const shareLine = active
    ? realEstateShareLine({
        price: shownProperty.price,
        specs: building ? shownProperty.unitsLine : specsText(property),
        neighbourhood: shownProperty.neighbourhood?.name ?? "",
      })
    : realEstateShareLine({
        price: state === "sold" ? "Sold" : state === "rented" ? "Rented" : "No longer available",
        specs: "",
        neighbourhood: shownProperty.neighbourhood?.name ?? "",
      })
  return {
    site: { name: site.name, url: site.url },
    property: shownProperty,
    state,
    shareLine,
    shareImageVersion: listingShareImageVersion({
      title: property.title,
      kicker: shareLine,
      siteName: site.name,
      accentColor: site.accentColor ?? "",
      updatedAt: property.updatedAt,
    }),
    updatedAt: property.updatedAt,
    nearby,
    similar,
    estimate: rateBps !== null && property.priceCents !== null ? { priceCents: property.priceCents, rateBps } : null,
    ...times,
    timeZone,
    calendarAddress: shownProperty.address,
    takesApplications,
    takesApplicationFiles: takesApplications && (await rentalFilesTaken(property, database)),
    dateLine: active
      ? `Listed ${dayOf(property.listedAt)}`
      : state === "sold"
        ? `Sold ${dayOf(property.endedAt)}`
        : state === "rented"
          ? `Rented ${dayOf(property.endedAt)}`
          : "",
  }
}
