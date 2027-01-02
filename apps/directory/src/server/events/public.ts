import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  lte,
  ne,
  not,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import { unionAll } from "drizzle-orm/pg-core"

import {
  LISTING_PAGE_STATUSES,
  readListingStatus,
} from "@/lib/directory/listing-status"
import {
  cleanCustomValues,
  customSectionsForDisplay,
  type CustomSectionView,
} from "@/lib/directory/custom-fields"
import { listingShareImageVersion } from "@/lib/directory/listing-share-image"
import {
  DIRECTORY_SUGGESTION_EVENT_LIMIT,
  DIRECTORY_SUGGESTION_MIN_LENGTH,
  formatDirectoryNearPoint,
  type DirectoryNearPoint,
} from "@/lib/directory/public-search"
import { daysCovered } from "@/lib/events/calendar-grid"
import { EVENTS_PAGE_SIZE, MAX_EVENTS_ON_A_DAY } from "@/lib/events/events-page"
import { eventShareImageKicker } from "@/lib/events/event-share-image"
import { toClock, wallClockAt, type EventWhen } from "@/lib/events/event-time"
import {
  festivalDatesText,
  festivalEventsText,
  festivalMatchesText,
  MAX_FESTIVAL_EVENTS,
} from "@/lib/events/festivals"
import {
  readScheduleStatus,
  type RescheduledFrom,
  type ScheduleStatus,
} from "@/lib/events/schedule-status"
import { slugFromTitle } from "@/lib/directory/slugs"
import {
  searchSnippet,
  siteSearchPattern,
  type SiteSearchResult,
} from "@/lib/pages/site-search"
import {
  cleanPostBody,
  postBodyText,
  postListingIds,
  type PostBody,
} from "@/lib/posts/post-body"
import type { SitemapChunkFile, SitemapEntry } from "@/server/app-options"
import { readPageVisibility } from "@/server/content/pages"
import { listCustomSections } from "@/server/directory/custom-sections"
import { db, type CustomShellDb } from "@/server/db"
import {
  publicListingCardsByIds,
  type PublicCategoryLink,
  type PublicListingCard,
  type PublicSite,
  type VisitorSite,
} from "@/server/directory/public"
import { distanceKmFrom } from "@/server/directory/distance"
import { eventIsFeatured } from "@/server/directory/featured"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import {
  categories,
  categoryRelationships,
  directoryListings,
} from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import {
  numberedSitemapChunk,
  numberedSitemapFiles,
  type NumberedSitemapSource,
} from "@/server/directory/sitemap"
import { toEvent } from "@/server/events/events"
import {
  lastDayOfEvent,
  listedEventsOnSite,
  notOverAt,
  publishedEventsOnSite,
} from "@/server/events/listed-events"
import {
  festivalNamesFor,
  festivalsArePublic,
  festivalSpans,
  type PartOfFestival,
} from "@/server/events/open-festivals"
import {
  listingOfEvent,
  livePlaceAddress,
  livePlaceLatitude,
  livePlaceLongitude,
  livePlaceName,
} from "@/server/events/place"
import {
  eventSignUps,
  siteEvents,
  EVENT_CONTENT_TYPE,
} from "@/server/events/schema"

/**
 * What a visitor may read of a site's events. Every read takes the site from
 * the visited address and selects published events only, so a draft is
 * missing rather than hidden.
 *
 * A private event is published but unlisted. Its own page opens from its
 * link, and every list here leaves it out, because every list filters through
 * `listedEventsOnSite`. The old Directory app let each list check for itself,
 * and all but one forgot. `public.test.ts` fails when a new export here is not
 * proven to drop private events.
 *
 * The event page and the Events page leave the on/off switch to their
 * endpoint, because a members-only switch depends on who is asking and those
 * answers are cached for everyone. Whether an event is over is worked out by
 * the endpoint too, after the cache, so a cached answer never says an event is
 * still on.
 *
 * Search, the suggestions, the sitemap and the feed are read by anyone, so they
 * check `eventsArePublic` themselves and show nothing unless the Events page is
 * open to everyone.
 */

/** An event as a row in the Events page's list or a chip in its month. */
export type PublicEventCard = EventWhen & {
  id: string
  title: string
  slug: string
  summary: string
  coverImage: string
  placeName: string
  /**
   * How far the place is from the visitor's chosen point, in kilometres. Only
   * on the upcoming list while it is narrowed to a distance.
   */
  distanceKm?: number
  /**
   * Featured by an admin or by the listing's owner. Only on the Events page's
   * reads, because a featured event is marked there and nowhere else.
   */
  featured?: boolean
  /** Whether the event takes sign-ups at all. */
  takesSignUps: boolean
  /**
   * How many hours before the start sign-ups close, or null for at the start.
   * The hours and never "closed", because this answer is cached and the clock
   * is read after it, by `listedEventsAt`.
   */
  signUpsCloseHours: number | null
  /**
   * How many people have said they are going: confirmed sign-ups only, a
   * cancelled one being a record rather than a seat. Zero for an event that
   * takes no sign-ups, and up to two minutes behind, which is the public
   * cache's window.
   */
  going: number
  /**
   * Every seat is taken, a seat held for somebody on the waiting list
   * included, so the card says "Full" instead of offering RSVP. Up to two
   * minutes behind, like `going`.
   */
  full: boolean
  /**
   * Cancelled or postponed shows as a label on the card and in the month,
   * where RSVP would be (task events/27). The event stays listed.
   */
  scheduleStatus: ScheduleStatus
  /**
   * The category the card names, the event's primary one if it has one and
   * otherwise the first by name. Null when the event is in none.
   */
  category: PublicCategoryLink | null
  /**
   * The festival it is part of, when this visitor can open it. Added after the
   * cache by `withFestivalNames`, never by a read in this file.
   */
  partOf?: PartOfFestival
}

/**
 * A card once the clock has been read, by `listedEventsAt`: marked when it is
 * over and when its sign-ups have closed.
 */
export type ListedEvent = Omit<PublicEventCard, "signUpsCloseHours"> & {
  ended: boolean
  signUpsClosed: boolean
}

const eventCardColumns = {
  id: siteEvents.id,
  title: siteEvents.title,
  slug: siteEvents.slug,
  summary: siteEvents.summary,
  coverImage: siteEvents.coverImage,
  placeName: livePlaceName,
  startDate: siteEvents.startDate,
  startTime: siteEvents.startTime,
  endDate: siteEvents.endDate,
  endTime: siteEvents.endTime,
  takesSignUps: siteEvents.takesSignUps,
  signUpsCloseHours: siteEvents.signUpsCloseHours,
  seats: siteEvents.seats,
  scheduleStatus: siteEvents.scheduleStatus,
}

function toEventCard(row: {
  id: string
  title: string
  slug: string
  summary: string
  coverImage: string
  placeName: string
  startDate: string
  startTime: string
  endDate: string | null
  endTime: string | null
  takesSignUps: boolean
  signUpsCloseHours: number | null
  seats: number | null
  scheduleStatus: string
  distanceKm?: number | null
  featured?: boolean
}): PublicEventCard & { seats: number | null } {
  const { distanceKm, featured, ...event } = row
  return {
    ...event,
    scheduleStatus: readScheduleStatus(row.scheduleStatus),
    startTime: toClock(row.startTime),
    endTime: row.endTime ? toClock(row.endTime) : null,
    // Filled in by `withCategoriesAndGoing`, which every list of cards runs
    // before handing them out.
    going: 0,
    full: false,
    category: null,
    ...(distanceKm == null ? {} : { distanceKm }),
    ...(featured === undefined ? {} : { featured }),
  }
}

/** A card as it leaves the server: the seat count is only read for `full`. */
function withoutSeats(
  card: PublicEventCard & { seats: number | null }
): PublicEventCard {
  const { seats, ...rest } = card
  void seats
  return rest
}

/** Every category of each of these events, the one it is shown under first. */
async function categoriesOfEvents(
  siteId: string,
  ids: string[],
  database: CustomShellDb
): Promise<Map<string, PublicCategoryLink[]>> {
  const rows = await database
    .select({
      contentId: categoryRelationships.contentId,
      name: categories.name,
      slug: categories.slug,
    })
    .from(categoryRelationships)
    .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
    .where(
      and(
        eq(categoryRelationships.workspaceId, siteId),
        eq(categoryRelationships.contentType, EVENT_CONTENT_TYPE),
        inArray(categoryRelationships.contentId, ids)
      )
    )
    // Primary first, so the first row for an event is the one it is shown
    // under and the rest are its other categories.
    .orderBy(desc(categoryRelationships.isPrimary), asc(categories.name))
  const byEvent = new Map<string, PublicCategoryLink[]>()
  for (const { contentId, ...category } of rows) {
    byEvent.set(contentId, [...(byEvent.get(contentId) ?? []), category])
  }
  return byEvent
}

/**
 * The category name and the number going, added to a whole page of cards in
 * two queries rather than two per card. `signUpBoxFor` counts one event at a
 * time, which is right for an event's own page and wrong for a list of twelve.
 */
async function withCategoriesAndGoing(
  siteId: string,
  cards: (PublicEventCard & { seats: number | null })[],
  database: CustomShellDb
): Promise<PublicEventCard[]> {
  if (cards.length === 0) return []
  const ids = cards.map((card) => card.id)
  const signUpIds = cards
    .filter((card) => card.takesSignUps)
    .map((card) => card.id)

  const [filedUnder, goingRows] = await Promise.all([
    categoriesOfEvents(siteId, ids, database),
    signUpIds.length === 0
      ? []
      : database
          .select({
            eventId: eventSignUps.eventId,
            going: sql<number>`count(*) filter (where ${eventSignUps.status} = 'confirmed')::int`,
            held: sql<number>`count(*)::int`,
          })
          .from(eventSignUps)
          .where(
            and(
              inArray(eventSignUps.eventId, signUpIds),
              inArray(eventSignUps.status, ["confirmed", "offered"])
            )
          )
          .groupBy(eventSignUps.eventId),
  ])

  const counts = new Map(goingRows.map((row) => [row.eventId, row]))

  return cards.map(({ seats, ...card }) => {
    const count = counts.get(card.id)
    return {
      ...card,
      category: filedUnder.get(card.id)?.[0] ?? null,
      going: count?.going ?? 0,
      full:
        card.takesSignUps && seats !== null && (count?.held ?? 0) >= seats,
    }
  })
}

/** Soonest first, with the id breaking ties so pages never overlap. */
const soonestFirst = [
  asc(siteEvents.startDate),
  asc(siteEvents.startTime),
  asc(siteEvents.id),
]

/** The Past list's order: the one that ended last first. */
const newestFirst = [
  desc(siteEvents.startDate),
  desc(siteEvents.startTime),
  desc(siteEvents.id),
]

export type PublicEvent = EventWhen & {
  id: string
  title: string
  slug: string
  summary: string
  coverImage: string
  body: PostBody
  placeName: string
  placeAddress: string
  categories: PublicCategoryLink[]
  /** Left out of every list, and its page asks search engines to skip it. */
  isPrivate: boolean
  /**
   * The listing the place links to, when the place is a published listing and
   * the directory is open to everyone. Otherwise the place is plain text.
   */
  placeListingSlug: string | null
  /**
   * Where the place is on a map: the listing's own pin when the place is a
   * listing, or the typed address as looked up. Null draws no map.
   */
  position: { latitude: number; longitude: number } | null
  /** Where tickets are sold, drawn as "Get tickets". Empty for none. */
  ticketsUrl: string
  /**
   * The repeat this date belongs to: its main event's id, or its own when it
   * is the main event or does not repeat. Read for "Also on".
   */
  seriesKey: string
  /** The listing the place is, published or not, for "Also at". */
  listingId: string | null
  /**
   * The site's own event fields this event filled in, blank ones left out,
   * drawn as boxes on the page (task events/07). Empty draws none.
   */
  customSections: CustomSectionView[]
  /** Cancelled and postponed draw a banner and close sign-ups (task events/27). */
  scheduleStatus: ScheduleStatus
  /** Where it was before its new date, for the "Rescheduled from" note. */
  rescheduledFrom: RescheduledFrom | null
}

export type PublicEventPage = {
  site: PublicSite
  event: PublicEvent
  /** The zone the event's clock times are in, like 'America/Toronto'. */
  timeZone: string
  /** Published listings the body's cards point at, as on a post. */
  listingCards: PublicListingCard[]
  /** Names the drawn share card, so an edit gives it a new address. */
  shareImageVersion: string
}

/**
 * Which of these addresses open an event's page, through the same filter the
 * page itself uses. Asked when an old address is followed, so a forward never
 * lands on a draft.
 */
export async function eventPagesThatExist(
  siteId: string,
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ slug: siteEvents.slug })
    .from(siteEvents)
    .where(and(publishedEventsOnSite(siteId), inArray(siteEvents.slug, slugs)))
  return rows.map((row) => row.slug)
}

/** Where each of these events opens, by id, for whoever sent them in. One that is not published is left out. */
export async function eventPathsById(
  siteId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const rows = await database
    .select({ id: siteEvents.id, slug: siteEvents.slug })
    .from(siteEvents)
    .where(and(publishedEventsOnSite(siteId), inArray(siteEvents.id, ids)))
  return new Map(rows.map((row) => [row.id, `/events/${row.slug}`]))
}

/**
 * Whether events may appear in places anyone can read without signing in:
 * search, the search box's suggestions, the sitemap, the feed and the share
 * card. Only when the Events page is open to everyone, the same rule posts
 * follow.
 */
export async function eventsArePublic(
  siteId: string,
  database: CustomShellDb = db
): Promise<boolean> {
  return (await readPageVisibility(siteId, "/events", database)) === "everyone"
}

/**
 * Whether this visitor may read the site's events, and why: "everyone" when
 * the Events page is open to all, "members" when it is kept for members and
 * they are signed in, and null otherwise. `isSignedIn` is only asked in the
 * members case.
 */
export async function eventsAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<"everyone" | "members" | null> {
  const visibility = await readPageVisibility(siteId, "/events", database)
  if (visibility === "everyone") return "everyone"
  if (visibility === "members" && (await isSignedIn())) return "members"
  return null
}

/** The site's wall clock now, "2026-09-26T18:05". */
async function siteNow(siteId: string, database: CustomShellDb, at: Date) {
  return wallClockAt(await siteTimeZone(siteId, database), at)
}

async function readPublicEventUncached(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb
): Promise<PublicEventPage | null> {
  const [found] = await database
    .select({
      row: siteEvents,
      placeName: livePlaceName,
      placeAddress: livePlaceAddress,
      listingSlug: directoryListings.slug,
      listingStatus: directoryListings.status,
      latitude: livePlaceLatitude,
      longitude: livePlaceLongitude,
    })
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .where(and(publishedEventsOnSite(site.id), eq(siteEvents.slug, slug)))
    .limit(1)
  if (!found) return null
  const { row } = found

  const event = toEvent(row)
  const [categoryRows, timeZone, directoryVisibility, customSections] = await Promise.all([
    database
      .select({ name: categories.name, slug: categories.slug })
      .from(categoryRelationships)
      .innerJoin(
        categories,
        eq(categories.id, categoryRelationships.categoryId)
      )
      .where(
        and(
          eq(categoryRelationships.workspaceId, site.id),
          eq(categoryRelationships.contentType, EVENT_CONTENT_TYPE),
          eq(categoryRelationships.contentId, row.id)
        )
      )
      .orderBy(asc(categories.name)),
    siteTimeZone(site.id, database),
    readPageVisibility(site.id, "/directory", database),
    listCustomSections(site.id, database, "event"),
  ])

  // A card links to the listing's page, so while the directory is not open to
  // everyone the cards are left out rather than pointing at a closed door.
  const listingCards =
    directoryVisibility === "everyone"
      ? await publicListingCardsByIds(
          site.id,
          postListingIds(event.body),
          database
        )
      : []

  return {
    site: { name: site.name, url: site.url },
    event: {
      id: event.id,
      title: event.title,
      slug: event.slug,
      summary: event.summary,
      coverImage: event.coverImage,
      body: event.body,
      startDate: event.startDate,
      startTime: event.startTime,
      endDate: event.endDate,
      endTime: event.endTime,
      placeName: found.placeName,
      placeAddress: found.placeAddress,
      categories: categoryRows,
      isPrivate: event.visibility === "private",
      // A draft listing, or a directory kept from visitors, is never linked.
      // A closed one is: its page says it has closed.
      placeListingSlug:
        found.listingStatus !== null &&
        LISTING_PAGE_STATUSES.includes(readListingStatus(found.listingStatus)) &&
        directoryVisibility === "everyone"
          ? found.listingSlug
          : null,
      position:
        found.latitude !== null && found.longitude !== null
          ? { latitude: found.latitude, longitude: found.longitude }
          : null,
      ticketsUrl: event.ticketsUrl,
      seriesKey: event.seriesId ?? event.id,
      listingId: event.listingId,
      // Cleaned against the site's event fields on the way out too, so a
      // field deleted since, or a row edited in the database, shows nothing.
      customSections: customSectionsForDisplay(
        customSections,
        cleanCustomValues(customSections, row.customValues)
      ),
      scheduleStatus: event.scheduleStatus,
      rescheduledFrom: event.rescheduledFrom,
    },
    timeZone,
    listingCards,
    shareImageVersion: listingShareImageVersion({
      title: event.title,
      kicker: eventShareImageKicker(event),
      siteName: site.name,
      accentColor: site.accentColor ?? "",
      updatedAt: event.updatedAt,
    }),
  }
}

/** One published event by its address, private ones included, or null. */
export function readPublicEvent(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb = db
): Promise<PublicEventPage | null> {
  return cachedPublicDirectoryRead(
    site.id,
    "event",
    {
      site: { name: site.name, url: site.url },
      accentColor: site.accentColor ?? "",
      slug,
    },
    () => readPublicEventUncached(site, slug, database)
  )
}

/**
 * Whether this row goes to the top of the Events page's list: the event is
 * featured, and it is the next date of its repeating event that is not over,
 * so a weekly trivia night puts one Tuesday on top, not eight. An event that
 * does not repeat is its own next date.
 */
function pinnedToTop(nowDay: string, nowTime: string) {
  return sql<boolean>`(${eventIsFeatured} and not exists (
    select 1 from events nx
    where coalesce(nx.series_id, nx.id) = coalesce(${siteEvents.seriesId}, ${siteEvents.id})
      and nx.id <> ${siteEvents.id}
      and nx.status = 'published'
      and nx.visibility = 'public'
      and (nx.start_date, nx.start_time, nx.id) < (${siteEvents.startDate}, ${siteEvents.startTime}, ${siteEvents.id})
      and (
        coalesce(nx.end_date, nx.start_date) > ${nowDay}::date
        or (
          coalesce(nx.end_date, nx.start_date) = ${nowDay}::date
          and (nx.end_time is null or nx.end_time > ${nowTime}::time)
        )
      )
  ))`
}

/** Filed under one category on this site, not under one of its children. */
function inCategory(
  siteId: string,
  categoryId: string | typeof categories.id,
  database: CustomShellDb
) {
  return exists(
    database
      .select({ one: sql`1` })
      .from(categoryRelationships)
      .where(
        and(
          eq(categoryRelationships.workspaceId, siteId),
          eq(categoryRelationships.contentType, EVENT_CONTENT_TYPE),
          eq(categoryRelationships.contentId, siteEvents.id),
          eq(categoryRelationships.categoryId, categoryId)
        )
      )
  )
}

export type UpcomingEvents = {
  site: PublicSite
  events: PublicEventCard[]
  total: number
  page: number
  pageSize: number
}

/**
 * One page of the events that are not over yet, soonest first. `now` is the
 * site's wall clock, "2026-09-26T18:05", so an answer is cached for a minute
 * at most. `only` narrows it to the events held at one listing, for a
 * listing's "What's on here" and the Events page's "At The Rex", or to the
 * events filed under one category, for a category page, a home page row and
 * the Events page's category filter. A category means its own events, not its
 * children's, the same as listings. `from` and `to` keep the events with any
 * day inside those days, both included, for the Events page's date filters.
 * `near` and `radius` keep the events whose place is on the map within that
 * many kilometres, for the Events page's distance filter. An event with no
 * position, like one with no street address, is left out while they are set.
 * `featured` is for the Events page only: featured events go first, soonest
 * first among themselves, and each card says whether it is featured. Every
 * other page lists events soonest first with no mark, because a featured spot
 * is sold for the Events page and nowhere else.
 */
export function readUpcomingEvents(
  site: VisitorSite,
  page: number,
  now: string,
  database: CustomShellDb = db,
  only: {
    placeId?: string
    categoryId?: string
    from?: string
    to?: string
    near?: DirectoryNearPoint
    radius?: number
    featured?: boolean
    q?: string
    /**
     * Events that are over, newest first, for the Events page's Past list.
     * The dates and the distance are the upcoming list's own, so they are
     * left out with it.
     */
    past?: boolean
  } = {}
): Promise<UpcomingEvents> {
  const [nowDay = "", nowTime = ""] = now.split("T")
  const past = only.past ?? false
  const placeId = only.placeId ?? null
  const categoryId = only.categoryId ?? null
  const from = only.from ?? null
  const to = only.to ?? null
  const near = only.near && only.radius ? only.near : null
  const radius = near ? only.radius! : null
  const featured = only.featured ?? false
  const query = only.q?.trim() || null
  return cachedPublicDirectoryRead(
    site.id,
    "upcoming-events",
    {
      site: { name: site.name, url: site.url },
      page,
      now,
      placeId,
      categoryId,
      from,
      to,
      near: near ? formatDirectoryNearPoint(near) : null,
      radius,
      featured,
      q: query,
      past,
    },
    async () => {
      const distanceKm = near
        ? distanceKmFrom(near, livePlaceLatitude, livePlaceLongitude).mapWith(
            Number
          )
        : null
      const where = and(
        eventsNarrowedBy(
          site.id,
          nowDay,
          nowTime,
          { placeId, categoryId, distanceKm, radius, query, past },
          database
        ),
        to ? lte(siteEvents.startDate, to) : undefined,
        from ? gte(lastDayOfEvent, from) : undefined
      )
      const [rows, [countRow]] = await Promise.all([
        database
          .select({
            ...eventCardColumns,
            ...(distanceKm ? { distanceKm } : {}),
            ...(featured ? { featured: eventIsFeatured } : {}),
          })
          .from(siteEvents)
          .leftJoin(directoryListings, listingOfEvent)
          .where(where)
          .orderBy(
            ...(past
              ? newestFirst
              : [
                  ...(featured ? [desc(pinnedToTop(nowDay, nowTime))] : []),
                  ...soonestFirst,
                ])
          )
          .limit(EVENTS_PAGE_SIZE)
          .offset((page - 1) * EVENTS_PAGE_SIZE),
        // Joined like the rows, because a listing's pin is the event's.
        database
          .select({ total: sql<number>`count(*)::int` })
          .from(siteEvents)
          .leftJoin(directoryListings, listingOfEvent)
          .where(where),
      ])
      return {
        site: { name: site.name, url: site.url },
        events: await withCategoriesAndGoing(
          site.id,
          rows.map(toEventCard),
          database
        ),
        total: countRow?.total ?? 0,
        page,
        pageSize: EVENTS_PAGE_SIZE,
      }
    }
  )
}

/** A festival as one row of the Events page's list (task events/38, Part 4). */
export type PublicFestivalLine = {
  id: string
  title: string
  slug: string
  summary: string
  /** The day its first event starts, which is the day it is listed under. */
  startDate: string
  /** "Jul 3 to 5", over all of its events, whatever the page is narrowed by. */
  dates: string
  /** "12 events", or "2 of 12 events" while the page is narrowed. */
  count: string
  /** Featured and not over, so it sits at the top with the featured events. */
  featured: boolean
  ended: boolean
}

/** One row of the Events page's list: an event, or a festival standing for its events. */
export type EventsPageLine =
  | { kind: "event"; event: PublicEventCard }
  | { kind: "festival"; festival: PublicFestivalLine }

type FestivalSpans = ReturnType<typeof festivalSpans>

/** The typed words against a festival: its own name and the line under it. */
function matchesFestivalText(query: string, spans: FestivalSpans) {
  const pattern = siteSearchPattern(query)
  return or(ilike(spans.title, pattern), ilike(spans.summary, pattern))!
}

/**
 * Which rows of `events`, left-joined to `festivalSpans`, are rows of the
 * Events page's list, and which only count towards their festival's.
 *
 * - **On its own:** an event in no open festival, and one holding a featured
 *   spot at the top of the list. An owner pays for that place, so the
 *   festival never hides it. It counts in the festival as well.
 * - **For its festival:** every event of an open one. On Past only once the
 *   whole festival is over, so it is never on both lists.
 *
 * Typed words are asked here rather than in `eventsNarrowedBy`, because the
 * two differ: a festival's own name brings in all of its events, and brings a
 * featured event's own row in only when that event matches too.
 */
function foldedInto(
  spans: FestivalSpans,
  only: { query: string | null; past: boolean; nowDay: string; nowTime: string }
) {
  const eventText = only.query ? matchesEventText(only.query) : undefined
  return {
    alone: and(
      only.past
        ? sql`${spans.id} is null`
        : sql`(${spans.id} is null or ${pinnedToTop(only.nowDay, only.nowTime)})`,
      eventText
    )!,
    inFestival: and(
      sql`${spans.id} is not null`,
      only.past ? sql`${spans.toCome} = 0` : undefined,
      only.query ? or(eventText, matchesFestivalText(only.query, spans)) : undefined
    )!,
  }
}

/**
 * One page of the Events page's own list. The same events and the same filters
 * as `readUpcomingEvents`, which every other page reads, with two things only
 * this page has: featured events go first, and while `festivals` is on, the
 * events of a festival are one row.
 *
 * `festivals` is on only when this visitor can open the Festivals page and the
 * list is not one place's own. It is part of what the answer is remembered
 * under, because a member and a signed-out visitor can differ on it.
 *
 * The database folds the rows, so a page is twelve rows and the total is the
 * number of rows, never of events.
 */
export async function readEventsPageList(
  site: VisitorSite,
  page: number,
  now: string,
  database: CustomShellDb = db,
  only: {
    festivals: boolean
    placeId?: string
    categoryId?: string
    from?: string
    to?: string
    near?: DirectoryNearPoint
    radius?: number
    q?: string
    past?: boolean
  }
): Promise<{ lines: EventsPageLine[]; total: number; pageSize: number }> {
  const { festivals, ...narrowed } = only
  const past = only.past ?? false
  if (!festivals) {
    const listed = await readUpcomingEvents(site, page, now, database, {
      ...narrowed,
      featured: !past,
    })
    return {
      lines: listed.events.map((event) => ({ kind: "event", event })),
      total: listed.total,
      pageSize: listed.pageSize,
    }
  }

  const [nowDay = "", nowTime = ""] = now.split("T")
  const placeId = only.placeId ?? null
  const categoryId = only.categoryId ?? null
  const from = only.from ?? null
  const to = only.to ?? null
  const near = only.near && only.radius ? only.near : null
  const radius = near ? only.radius! : null
  const query = only.q?.trim() || null
  return cachedPublicDirectoryRead(
    site.id,
    "events-page-list",
    { page, now, placeId, categoryId, from, to, near: near ? formatDirectoryNearPoint(near) : null, radius, q: query, past },
    async () => {
      const distanceKm = near
        ? distanceKmFrom(near, livePlaceLatitude, livePlaceLongitude).mapWith(Number)
        : null
      const spans = festivalSpans(site.id, nowDay, nowTime, database)
      const { alone, inFestival } = foldedInto(spans, { query, past, nowDay, nowTime })
      const where = and(
        eventsNarrowedBy(
          site.id,
          nowDay,
          nowTime,
          { placeId, categoryId, distanceKm, radius, query: null, past },
          database
        ),
        to ? lte(siteEvents.startDate, to) : undefined,
        from ? gte(lastDayOfEvent, from) : undefined
      )
      const named = query ? matchesFestivalText(query, spans) : sql`true`
      const lines = unionAll(
        database
          .select({
            isFestival: sql<boolean>`false`.as("is_festival"),
            id: sql<string>`${siteEvents.id}`.as("line_id"),
            pinned: (past ? sql<boolean>`false` : pinnedToTop(nowDay, nowTime)).as("pinned"),
            day: sql<string>`${siteEvents.startDate}`.as("line_day"),
            time: sql<string>`${siteEvents.startTime}`.as("line_time"),
            matched: sql<number>`1`.as("matched"),
            named: sql<boolean>`false`.as("named"),
          })
          .from(siteEvents)
          .leftJoin(directoryListings, listingOfEvent)
          .leftJoin(spans, eq(spans.id, siteEvents.festivalId))
          .where(and(where, alone)),
        database
          .select({
            isFestival: sql<boolean>`true`.as("is_festival"),
            id: sql<string>`${spans.id}`.as("line_id"),
            pinned: (past ? sql<boolean>`false` : sql<boolean>`${spans.featured}`).as("pinned"),
            day: sql<string>`${spans.firstDay}::date`.as("line_day"),
            time: sql<string>`${spans.firstTime}::time`.as("line_time"),
            matched: sql<number>`count(*)::int`.as("matched"),
            named: sql<boolean>`bool_or(${named})`.as("named"),
          })
          .from(siteEvents)
          .leftJoin(directoryListings, listingOfEvent)
          .leftJoin(spans, eq(spans.id, siteEvents.festivalId))
          .where(and(where, inFestival))
          .groupBy(spans.id, spans.featured, spans.firstDay, spans.firstTime)
      ).as("lines")

      const [rows, [countRow]] = await Promise.all([
        database
          .select()
          .from(lines)
          .orderBy(
            ...(past
              ? [desc(lines.day), desc(lines.time), desc(lines.id)]
              : [desc(lines.pinned), asc(lines.day), asc(lines.time), asc(lines.id)])
          )
          .limit(EVENTS_PAGE_SIZE)
          .offset((page - 1) * EVENTS_PAGE_SIZE),
        database.select({ total: sql<number>`count(*)::int` }).from(lines),
      ])

      const eventIds = rows.filter((row) => !row.isFestival).map((row) => row.id)
      const festivalIds = rows.filter((row) => row.isFestival).map((row) => row.id)
      const [cards, found] = await Promise.all([
        eventIds.length
          ? database
              .select({
                ...eventCardColumns,
                ...(distanceKm ? { distanceKm } : {}),
                ...(past ? {} : { featured: eventIsFeatured }),
              })
              .from(siteEvents)
              .leftJoin(directoryListings, listingOfEvent)
              .where(and(listedEventsOnSite(site.id), inArray(siteEvents.id, eventIds)))
              .then((each) => withCategoriesAndGoing(site.id, each.map(toEventCard), database))
          : [],
        festivalIds.length
          ? database.select().from(spans).where(inArray(spans.id, festivalIds))
          : [],
      ])
      const cardById = new Map(cards.map((card) => [card.id, card]))
      const festivalById = new Map(found.map((festival) => [festival.id, festival]))
      const narrowedByMore = Boolean(placeId || categoryId || from || to || near)
      return {
        lines: rows.flatMap((row): EventsPageLine[] => {
          if (!row.isFestival) {
            const event = cardById.get(row.id)
            return event ? [{ kind: "event", event }] : []
          }
          const festival = festivalById.get(row.id)
          if (!festival) return []
          return [
            {
              kind: "festival",
              festival: festivalLine(
                festival,
                nowDay,
                festivalMatchesText(row.matched, festival.events, narrowedByMore || (query !== null && !row.named))
              ),
            },
          ]
        }),
        total: countRow?.total ?? 0,
        pageSize: EVENTS_PAGE_SIZE,
      }
    }
  )
}

/** A festival's row, from what its events say about it. */
function festivalLine(
  festival: {
    id: string
    title: string
    slug: string
    summary: string
    featured: boolean
    firstDay: string
    lastDay: string
    toCome: number
  },
  today: string,
  countText: string
): PublicFestivalLine {
  const ended = festival.toCome === 0
  return {
    id: festival.id,
    title: festival.title,
    slug: festival.slug,
    summary: festival.summary,
    startDate: festival.firstDay,
    dates: festivalDatesText({ startDate: festival.firstDay, endDate: festival.lastDay }, today),
    count: countText,
    featured: festival.featured && !ended,
    ended,
  }
}

/** One upcoming event as a pin on the Events page's map. */
export type EventMapPin = EventWhen & {
  id: string
  title: string
  slug: string
  placeName: string
  latitude: number
  longitude: number
}

/** The most pins one map draws; the rest are said out loud. */
const MAX_EVENT_PINS = 200

/**
 * The upcoming list's events as pins, for the Events page's map (task
 * events/37, Part 11): the same filters as the list, soonest first, up to
 * 200. `total` is how many of them have a place on the map, and `unplaced`
 * how many match but have none, so the page can say they are missing.
 */
export function readEventPins(
  site: VisitorSite,
  now: string,
  database: CustomShellDb = db,
  only: {
    placeId?: string
    categoryId?: string
    from?: string
    to?: string
    near?: DirectoryNearPoint
    radius?: number
    q?: string
  } = {}
): Promise<{ pins: EventMapPin[]; total: number; unplaced: number }> {
  const [nowDay = "", nowTime = ""] = now.split("T")
  const placeId = only.placeId ?? null
  const categoryId = only.categoryId ?? null
  const from = only.from ?? null
  const to = only.to ?? null
  const near = only.near && only.radius ? only.near : null
  const radius = near ? only.radius! : null
  const query = only.q?.trim() || null
  return cachedPublicDirectoryRead(
    site.id,
    "event-pins",
    {
      now,
      placeId,
      categoryId,
      from,
      to,
      near: near ? formatDirectoryNearPoint(near) : null,
      radius,
      q: query,
    },
    async () => {
      const distanceKm = near
        ? distanceKmFrom(near, livePlaceLatitude, livePlaceLongitude).mapWith(
            Number
          )
        : null
      const where = and(
        eventsNarrowedBy(
          site.id,
          nowDay,
          nowTime,
          { placeId, categoryId, distanceKm, radius, query },
          database
        ),
        to ? lte(siteEvents.startDate, to) : undefined,
        from ? gte(lastDayOfEvent, from) : undefined
      )
      const placed = sql`${livePlaceLatitude} is not null`
      const [rows, [countRow]] = await Promise.all([
        database
          .select({
            id: siteEvents.id,
            title: siteEvents.title,
            slug: siteEvents.slug,
            placeName: livePlaceName,
            startDate: siteEvents.startDate,
            startTime: siteEvents.startTime,
            endDate: siteEvents.endDate,
            endTime: siteEvents.endTime,
            latitude: livePlaceLatitude,
            longitude: livePlaceLongitude,
          })
          .from(siteEvents)
          .leftJoin(directoryListings, listingOfEvent)
          .where(and(where, placed))
          .orderBy(...soonestFirst)
          .limit(MAX_EVENT_PINS),
        database
          .select({
            total: sql<number>`count(*) filter (where ${placed})::int`,
            unplaced: sql<number>`count(*) filter (where not (${placed}))::int`,
          })
          .from(siteEvents)
          .leftJoin(directoryListings, listingOfEvent)
          .where(where),
      ])
      return {
        pins: rows.flatMap((row) =>
          row.latitude === null || row.longitude === null
            ? []
            : [
                {
                  ...row,
                  latitude: Number(row.latitude),
                  longitude: Number(row.longitude),
                  startTime: toClock(row.startTime),
                  endTime: row.endTime ? toClock(row.endTime) : null,
                },
              ]
        ),
        total: countRow?.total ?? 0,
        unplaced: countRow?.unplaced ?? 0,
      }
    }
  )
}

/** A short row under an event's page: "Also on" or "Also at". */
export type EventNeighbour = EventWhen & {
  id: string
  title: string
  slug: string
}

/** How many rows "Also on" and "Also at" each show. */
const EVENT_NEIGHBOURS = { dates: 5, atPlace: 3 }

/**
 * The rows under an event's page (task events/37, Parts 5 and 9): the next
 * dates of the same repeat, and the next events at the same listing, leaving
 * out the event itself and its own dates. Only listed events that are not
 * over yet, soonest first. `now` is the site's wall clock, so an answer is
 * cached for a minute at most, the same as the Events page's list.
 */
export function readEventNeighbours(
  site: VisitorSite,
  event: { id: string; seriesKey: string; listingId: string | null },
  now: string,
  database: CustomShellDb = db
): Promise<{ dates: EventNeighbour[]; atPlace: EventNeighbour[] }> {
  const [nowDay = "", nowTime = ""] = now.split("T")
  return cachedPublicDirectoryRead(
    site.id,
    "event-neighbours",
    { now, ...event },
    async () => {
      const columns = {
        id: siteEvents.id,
        title: siteEvents.title,
        slug: siteEvents.slug,
        startDate: siteEvents.startDate,
        startTime: siteEvents.startTime,
        endDate: siteEvents.endDate,
        endTime: siteEvents.endTime,
      }
      const sameSeries = sql`coalesce(${siteEvents.seriesId}, ${siteEvents.id}) = ${event.seriesKey}`
      const listed = and(
        listedEventsOnSite(site.id),
        notOverAt(nowDay, nowTime),
        ne(siteEvents.id, event.id)
      )
      const [dates, atPlace] = await Promise.all([
        database
          .select(columns)
          .from(siteEvents)
          .where(and(listed, sameSeries))
          .orderBy(...soonestFirst)
          .limit(EVENT_NEIGHBOURS.dates),
        event.listingId
          ? database
              .select(columns)
              .from(siteEvents)
              .where(
                and(
                  listed,
                  eq(siteEvents.listingId, event.listingId),
                  not(sameSeries)
                )
              )
              .orderBy(...soonestFirst)
              .limit(EVENT_NEIGHBOURS.atPlace)
          : [],
      ])
      const asRow = (row: (typeof dates)[number]): EventNeighbour => ({
        ...row,
        startTime: toClock(row.startTime),
        endTime: row.endTime ? toClock(row.endTime) : null,
      })
      return { dates: dates.map(asRow), atPlace: atPlace.map(asRow) }
    }
  )
}

/**
 * The typed words against an event: its title, the line under it, and the
 * name of the place it is at. The body is left out on purpose, because the
 * Events page is a list of cards and a match a visitor cannot see on the card
 * reads as a wrong result.
 */
function matchesEventText(query: string) {
  const pattern = siteSearchPattern(query)
  return or(
    ilike(siteEvents.title, pattern),
    ilike(siteEvents.summary, pattern),
    ilike(livePlaceName, pattern)
  )
}

/**
 * Everything the Events page narrows by except the dates: the site, events
 * that are not over, one listing, one category, a distance and the typed
 * words. The list and the numbers on the date chips both build on this one
 * filter, so a new way of narrowing can never reach one and miss the other
 * and leave a chip promising events the list will not show.
 *
 * The query has to left-join `directoryListings` on `listingOfEvent`.
 */
function eventsNarrowedBy(
  siteId: string,
  nowDay: string,
  nowTime: string,
  only: {
    placeId: string | null
    categoryId: string | null
    /** The measured distance, already null when there is no point. */
    distanceKm: SQL<number> | null
    radius: number | null
    query: string | null
    /** Events that are over instead, for the Past list (task events/37). */
    past?: boolean
  },
  database: CustomShellDb
) {
  return and(
    listedEventsOnSite(siteId),
    only.past ? not(notOverAt(nowDay, nowTime)!) : notOverAt(nowDay, nowTime),
    only.placeId ? eq(siteEvents.listingId, only.placeId) : undefined,
    only.categoryId ? inCategory(siteId, only.categoryId, database) : undefined,
    // No position measures as null, and null is never within the radius.
    only.distanceKm ? sql`${only.distanceKm} <= ${only.radius}` : undefined,
    only.query ? matchesEventText(only.query) : undefined
  )
}

/** A stretch of days a date chip covers, both included. */
export type EventDayWindow = { from?: string; to?: string }

/**
 * How many events each date chip would show, in the chips' own order.
 * `anyTime` is every event that is not over, with the dates left out.
 */
export type EventWindowCounts = {
  anyTime: number
  windows: number[]
  /**
   * Events that are over, with the place, category and typed words, for the
   * Past chip. The distance belongs to the upcoming list, so it is left out.
   */
  past: number
}

/**
 * The number beside each date chip on the Events page: how many events that
 * chip would show if it were pressed, with every other filter left as it is.
 * `windows` comes back in the order the windows were asked for.
 *
 * Counted in one query rather than one query per chip, because four chips over
 * a list of twelve cards is not worth four round trips.
 */
export function readEventDateCounts(
  site: VisitorSite,
  now: string,
  windows: EventDayWindow[],
  database: CustomShellDb = db,
  only: {
    placeId?: string
    categoryId?: string
    near?: DirectoryNearPoint
    radius?: number
    q?: string
    /** Count a festival as its one row, the way `readEventsPageList` lists it. */
    festivals?: boolean
  } = {}
): Promise<EventWindowCounts> {
  const [nowDay = "", nowTime = ""] = now.split("T")
  const placeId = only.placeId ?? null
  const categoryId = only.categoryId ?? null
  const near = only.near && only.radius ? only.near : null
  const radius = near ? only.radius! : null
  const query = only.q?.trim() || null
  const festivals = only.festivals ?? false
  return cachedPublicDirectoryRead(
    site.id,
    "event-date-counts",
    {
      now,
      windows,
      placeId,
      categoryId,
      near: near ? formatDirectoryNearPoint(near) : null,
      radius,
      q: query,
      festivals,
    },
    async () => {
      const distanceKm = near
        ? distanceKmFrom(near, livePlaceLatitude, livePlaceLongitude).mapWith(
            Number
          )
        : null
      const spans = festivals ? festivalSpans(site.id, nowDay, nowTime, database) : null
      const within = (window: EventDayWindow) =>
        and(
          window.to ? lte(siteEvents.startDate, window.to) : undefined,
          window.from ? gte(lastDayOfEvent, window.from) : undefined
        )
      /** The rows the list would show inside these days: one per event, and one per festival. */
      const rowsIn = (window: EventDayWindow, past: boolean) => {
        const days = within(window) ?? sql`true`
        if (!spans) return sql<number>`(count(*) filter (where ${days}))::int`
        const { alone, inFestival } = foldedInto(spans, { query, past, nowDay, nowTime })
        return sql<number>`(
          count(*) filter (where ${and(alone, days)})
          + count(distinct ${spans.id}) filter (where ${and(inFestival, days)})
        )::int`
      }
      const counted = async (columns: Record<string, SQL<number>>, past: boolean) => {
        const rows = database
          .select(columns)
          .from(siteEvents)
          .leftJoin(directoryListings, listingOfEvent)
          .$dynamic()
        const [row] = await (spans
          ? rows.leftJoin(spans, eq(spans.id, siteEvents.festivalId))
          : rows
        ).where(
          eventsNarrowedBy(
            site.id,
            nowDay,
            nowTime,
            {
              placeId,
              categoryId,
              distanceKm: past ? null : distanceKm,
              radius: past ? null : radius,
              // While festivals are one row, the words are asked in `foldedInto`.
              query: spans ? null : query,
              past,
            },
            database
          )
        )
        return (key: string) => Number(row?.[key] ?? 0)
      }
      const [toCome, over] = await Promise.all([
        counted(
          {
            total: rowsIn({}, false),
            ...Object.fromEntries(windows.map((window, index) => [`w${index}`, rowsIn(window, false)])),
          },
          false
        ),
        counted({ total: rowsIn({}, true) }, true),
      ])
      return {
        anyTime: toCome("total"),
        windows: windows.map((_, index) => toCome(`w${index}`)),
        past: over("total"),
      }
    }
  )
}

/**
 * A published listing on this site by its address, for the Events page's
 * `?place=` filter. A draft listing is never named here, so its address
 * cannot be found out through the filter.
 */
export async function findEventPlace(
  siteId: string,
  slug: string,
  database: CustomShellDb = db
): Promise<{ id: string; title: string; slug: string } | null> {
  const [row] = await database
    .select({
      id: directoryListings.id,
      title: directoryListings.title,
      slug: directoryListings.slug,
    })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, siteId),
        eq(directoryListings.slug, slug),
        eq(directoryListings.status, "published")
      )
    )
    .limit(1)
  return row ?? null
}

/**
 * A published event on this site by its id, for the Report a problem form.
 * Private events are found too: anybody with the link can open one, so anybody
 * who opened one can say it is wrong. A draft is not found, so its id cannot
 * be confirmed by reporting it.
 */
export async function findReportableEvent(
  siteId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string; title: string } | null> {
  const [row] = await database
    .select({ id: siteEvents.id, title: siteEvents.title })
    .from(siteEvents)
    .where(and(publishedEventsOnSite(siteId), eq(siteEvents.id, id)))
    .limit(1)
  return row ?? null
}

export type EventCategory = { id: string; name: string; slug: string }

/**
 * The categories the Events page offers as filters: every category on this
 * site with at least one listed event filed under it, over or not, because
 * the month shows past events too. A category holding only drafts or private
 * events is left out, so a filter never gives either away. In the order the
 * admin set for categories.
 */
export function readEventCategories(
  siteId: string,
  database: CustomShellDb = db
): Promise<EventCategory[]> {
  return cachedPublicDirectoryRead(siteId, "event-categories", {}, () =>
    database
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
      })
      .from(categories)
      .where(
        and(
          eq(categories.workspaceId, siteId),
          exists(
            database
              .select({ one: sql`1` })
              .from(siteEvents)
              .where(
                and(
                  listedEventsOnSite(siteId),
                  inCategory(siteId, categories.id, database)
                )
              )
          )
        )
      )
      .orderBy(asc(categories.displayOrder), asc(categories.name))
  )
}

/** More upcoming events than a site plans, in a file a calendar app still reads. */
const CALENDAR_FEED_LIMIT = 500

type CalendarEvent = EventWhen & {
  id: string
  title: string
  slug: string
  summary: string
  placeName: string
  placeAddress: string
  cancelled: boolean
}

type CalendarFeed = { timeZone: string; events: CalendarEvent[] }

/** Events as a calendar file holds them, soonest first. */
async function calendarEvents(
  where: SQL | undefined,
  limit: number,
  database: CustomShellDb
): Promise<CalendarEvent[]> {
  const rows = await database
    .select({
      id: siteEvents.id,
      title: siteEvents.title,
      slug: siteEvents.slug,
      summary: siteEvents.summary,
      placeName: livePlaceName,
      placeAddress: livePlaceAddress,
      startDate: siteEvents.startDate,
      startTime: siteEvents.startTime,
      endDate: siteEvents.endDate,
      endTime: siteEvents.endTime,
      scheduleStatus: siteEvents.scheduleStatus,
    })
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .where(where)
    .orderBy(...soonestFirst)
    .limit(limit)
  return rows.map(({ scheduleStatus, ...row }) => ({
    ...row,
    cancelled: scheduleStatus === "cancelled",
    startTime: toClock(row.startTime),
    endTime: row.endTime ? toClock(row.endTime) : null,
  }))
}

/**
 * Every event a visitor finds in one festival, over or not, for "Add all to
 * calendar". Whether they may open the festival is the caller's to ask.
 */
export function readFestivalCalendarEvents(
  siteId: string,
  festivalId: string,
  database: CustomShellDb = db
): Promise<CalendarEvent[]> {
  return calendarEvents(
    and(listedEventsOnSite(siteId), eq(siteEvents.festivalId, festivalId)),
    MAX_FESTIVAL_EVENTS,
    database
  )
}

/** An event on a festival's schedule. */
export type FestivalScheduleEvent = PublicEventCard & {
  /** Every category it is filed under, for the schedule's category filter. */
  categories: PublicCategoryLink[]
  /** Its place's address part, for the place filter. Empty with no place. */
  placeSlug: string
  /** The listing the place is, for "Places taking part". */
  listingId: string | null
}

/**
 * One festival's events as its schedule lists them, soonest first, past ones
 * and all. Whether the visitor may open the festival is the caller's to ask.
 */
export async function readFestivalEvents(
  siteId: string,
  festivalId: string,
  database: CustomShellDb = db
): Promise<FestivalScheduleEvent[]> {
  const rows = await database
    .select({
      ...eventCardColumns,
      listingId: siteEvents.listingId,
      listingSlug: directoryListings.slug,
      listingStatus: directoryListings.status,
    })
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .where(and(listedEventsOnSite(siteId), eq(siteEvents.festivalId, festivalId)))
    .orderBy(...soonestFirst)
    .limit(MAX_FESTIVAL_EVENTS)
  if (rows.length === 0) return []
  const [cards, filedUnder] = await Promise.all([
    withCategoriesAndGoing(
      siteId,
      rows.map(({ listingId: _id, listingSlug: _slug, listingStatus: _status, ...row }) => toEventCard(row)),
      database
    ),
    categoriesOfEvents(siteId, rows.map((row) => row.id), database),
  ])
  return cards.map((card, index) => {
    const row = rows[index]!
    return {
      ...card,
      categories: filedUnder.get(card.id) ?? [],
      // A listing nobody can open keeps its address to itself, so its events
      // are told apart by its name, as a typed place's are.
      placeSlug:
        row.listingSlug && row.listingStatus === "published"
          ? row.listingSlug
          : slugFromTitle(card.placeName),
      listingId: row.listingId,
    }
  })
}

/**
 * The events for the site's calendar subscription: published and not over
 * yet by the site's clock, soonest first. Null unless the Events page is open
 * to everyone, because a calendar app asking for the feed is never signed in.
 */
export async function readCalendarFeed(
  siteId: string,
  at: Date,
  database: CustomShellDb = db
): Promise<CalendarFeed | null> {
  if (!(await eventsArePublic(siteId, database))) return null
  const timeZone = await siteTimeZone(siteId, database)
  const [nowDay = "", nowTime = ""] = wallClockAt(timeZone, at).split("T")
  return {
    timeZone,
    events: await calendarEvents(
      and(listedEventsOnSite(siteId), notOverAt(nowDay, nowTime)),
      CALENDAR_FEED_LIMIT,
      database
    ),
  }
}

/** Listed, and on any of these days: what the month and one day's list are made of. */
function onDaysBetween(
  siteId: string,
  from: string,
  to: string,
  categoryId: string | null,
  database: CustomShellDb
) {
  return and(
    listedEventsOnSite(siteId),
    lte(siteEvents.startDate, to),
    gte(lastDayOfEvent, from),
    categoryId ? inCategory(siteId, categoryId, database) : undefined
  )
}

/** A festival in the Events page's month, with how many of its events are on each day. */
export type FestivalDays = {
  festival: PublicFestivalLine
  days: { date: string; events: number }[]
}

/**
 * The festivals with an event on any day between two days, soonest first, for
 * the month and one day's list. Unlike the list, an event that is over still
 * counts, because these views show past days.
 *
 * Added up here rather than in the database: neither view is paged, and an
 * event over several days counts on each of them.
 */
export function readFestivalDays(
  site: VisitorSite,
  from: string,
  to: string,
  now: string,
  database: CustomShellDb = db,
  only: { categoryId?: string } = {}
): Promise<FestivalDays[]> {
  const [nowDay = "", nowTime = ""] = now.split("T")
  const categoryId = only.categoryId ?? null
  return cachedPublicDirectoryRead(
    site.id,
    "festival-days",
    { from, to, now, categoryId },
    async () => {
      const spans = festivalSpans(site.id, nowDay, nowTime, database)
      const rows = await database
        .select({
          festivalId: spans.id,
          startDate: siteEvents.startDate,
          endDate: siteEvents.endDate,
        })
        .from(siteEvents)
        .innerJoin(spans, eq(spans.id, siteEvents.festivalId))
        .where(onDaysBetween(site.id, from, to, categoryId, database))
      if (rows.length === 0) return []
      const counts = new Map<string, Map<string, number>>()
      for (const row of rows) {
        const days = counts.get(row.festivalId) ?? new Map<string, number>()
        for (const day of daysCovered(row.startDate, row.endDate, from, to)) {
          days.set(day, (days.get(day) ?? 0) + 1)
        }
        counts.set(row.festivalId, days)
      }
      const festivals = await database
        .select()
        .from(spans)
        .where(inArray(spans.id, [...counts.keys()]))
        .orderBy(asc(spans.firstDay), asc(spans.firstTime), asc(spans.id))
      return festivals.map((festival) => ({
        // One day's list says that day's own number; the month's chips say none.
        festival: festivalLine(
          festival,
          nowDay,
          festivalEventsText(counts.get(festival.id)?.get(from) ?? 0)
        ),
        days: [...(counts.get(festival.id) ?? [])]
          .map(([date, events]) => ({ date, events }))
          .sort((a, b) => a.date.localeCompare(b.date)),
      }))
    }
  )
}

/**
 * Every published event on any day between two days, both included, soonest
 * first: one day's list when the two are the same, or a month grid's weeks.
 * An event over several days is in the answer when any one of its days falls
 * in the window, so a festival that started last month still shows this
 * month. Events that are over are included; the page marks them. `only`
 * narrows it to one category's own events, for the Events page's filter.
 * Only the Events page reads this, so each card says whether it is featured.
 */
export function readEventsBetween(
  site: VisitorSite,
  from: string,
  to: string,
  database: CustomShellDb = db,
  only: {
    categoryId?: string
    /**
     * The site's wall clock while a festival is one line in the month, which
     * leaves its events out of this answer. `readFestivalDays` has the lines.
     * One holding a featured spot now stays, as it does in the list.
     */
    foldFestivalsAt?: string
  } = {}
): Promise<PublicEventCard[]> {
  const categoryId = only.categoryId ?? null
  const foldAt = only.foldFestivalsAt ?? null
  return cachedPublicDirectoryRead(
    site.id,
    "events-between",
    { from, to, categoryId, foldAt },
    async () => {
      const [nowDay = "", nowTime = ""] = foldAt?.split("T") ?? []
      const spans = foldAt ? festivalSpans(site.id, nowDay, nowTime, database) : null
      const read = database
        .select({ ...eventCardColumns, featured: eventIsFeatured })
        .from(siteEvents)
        .leftJoin(directoryListings, listingOfEvent)
        .$dynamic()
      const rows = await (spans
        ? read.leftJoin(spans, eq(spans.id, siteEvents.festivalId))
        : read
      )
        .where(
          and(
            onDaysBetween(site.id, from, to, categoryId, database),
            spans
              ? or(
                  sql`${spans.id} is null`,
                  and(notOverAt(nowDay, nowTime), pinnedToTop(nowDay, nowTime))
                )
              : undefined
          )
        )
        .orderBy(...soonestFirst)
        // A month is six weeks at most; a day's list is never paged.
        .limit(from === to ? MAX_EVENTS_ON_A_DAY : 42 * MAX_EVENTS_ON_A_DAY)
      const cards = rows.map(toEventCard)
      // One day is drawn as cards and needs both; a month is drawn as chips in
      // day cells, which show a title and nothing else. A month can hold 4,200
      // events, so looking up a category and a head count for every one of them
      // would be two large queries for two fields nothing draws.
      return from === to
        ? withCategoriesAndGoing(site.id, cards, database)
        : cards.map(withoutSeats)
    }
  )
}

/** Whether the site's Events page is on and has an event still to come that takes sign-ups. */
export async function siteTakesSignUps(siteId: string, now: string, database: CustomShellDb = db): Promise<boolean> {
  if ((await readPageVisibility(siteId, "/events", database)) === "off") return false
  const [nowDay = "", nowTime = ""] = now.split("T")
  const [one] = await database
    .select({ id: siteEvents.id })
    .from(siteEvents)
    .where(and(listedEventsOnSite(siteId), notOverAt(nowDay, nowTime), eq(siteEvents.takesSignUps, true)))
    .limit(1)
  return one !== undefined
}

/**
 * The events on at any of these listings from now to the end of `to`, soonest
 * first, for a member's saved places (task directory/52, Part 13). One called
 * off is left out. Not cached: the listings are one member's own.
 */
export async function eventsAtListings(
  siteId: string,
  listingIds: string[],
  now: string,
  to: string,
  limit: number,
  database: CustomShellDb = db
): Promise<PublicEventCard[]> {
  if (listingIds.length === 0) return []
  const [nowDay = "", nowTime = ""] = now.split("T")
  const rows = await database
    .select(eventCardColumns)
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .where(
      and(
        listedEventsOnSite(siteId),
        notOverAt(nowDay, nowTime),
        lte(siteEvents.startDate, to),
        eq(siteEvents.scheduleStatus, "scheduled"),
        inArray(siteEvents.listingId, listingIds)
      )
    )
    .orderBy(...soonestFirst)
    .limit(limit)
  return rows.map(toEventCard).map(withoutSeats)
}

/**
 * Published events for the shell's whole-site search. Past events are found
 * too, because their pages still open.
 */
export async function eventSearchResults(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db
): Promise<SiteSearchResult[]> {
  const query = rawQuery.trim()
  if (!query || limit < 1) return []
  if (!(await eventsArePublic(siteId, database))) return []

  const pattern = siteSearchPattern(query)
  // Only the text of written blocks: a listing card holds nothing but an id.
  const bodyText = sql<string>`jsonb_path_query_array(${siteEvents.body}, '$.**.text')::text`
  const rows = await database
    .select({
      id: siteEvents.id,
      title: siteEvents.title,
      slug: siteEvents.slug,
      summary: siteEvents.summary,
      body: siteEvents.body,
    })
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .where(
      and(
        listedEventsOnSite(siteId),
        or(
          ilike(siteEvents.title, pattern),
          ilike(siteEvents.summary, pattern),
          ilike(livePlaceName, pattern),
          ilike(bodyText, pattern)
        )
      )
    )
    .orderBy(
      desc(ilike(siteEvents.title, pattern)),
      asc(siteEvents.title),
      asc(siteEvents.id)
    )
    .limit(limit)

  // The whole-site search is read by nobody signed in, so a festival is named
  // only while its page is open to everyone.
  const festivals = (await festivalsArePublic(siteId, database))
    ? await festivalNamesFor(siteId, rows.map((row) => row.id), database)
    : new Map<string, PartOfFestival>()
  return rows.map((row) => {
    const festival = festivals.get(row.id)
    const snippet = searchSnippet(
      row.summary.trim() || postBodyText(cleanPostBody(row.body)),
      query
    )
    return {
      type: "Event",
      title: row.title,
      snippet: festival
        ? [`Part of ${festival.title}`, snippet].filter(Boolean).join(" · ")
        : snippet,
      path: `/events/${row.slug}`,
    }
  })
}

type EventSuggestion = { title: string; slug: string; startDate: string }

/**
 * The events the directory's search box offers as somebody types: ones not
 * over yet by the site's clock, soonest first, matched on title and summary.
 * A past event is left out, because somebody typing is after what is on.
 */
export async function readEventSuggestions(
  siteId: string,
  rawQuery: string,
  at: Date,
  database: CustomShellDb = db
): Promise<EventSuggestion[]> {
  const query = rawQuery.trim()
  if (query.length < DIRECTORY_SUGGESTION_MIN_LENGTH) return []
  if (!(await eventsArePublic(siteId, database))) return []

  const [nowDay = "", nowTime = ""] = (
    await siteNow(siteId, database, at)
  ).split("T")
  const pattern = siteSearchPattern(query)
  return database
    .select({
      title: siteEvents.title,
      slug: siteEvents.slug,
      startDate: siteEvents.startDate,
    })
    .from(siteEvents)
    .where(
      and(
        listedEventsOnSite(siteId),
        notOverAt(nowDay, nowTime),
        or(ilike(siteEvents.title, pattern), ilike(siteEvents.summary, pattern))
      )
    )
    .orderBy(...soonestFirst)
    .limit(DIRECTORY_SUGGESTION_EVENT_LIMIT)
}

/** How long a past event stays in the sitemap after its last day. */
const PAST_EVENT_SITEMAP_DAYS = 30

/**
 * The events in the sitemap: every published public event until 30 days after
 * its last day by the site's calendar, and none at all while the Events page
 * is not open to everyone. The page still opens after the 30 days; it is only
 * no longer offered to search engines.
 *
 * Each date of a repeating event is its own event with its own page, so each
 * is its own address here. A weekly event is about twelve addresses at a time:
 * the eight dates made ahead and the last month's.
 *
 * Numbered oldest first, so a new event lands in the last file and moves
 * nothing. An event passing its 30 days moves every later one down a place,
 * which is harmless: each address is in exactly one file at a time, and a
 * file's date is the newest change among the events in it, so a moved address
 * is one the search engine has already read.
 */
async function eventSitemapSource(
  siteId: string,
  database: CustomShellDb,
  at: Date
): Promise<{ source: NumberedSitemapSource; today: string; open: boolean }> {
  const open = await eventsArePublic(siteId, database)
  const today = (await siteNow(siteId, database, at)).slice(0, 10)
  const source: NumberedSitemapSource = {
    table: siteEvents,
    where: open
      ? and(
          listedEventsOnSite(siteId),
          gte(
            lastDayOfEvent,
            sql`${today}::date - ${PAST_EVENT_SITEMAP_DAYS}::int`
          )
        )
      : sql`false`,
    order: [siteEvents.createdAt, siteEvents.id],
    slug: siteEvents.slug,
    updatedAt: siteEvents.updatedAt,
    folder: "/event-sitemaps",
    pagePath: (slug) => `/events/${slug}`,
  }
  return { source, today, open }
}

/**
 * The numbered files this site's events come in, for the sitemap index. None
 * when there are no events to list. Held by the public-page cache, which
 * saving an event clears; the day is part of the key, so an event passing its
 * 30 days leaves at midnight rather than up to two minutes after.
 */
export async function eventSitemapFiles(
  siteId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<readonly SitemapChunkFile[]> {
  const { source, today, open } = await eventSitemapSource(siteId, database, at)
  return cachedPublicDirectoryRead(
    siteId,
    "event-sitemap-files",
    { today, open },
    () => numberedSitemapFiles(source, database)
  )
}

/**
 * One numbered file's event addresses, or `null` when that file does not
 * exist. File zero always exists, and is empty on a site with none to list.
 */
export async function eventSitemapFile(
  siteId: string,
  chunk: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<readonly SitemapEntry[] | null> {
  const { source, today, open } = await eventSitemapSource(siteId, database, at)
  return cachedPublicDirectoryRead(
    siteId,
    "event-sitemap-file",
    { chunk, today, open },
    () => numberedSitemapChunk(source, chunk, database)
  )
}

type EventFeedRow = {
  id: string
  title: string
  slug: string
  summary: string
  body: PostBody
  publishedAt: Date
  category: string | null
}

/**
 * The most recently published events with their first category, for the
 * feed. Ordered by the day each was published, not the day it happens.
 */
export async function newestEventsForFeed(
  siteId: string,
  limit: number,
  database: CustomShellDb = db
): Promise<EventFeedRow[]> {
  if (!(await eventsArePublic(siteId, database))) return []
  const rows = await database
    .select({
      id: siteEvents.id,
      title: siteEvents.title,
      slug: siteEvents.slug,
      summary: siteEvents.summary,
      body: siteEvents.body,
      publishedAt: siteEvents.publishedAt,
    })
    .from(siteEvents)
    .where(listedEventsOnSite(siteId))
    .orderBy(desc(siteEvents.publishedAt), asc(siteEvents.id))
    .limit(limit)
  if (rows.length === 0) return []

  const categoryRows = await database
    .select({ eventId: categoryRelationships.contentId, name: categories.name })
    .from(categoryRelationships)
    .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
    .where(
      and(
        eq(categoryRelationships.workspaceId, siteId),
        eq(categoryRelationships.contentType, EVENT_CONTENT_TYPE),
        inArray(
          categoryRelationships.contentId,
          rows.map((row) => row.id)
        )
      )
    )
    .orderBy(asc(categories.name))
  const categoryFor = new Map<string, string>()
  for (const row of categoryRows) {
    if (!categoryFor.has(row.eventId)) categoryFor.set(row.eventId, row.name)
  }

  return rows.map((row) => ({
    ...row,
    body: cleanPostBody(row.body),
    // The database refuses a published event with no date, so the fallback
    // is never reached; it only satisfies the column's nullable type.
    publishedAt: row.publishedAt ?? new Date(0),
    category: categoryFor.get(row.id) ?? null,
  }))
}
