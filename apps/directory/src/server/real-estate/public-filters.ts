import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm"

import type { FieldFilterCondition } from "@/lib/directory/field-filters"
import type { DirectoryNearPoint } from "@/lib/directory/public-search"
import { ADDRESS_NUMBER_FIRST, ADDRESS_UNIT_FIRST, type Deal } from "@/lib/real-estate/real-estate-fields"
import type { RealEstatePublicSort } from "@/lib/real-estate/real-estate-page"
import { distanceKmFrom } from "@/server/directory/distance"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { isAProperty } from "@/server/real-estate/lister"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * The one place that decides which properties a visitor's list holds (task
 * real-estate/01, Part 15). The Real estate page, its map, a neighbourhood's
 * page, the home page's row and a listing's box all filter through
 * `realEstateMatching`, so no two of them can disagree about what "2 bedrooms
 * under $2,500" means.
 *
 * Everything here is written against the table's own name, with no alias, so
 * the same condition works in a count, a full read and a raw query.
 */

/** Active on this site at this moment. Every public list starts here. */
export function activeRealEstateOnSite(siteId: string, at: Date) {
  return and(
    eq(siteRealEstate.workspaceId, siteId),
    isAProperty,
    eq(siteRealEstate.status, "active"),
    sql`${siteRealEstate.endsAt} > ${at.toISOString()}::timestamptz`
  )!
}

/**
 * One of the table's columns, always written with the table's name in front.
 * Drizzle can leave the name off a column inside a hand-written piece of SQL,
 * and inside "exists (select … from real_estate_units …)" a bare "id" would
 * then mean the unit's id and match nothing. Every hand-written piece below
 * uses this.
 */
const own = (column: string) => sql.raw(`"real_estate_properties"."${column}"`)

/**
 * Where a visitor may be told a property is. One whose poster hid the address
 * (Part 19) is measured from its moved spot, never from its door, so a
 * distance or a map marker cannot give the door away.
 */
export const visibleLatitude = sql<
  number | null
>`case when ${own("hide_address")} then ${own("shown_latitude")} else ${own("latitude")} end`
export const visibleLongitude = sql<
  number | null
>`case when ${own("hide_address")} then ${own("shown_longitude")} else ${own("longitude")} end`

/**
 * The address a search may match on: without its unit and its street number
 * when the address is hidden, or typing "48 Shaw" would find the property and
 * give the number away. The two patterns are `addressWithoutNumber`'s own.
 */
const searchableAddress = sql<string>`case when ${own("hide_address")}
  then regexp_replace(
    regexp_replace(${own("address")}, ${ADDRESS_UNIT_FIRST}, '', 'i'),
    ${ADDRESS_NUMBER_FIRST}, '')
  else ${own("address")} end`

export type RealEstateFilters = {
  deal?: Deal
  /** Words typed in the search box: a title, a street, a neighbourhood or a kind. */
  q?: string
  minCents?: number
  maxCents?: number
  /** 0 is a studio and nothing else. Anything more means at least that many. */
  beds?: number
  /** At least this many. */
  baths?: number
  kindId?: string
  neighbourhoodId?: string
  /** One listing: the properties posted through it. */
  listingId?: string
  near?: DirectoryNearPoint
  radiusKm?: number
  /** A rental free on or before this day. One with no day given is left out. */
  freeBy?: string
  furnished?: boolean
  pets?: boolean
  fieldConditions?: FieldFilterCondition[]
  /**
   * An open house still to come inside these days of the site's calendar
   * (Part 35), with what the site's clock reads now, as "2027-01-09T14:05".
   */
  openHouse?: { from: string; to: string; wallClock: string }
}

const hasUnits = sql`exists (select 1 from real_estate_units where real_estate_units.property_id = ${own("id")})`

/**
 * Price, rooms and the day it is free. A single property answers with its own
 * columns. A building answers with its units: it matches when one unit that
 * is not rented fits every one of them at once, so "2 bedrooms under $2,500"
 * never matches a building whose only two-bedroom costs $3,400.
 */
function roomsAndPrice(filters: RealEstateFilters): SQL | undefined {
  const { minCents, maxCents, beds, baths, freeBy } = filters
  if ([minCents, maxCents, beds, baths, freeBy].every((value) => value === undefined)) return undefined
  const fits = (columns: { price: SQL; beds: SQL; baths: SQL; freeFrom: SQL }) =>
    and(
      minCents === undefined ? undefined : sql`${columns.price} >= ${minCents}`,
      maxCents === undefined ? undefined : sql`${columns.price} <= ${maxCents}`,
      beds === undefined ? undefined : beds === 0 ? sql`${columns.beds} = 0` : sql`${columns.beds} >= ${beds}`,
      baths === undefined ? undefined : sql`${columns.baths} >= ${baths}`,
      freeBy === undefined ? undefined : sql`${columns.freeFrom} <= ${freeBy}::date`
    )!
  const single = fits({
    price: own("price_cents"),
    beds: own("beds"),
    baths: own("baths"),
    freeFrom: own("free_from"),
  })
  const unit = fits({
    price: sql`real_estate_units.rent_cents`,
    beds: sql`real_estate_units.beds`,
    baths: sql`real_estate_units.baths`,
    freeFrom: sql`real_estate_units.free_from`,
  })
  return sql`((not ${hasUnits} and ${single}) or exists (
    select 1 from real_estate_units
    where real_estate_units.property_id = ${own("id")}
      and not real_estate_units.rented
      and ${unit}
  ))`
}

function hasOpenHouseIn(days: NonNullable<RealEstateFilters["openHouse"]>): SQL {
  return sql`exists (
    select 1 from real_estate_open_houses
    where real_estate_open_houses.property_id = ${own("id")}
      and real_estate_open_houses.day between ${days.from}::date and ${days.to}::date
      and (real_estate_open_houses.day, real_estate_open_houses.ends)
        > (${days.wallClock.slice(0, 10)}::date, ${days.wallClock.slice(11)}::time)
  )`
}

function hasStoredAnswer(section: string, key: string, answer: unknown): SQL {
  return sql`${own("custom_values")} @> ${JSON.stringify({ [section]: { [key]: answer } })}::jsonb`
}

/** One of the site's own fields: a yes, or any of the ticked answers of a choice. */
function fieldFilterWhere(condition: FieldFilterCondition): SQL {
  if (condition.kind === "toggle") return hasStoredAnswer(condition.section, condition.key, true)
  return sql`(${sql.join(
    condition.answers.map((answer) => hasStoredAnswer(condition.section, condition.key, answer)),
    sql` or `
  )})`
}

function matchesWords(q: string): SQL {
  const pattern = siteSearchPattern(q)
  return sql`(
    ${own("title")} ilike ${pattern}
    or ${searchableAddress} ilike ${pattern}
    or exists (select 1 from categories where categories.id = ${own("neighbourhood_id")} and categories.name ilike ${pattern})
    or exists (select 1 from real_estate_kinds where real_estate_kinds.id = ${own("kind_id")} and real_estate_kinds.name ilike ${pattern})
  )`
}

/** The site's active properties that fit these filters. Every public list of properties is built on this. */
export function realEstateMatching(siteId: string, filters: RealEstateFilters, at: Date): SQL {
  const { near, radiusKm } = filters
  return and(
    activeRealEstateOnSite(siteId, at),
    filters.deal ? eq(siteRealEstate.deal, filters.deal) : undefined,
    filters.q?.trim() ? matchesWords(filters.q.trim()) : undefined,
    roomsAndPrice(filters),
    filters.kindId ? eq(siteRealEstate.kindId, filters.kindId) : undefined,
    filters.neighbourhoodId ? eq(siteRealEstate.neighbourhoodId, filters.neighbourhoodId) : undefined,
    filters.listingId ? eq(siteRealEstate.listingId, filters.listingId) : undefined,
    // A property with no pin has no distance, so it is left out of "within 5 km".
    near && radiusKm ? sql`${distanceKmFrom(near, visibleLatitude, visibleLongitude)} <= ${radiusKm}` : undefined,
    filters.furnished ? eq(siteRealEstate.furnished, true) : undefined,
    filters.pets ? eq(siteRealEstate.pets, true) : undefined,
    filters.openHouse ? hasOpenHouseIn(filters.openHouse) : undefined,
    ...(filters.fieldConditions ?? []).map(fieldFilterWhere)
  )!
}

/**
 * The order of a list. Featured properties come first whatever the order
 * (Part 42), then the visitor's own choice, and the newest breaks a tie.
 * `featured` is `propertyIsFeatured` for the list being read, which is what
 * knows whether a neighbourhood's spot counts on it (Part 43).
 */
export function realEstateOrder(
  sort: RealEstatePublicSort,
  near: DirectoryNearPoint | undefined,
  featured: SQL<boolean>
): SQL[] {
  const first = sql`${featured} desc`
  const newest = desc(siteRealEstate.listedAt)
  if (sort === "price_low") return [first, asc(siteRealEstate.priceCents), newest]
  if (sort === "price_high") return [first, desc(siteRealEstate.priceCents), newest]
  if (sort === "distance" && near) {
    return [first, sql`${distanceKmFrom(near, visibleLatitude, visibleLongitude)} asc nulls last`, newest]
  }
  return [first, newest]
}
