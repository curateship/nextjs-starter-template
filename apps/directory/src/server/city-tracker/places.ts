import { and, asc, count, eq, inArray, ne, sql, type SQL } from "drizzle-orm"
import { alias, type PgUpdateSetSource } from "drizzle-orm/pg-core"

import { noBulkChange, RECORD_IS_GONE, type BulkChange } from "@/lib/bulk-change"
import {
  cleanTrackerPhotos,
  newsSourceOf,
  readTrackerCardStyle,
  readTrackerIcon,
  RESERVED_TRACKER_SLUGS,
  TRACKER_ADDRESS_MAX,
  TRACKER_CATEGORIES_MAX,
  TRACKER_GAPS,
  TRACKER_NAME_MAX,
  TRACKER_NEWS_MAX,
  TRACKER_NEWS_SOURCE_MAX,
  TRACKER_NEWS_TITLE_MAX,
  TRACKER_SUMMARY_MAX,
  trackerPublishProblem,
  type TrackerDetails,
  type TrackerGap,
  type TrackerNewsLink,
  type TrackerPlaceKind,
  type TrackerStage,
  type TrackerStanding,
  type TrackerState,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { trackerSortDirection, type TrackerSortColumn } from "@/lib/city-tracker/tracker-sort"
import { copyName } from "@/lib/directory/copy-name"
import { cleanCustomValues, type CustomValues } from "@/lib/directory/custom-fields"
import { duplicateAddressKey } from "@/lib/directory/listing-duplicates"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import { readListingStatus, type ListingStatus } from "@/lib/directory/listing-status"
import { readListingTypeColor } from "@/lib/directory/listing-types"
import { hasWords } from "@/lib/directory/needs-work"
import { slugFromTitle } from "@/lib/directory/slugs"
import { cleanPersonPhoto, cleanPhotoFocus } from "@/lib/directory-people/person-fields"
import { cleanWrittenPageBody } from "@/lib/pages/written-page-body"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { cleanCredit } from "@/lib/posts/post-blocks"
import { now, uuid } from "@/server/auth/security"
import { requireTrackerKind } from "@/server/city-tracker/kinds"
import { peopleBehind, setPeopleBehind } from "@/server/city-tracker/place-people"
import {
  cityTrackerKinds,
  cityTrackerPlaces,
  TRACKER_CONTENT_TYPE,
  type CityTrackerPlaceRow,
} from "@/server/city-tracker/schema"
import { dateEndsNow, onSite, standingToday, statusNow, trackerToday } from "@/server/city-tracker/status-now"
import { moveTrackerPlace, standingProblem, storedStanding, TRACKER_STEP_ERRORS, type StandingChange } from "@/server/city-tracker/steps"
import { placeViewTotals } from "@/server/city-tracker/views"
import { db, type CustomShellDb } from "@/server/db"
import { deleteCategoryRowsFor, setContentCategories } from "@/server/directory/content-categories"
import { listCustomSections } from "@/server/directory/custom-sections"
import { cleanPersonLink, siteNeighbourhoods, type PersonArea } from "@/server/directory-people/people"
import { filledIn } from "@/server/directory/custom-sections"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { categories, categoryRelationships, directoryListings, LISTING_CONTENT_TYPE } from "@/server/directory/schema"
import { directorySettingsFor } from "@/server/directory/settings"
import { firstFreeSlug, requireFreeSlug } from "@/server/directory/slug-rules"

/**
 * The admin's side of City tracker's places (task city-tracker/01). Every read
 * and write takes the site first and filters on it. How a place stands is
 * written by `steps.ts` alone, and read here as it is today
 * (`standingToday`). A public read picks the fields it sends (`public.ts`).
 */

export const TRACKER_ERRORS = {
  gone: TRACKER_STEP_ERRORS.placeGone,
  reservedSlug: "The site keeps that address for itself. Pick another one.",
  listingGone: "That listing is not on this site any more.",
  needsAddress: "A place on the site needs an address. It can be rough, such as a street corner.",
  neighbourhoodGone: "That neighbourhood no longer exists. Pick another one.",
} as const

const PLACE_NOUN = { one: "place", many: "places" }

/** A neighbourhood or a category. */
export type TrackerArea = PersonArea

export type TrackerBefore = {
  name: string
  place: { id: string; slug: string; state: string } | null
  listing: { id: string; slug: string; status: string } | null
}

export type TrackerListing = { id: string; title: string; slug: string; status: ListingStatus; image: string; address: string }

export type TrackerPlace = TrackerDetails &
  TrackerStanding & {
    id: string
    workspaceId: string
    slug: string
    state: TrackerState
    /** As the row says it, before `standingToday`. Only the timeline reads this one. */
    stored: TrackerStanding & { state: string }
    /** The last change of status, stage or date visitors could see. */
    changedAt: Date | null
    kind: TrackerPlaceKind | null
    neighbourhood: TrackerArea | null
    /** Every category but the neighbourhood. */
    categories: TrackerArea[]
    listing: TrackerListing | null
    /** What was here before (Part 22): another place, a listing or a typed name. */
    before: TrackerBefore | null
    firstPublishedAt: Date | null
    createdAt: Date
    updatedAt: Date
  }

export const thisPlace = (workspaceId: string, id: string) => and(onSite(workspaceId), eq(cityTrackerPlaces.id, id))
const thesePlaces = (workspaceId: string, ids: string[]) => and(onSite(workspaceId), inArray(cityTrackerPlaces.id, ids))

/** A place's name for sorting. */
export const BY_PLACE_NAME: SQL = sql`lower(${cityTrackerPlaces.name})`

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** The categories of these places, the neighbourhood apart from the rest. */
async function areasOfPlaces(workspaceId: string, ids: string[], database: CustomShellDb) {
  const areas = new Map<string, { neighbourhood: TrackerArea | null; categories: TrackerArea[] }>()
  if (!ids.length) return areas
  const [{ neighbourhoodCategoryId }, rows] = await Promise.all([
    directorySettingsFor(workspaceId, database),
    database
      .select({
        placeId: categoryRelationships.contentId,
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        parentId: categories.parentId,
      })
      .from(categoryRelationships)
      .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
      .where(and(eq(categoryRelationships.contentType, TRACKER_CONTENT_TYPE), inArray(categoryRelationships.contentId, ids)))
      .orderBy(asc(categories.name), asc(categories.id)),
  ])
  for (const { placeId, parentId, ...area } of rows) {
    const held = areas.get(placeId) ?? { neighbourhood: null, categories: [] }
    if (neighbourhoodCategoryId && parentId === neighbourhoodCategoryId && !held.neighbourhood) held.neighbourhood = area
    else held.categories.push(area)
    areas.set(placeId, held)
  }
  return areas
}

function cleanNews(value: unknown): TrackerNewsLink[] {
  if (!Array.isArray(value)) return []
  const links: TrackerNewsLink[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue
    const { url, title, source, date } = raw as Record<string, unknown>
    const href = typeof url === "string" ? cleanPersonLink(url) : ""
    if (!href || links.some((link) => link.url === href)) continue
    links.push({
      url: href,
      title: oneLine(title, TRACKER_NEWS_TITLE_MAX),
      source: oneLine(source, TRACKER_NEWS_SOURCE_MAX) || newsSourceOf(href),
      date: typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : "",
    })
    if (links.length === TRACKER_NEWS_MAX) break
  }
  return links
}

function detailsOfRow(row: CityTrackerPlaceRow): TrackerDetails {
  return {
    name: row.name,
    address: row.address,
    summary: row.summary,
    body: cleanWrittenPageBody(row.body),
    photo: row.photo,
    photoFocus: row.photoFocusX === null || row.photoFocusY === null ? null : { x: row.photoFocusX, y: row.photoFocusY },
    photoCredit: row.photoCredit,
    photoCreditUrl: row.photoCreditUrl,
    gallery: cleanTrackerPhotos(row.gallery),
    website: row.website,
    news: cleanNews(row.news),
    customValues: row.customValues as CustomValues,
  }
}

const placeBefore = alias(cityTrackerPlaces, "place_before")
const listingBefore = alias(directoryListings, "listing_before")

/** Places matching `where`, whole, in one site. Three reads, however many places. */
export async function readTrackerPlaces(
  workspaceId: string,
  where: SQL | undefined,
  today: string,
  database: CustomShellDb = db,
  options: { order?: SQL[]; limit?: number; offset?: number } = {}
): Promise<TrackerPlace[]> {
  let query = database
    .select({
      place: cityTrackerPlaces,
      kind: cityTrackerKinds,
      listing: {
        id: directoryListings.id,
        title: directoryListings.title,
        slug: directoryListings.slug,
        status: directoryListings.status,
        image: directoryListings.featuredImage,
        address: sql<string | null>`${directoryListings.contactLinks}->>'address'`,
      },
      beforePlace: { id: placeBefore.id, name: placeBefore.name, slug: placeBefore.slug, state: placeBefore.state },
      beforeListing: { id: listingBefore.id, name: listingBefore.title, slug: listingBefore.slug, status: listingBefore.status },
    })
    .from(cityTrackerPlaces)
    .leftJoin(cityTrackerKinds, eq(cityTrackerKinds.id, cityTrackerPlaces.kindId))
    .leftJoin(directoryListings, eq(directoryListings.id, cityTrackerPlaces.listingId))
    .leftJoin(placeBefore, eq(placeBefore.id, cityTrackerPlaces.beforePlaceId))
    .leftJoin(listingBefore, eq(listingBefore.id, cityTrackerPlaces.beforeListingId))
    .where(and(onSite(workspaceId), where))
    .orderBy(...(options.order ?? [BY_PLACE_NAME]), asc(cityTrackerPlaces.id))
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  const rows = await query
  const areas = await areasOfPlaces(
    workspaceId,
    rows.map((row) => row.place.id),
    database
  )
  return rows.map(({ place, kind, listing, beforePlace, beforeListing }) => ({
    ...detailsOfRow(place),
    ...standingToday(storedStanding(place), today),
    id: place.id,
    workspaceId: place.workspaceId,
    slug: place.slug,
    state: place.state as TrackerState,
    stored: { ...storedStanding(place), state: place.state },
    changedAt: place.changedAt,
    kind: kind && {
      id: kind.id,
      name: kind.name,
      pluralName: kind.pluralName,
      slug: kind.slug,
      icon: readTrackerIcon(kind.icon),
      color: readListingTypeColor(kind.color),
      cardStyle: readTrackerCardStyle(kind.cardStyle),
    },
    neighbourhood: areas.get(place.id)?.neighbourhood ?? null,
    categories: areas.get(place.id)?.categories ?? [],
    listing: listing && { ...listing, status: readListingStatus(listing.status), image: listing.image ?? "", address: listing.address ?? "" },
    before: beforePlace
      ? { name: beforePlace.name, place: beforePlace, listing: null }
      : beforeListing
        ? { name: beforeListing.name, place: null, listing: beforeListing }
        : place.beforeName
          ? { name: place.beforeName, place: null, listing: null }
          : null,
    firstPublishedAt: place.firstPublishedAt,
    createdAt: place.createdAt,
    updatedAt: place.updatedAt,
  }))
}

export async function findTrackerPlace(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<TrackerPlace | null> {
  const today = await trackerToday(workspaceId, database, at)
  const [place] = await readTrackerPlaces(workspaceId, eq(cityTrackerPlaces.id, id), today, database, { limit: 1 })
  return place ?? null
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

/** Filed under this category, the place's own neighbourhood included. */
export const filedUnder = (categoryId: string): SQL =>
  sql`exists (
    select 1 from category_relationships filed
    where filed.content_type = ${TRACKER_CONTENT_TYPE} and filed.content_id = "city_tracker_places"."id" and filed.category_id = ${categoryId}
  )`

const neighbourhoodName = sql`(
  select lower(area.name) from category_relationships filed
  join categories area on area.id = filed.category_id
  join directory_settings chosen on chosen.workspace_id = area.workspace_id and chosen.neighbourhood_category_id = area.parent_id
  where filed.content_type = ${TRACKER_CONTENT_TYPE} and filed.content_id = "city_tracker_places"."id"
  order by area.name limit 1
)`

/** Each gap in SQL, true when the place has it (Part 15). A place that is one of the site's listings needs no news link. */
const GAP_SQL: Record<TrackerGap, SQL> = {
  photo: sql`${cityTrackerPlaces.photo} = ''`,
  // The editor only writes a text node that holds letters.
  writeUp: sql`not jsonb_path_exists(${cityTrackerPlaces.body}, '$.** ? (@.type == "text")')`,
  // A site with no neighbourhoods picked in Settings has no box to fill.
  neighbourhood: sql`(${neighbourhoodName} is null and exists (
    select 1 from directory_settings chosen
    where chosen.workspace_id = ${cityTrackerPlaces.workspaceId} and chosen.neighbourhood_category_id is not null
  ))`,
  news: sql`(${cityTrackerPlaces.listingId} is null and jsonb_array_length(${cityTrackerPlaces.news}) = 0)`,
}

/** True when a place has this gap, or any of them. Only published places need work: a draft is still being written. */
export function hasTrackerGap(gap: TrackerGap | "any"): SQL {
  const gaps = gap === "any" ? TRACKER_GAPS : [gap]
  return sql`(${cityTrackerPlaces.state} = 'published' and (${sql.join(
    gaps.map((each) => GAP_SQL[each]),
    sql` or `
  )}))`
}

/** The same four for a place already read, for its open record. A site with no neighbourhoods picked can't fill that one. */
export function trackerGapsOf(place: TrackerPlace, hasNeighbourhoods: boolean): TrackerGap[] {
  const missing: Record<TrackerGap, boolean> = {
    photo: !place.photo,
    writeUp: !hasWords(place.body),
    neighbourhood: hasNeighbourhoods && !place.neighbourhood,
    news: !place.listing && !place.news.length,
  }
  return TRACKER_GAPS.filter((gap) => missing[gap])
}

export type TrackerListRow = Pick<
  TrackerPlace,
  "id" | "slug" | "name" | "photo" | "photoFocus" | "state" | "status" | "stage" | "cancelled" | "date" | "lastDay" | "updatedAt"
> & {
  kind: TrackerPlaceKind | null
  neighbourhood: string
  views: number
}

/** What narrows the list, and with it the count on both tabs of places. */
export type TrackerNarrowing = {
  search?: string
  status?: TrackerStatus
  stage?: TrackerStage
  /** A kind's id, or "none". */
  kindId?: string
  neighbourhoodId?: string
  gap?: TrackerGap | "any"
  /** Only the ones with something under this section of custom fields. */
  filled?: string
}

export type TrackerQuery = TrackerNarrowing & {
  state?: TrackerState
  views?: ListingViewRange
  sort?: TrackerSortColumn
  direction?: "asc" | "desc"
  limit?: number
  offset?: number
}

const STATUS_ORDER = (status: SQL) => sql`(case ${status} when 'soon' then 0 when 'open' then 1 when 'building' then 2 when 'closed' then 3 end)`

/** The words typed, looked for in the name and the address. */
export function matchesPlaceWords(typed: string): SQL {
  const pattern = siteSearchPattern(typed.trim())
  return sql`(${cityTrackerPlaces.name} ilike ${pattern} or ${cityTrackerPlaces.address} ilike ${pattern})`
}

function narrowed(workspaceId: string, today: string, narrowing: TrackerNarrowing) {
  const { search, status, stage, kindId, neighbourhoodId, gap, filled } = narrowing
  return and(
    onSite(workspaceId),
    search?.trim() ? matchesPlaceWords(search) : undefined,
    status ? sql`${statusNow(today)} = ${status}` : undefined,
    stage ? eq(cityTrackerPlaces.stage, stage) : undefined,
    kindId === "none" ? sql`${cityTrackerPlaces.kindId} is null` : kindId ? eq(cityTrackerPlaces.kindId, kindId) : undefined,
    neighbourhoodId ? filedUnder(neighbourhoodId) : undefined,
    gap ? hasTrackerGap(gap) : undefined,
    filled ? filledIn(cityTrackerPlaces.customValues, filled) : undefined
  )
}

/** Every place the tab, the search and the filters find, over all the pages, for Select. */
export async function matchingPlaceIds(
  workspaceId: string,
  query: TrackerNarrowing & { state?: TrackerState },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<string[]> {
  const today = await trackerToday(workspaceId, database, at)
  const rows = await database
    .select({ id: cityTrackerPlaces.id })
    .from(cityTrackerPlaces)
    .where(and(narrowed(workspaceId, today, query), query.state && eq(cityTrackerPlaces.state, query.state)))
  return rows.map((row) => row.id)
}

/** How many places on this tab each of Filter's choices would leave, with the other filters kept on. */
export async function trackerFilterCounts(
  workspaceId: string,
  query: TrackerNarrowing & { state?: TrackerState; neighbourhoodIds: string[] },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<Record<"status" | "stage" | "kind" | "neighbourhood" | "gap", Record<string, number>>> {
  const today = await trackerToday(workspaceId, database, at)
  const where = (others: TrackerNarrowing) => and(narrowed(workspaceId, today, others), query.state && eq(cityTrackerPlaces.state, query.state))
  const how = (found: SQL) => sql<number>`count(*) filter (where ${found})`.mapWith(Number)
  const by = async (value: SQL<string | null>, others: TrackerNarrowing) => {
    // By its place in the select: written out twice, its days would be two different values to Postgres.
    const rows = await database.select({ value, total: count() }).from(cityTrackerPlaces).where(where(others)).groupBy(sql`1`)
    return Object.fromEntries(rows.map((row) => [row.value ?? "none", row.total]))
  }
  const [status, stage, kind, areas, gaps] = await Promise.all([
    // A stage belongs to one status, so another status would take it off.
    by(sql<string | null>`${statusNow(today)}`, { ...query, status: undefined, stage: undefined }),
    by(sql<string | null>`${cityTrackerPlaces.stage}`, { ...query, stage: undefined, status: undefined }),
    by(sql<string | null>`${cityTrackerPlaces.kindId}`, { ...query, kindId: undefined }),
    query.neighbourhoodIds.length
      ? database
          .select(Object.fromEntries(query.neighbourhoodIds.map((id) => [id, how(filedUnder(id))])))
          .from(cityTrackerPlaces)
          .where(where({ ...query, neighbourhoodId: undefined }))
      : [],
    database
      .select({ any: how(hasTrackerGap("any")), ...Object.fromEntries(TRACKER_GAPS.map((gap) => [gap, how(hasTrackerGap(gap))])) })
      .from(cityTrackerPlaces)
      .where(where({ ...query, gap: undefined })),
  ])
  return { status, stage, kind, neighbourhood: areas[0] ?? {}, gap: gaps[0] ?? {} }
}

/** One tab of the Places list, a page of it, with the total. The server sorts the whole list. */
export async function listTrackerPlaces(
  workspaceId: string,
  query: TrackerQuery,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ places: TrackerListRow[]; total: number }> {
  const today = await trackerToday(workspaceId, database, at)
  const where = and(narrowed(workspaceId, today, query), query.state && eq(cityTrackerPlaces.state, query.state))
  const totals = placeViewTotals(workspaceId, query.views ?? "all", database, at)
  const views = sql<number>`coalesce(${totals.views}, 0)::int`.mapWith(Number)
  const sort = query.sort ?? "changed"
  const way = sql.raw((query.direction ?? trackerSortDirection(sort)) === "asc" ? "asc" : "desc")
  const by: SQL[] = {
    name: [BY_PLACE_NAME],
    status: [STATUS_ORDER(statusNow(today)), sql`${dateEndsNow(today)}`],
    kind: [sql`lower(${cityTrackerKinds.name})`, BY_PLACE_NAME],
    neighbourhood: [neighbourhoodName, BY_PLACE_NAME],
    views: [sql`${views}`],
    changed: [sql`${cityTrackerPlaces.updatedAt}`],
  }[sort]
  const [picked, [found]] = await Promise.all([
    database
      .select({ id: cityTrackerPlaces.id, views })
      .from(cityTrackerPlaces)
      .leftJoin(cityTrackerKinds, eq(cityTrackerKinds.id, cityTrackerPlaces.kindId))
      .leftJoin(totals, eq(totals.slug, cityTrackerPlaces.slug))
      .where(where)
      .orderBy(...by.map((part) => sql`${part} ${way} nulls last`), asc(cityTrackerPlaces.id))
      .limit(query.limit ?? 50)
      .offset(query.offset ?? 0),
    database.select({ total: count() }).from(cityTrackerPlaces).where(where),
  ])
  const places = await placesByIds(workspaceId, picked.map((row) => row.id), today, database)
  const seen = new Map(picked.map((row) => [row.id, row.views]))
  return {
    places: places.map((place) => ({
      id: place.id,
      slug: place.slug,
      name: place.name,
      photo: place.photo,
      photoFocus: place.photoFocus,
      state: place.state,
      status: place.status,
      stage: place.stage,
      cancelled: place.cancelled,
      date: place.date,
      lastDay: place.lastDay,
      updatedAt: place.updatedAt,
      kind: place.kind,
      neighbourhood: place.neighbourhood?.name ?? "",
      views: seen.get(place.id) ?? 0,
    })),
    total: found?.total ?? 0,
  }
}

/** These places in the order given. One that is gone drops out. */
export async function placesByIds(workspaceId: string, ids: string[], today: string, database: CustomShellDb): Promise<TrackerPlace[]> {
  if (!ids.length) return []
  const found = await readTrackerPlaces(workspaceId, inArray(cityTrackerPlaces.id, ids), today, database)
  const byId = new Map(found.map((place) => [place.id, place]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}

/** How many places each state holds, among those the search and Filter leave. */
export async function trackerStateCounts(
  workspaceId: string,
  narrowing: TrackerNarrowing = {},
  database: CustomShellDb = db,
  at: Date = now()
): Promise<Record<TrackerState, number>> {
  const today = await trackerToday(workspaceId, database, at)
  const rows = await database
    .select({ state: cityTrackerPlaces.state, total: count() })
    .from(cityTrackerPlaces)
    .where(narrowed(workspaceId, today, narrowing))
    .groupBy(cityTrackerPlaces.state)
  const of = (state: TrackerState) => rows.find((row) => row.state === state)?.total ?? 0
  return { draft: of("draft"), published: of("published") }
}

// ---------------------------------------------------------------------------
// Cleaning what was typed
// ---------------------------------------------------------------------------

function oneLine(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max).trim() : ""
}

/**
 * A place's details ready for their columns. The answers to the site's own
 * fields are cleaned against every field the site has, those of another kind
 * included, so putting a kind back brings its answers back (Part 6).
 */
async function cleanTrackerDetails(workspaceId: string, details: TrackerDetails, database: CustomShellDb): Promise<TrackerDetails> {
  const photo = cleanPersonPhoto(details.photo)
  const { credit, creditUrl } = cleanCredit(details.photoCredit, details.photoCreditUrl)
  return {
    name: oneLine(details.name, TRACKER_NAME_MAX),
    address: oneLine(details.address, TRACKER_ADDRESS_MAX),
    summary: oneLine(details.summary, TRACKER_SUMMARY_MAX),
    body: cleanWrittenPageBody(details.body),
    photo,
    photoFocus: photo ? cleanPhotoFocus(details.photoFocus) : null,
    photoCredit: photo ? credit : "",
    photoCreditUrl: photo ? creditUrl : "",
    gallery: cleanTrackerPhotos(details.gallery),
    website: cleanPersonLink(details.website),
    news: cleanNews(details.news),
    customValues: cleanCustomValues(await listCustomSections(workspaceId, database, "tracker"), details.customValues),
  }
}

function detailColumns({ photoFocus, ...details }: TrackerDetails) {
  return {
    ...details,
    addressKey: duplicateAddressKey(details.address),
    photoFocusX: photoFocus?.x ?? null,
    photoFocusY: photoFocus?.y ?? null,
  }
}

export function emptyTrackerDetails(): TrackerDetails {
  return {
    name: "",
    address: "",
    summary: "",
    body: { type: "doc", content: [] },
    photo: "",
    photoFocus: null,
    photoCredit: "",
    photoCreditUrl: "",
    gallery: [],
    website: "",
    news: [],
    customValues: {},
  }
}

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  if (RESERVED_TRACKER_SLUGS.includes(slug)) return true
  const [row] = await database
    .select({ id: cityTrackerPlaces.id })
    .from(cityTrackerPlaces)
    .where(and(onSite(workspaceId), eq(cityTrackerPlaces.slug, slug), exceptId ? ne(cityTrackerPlaces.id, exceptId) : undefined))
    .limit(1)
  return Boolean(row)
}

// ---------------------------------------------------------------------------
// Neighbourhood, categories and the listing
// ---------------------------------------------------------------------------

/** Files a place under one neighbourhood and any number of other categories. Either one left out stays as it is. */
async function writePlaceAreas(
  tx: CustomShellDb,
  workspaceId: string,
  placeId: string,
  areas: { neighbourhoodId?: string | null; categoryIds?: string[] }
): Promise<void> {
  const known = new Set((await siteNeighbourhoods(workspaceId, tx)).map((area) => area.id))
  if (areas.neighbourhoodId && !known.has(areas.neighbourhoodId)) throw new Error(TRACKER_ERRORS.neighbourhoodGone)
  const held = (await areasOfPlaces(workspaceId, [placeId], tx)).get(placeId)
  const neighbourhoodId = areas.neighbourhoodId === undefined ? held?.neighbourhood?.id : areas.neighbourhoodId
  const others = (areas.categoryIds ?? held?.categories.map((category) => category.id) ?? []).filter((id) => !known.has(id))
  await setContentCategories(
    workspaceId,
    TRACKER_CONTENT_TYPE,
    placeId,
    [...(neighbourhoodId ? [neighbourhoodId] : []), ...others.slice(0, TRACKER_CATEGORIES_MAX)],
    tx
  )
}

/** What a listing can give a place: its name, address, photo and categories. Null when it is not this site's. */
async function readListingForPlace(workspaceId: string, listingId: string, database: CustomShellDb) {
  const [[listing], filed] = await Promise.all([
    database
      .select({
        title: directoryListings.title,
        photo: directoryListings.featuredImage,
        address: sql<string | null>`${directoryListings.contactLinks}->>'address'`,
      })
      .from(directoryListings)
      .where(and(eq(directoryListings.workspaceId, workspaceId), eq(directoryListings.id, listingId)))
      .limit(1),
    database
      .select({ id: categoryRelationships.categoryId })
      .from(categoryRelationships)
      .where(
        and(
          eq(categoryRelationships.workspaceId, workspaceId),
          eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
          eq(categoryRelationships.contentId, listingId)
        )
      ),
  ])
  if (!listing) return null
  const known = new Set((await siteNeighbourhoods(workspaceId, database)).map((area) => area.id))
  const ids = filed.map((row) => row.id)
  return {
    name: listing.title,
    address: listing.address ?? "",
    photo: listing.photo ?? "",
    neighbourhoodId: ids.find((id) => known.has(id)) ?? null,
    categoryIds: ids.filter((id) => !known.has(id)),
  }
}

/** The place a listing is linked to, whatever its state. A listing has one at most. */
export async function placeOfListing(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<TrackerPlace | null> {
  const today = await trackerToday(workspaceId, database, at)
  const [place] = await readTrackerPlaces(workspaceId, eq(cityTrackerPlaces.listingId, listingId), today, database, { limit: 1 })
  return place ?? null
}

/** How many of these listings have a place, for the delete question: the places stay. */
export async function placesOfListings(workspaceId: string, listingIds: string[], database: CustomShellDb = db): Promise<number> {
  return database.$count(cityTrackerPlaces, and(onSite(workspaceId), inArray(cityTrackerPlaces.listingId, listingIds)))
}

/** Refuses a listing that is gone or already on City tracker, in words. */
async function requireFreeListing(workspaceId: string, listingId: string, exceptId: string | null, tx: CustomShellDb) {
  const [source, [linked]] = await Promise.all([
    readListingForPlace(workspaceId, listingId, tx),
    tx
      .select({ id: cityTrackerPlaces.id, name: cityTrackerPlaces.name })
      .from(cityTrackerPlaces)
      .where(and(onSite(workspaceId), eq(cityTrackerPlaces.listingId, listingId)))
      .limit(1),
  ])
  if (!source) throw new Error(TRACKER_ERRORS.listingGone)
  if (linked && linked.id !== exceptId) throw new Error(`That listing is on City tracker already, as ${linked.name}.`)
  return source
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

type NewPlaceRest = {
  standing?: StandingChange
  kindId?: string | null
  neighbourhoodId?: string | null
  categoryIds?: string[]
  listingId?: string | null
  /** On the site from the first moment, as a listing that closes is (Part 9). */
  published?: boolean
  userId: string | null
}

/** Writes a new place inside the caller's transaction. A listing fills whatever was left empty. */
export async function writeNewTrackerPlace(
  tx: CustomShellDb,
  workspaceId: string,
  details: Partial<TrackerDetails>,
  rest: NewPlaceRest,
  at: Date = now()
): Promise<{ id: string; slug: string }> {
  const source = rest.listingId ? await requireFreeListing(workspaceId, rest.listingId, null, tx) : null
  const cleaned = await cleanTrackerDetails(
    workspaceId,
    {
      ...emptyTrackerDetails(),
      ...details,
      name: details.name?.trim() || source?.name || "",
      address: details.address?.trim() || source?.address || "",
      photo: details.photo || source?.photo || "",
    },
    tx
  )
  if (!cleaned.name) throw new Error("Give the place a name.")
  const slug = await firstFreeSlug(
    slugFromTitle(cleaned.name) || "place",
    (candidate) => slugIsTaken(workspaceId, candidate, null, tx),
    PLACE_NOUN
  )
  const id = uuid()
  await tx.insert(cityTrackerPlaces).values({
    ...detailColumns(cleaned),
    id,
    workspaceId,
    slug,
    kindId: rest.kindId ? await requireTrackerKind(workspaceId, rest.kindId, tx) : null,
    listingId: rest.listingId ?? null,
    createdByUserId: rest.userId,
    createdAt: at,
    updatedAt: at,
  })
  await writePlaceAreas(tx, workspaceId, id, {
    neighbourhoodId: rest.neighbourhoodId ?? source?.neighbourhoodId ?? null,
    categoryIds: rest.categoryIds ?? source?.categoryIds ?? [],
  })
  if (rest.standing?.status) await moveTrackerPlace(tx, workspaceId, id, rest.standing, at, await trackerToday(workspaceId, tx, at))
  if (rest.published) await publishRows(tx, workspaceId, [id], at)
  await releaseAddress(tx, workspaceId, "tracker-place", [slug])
  return { id, slug }
}

/** A new draft from the New place dropdown. Only a name, or a listing to take one from, is needed. */
export async function createTrackerPlace(
  workspaceId: string,
  input: { name: string; address?: string; standing?: StandingChange; listingId?: string | null; kindId?: string | null },
  by: { userId: string | null },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string }> {
  const { name, address, standing, listingId, kindId } = input
  const { id } = await database.transaction((tx) =>
    writeNewTrackerPlace(tx, workspaceId, { name, address }, { standing, listingId, kindId, userId: by.userId }, at)
  )
  clearPublicDirectoryCache(workspaceId)
  return { id }
}

/** What stood here before: another place, a listing, a typed name, or nothing. */
export type BeforeLink = { placeId: string } | { listingId: string } | { name: string } | null

export type TrackerPatch = Partial<TrackerDetails> & {
  slug?: string
  kindId?: string | null
  neighbourhoodId?: string | null
  categoryIds?: string[]
  listingId?: string | null
  before?: BeforeLink
  /** The people behind it, in order (Part 25). */
  personIds?: string[]
}

const DETAIL_KEYS = Object.keys(emptyTrackerDetails()) as (keyof TrackerDetails)[]
/** Columns that are only ever written together. */
const SAVED_WITH: Partial<Record<keyof TrackerDetails, string[]>> = {
  address: ["address", "addressKey"],
  photo: ["photo", "photoFocusX", "photoFocusY", "photoCredit", "photoCreditUrl"],
  photoFocus: ["photoFocusX", "photoFocusY"],
  photoCredit: ["photoCredit", "photoCreditUrl"],
}

/**
 * Saves some of a place's fields. The dashboard saves by itself, so a patch
 * holds only what changed, and only that is written.
 */
export async function updateTrackerPlace(
  workspaceId: string,
  id: string,
  patch: TrackerPatch,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ slug: string }> {
  const { slug: wantedSlug, kindId, neighbourhoodId, categoryIds, listingId, before, personIds, ...details } = patch
  const slug = await database.transaction(async (tx) => {
    const [row] = await tx.select().from(cityTrackerPlaces).where(thisPlace(workspaceId, id)).for("update")
    if (!row) throw new Error(TRACKER_ERRORS.gone)
    const values: PgUpdateSetSource<typeof cityTrackerPlaces> = { updatedAt: at }
    const areas: { neighbourhoodId?: string | null; categoryIds?: string[] } = { neighbourhoodId, categoryIds }

    if (listingId !== undefined && listingId !== row.listingId) {
      values.listingId = listingId
      if (listingId) {
        // Whatever is empty is filled from the listing. After that it is the place's own.
        const source = await requireFreeListing(workspaceId, listingId, id, tx)
        const held = (await areasOfPlaces(workspaceId, [id], tx)).get(id)
        if (!row.address) details.address ??= source.address
        if (!row.photo) details.photo ??= source.photo
        if (!held?.neighbourhood) areas.neighbourhoodId ??= source.neighbourhoodId
        if (!held?.categories.length) areas.categoryIds ??= source.categoryIds
      }
    }

    const touched = DETAIL_KEYS.filter((key) => details[key] !== undefined)
    if (touched.length) {
      const stored = detailsOfRow(row)
      // A new photo starts with its own focus and an empty credit.
      const fresh = details.photo !== undefined && details.photo !== stored.photo ? { photoFocus: null, photoCredit: "", photoCreditUrl: "" } : {}
      const next = await cleanTrackerDetails(workspaceId, { ...stored, ...fresh, ...details }, tx)
      if (!next.name) throw new Error("A place needs a name.")
      if (!next.address && row.state === "published") throw new Error(TRACKER_ERRORS.needsAddress)
      const columns = detailColumns(next)
      for (const column of touched.flatMap((key) => SAVED_WITH[key] ?? [key])) {
        Object.assign(values, { [column]: columns[column as keyof typeof columns] })
      }
    }
    if (kindId !== undefined) values.kindId = kindId ? await requireTrackerKind(workspaceId, kindId, tx) : null
    if (before !== undefined) Object.assign(values, await beforeColumns(tx, workspaceId, id, before))
    if (wantedSlug !== undefined) {
      const slug = wantedSlug.trim()
      if (RESERVED_TRACKER_SLUGS.includes(slug)) throw new Error(TRACKER_ERRORS.reservedSlug)
      await requireFreeSlug(slug, (candidate) => slugIsTaken(workspaceId, candidate, id, tx), PLACE_NOUN)
      values.slug = slug
    }
    await saveKeepingOldAddress(
      tx,
      { siteId: workspaceId, kind: "tracker-place", changesAddress: values.slug !== undefined },
      async () => row.slug,
      async (inner) => {
        const [updated] = await inner.update(cityTrackerPlaces).set(values).where(thisPlace(workspaceId, id)).returning()
        return updated
      }
    )
    if (areas.neighbourhoodId !== undefined || areas.categoryIds !== undefined) await writePlaceAreas(tx, workspaceId, id, areas)
    if (personIds !== undefined) await setPeopleBehind(tx, workspaceId, id, personIds)
    return typeof values.slug === "string" ? values.slug : row.slug
  })
  clearPublicDirectoryCache(workspaceId)
  return { slug }
}

/** The three columns of "Before this". Two places can't each be before the other, however long the chain. */
async function beforeColumns(tx: CustomShellDb, workspaceId: string, id: string, before: BeforeLink) {
  const none = { beforePlaceId: null, beforeListingId: null, beforeName: "" }
  if (!before) return none
  if ("name" in before) return { ...none, beforeName: oneLine(before.name, TRACKER_NAME_MAX) }
  if ("listingId" in before) {
    const [listing] = await tx
      .select({ id: directoryListings.id })
      .from(directoryListings)
      .where(and(eq(directoryListings.workspaceId, workspaceId), eq(directoryListings.id, before.listingId)))
      .limit(1)
    if (!listing) throw new Error(TRACKER_ERRORS.listingGone)
    return { ...none, beforeListingId: listing.id }
  }
  const seen = new Set<string>([id])
  for (let next: string | null = before.placeId; next; ) {
    if (seen.has(next)) throw new Error("Those two can't each be before the other.")
    seen.add(next)
    const [row]: { before: string | null }[] = await tx
      .select({ before: cityTrackerPlaces.beforePlaceId })
      .from(cityTrackerPlaces)
      .where(thisPlace(workspaceId, next))
      .limit(1)
    if (!row) throw new Error(TRACKER_ERRORS.gone)
    next = row.before
  }
  return { ...none, beforePlaceId: before.placeId }
}

// ---------------------------------------------------------------------------
// On the site or not
// ---------------------------------------------------------------------------

const publishRows = (tx: CustomShellDb, workspaceId: string, ids: string[], at: Date) =>
  tx
    .update(cityTrackerPlaces)
    .set({
      state: "published",
      firstPublishedAt: sql`coalesce(${cityTrackerPlaces.firstPublishedAt}, ${at.toISOString()}::timestamptz)`,
      updatedAt: at,
    })
    .where(thesePlaces(workspaceId, ids))

/** What Select can change on many places. A status goes with its one date, as it does on a single place. */
export type TrackerBulkChange =
  | { kind: "standing"; standing: StandingChange & { status: TrackerStatus } }
  | { kind: "state"; state: TrackerState }
  | { kind: "kind"; kindId: string | null }
  | { kind: "neighbourhood"; neighbourhoodId: string | null }

export async function changeTrackerPlaces(
  workspaceId: string,
  ids: string[],
  change: TrackerBulkChange,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const today = await trackerToday(workspaceId, database, at)
  const result = await database.transaction(async (tx): Promise<BulkChange> => {
    const places = await readTrackerPlaces(workspaceId, inArray(cityTrackerPlaces.id, ids), today, tx)
    const found = new Set(places.map((place) => place.id))
    const kept: BulkChange["kept"] = ids.filter((id) => !found.has(id)).map((id) => ({ id, reason: RECORD_IS_GONE }))
    const isSame = (place: TrackerPlace) =>
      change.kind === "state"
        ? place.state === change.state
        : change.kind === "standing"
          ? // One that has the status already keeps its own date.
            place.status === change.standing.status
          : change.kind === "kind"
            ? (place.kind?.id ?? null) === change.kindId
            : (place.neighbourhood?.id ?? null) === change.neighbourhoodId
    const same = places.filter(isSame).map((place) => place.id)
    const going = places.filter((place) => {
      if (isSame(place)) return false
      const problem =
        change.kind === "standing"
          ? standingProblem(place, change.standing, today)
          : change.kind === "state" && change.state === "published"
            ? unfinished(place)
            : null
      if (problem) kept.push({ id: place.id, reason: problem })
      return !problem
    })
    const done = going.map((place) => place.id)
    if (!done.length) return { done, same, kept }
    if (change.kind === "state" && change.state === "published") await publishRows(tx, workspaceId, done, at)
    else if (change.kind === "state") await tx.update(cityTrackerPlaces).set({ state: "draft", updatedAt: at }).where(thesePlaces(workspaceId, done))
    else if (change.kind === "standing") {
      for (const id of done) await moveTrackerPlace(tx, workspaceId, id, change.standing, at, today)
    } else if (change.kind === "kind") {
      const kindId = change.kindId ? await requireTrackerKind(workspaceId, change.kindId, tx) : null
      await tx.update(cityTrackerPlaces).set({ kindId, updatedAt: at }).where(thesePlaces(workspaceId, done))
    } else {
      for (const id of done) await writePlaceAreas(tx, workspaceId, id, { neighbourhoodId: change.neighbourhoodId })
      await tx.update(cityTrackerPlaces).set({ updatedAt: at }).where(thesePlaces(workspaceId, done))
    }
    return { done, same, kept }
  })
  if (result.done.length) clearPublicDirectoryCache(workspaceId)
  return result
}

const unfinished = (place: TrackerPlace) =>
  !place.status ? "it has no status yet" : !place.address ? "it has no address yet" : null

/** Puts one draft on the site, or says what it still needs. */
export async function publishTrackerPlace(workspaceId: string, id: string, database: CustomShellDb = db, at: Date = now()): Promise<void> {
  await database.transaction(async (tx) => {
    const [row] = await tx.select().from(cityTrackerPlaces).where(thisPlace(workspaceId, id)).for("update")
    if (!row) throw new Error(TRACKER_ERRORS.gone)
    const problem = trackerPublishProblem({ ...row, status: storedStanding(row).status })
    if (problem) throw new Error(problem)
    await publishRows(tx, workspaceId, [id], at)
  })
  clearPublicDirectoryCache(workspaceId)
}

// ---------------------------------------------------------------------------
// Copying and deleting
// ---------------------------------------------------------------------------

/**
 * A copy as a draft with no photo, no timeline, no views and no listing. How a
 * place stands is a fact about that one place, so the copy has no status
 * until somebody gives it one.
 */
export async function duplicateTrackerPlace(
  workspaceId: string,
  id: string,
  by: { userId: string },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const source = await findTrackerPlace(workspaceId, id, database)
  if (!source) throw new Error(TRACKER_ERRORS.gone)
  const details = Object.fromEntries(DETAIL_KEYS.map((key) => [key, source[key]])) as TrackerDetails
  return database.transaction(async (tx) => {
    const made = await writeNewTrackerPlace(
      tx,
      workspaceId,
      { ...details, name: copyName(source.name, TRACKER_NAME_MAX), photo: "", gallery: [] },
      {
        kindId: source.kind?.id,
        neighbourhoodId: source.neighbourhood?.id,
        categoryIds: source.categories.map((category) => category.id),
        userId: by.userId,
      }
    )
    await setPeopleBehind(tx, workspaceId, made.id, await peopleBehind(workspaceId, id, tx))
    return made
  })
}

/** Deletes places. Their steps, people, saves and reports go by foreign key; their categories and old addresses have none. */
export async function deleteTrackerPlaces(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  const done = await database.transaction(async (tx) => {
    const deleted = await tx
      .delete(cityTrackerPlaces)
      .where(thesePlaces(workspaceId, ids))
      .returning({ id: cityTrackerPlaces.id, slug: cityTrackerPlaces.slug })
    const gone = deleted.map((row) => row.id)
    await deleteCategoryRowsFor(workspaceId, TRACKER_CONTENT_TYPE, gone, tx)
    await forgetAddressesOf(
      tx,
      workspaceId,
      "tracker-place",
      deleted.map((row) => row.slug)
    )
    return gone
  })
  if (done.length) clearPublicDirectoryCache(workspaceId)
  const went = new Set(done)
  return { done, kept: ids.filter((id) => !went.has(id)) }
}
