import { and, desc, eq, ne, or, sql, type SQL } from "drizzle-orm"

import {
  TRACKER_GROUP_SIZE,
  TRACKER_PAGE_SIZE,
  trackerShowsGroups,
  type TrackerPageSearch,
} from "@/lib/city-tracker/city-tracker-page"
import type { PublicTrackerCard, TrackerClock } from "@/lib/city-tracker/tracker-card"
import {
  standingLabel,
  TRACKER_STATUSES,
  type TrackerCardStyle,
  type TrackerDetails,
  type TrackerKind,
  type TrackerPlaceKind,
  type TrackerStanding,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import {
  busiestNeighbourhoods,
  monthLine,
  monthsWithNews,
  NEIGHBOURHOODS_FROM,
  yearsWithNews,
  type TrackerMonthLine,
} from "@/lib/city-tracker/tracker-numbers"
import { firstLine, pushedBackText, standingDateText, stepDateText, stepText } from "@/lib/city-tracker/tracker-timeline"
import { cleanCustomValues, customSectionsForDisplay, sectionsFor, type CustomSectionView } from "@/lib/directory/custom-fields"
import { fieldFilterConditions, readDirectoryFieldFilters, type DirectoryFieldFilter } from "@/lib/directory/field-filters"
import { listingShareImageVersion } from "@/lib/directory/listing-share-image"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { siteDay } from "@/lib/posts/site-day"
import { placesOnSite, type TrackerView } from "@/server/city-tracker/access"
import { factOf, trackerCards } from "@/server/city-tracker/cards"
import { readTrackerHistory } from "@/server/city-tracker/history"
import { listTrackerKinds } from "@/server/city-tracker/kinds"
import { peopleBehind } from "@/server/city-tracker/place-people"
import { readTrackerPlaces, type TrackerPlace } from "@/server/city-tracker/places"
import {
  countTrackerPlaces,
  groupNow,
  pickTrackerPlaces,
  TRACKER_ANSWERS,
  trackerMatching,
  type TrackerFilters,
} from "@/server/city-tracker/public-filters"
import { cityTrackerPlaces, TRACKER_CONTENT_TYPE } from "@/server/city-tracker/schema"
import { readTrackerSettings } from "@/server/city-tracker/settings"
import { stepsToday, trackerClock } from "@/server/city-tracker/status-now"
import { stepsOfPlaces } from "@/server/city-tracker/steps"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"
import { countAnswers, withFieldOwners } from "@/server/directory/field-answers"
import type { PublicSite, VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { categories } from "@/server/directory/schema"
import { peopleCardsByIds } from "@/server/directory-people/cards"
import { siteNeighbourhoods } from "@/server/directory-people/people"

/**
 * The City tracker page, a status's and a kind's page, and a place's page
 * (task city-tracker/01, Parts 7, 21 to 25 and 33 to 40). Every read takes the
 * site from the visited address, and a `TrackerView` its caller got from
 * `trackerViewFor`, which is the one rule on who may see places.
 *
 * What a page says depends on the site's own day, so the day is part of every
 * cache key and a page kept over midnight is never served the morning after.
 */

// ---------------------------------------------------------------------------
// The lists
// ---------------------------------------------------------------------------

export type TrackerGroup = { status: TrackerStatus; places: PublicTrackerCard[]; total: number }

/** One of the panel's choices, with how many places it would show under everything else picked. */
export type TrackerChoice = { slug: string; name: string; count: number }
export type TrackerFilterChoices = {
  statuses: { status: TrackerStatus; count: number }[]
  kinds: TrackerChoice[]
  areas: TrackerChoice[]
  fields: DirectoryFieldFilter[]
}

export type PublicTrackerKind = Pick<TrackerKind, "name" | "pluralName" | "slug" | "intro">

export type PublicTrackerPage = {
  site: PublicSite
  clock: TrackerClock
  /** The kind whose page this is, or that the address picked. */
  kind: PublicTrackerKind | null
  /** Every place the page can show, whatever is picked: what decides if search engines are sent here. */
  pageTotal: number
  /** Set while the page shows its headings. Null once it is one list. */
  groups: TrackerGroup[] | null
  places: PublicTrackerCard[]
  total: number
  page: number
  pageSize: number
  cardStyle: TrackerCardStyle
  choices: TrackerFilterChoices
  /** The category the address holds, for the chip with an ×. */
  category: { slug: string; name: string } | null
  /** The line under a status page's heading, from Settings. */
  intro: string
  /** This month's numbers, on the City tracker page only. */
  line: TrackerMonthLine | null
  /** The newest month and year with something in them, and whether three neighbourhoods have. */
  more: { month: string | null; year: string | null; neighbourhoods: boolean }
  newsletterBox: boolean
}

/** Which of the three pages this is. A status or a kind of its own can't be picked away. */
export type TrackerPageOf = { status?: TrackerStatus; kind?: string }

async function countBy(expression: SQL, where: SQL, database: CustomShellDb): Promise<Map<string, number>> {
  const result = await database.execute(sql`select ${expression} as "id", count(*)::int as "count" from city_tracker_places where ${where} group by 1`)
  return new Map((result.rows as { id: string | null; count: number }[]).flatMap((row) => (row.id ? [[row.id, row.count]] : [])))
}

async function countedAreas(areas: { id: string; name: string; slug: string }[], where: SQL, database: CustomShellDb): Promise<TrackerChoice[]> {
  if (!areas.length) return []
  const result = await database.execute(sql`
    select filed.category_id as "id", count(*)::int as "count"
    from city_tracker_places
    join category_relationships filed
      on filed.content_id = "city_tracker_places"."id" and filed.content_type = ${TRACKER_CONTENT_TYPE}
    where ${where} and filed.category_id in (${sql.join(areas.map((area) => sql`${area.id}`), sql`, `)})
    group by filed.category_id`)
  const counts = new Map((result.rows as { id: string; count: number }[]).map((row) => [row.id, row.count]))
  return areas.map((area) => ({ slug: area.slug, name: area.name, count: counts.get(area.id) ?? 0 }))
}

/** One heading per status with its first places, in the group's own order (Part 33). */
async function readGroups(siteId: string, counts: Map<string, number>, clock: TrackerClock, database: CustomShellDb): Promise<TrackerGroup[]> {
  const shown = TRACKER_STATUSES.filter((status) => counts.get(status))
  const picked = await Promise.all(
    shown.map((status) =>
      pickTrackerPlaces(
        siteId,
        trackerMatching(siteId, { status }, clock.today),
        { order: { group: status }, today: clock.today, limit: TRACKER_GROUP_SIZE },
        database
      )
    )
  )
  const cards = new Map((await trackerCards(siteId, picked.flat(), clock, database)).map((card) => [card.id, card]))
  return shown.map((status, index) => ({
    status,
    places: picked[index]!.flatMap((id) => cards.get(id) ?? []),
    total: counts.get(status)!,
  }))
}

async function categoryBySlug(siteId: string, slug: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: categories.id, slug: categories.slug, name: categories.name })
    .from(categories)
    .where(and(eq(categories.workspaceId, siteId), eq(categories.slug, slug)))
    .limit(1)
  return row ?? null
}

async function readTrackerPageUncached(site: VisitorSite, search: TrackerPageSearch, of: TrackerPageOf, clock: TrackerClock, database: CustomShellDb) {
  const { today } = clock
  const [kinds, areas, sections, settings, history, category] = await Promise.all([
    listTrackerKinds(site.id, database),
    siteNeighbourhoods(site.id, database),
    listCustomSections(site.id, database, "tracker"),
    readTrackerSettings(site.id, database),
    readTrackerHistory(site.id, today, database),
    search.category ? categoryBySlug(site.id, search.category, database) : null,
  ])
  const kind = kinds.find((each) => each.slug === (of.kind ?? search.kind)) ?? null
  if (of.kind && !kind) return null
  // A stale link still shows places: a kind or an area the site no longer has is dropped, never an error.
  const area = areas.find((each) => each.slug === search.area) ?? null
  const ticked = readDirectoryFieldFilters(search.filter)
  // The panel offers the picked kind's fields, or with none picked the ones for every kind.
  const offered = sectionsFor(sections, kind ? [kind.id] : [])
  const fieldConditions = withFieldOwners(offered, fieldFilterConditions(offered, ticked))
  const status = of.status ?? search.status
  const filters: TrackerFilters = {
    q: search.q,
    status,
    built: search.built,
    kindId: kind?.id,
    areaId: area?.id,
    categoryId: category?.id,
    fieldConditions,
    // The soonest to open leaves out whatever has opened (Part 36).
    upcoming: search.sort === "soonest",
  }
  const matching = (patch: Partial<TrackerFilters>) => trackerMatching(site.id, { ...filters, ...patch }, today)
  const where = matching({})
  const page = search.page ?? 1
  const isMain = !of.kind && !of.status
  // A status's own page starts in its group's order, with whatever is closing soon on top.
  const order = search.sort ?? (of.status ? { group: of.status } : ("latest" as const))
  const showsGroups = isMain && trackerShowsGroups(search)

  const [total, pageTotal, statusCounts, kindCounts, areaChoices, fields] = await Promise.all([
    countTrackerPlaces(where, database),
    isMain ? 0 : countTrackerPlaces(trackerMatching(site.id, { status: of.status, kindId: of.kind ? kind?.id : undefined }, today), database),
    of.status ? new Map<string, number>() : countBy(groupNow(today), matching({ status: undefined, built: undefined }), database),
    of.kind ? new Map<string, number>() : countBy(sql`"city_tracker_places"."kind_id"`, matching({ kindId: undefined, fieldConditions: [] }), database),
    countedAreas(areas, matching({ areaId: undefined }), database),
    countAnswers(TRACKER_ANSWERS, offered, fieldConditions, ticked, (conditions) => matching({ fieldConditions: conditions }), database),
  ])
  const groups = showsGroups ? await readGroups(site.id, statusCounts, clock, database) : null
  const ids = groups
    ? []
    : await pickTrackerPlaces(site.id, where, { order, today, limit: TRACKER_PAGE_SIZE, offset: (page - 1) * TRACKER_PAGE_SIZE }, database)
  return {
    kind: kind && { name: kind.name, pluralName: kind.pluralName, slug: kind.slug, intro: kind.intro },
    pageTotal: isMain ? total : pageTotal,
    groups,
    places: await trackerCards(site.id, ids, clock, database),
    total,
    page,
    // A list of one kind is drawn that kind's way, and a mixed one the site's (Part 27).
    cardStyle: (kind ?? settings).cardStyle,
    choices: {
      statuses: TRACKER_STATUSES.map((each) => ({ status: each, count: statusCounts.get(each) ?? 0 })).filter(
        (each) => each.count > 0 || each.status === search.status
      ),
      kinds: kinds
        .map((each) => ({ slug: each.slug, name: each.pluralName, count: kindCounts.get(each.id) ?? 0 }))
        .filter((each) => !of.kind && (each.count > 0 || each.slug === kind?.slug)),
      areas: areaChoices.filter((each) => each.count > 0 || each.slug === area?.slug),
      fields,
    },
    category: category && { slug: category.slug, name: category.name },
    intro: of.status ? settings.intros[of.status] : "",
    line: isMain ? monthLine(history, today) : null,
    more: {
      month: monthsWithNews(history.news, today).at(-1) ?? null,
      year: yearsWithNews(history.news, today).at(-1) ?? null,
      neighbourhoods: areas.length > 0 && busiestNeighbourhoods(history, today).length >= NEIGHBOURHOODS_FROM,
    },
    newsletterBox: settings.newsletterBox,
  }
}

/**
 * The City tracker page, or a status's or a kind's. Null when the site has no
 * such kind. `search` is read with the route's own rule first.
 */
export async function readTrackerPage(
  site: VisitorSite,
  search: TrackerPageSearch,
  of: TrackerPageOf = {},
  database: CustomShellDb = db,
  at?: Date
): Promise<PublicTrackerPage | null> {
  const clock = await trackerClock(site.id, database, at)
  const found = await cachedPublicDirectoryRead(site.id, "tracker-page", { ...search, of, today: clock.today }, () =>
    readTrackerPageUncached(site, search, of, clock, database)
  )
  return found && { ...found, clock, site: { name: site.name, url: site.url }, pageSize: TRACKER_PAGE_SIZE }
}

// ---------------------------------------------------------------------------
// One place
// ---------------------------------------------------------------------------

/** A record a place's page names, with its address while this visitor may open it. */
export type NamedLink = { name: string; path: string | null }

export type PublicTrackerPlace = Pick<
  TrackerDetails,
  "name" | "address" | "body" | "photo" | "photoFocus" | "photoCredit" | "photoCreditUrl" | "gallery" | "website" | "news"
> &
  TrackerStanding & {
    id: string
    slug: string
    kind: Pick<TrackerPlaceKind, "name" | "pluralName" | "slug" | "icon"> | null
    neighbourhood: { name: string; slug: string } | null
    /** The summary, or the line that writes itself while it is empty (Part 24). */
    line: string
    /** "Was June 2026, now March 2027. Moved twice", or "". */
    pushedBack: string
    changedDay: string | null
    /** Newest first. */
    steps: { id: string; text: string; date: string }[]
    sections: CustomSectionView[]
    /** Its page in the Directory, once it has a published one (Part 7). */
    listingPath: string | null
    before: NamedLink | null
    /** What this place gave way to (Part 22): "Becoming Bar Nori, opening March 2027". */
    after: (NamedLink & { word: string; when: string }) | null
  }

export type PublicTrackerPlacePage = {
  site: PublicSite
  clock: TrackerClock
  place: PublicTrackerPlace
  people: PublicPersonCard[]
  shareImageVersion: string
}

/** Changes with everything the drawn share picture shows, a renamed kind and the day it was due included. */
export function trackerShareVersion(site: VisitorSite, place: TrackerPlace, today: string): string {
  return listingShareImageVersion({
    title: place.name,
    kicker: [standingLabel(place), standingDateText(place, today), place.kind?.icon].filter(Boolean).join(" "),
    siteName: site.name,
    accentColor: site.accentColor ?? "",
    updatedAt: place.updatedAt,
  })
}

/** The published place that names this one, or this one's listing, as what was there before. */
async function readAfter(place: TrackerPlace, today: string, database: CustomShellDb): Promise<PublicTrackerPlace["after"]> {
  const [next] = await readTrackerPlaces(
    place.workspaceId,
    and(
      placesOnSite(place.workspaceId),
      ne(cityTrackerPlaces.id, place.id),
      eq(cityTrackerPlaces.cancelled, false),
      or(
        eq(cityTrackerPlaces.beforePlaceId, place.id),
        place.listing ? eq(cityTrackerPlaces.beforeListingId, place.listing.id) : undefined
      )
    ),
    today,
    database,
    { order: [desc(sql`coalesce(${cityTrackerPlaces.changedAt}, ${cityTrackerPlaces.firstPublishedAt})`)], limit: 1 }
  )
  if (!next) return null
  const upcoming = next.status === "soon" || next.status === "building"
  const word = upcoming ? "Becoming" : next.status === "open" ? "Now" : "Then"
  return { name: next.name, path: `/city-tracker/${next.slug}`, word, when: next.date ? whenInSentence(next, today) : "" }
}

/** "opening March 2027" for the middle of a sentence. */
export function whenInSentence(place: TrackerStanding, today: string): string {
  const text = standingDateText(place, today)
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** A draft on either side is left out for visitors, and so is a listing while the Directory page is closed to them. */
function beforeOf({ before }: TrackerPlace, view: TrackerView): NamedLink | null {
  if (!before) return null
  if (before.place) return before.place.state === "published" ? { name: before.name, path: `/city-tracker/${before.place.slug}` } : null
  if (before.listing) {
    return view.directoryOpen && before.listing.status !== "draft" ? { name: before.name, path: `/directory/${before.listing.slug}` } : null
  }
  return { name: before.name, path: null }
}

async function readPlaceUncached(site: VisitorSite, place: TrackerPlace, view: TrackerView, clock: TrackerClock, database: CustomShellDb) {
  const { today } = clock
  const [sections, steps, personIds, after] = await Promise.all([
    listCustomSections(site.id, database, "tracker"),
    stepsOfPlaces([place.id], database),
    view.peopleOpen ? peopleBehind(site.id, place.id, database) : [],
    readAfter(place, today, database),
  ])
  const timeline = stepsToday(steps.get(place.id) ?? [], place.stored, today)
  const theirs = sectionsFor(sections, place.kind ? [place.kind.id] : [])
  const { id, slug, name, address, body, photo, photoFocus, photoCredit, photoCreditUrl, gallery, website, news } = place
  const { status, stage, cancelled, date, lastDay, kind, neighbourhood, listing } = place
  const shown: PublicTrackerPlace = {
    ...{ id, slug, name, address, body, photo, photoFocus, photoCredit, photoCreditUrl, gallery, website },
    ...{ status, stage, cancelled, date, lastDay },
    changedDay: place.changedAt && siteDay(clock.timeZone, place.changedAt),
    news: [...news].sort((a, b) => b.date.localeCompare(a.date)),
    kind: kind && { name: kind.name, pluralName: kind.pluralName, slug: kind.slug, icon: kind.icon },
    neighbourhood: neighbourhood && { name: neighbourhood.name, slug: neighbourhood.slug },
    line:
      place.summary ||
      firstLine({ ...place, kind: kind?.name ?? "", neighbourhood: neighbourhood?.name ?? "", fact: factOf(place, sections) }, today),
    pushedBack: pushedBackText(place, timeline),
    steps: timeline.map((step) => ({ id: step.id, text: stepText(step), date: stepDateText(step) })).reverse(),
    sections: customSectionsForDisplay(theirs, cleanCustomValues(theirs, place.customValues)),
    listingPath: view.directoryOpen && listing?.status === "published" ? `/directory/${listing.slug}` : null,
    before: beforeOf(place, view),
    after,
  }
  return {
    place: shown,
    people: personIds.length ? await peopleCardsByIds(site.id, personIds, { directoryOpen: view.directoryOpen }, database) : [],
    shareImageVersion: trackerShareVersion(site, place, today),
  }
}

/** One place by its address, or null: no such address, a draft and another site's all answer the same. */
export async function readPublicTrackerPlace(
  site: VisitorSite,
  slug: string,
  view: TrackerView,
  database: CustomShellDb = db,
  at?: Date
): Promise<PublicTrackerPlacePage | null> {
  const clock = await trackerClock(site.id, database, at)
  const found = await cachedPublicDirectoryRead(
    site.id,
    "tracker-place",
    { slug, ...view, today: clock.today, name: site.name, accent: site.accentColor ?? "" },
    async () => {
      const where = and(placesOnSite(site.id), eq(cityTrackerPlaces.slug, slug))
      const [place] = await readTrackerPlaces(site.id, where, clock.today, database, { limit: 1 })
      return place ? readPlaceUncached(site, place, view, clock, database) : null
    }
  )
  return found && { ...found, clock, site: { name: site.name, url: site.url } }
}

/**
 * A draft as visitors would see it, for the admin's own look before
 * publishing (Part 16). Never from the shared cache, and never put in it. An
 * admin is signed in, so whatever is kept for members shows too.
 */
export async function previewTrackerPlace(
  site: VisitorSite,
  id: string,
  database: CustomShellDb = db,
  at?: Date
): Promise<PublicTrackerPlacePage | null> {
  const clock = await trackerClock(site.id, database, at)
  const [place] = await readTrackerPlaces(site.id, eq(cityTrackerPlaces.id, id), clock.today, database, { limit: 1 })
  if (!place) return null
  const [directory, people] = await Promise.all([
    readPageVisibility(site.id, "/directory", database),
    readPageVisibility(site.id, "/people", database),
  ])
  const view = { directoryOpen: directory !== "off", peopleOpen: people !== "off" }
  return { ...(await readPlaceUncached(site, place, view, clock, database)), clock, site: { name: site.name, url: site.url } }
}
