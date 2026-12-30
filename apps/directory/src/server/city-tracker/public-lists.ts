import { and, desc, eq, inArray, isNotNull, sql, type SQL } from "drizzle-orm"

import { TRACKER_STATUS_PAGES } from "@/lib/city-tracker/city-tracker-page"
import type { TrackerCardList } from "@/lib/city-tracker/tracker-card"
import { dayPlus } from "@/lib/city-tracker/tracker-date"
import { standingLabel, TRACKER_PAGE_LISTED_FROM, TRACKER_STATUSES, type TrackerFace } from "@/lib/city-tracker/tracker-fields"
import { busiestNeighbourhoods, monthsWithNews, NEIGHBOURHOODS_FROM, newsInMonth, newsInYear, yearsWithNews } from "@/lib/city-tracker/tracker-numbers"
import { firstLine } from "@/lib/city-tracker/tracker-timeline"
import { DIRECTORY_SUGGESTION_MIN_LENGTH, type TrackerSuggestion } from "@/lib/directory/public-search"
import { searchSnippet, type SiteSearchResult } from "@/lib/pages/site-search"
import type { SitemapChunkFile, SitemapEntry } from "@/server/app-options"
import { placesOnSite, trackerAccessFor } from "@/server/city-tracker/access"
import { factOf, trackerCards } from "@/server/city-tracker/cards"
import { readTrackerHistory } from "@/server/city-tracker/history"
import { listTrackerKinds } from "@/server/city-tracker/kinds"
import { BY_PLACE_NAME, readTrackerPlaces, type TrackerPlace } from "@/server/city-tracker/places"
import { whenInSentence } from "@/server/city-tracker/public"
import {
  countTrackerPlaces,
  groupNow,
  matchesPlaceName,
  pickTrackerPlaces,
  trackerMatching,
} from "@/server/city-tracker/public-filters"
import { cityTrackerPlacePeople, cityTrackerPlaces } from "@/server/city-tracker/schema"
import { readTrackerSettings } from "@/server/city-tracker/settings"
import { dateEndsNow, trackerClock, trackerToday } from "@/server/city-tracker/status-now"
import { placesInNews } from "@/server/city-tracker/time-pages"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { siteNeighbourhoods } from "@/server/directory-people/people"
import { numberedSitemapChunk, numberedSitemapFiles, type NumberedSitemapSource } from "@/server/directory/sitemap"

/**
 * Every place City tracker shows beyond its own pages (task city-tracker/01,
 * Parts 7, 8, 25 and 47 to 50): the site's search, the search box, the
 * sitemap, the feed, a listing's line and tag, a person's page and a
 * category's row.
 *
 * Search, the sitemap and the feed are read by nobody signed in, so they hold
 * places only while everyone may see the City tracker page. The rest are asked
 * for by a caller that has checked its visitor.
 */

/** Whether places may be shown to somebody nobody can sign in. */
export const trackerIsPublic = async (siteId: string, database: CustomShellDb = db) =>
  (await trackerAccessFor(siteId, async () => false, database)) === "everyone"

/** Places read whole with the line each says about itself, for search and the feed. */
async function placesWithLines(siteId: string, where: SQL, options: { order: SQL[]; limit: number }, today: string, database: CustomShellDb) {
  const [places, sections] = await Promise.all([
    readTrackerPlaces(siteId, where, today, database, options),
    listCustomSections(siteId, database, "tracker"),
  ])
  return places.map((place) => ({ place, line: place.summary || writtenLine(place, factOf(place, sections), today) }))
}

const writtenLine = (place: TrackerPlace, fact: string, today: string) =>
  firstLine({ ...place, kind: place.kind?.name ?? "", neighbourhood: place.neighbourhood?.name ?? "", fact }, today)

/** Published places for the site's own search page, a name that matches first, with the status beside it. */
export async function trackerSearchResults(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db
): Promise<SiteSearchResult[]> {
  const query = rawQuery.trim()
  if (!query || limit <= 0 || !(await trackerIsPublic(siteId, database))) return []
  const today = await trackerToday(siteId, database)
  const found = await placesWithLines(
    siteId,
    trackerMatching(siteId, { q: query }, today),
    { order: [desc(matchesPlaceName(query)), BY_PLACE_NAME], limit },
    today,
    database
  )
  return found.map(({ place, line }) => ({
    type: standingLabel(place),
    title: place.name,
    snippet: searchSnippet(line, query),
    path: `/city-tracker/${place.slug}`,
  }))
}

/** The places the search box offers as somebody types, by name only, each with its status. */
export async function readTrackerSuggestions(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db
): Promise<TrackerSuggestion[]> {
  const query = rawQuery.trim()
  if (query.length < DIRECTORY_SUGGESTION_MIN_LENGTH) return []
  const today = await trackerToday(siteId, database)
  const places = await readTrackerPlaces(siteId, and(placesOnSite(siteId), matchesPlaceName(query)), today, database, {
    order: [BY_PLACE_NAME],
    limit,
  })
  return places.map((place) => ({ title: place.name, slug: place.slug, standing: standingLabel(place), place: faceOf(place) }))
}

const faceOf = ({ status, photo, photoFocus, kind }: TrackerPlace): TrackerFace => ({
  status,
  photo,
  photoFocus,
  kind: kind && { icon: kind.icon },
})

// ---------------------------------------------------------------------------
// The sitemap and the feed (Part 8)
// ---------------------------------------------------------------------------

/** Every published place, older than 12 months too. */
async function sitemapSource(siteId: string, database: CustomShellDb) {
  const open = await trackerIsPublic(siteId, database)
  const source: NumberedSitemapSource = {
    table: cityTrackerPlaces,
    where: open ? placesOnSite(siteId) : sql`false`,
    order: [cityTrackerPlaces.createdAt, cityTrackerPlaces.id],
    slug: cityTrackerPlaces.slug,
    updatedAt: cityTrackerPlaces.updatedAt,
    folder: "/city-tracker-sitemaps",
    pagePath: (slug) => `/city-tracker/${slug}`,
  }
  return { source, key: { open } }
}

/** The numbered files this site's places come in, for the sitemap index. */
export async function trackerSitemapFiles(siteId: string, database: CustomShellDb = db): Promise<readonly SitemapChunkFile[]> {
  const { source, key } = await sitemapSource(siteId, database)
  return cachedPublicDirectoryRead(siteId, "tracker-sitemap-files", key, () => numberedSitemapFiles(source, database))
}

/** One numbered file's addresses, or null when that file does not exist. */
export async function trackerSitemapFile(
  siteId: string,
  chunk: number,
  database: CustomShellDb = db
): Promise<readonly SitemapEntry[] | null> {
  const { source, key } = await sitemapSource(siteId, database)
  return cachedPublicDirectoryRead(siteId, "tracker-sitemap-file", { ...key, chunk }, () => numberedSitemapChunk(source, chunk, database))
}

/**
 * The pages with enough places for a search engine to be sent to: each
 * status's, kind's, month's and year's from three places, and the busiest
 * neighbourhoods from three neighbourhoods (Parts 39 to 43). A page says the
 * same about itself with "noindex".
 */
export async function trackerPageSitemapEntries(siteId: string, database: CustomShellDb = db): Promise<SitemapEntry[]> {
  if (!(await trackerIsPublic(siteId, database))) return []
  const today = await trackerToday(siteId, database)
  const onPage = trackerMatching(siteId, {}, today)
  const countedBy = (expression: SQL) =>
    database
      .select({ key: sql<string | null>`${expression}`.as("key"), total: sql<number>`count(*)::int` })
      .from(cityTrackerPlaces)
      .where(onPage)
      .groupBy(sql`1`)
  const [statuses, ofKind, kinds, history] = await Promise.all([
    countedBy(groupNow(today)),
    countedBy(sql`${cityTrackerPlaces.kindId}`),
    listTrackerKinds(siteId, database),
    readTrackerHistory(siteId, today, database),
  ])
  const enough = (total: number | undefined) => (total ?? 0) >= TRACKER_PAGE_LISTED_FROM
  const totalOf = (rows: typeof statuses, key: string) => rows.find((row) => row.key === key)?.total
  const paths = [
    ...TRACKER_STATUSES.filter((status) => enough(totalOf(statuses, status))).map((status) => `status/${TRACKER_STATUS_PAGES[status].slug}`),
    ...kinds.filter((kind) => enough(totalOf(ofKind, kind.id))).map((kind) => `kind/${kind.slug}`),
    ...monthsWithNews(history.news, today)
      .filter((month) => enough(placesInNews(newsInMonth(history.news, month))))
      .map((month) => `month/${month}`),
    ...yearsWithNews(history.news, today)
      .filter((year) => enough(placesInNews(newsInYear(history.news, year))))
      .map((year) => `year/${year}`),
    ...(busiestNeighbourhoods(history, today).length >= NEIGHBOURHOODS_FROM ? ["neighbourhoods"] : []),
  ]
  return paths.map((path) => ({ path: `/city-tracker/${path}` }))
}

/** The newest places for the feed, by the day each was first published. */
export async function newestTrackerPlacesForFeed(
  siteId: string,
  limit: number,
  database: CustomShellDb = db
): Promise<{ name: string; standing: string; slug: string; publishedAt: Date; description: string }[]> {
  if (!(await trackerIsPublic(siteId, database))) return []
  const today = await trackerToday(siteId, database)
  const found = await placesWithLines(
    siteId,
    and(placesOnSite(siteId), isNotNull(cityTrackerPlaces.firstPublishedAt))!,
    { order: [desc(cityTrackerPlaces.firstPublishedAt)], limit },
    today,
    database
  )
  return found.map(({ place, line }) => ({
    name: place.name,
    standing: standingLabel(place),
    slug: place.slug,
    publishedAt: place.firstPublishedAt!,
    description: line,
  }))
}

// ---------------------------------------------------------------------------
// Other records' pages
// ---------------------------------------------------------------------------

/** "On City tracker: opened December 2026" on a listing's page (Part 7). It never says what is coming next. */
export async function trackerLineOfListing(
  siteId: string,
  listingId: string,
  database: CustomShellDb = db,
  at?: Date
): Promise<{ path: string; words: string } | null> {
  const today = await trackerToday(siteId, database, at)
  const where = and(placesOnSite(siteId), eq(cityTrackerPlaces.listingId, listingId))
  const [place] = await readTrackerPlaces(siteId, where, today, database, { limit: 1 })
  if (!place) return null
  return {
    path: `/city-tracker/${place.slug}`,
    words: place.date || place.lastDay ? whenInSentence(place, today) : standingLabel(place).toLowerCase(),
  }
}

/** A listing says "Just opened" for this many days (Part 49). */
const JUST_OPENED_DAYS = 30

/**
 * Which of these listings have a place that opened in the last 30 days. A
 * rough date counts from its last day, or from the day it was marked open when
 * that is earlier. One read for a whole page of cards.
 */
export async function justOpenedListings(
  siteId: string,
  listingIds: string[],
  database: CustomShellDb = db,
  at?: Date
): Promise<Set<string>> {
  if (!listingIds.length) return new Set()
  const { today, timeZone } = await trackerClock(siteId, database, at)
  const markedOpen = sql`(
    select max(step.saved_at at time zone ${timeZone})::date from city_tracker_steps step
    where step.place_id = "city_tracker_places"."id" and step.status = 'open' and step.what = 'status'
  )`
  const rows = await database
    .select({ listingId: cityTrackerPlaces.listingId })
    .from(cityTrackerPlaces)
    .where(
      and(
        placesOnSite(siteId),
        inArray(cityTrackerPlaces.listingId, listingIds),
        sql`${groupNow(today)} = 'open'`,
        sql`(case when ${cityTrackerPlaces.dateExact} = 'day' then ${cityTrackerPlaces.dateStart}
          else least(${dateEndsNow(today)}, ${markedOpen}) end) between ${dayPlus(today, -JUST_OPENED_DAYS)}::date and ${today}::date`,
        isNotNull(cityTrackerPlaces.dateStart)
      )
    )
  return new Set(rows.map((row) => row.listingId!))
}

/** Listing cards with their "Just opened" tags, read after the page's cache. Unchanged when `open` is false. */
export async function withJustOpened<Card extends { id: string }>(
  siteId: string,
  cards: Card[],
  open: boolean,
  database: CustomShellDb = db
): Promise<(Card & { justOpened?: true })[]> {
  if (!open || !cards.length) return cards
  const opened = await justOpenedListings(siteId, cards.map((card) => card.id), database)
  return opened.size ? cards.map((card) => (opened.has(card.id) ? { ...card, justOpened: true as const } : card)) : cards
}

/** What somebody has coming: their places that haven't opened, the soonest first (Part 25). */
export async function openingNextFor(siteId: string, personId: string, database: CustomShellDb = db, at?: Date): Promise<TrackerCardList> {
  const [clock, { cardStyle }] = await Promise.all([trackerClock(siteId, database, at), readTrackerSettings(siteId, database)])
  const behind = database
    .select({ id: cityTrackerPlacePeople.placeId })
    .from(cityTrackerPlacePeople)
    .where(and(eq(cityTrackerPlacePeople.workspaceId, siteId), eq(cityTrackerPlacePeople.personId, personId)))
  const ids = await pickTrackerPlaces(
    siteId,
    and(trackerMatching(siteId, { upcoming: true }, clock.today), inArray(cityTrackerPlaces.id, behind))!,
    { order: "soonest", today: clock.today, limit: OPENING_NEXT },
    database
  )
  return { places: await trackerCards(siteId, ids, clock, database), style: cardStyle, clock }
}

const OPENING_NEXT = 12

/** How many places a category's page shows before "See all" (Part 47). */
const IN_A_CATEGORY = 8

/** `area`: the category is one of the site's neighbourhoods. */
export type TrackerRow = TrackerCardList & { total: number; area: boolean }

/** What is changing in a neighbourhood, or among the places filed under any other category, latest change first (Parts 47 and 48). */
export async function changingInCategory(siteId: string, categoryId: string, database: CustomShellDb = db, at?: Date): Promise<TrackerRow> {
  const [clock, { cardStyle }] = await Promise.all([trackerClock(siteId, database, at), readTrackerSettings(siteId, database)])
  return cachedPublicDirectoryRead(siteId, "tracker-category", { categoryId, today: clock.today }, async () => {
    const where = trackerMatching(siteId, { categoryId }, clock.today)
    const [ids, total, areas] = await Promise.all([
      pickTrackerPlaces(siteId, where, { order: "latest", today: clock.today, limit: IN_A_CATEGORY }, database),
      countTrackerPlaces(where, database),
      siteNeighbourhoods(siteId, database),
    ])
    const area = areas.some((each) => each.id === categoryId)
    return { places: await trackerCards(siteId, ids, clock, database), style: cardStyle, clock, total, area }
  })
}
