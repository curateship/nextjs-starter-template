import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  not,
  or,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm"
import { alias, type PgUpdateSetSource } from "drizzle-orm/pg-core"

import { copyName } from "@/lib/directory/copy-name"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import { slugFromTitle, slugProblem } from "@/lib/directory/slugs"
import { isValidDateString } from "@/lib/events/calendar-grid"
import {
  DEFAULT_EVENT_SORT,
  eventSortDirection,
  type EventSortColumn,
} from "@/lib/events/event-sort"
import { parseRepeatRule, type RepeatRule } from "@/lib/events/event-repeat"
import { toClock, wallClockAt, type EventWhen } from "@/lib/events/event-time"
import type { EventVisibility } from "@/lib/events/visibility"
import {
  cleanCloseHours,
  cleanSignUpQuestion,
} from "@/lib/events/sign-up-fields"
import { cleanTicketsUrl } from "@/lib/events/tickets-url"
import {
  readScheduleStatus,
  type RescheduledFrom,
  type ScheduleStatus,
} from "@/lib/events/schedule-status"
import { cleanCustomValues } from "@/lib/directory/custom-fields"
import {
  cleanPostBody,
  emptyPostBody,
  type PostBody,
} from "@/lib/posts/post-body"
import {
  countBulkChange,
  noBulkChange,
  type BulkChange,
} from "@/lib/bulk-change"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { copyEventPeople } from "@/server/directory-people/event-people"
import {
  categoriesFor,
  categoryIdsFor,
  deleteCategoryRowsFor,
  fileContentUnderCategory,
} from "@/server/directory/content-categories"
import { filledIn } from "@/server/directory/custom-sections"
import { locateAddress } from "@/server/directory/geocode"
import { eventIsFeatured, moveEventSpotEnd } from "@/server/directory/featured"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { listCustomSections } from "@/server/directory/custom-sections"
import {
  categoryRelationships,
  directoryListings,
} from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import {
  firstFreeSlug as firstFreeSlugRule,
  requireFreeSlug as requireFreeSlugRule,
} from "@/server/directory/slug-rules"
import {
  forgetAddressesOf,
  releaseAddress,
  saveKeepingOldAddress,
} from "@/server/directory/old-addresses"
import {
  eventFestivals,
  siteEvents,
  EVENT_CONTENT_TYPE,
  type EventRow,
} from "@/server/events/schema"
import {
  listingOfEvent,
  livePlaceName,
} from "@/server/events/place"
import { EVENT_PATH_PREFIX, eventViewTotals } from "@/server/events/views"
import { listingChoice } from "@/server/posts/posts"
import { EVENT_TITLE_MAX, PLACE_ADDRESS_MAX, PLACE_NAME_MAX } from "@/lib/events/field-lengths"

/**
 * The admin's side of events. Every read and write takes the site first and
 * filters on it, so one site's events never reach another site's screen.
 *
 * Saving or deleting an event clears the public page cache, because the event
 * page is cached.
 *
 * A repeating event's later dates are rows here too, made by
 * `server/events/repeats.ts`. The list shows only the main event, and
 * deleting the main event deletes every date.
 */

export const MAX_EVENT_SUMMARY = 300

export type EventStatus = "draft" | "published"

/** A private event's page opens from its link, but no public list shows it. */
export type { EventVisibility }

export type SiteEvent = EventWhen & {
  id: string
  title: string
  slug: string
  coverImage: string
  summary: string
  body: PostBody
  status: EventStatus
  visibility: EventVisibility
  /**
   * Switched on by an admin. Only a main event's counts; its dates follow it.
   * A paid spot from the listing's owner is not this, see `eventIsFeatured`.
   */
  featured: boolean
  publishedAt: Date | null
  /** The place, when it is one of the site's listings. */
  listingId: string | null
  placeName: string
  placeAddress: string
  /** Where a typed address is on a map, or null when it is not known. */
  position: { latitude: number; longitude: number } | null
  /** The typed address last looked up, found or not. */
  locatedFor: string | null
  /** The repeat, on a main event only. */
  repeat: RepeatRule | null
  /** On a date a repeat made: its main event's id. */
  seriesId: string | null
  /** A date saved by itself, which changes to the main event skip. */
  editedAlone: boolean
  /** The page an automation drafted this from, or empty. */
  sourceUrl: string
  /** Whether the event page has a sign-up box. */
  takesSignUps: boolean
  /** How many can sign up, or null for no limit. */
  seats: number | null
  /** Hours before the start that sign-ups close, or null for at the start. */
  signUpsCloseHours: number | null
  /** The event's own question on the sign-up box. Empty asks none. */
  signUpQuestion: string
  /** Whether the question must be answered. */
  signUpQuestionRequired: boolean
  /** Where tickets are sold, an https address, or empty. */
  ticketsUrl: string
  /** Whether it is going ahead. See `server/events/schedule.ts`. */
  scheduleStatus: ScheduleStatus
  /** Where it was before a new date was set, for the "Rescheduled from" note. */
  rescheduledFrom: RescheduledFrom | null
  createdAt: Date
  updatedAt: Date
}

/**
 * An Events screen row: the event without its body, plus its category names
 * and, on a main event, how many dates it has made and how many are to come.
 */
export type EventSummary = Omit<SiteEvent, "body"> & {
  categories: string[]
  categoryIds: string[]
  seriesDates: { total: number; upcoming: number }
  /**
   * When it next happens, as "2026-12-08T19:00": its own start while it is
   * not over, else a repeat's next date that is not over, else its own start.
   * The Date column shows it and sorts by it.
   */
  nextStart: string
  /** Which of the Events row's tabs lists it, so a link elsewhere opens it there. */
  tab: EventListTab
  /** Featured now, by the admin's switch or by an owner's paid spot. */
  featuredNow: boolean
  /** The festival it is part of, or null. A repeating event's is its first date's. */
  festival: string | null
  festivalId: string | null
  /** Views of this event's page over the range the screen asked for. */
  views: number
}

/** When an event happens, as a form sends it. Empty ends mean "no end". */
export type EventWhenInput = {
  startDate: string
  startTime: string
  endDate?: string | null
  endTime?: string | null
}

export function toEvent(row: EventRow): SiteEvent {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    coverImage: row.coverImage,
    summary: row.summary,
    body: cleanPostBody(row.body),
    status: row.status === "published" ? "published" : "draft",
    visibility: row.visibility === "private" ? "private" : "public",
    featured: row.featured,
    publishedAt: row.publishedAt,
    startDate: row.startDate,
    startTime: toClock(row.startTime),
    endDate: row.endDate,
    endTime: row.endTime ? toClock(row.endTime) : null,
    listingId: row.listingId,
    placeName: row.placeName,
    placeAddress: row.placeAddress,
    position:
      row.latitude !== null && row.longitude !== null
        ? { latitude: row.latitude, longitude: row.longitude }
        : null,
    locatedFor: row.locatedFor,
    repeat: parseRepeatRule(row.repeatRule),
    seriesId: row.seriesId,
    editedAlone: row.editedAlone,
    sourceUrl: row.sourceUrl,
    takesSignUps: row.takesSignUps,
    seats: row.seats,
    signUpsCloseHours: row.signUpsCloseHours,
    signUpQuestion: row.signUpQuestion,
    signUpQuestionRequired: row.signUpQuestionRequired,
    ticketsUrl: row.ticketsUrl,
    scheduleStatus: readScheduleStatus(row.scheduleStatus),
    rescheduledFrom:
      row.rescheduledFromDate && row.rescheduledFromTime
        ? { date: row.rescheduledFromDate, time: toClock(row.rescheduledFromTime) }
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

const EVENT_NOUN = { one: "event", many: "events" }

/**
 * Before listings are deleted, their current name and address are written
 * onto the events that use them, so each event still says where it is after
 * the database drops the link.
 */
export async function keepListingPlaceOnEvents(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb
): Promise<void> {
  if (listingIds.length === 0) return
  await database
    .update(siteEvents)
    .set({
      placeName: sql`${directoryListings.title}`,
      placeAddress: sql`coalesce(${directoryListings.contactLinks}->>'address', '')`,
      // The listing's pin too, marked as the answer for that address so the
      // next save does not look it up again. A listing with no pin leaves the
      // address to be looked up on the event's next save.
      latitude: sql`${directoryListings.latitude}`,
      longitude: sql`${directoryListings.longitude}`,
      locatedFor: sql`case when ${directoryListings.latitude} is null then null else coalesce(${directoryListings.contactLinks}->>'address', '') end`,
    })
    .from(directoryListings)
    .where(
      and(
        eq(siteEvents.workspaceId, workspaceId),
        eq(directoryListings.workspaceId, workspaceId),
        eq(siteEvents.listingId, directoryListings.id),
        inArray(directoryListings.id, listingIds)
      )
    )
}

/** The columns that say where an event is on a map. */
export type EventPositionColumns = {
  latitude: number | null
  longitude: number | null
  locatedFor: string | null
}

/**
 * What a save does to the event's map position, or null for "leave it".
 *
 * Only a typed street address is looked up, and only when it differs from the
 * one last looked up, so a save that does not change the address costs no
 * lookup. A listing as the place brings its own position. An address Google
 * could not find is remembered as looked up with no position, and a lookup
 * that could not be made clears the old position and tries again next save.
 *
 * Run before the save's transaction, so a slow answer from Google never holds
 * the database.
 */
export async function positionForSave(
  workspaceId: string,
  id: string,
  change: { placeAddress?: string; listingId?: string | null },
  database: CustomShellDb = db
): Promise<EventPositionColumns | null> {
  const [before] = await database
    .select({
      listingId: siteEvents.listingId,
      placeAddress: siteEvents.placeAddress,
      latitude: siteEvents.latitude,
      locatedFor: siteEvents.locatedFor,
    })
    .from(siteEvents)
    .where(and(eq(siteEvents.id, id), eq(siteEvents.workspaceId, workspaceId)))
    .limit(1)
  if (!before) return null
  const listingId =
    change.listingId === undefined ? before.listingId : change.listingId
  if (listingId) return null

  const address = (change.placeAddress ?? before.placeAddress)
    .trim()
    .slice(0, PLACE_ADDRESS_MAX)
  if (!address) {
    return before.latitude === null && before.locatedFor === null
      ? null
      : { latitude: null, longitude: null, locatedFor: null }
  }
  if (address === before.locatedFor) return null

  const found = await locateAddress(workspaceId, address, database)
  if (found.found) {
    return {
      latitude: found.latitude,
      longitude: found.longitude,
      locatedFor: address,
    }
  }
  return {
    latitude: null,
    longitude: null,
    locatedFor: found.reason === "not-found" ? address : null,
  }
}

const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * The start and end as they are stored, or a refusal the admin can act on.
 *
 * An end time with no end day ends on the start day. An end day equal to the
 * start day with no end time says nothing the start does not, so it is stored
 * as no end at all.
 */
export function cleanEventWhen(input: EventWhenInput): EventWhen {
  const startDate = input.startDate.trim()
  const startTime = input.startTime.trim()
  if (!isValidDateString(startDate)) {
    throw new Error("Pick the day the event starts.")
  }
  if (!CLOCK_PATTERN.test(startTime)) {
    throw new Error("Give the time the event starts.")
  }

  const endTime = input.endTime?.trim() || null
  if (endTime && !CLOCK_PATTERN.test(endTime)) {
    throw new Error("The end time is not a time of day.")
  }
  let endDate = input.endDate?.trim() || null
  if (endDate && !isValidDateString(endDate)) {
    throw new Error("The end day is not a real day.")
  }
  if (endTime && !endDate) endDate = startDate
  if (endDate === startDate && !endTime) endDate = null

  if (endDate) {
    const ends = `${endDate}T${endTime ?? "24:00"}`
    if (ends <= `${startDate}T${startTime}`) {
      throw new Error(
        "The event ends before it starts. An event past midnight needs the next day as its end day."
      )
    }
  }
  return { startDate, startTime, endDate, endTime }
}

/**
 * The title and start day of every event on this site that starts on one of
 * `days`, in any state, for the Draft events step's duplicate check.
 */
export async function eventTitlesOnDays(
  workspaceId: string,
  days: string[],
  database: CustomShellDb = db
): Promise<
  { id: string; title: string; slug: string; startDate: string }[]
> {
  if (!days.length) return []
  return database
    .select({
      id: siteEvents.id,
      title: siteEvents.title,
      slug: siteEvents.slug,
      startDate: siteEvents.startDate,
    })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.workspaceId, workspaceId),
        inArray(siteEvents.startDate, days)
      )
    )
}

/**
 * The dates each of these main events has made, as date id to main id, so a
 * read about a main event can take in its later dates. Only the ids asked
 * for, which come from the caller's own records.
 */
export async function seriesDatesOf(
  mainIds: string[],
  database: CustomShellDb = db
): Promise<Map<string, string>> {
  const unique = [...new Set(mainIds)].filter(Boolean)
  if (!unique.length) return new Map()
  const rows = await database
    .select({ id: siteEvents.id, mainId: siteEvents.seriesId })
    .from(siteEvents)
    .where(inArray(siteEvents.seriesId, unique))
  return new Map(rows.flatMap((row) => (row.mainId ? [[row.id, row.mainId] as const] : [])))
}

/**
 * When each of these main events is on: its own day and every date it has
 * made, by the main event's id, so a caller can tell whether the last of them
 * is over. Published ones only, because a draft date is not coming up.
 */
export async function publishedDatesOf(
  mainIds: string[],
  database: CustomShellDb = db
): Promise<Map<string, EventWhen[]>> {
  const unique = [...new Set(mainIds)].filter(Boolean)
  const dates = new Map<string, EventWhen[]>()
  if (!unique.length) return dates
  const rows = await database
    .select({
      id: siteEvents.id,
      seriesId: siteEvents.seriesId,
      startDate: siteEvents.startDate,
      startTime: siteEvents.startTime,
      endDate: siteEvents.endDate,
      endTime: siteEvents.endTime,
    })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.status, "published"),
        or(inArray(siteEvents.id, unique), inArray(siteEvents.seriesId, unique))
      )
    )
  for (const { id, seriesId, startTime, endTime, ...days } of rows) {
    const when = { ...days, startTime: toClock(startTime), endTime: endTime ? toClock(endTime) : null }
    for (const mainId of [id, seriesId]) {
      if (mainId && unique.includes(mainId)) dates.set(mainId, [...(dates.get(mainId) ?? []), when])
    }
  }
  return dates
}

/**
 * What an owner's change would replace, for the review window's before and
 * after (task events/37, Part 3): each event's title, day, times, summary
 * and cover, by id, on this site only. With them, whether it is going ahead
 * and whether it is a repeat's main event, which decide if anybody is told
 * when it moves.
 */
export async function eventsBeforeChange(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<
  Map<
    string,
    {
      title: string
      slug: string
      startDate: string
      startTime: string
      endTime: string | null
      summary: string
      coverImage: string
      goingAhead: boolean
      repeats: boolean
    }
  >
> {
  const unique = [...new Set(ids)].filter(Boolean)
  if (!unique.length) return new Map()
  const rows = await database
    .select({
      id: siteEvents.id,
      title: siteEvents.title,
      slug: siteEvents.slug,
      startDate: siteEvents.startDate,
      startTime: siteEvents.startTime,
      endTime: siteEvents.endTime,
      summary: siteEvents.summary,
      coverImage: siteEvents.coverImage,
      scheduleStatus: siteEvents.scheduleStatus,
      repeatRule: siteEvents.repeatRule,
    })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.workspaceId, workspaceId),
        inArray(siteEvents.id, unique)
      )
    )
  return new Map(
    rows.map(({ id, scheduleStatus, repeatRule, ...row }) => [
      id,
      {
        ...row,
        goingAhead: readScheduleStatus(scheduleStatus) === "scheduled",
        repeats: repeatRule !== null,
        startTime: toClock(row.startTime),
        endTime: row.endTime ? toClock(row.endTime) : null,
      },
    ])
  )
}

/** A free address on this site, numbered when the one wanted is taken. */
export function firstFreeEventSlug(
  workspaceId: string,
  wanted: string,
  database: CustomShellDb = db
): Promise<string> {
  return firstFreeSlugRule(
    wanted,
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    EVENT_NOUN
  )
}

async function slugIsTaken(
  workspaceId: string,
  slug: string,
  exceptId: string | null,
  database: CustomShellDb
): Promise<boolean> {
  const [row] = await database
    .select({ id: siteEvents.id })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.workspaceId, workspaceId),
        eq(siteEvents.slug, slug),
        exceptId ? ne(siteEvents.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

function cleanTitle(raw: string): string {
  const title = raw.trim().slice(0, EVENT_TITLE_MAX)
  if (!title) throw new Error("An event needs a title.")
  return title
}

/** What narrows the Events row, beside its tab. */
type EventNarrowing = {
  search?: string
  /** Only the events filed under this category. */
  categoryId?: string
  /** Only this festival's events. A repeat counts by its first date. */
  festivalId?: string
  visibility?: EventVisibility
  /** Only the ones with something under this section of custom fields. */
  filled?: string
}

/** Which events the list shows on every tab. A repeating event is one row: its dates open from the main event's window. */
function eventListWhere(workspaceId: string, options: EventNarrowing, database: CustomShellDb): SQL | undefined {
  const filters = [eq(siteEvents.workspaceId, workspaceId), isNull(siteEvents.seriesId)]
  const search = options.search?.trim()
  if (search) {
    const pattern = `%${search}%`
    const match = or(ilike(siteEvents.title, pattern), ilike(siteEvents.slug, pattern), ilike(siteEvents.placeName, pattern))
    if (match) filters.push(match)
  }
  if (options.categoryId) {
    filters.push(
      exists(
        database
          .select({ one: sql`1` })
          .from(categoryRelationships)
          .where(
            and(
              eq(categoryRelationships.workspaceId, workspaceId),
              eq(categoryRelationships.contentType, EVENT_CONTENT_TYPE),
              eq(categoryRelationships.categoryId, options.categoryId),
              eq(categoryRelationships.contentId, siteEvents.id)
            )
          )
      )
    )
  }
  if (options.festivalId) filters.push(eq(siteEvents.festivalId, options.festivalId))
  if (options.visibility) filters.push(eq(siteEvents.visibility, options.visibility))
  if (options.filled) filters.push(filledIn(siteEvents.customValues, options.filled))
  return and(...filters)
}

/** Every event the tab, the search and the filters find, over all the pages, for Select. */
export async function matchingEventIds(
  workspaceId: string,
  query: EventNarrowing & { tab?: EventListTab },
  database: CustomShellDb = db
): Promise<string[]> {
  const siteClock = wallClockAt(await siteTimeZone(workspaceId, database), new Date())
  const rows = await database
    .select({ id: siteEvents.id })
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .where(and(eventListWhere(workspaceId, query, database), query.tab && eventTabFilters(siteClock, database)[query.tab]))
  return rows.map((row) => row.id)
}

/** How many events on this tab each of Filter's choices would leave, with the other filters kept on. */
export async function eventFilterCounts(
  workspaceId: string,
  query: EventNarrowing & { tab?: EventListTab },
  database: CustomShellDb = db
): Promise<Record<"category" | "festival" | "visibility", Record<string, number>>> {
  const siteClock = wallClockAt(await siteTimeZone(workspaceId, database), new Date())
  const onTab = query.tab && eventTabFilters(siteClock, database)[query.tab]
  const but = (off: EventNarrowing) => and(eventListWhere(workspaceId, { ...query, ...off }, database), onTab)
  const named = (rows: { id: string | null; total: number }[]) => Object.fromEntries(rows.map((row) => [row.id ?? "", row.total]))
  // The listing is joined in each, so Drizzle names the table on every column, as the list does.
  const [filed, festivals, visibilities] = await Promise.all([
    database
      .select({ id: categoryRelationships.categoryId, total: count() })
      .from(categoryRelationships)
      .innerJoin(siteEvents, eq(siteEvents.id, categoryRelationships.contentId))
      .leftJoin(directoryListings, listingOfEvent)
      .where(
        and(
          but({ categoryId: undefined }),
          eq(categoryRelationships.workspaceId, workspaceId),
          eq(categoryRelationships.contentType, EVENT_CONTENT_TYPE)
        )
      )
      .groupBy(categoryRelationships.categoryId),
    database
      .select({ id: siteEvents.festivalId, total: count() })
      .from(siteEvents)
      .leftJoin(directoryListings, listingOfEvent)
      .where(but({ festivalId: undefined }))
      .groupBy(siteEvents.festivalId),
    database
      .select({ id: siteEvents.visibility, total: count() })
      .from(siteEvents)
      .leftJoin(directoryListings, listingOfEvent)
      .where(but({ visibility: undefined }))
      .groupBy(siteEvents.visibility),
  ])
  return { category: named(filed), festival: named(festivals), visibility: named(visibilities) }
}

export async function listEvents(
  workspaceId: string,
  options: EventNarrowing & {
    sort?: EventSortColumn
    direction?: "asc" | "desc"
    /** Which window the Views column counts. All time when left out. */
    viewDays?: ListingViewRange
    /**
     * The Events dashboard's tabs (task events/37, Part 1): published and not
     * over, published and over, or drafts. Left out, every event.
     */
    tab?: EventListTab
    limit?: number
    offset?: number
  } = {},
  database: CustomShellDb = db
): Promise<{
  events: EventSummary[]
  total: number
  /** How many each tab holds, with the search and category applied. */
  tabCounts: Record<EventListTab, number>
  /** The site's day, "2026-12-29". */
  today: string
  timeZone: string
}> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const timeZone = await siteTimeZone(workspaceId, database)
  const siteClock = wallClockAt(timeZone, new Date())
  const tabs = eventTabFilters(siteClock, database)
  const counted = eventListWhere(workspaceId, options, database)
  const where = and(counted, options.tab ? tabs[options.tab] : undefined)

  const sort = options.sort ?? DEFAULT_EVENT_SORT
  // Counted here rather than in the browser, because the page holds one page
  // of events: sorting what already arrived would shuffle those rows and
  // leave the rest of the list where it was.
  const viewTotals = eventViewTotals(
    workspaceId,
    options.viewDays ?? "all",
    database
  )
  const views = sql<number>`coalesce(${viewTotals.views}, 0)::int`.mapWith(
    Number
  )
  // With no direction given, each column runs the way the screen's arrow says.
  const order =
    (options.direction ?? eventSortDirection(sort, options.tab)) === "asc" ? asc : desc
  const nextStart = nextStartOn(siteClock, database)
  const ordering =
    sort === "date"
      ? [order(nextStart)]
      : [
          order(
            {
              title: siteEvents.title,
              status: siteEvents.status,
              views,
              updated: siteEvents.updatedAt,
            }[sort]
          ),
        ]

  const [found, [countRow]] = await Promise.all([
    database
      .select({
        row: siteEvents,
        placeName: livePlaceName,
        festival: eventFestivals.title,
        featuredNow: eventIsFeatured,
        views,
        nextStart,
        tab: sql<EventListTab>`case when ${tabs.draft} then 'draft' when ${tabs.upcoming} then 'upcoming' else 'past' end`,
      })
      .from(siteEvents)
      .leftJoin(directoryListings, listingOfEvent)
      .leftJoin(eventFestivals, eq(eventFestivals.id, siteEvents.festivalId))
      .leftJoin(
        viewTotals,
        eq(viewTotals.key, sql`${EVENT_PATH_PREFIX} || ${siteEvents.slug}`)
      )
      .where(where)
      // The id breaks ties, so a page boundary never shows an event twice.
      .orderBy(...ordering, asc(siteEvents.id))
      .limit(limit)
      .offset(offset),
    // Joined, as the rows are, so Drizzle names the table on every column:
    // in a one-table select it leaves it off inside raw SQL, and the
    // subqueries above would then read their own columns.
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(siteEvents)
      .leftJoin(directoryListings, listingOfEvent)
      .where(where),
  ])
  const tabCounts = await countTabs(counted, siteClock, database)

  // The row carries the listing's current name, as the event page does.
  const rows = found.map(({ row, placeName }) => ({ ...row, placeName }))
  const featuredNow = new Set(
    found.filter((each) => each.featuredNow).map((each) => each.row.id)
  )
  const ids = rows.map((row) => row.id)
  const [filed, dateCounts] = await Promise.all([
    categoriesFor(workspaceId, EVENT_CONTENT_TYPE, ids, database),
    seriesDateCounts(workspaceId, ids, database),
  ])
  const viewsById = new Map(found.map((each) => [each.row.id, each.views]))
  const nextById = new Map(found.map((each) => [each.row.id, each.nextStart]))
  const tabById = new Map(found.map((each) => [each.row.id, each.tab]))
  const festivalById = new Map(found.map((each) => [each.row.id, each.festival]))
  return {
    events: rows.map((row) => {
      const { body: _body, ...rest } = toEvent(row)
      return {
        ...rest,
        categories: (filed.get(row.id) ?? []).map((category) => category.name),
        categoryIds: (filed.get(row.id) ?? []).map((category) => category.id),
        seriesDates: dateCounts.get(row.id) ?? { total: 0, upcoming: 0 },
        featuredNow: featuredNow.has(row.id),
        festival: festivalById.get(row.id) ?? null,
        festivalId: row.festivalId,
        views: viewsById.get(row.id) ?? 0,
        nextStart: nextById.get(row.id) ?? `${row.startDate}T${toClock(row.startTime)}`,
        tab: tabById.get(row.id) ?? "upcoming",
      }
    }),
    total: countRow?.total ?? 0,
    tabCounts,
    today: siteClock.slice(0, 10),
    timeZone,
  }
}

/** The Events dashboard's three tabs. */
export type EventListTab = "upcoming" | "past" | "draft"

/** The dates of a repeat, looked at from their main event's row. */
const seriesDates = alias(siteEvents, "series_dates")

/**
 * Not over by the site's wall clock `now` ("2026-11-19T15:00"): its last day
 * is after today, or it is today and its end time has not come. The same
 * rule as the public lists.
 */
export function notOverOn(
  table: { startDate: SQLWrapper; endDate: SQLWrapper; endTime: SQLWrapper },
  now: string
): SQL {
  const [day = "", time = ""] = now.split("T")
  const lastDay = sql`coalesce(${table.endDate}, ${table.startDate})`
  return or(
    sql`${lastDay} > ${day}::date`,
    and(
      sql`${lastDay} = ${day}::date`,
      or(sql`${table.endTime} is null`, sql`${table.endTime} > ${time}::time`)
    )
  )!
}

/**
 * The tabs as filters on a main event's row. A repeating event is upcoming
 * while any of its dates is still to come, so a weekly trivia night stays
 * under Upcoming although its first night has been.
 */
export function eventTabFilters(now: string, database: CustomShellDb): Record<EventListTab, SQL> {
  const published = eq(siteEvents.status, "published")
  const toCome = or(
    notOverOn(siteEvents, now),
    and(
      isNotNull(siteEvents.repeatRule),
      exists(
        database
          .select({ one: sql`1` })
          .from(seriesDates)
          .where(and(eq(seriesDates.seriesId, siteEvents.id), notOverOn(seriesDates, now)))
      )
    )
  )!
  return {
    upcoming: and(published, toCome)!,
    past: and(published, not(toCome))!,
    draft: eq(siteEvents.status, "draft"),
  }
}

/** How many of these events each tab holds. The join keeps every column named in the filters' raw SQL. */
async function countTabs(where: SQL | undefined, siteClock: string, database: CustomShellDb): Promise<Record<EventListTab, number>> {
  const tabs = eventTabFilters(siteClock, database)
  const [row] = await database
    .select({
      upcoming: sql<number>`count(*) filter (where ${tabs.upcoming})::int`,
      past: sql<number>`count(*) filter (where ${tabs.past})::int`,
      draft: sql<number>`count(*) filter (where ${tabs.draft})::int`,
    })
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .where(where)
  return { upcoming: row?.upcoming ?? 0, past: row?.past ?? 0, draft: row?.draft ?? 0 }
}

/** How many of the site's events each tab holds, a repeat once. */
export function eventTabCounts(workspaceId: string, siteClock: string, database: CustomShellDb = db) {
  return countTabs(and(eq(siteEvents.workspaceId, workspaceId), isNull(siteEvents.seriesId)), siteClock, database)
}

/** A start as "2026-12-08T19:00", the shape `formatWallClock` reads. */
function startText(table: { startDate: SQLWrapper; startTime: SQLWrapper }): SQL<string> {
  return sql<string>`${table.startDate}::text || 'T' || to_char(${table.startTime}, 'HH24:MI')`
}

/**
 * When a main event next happens by the site's wall clock `now`: its own start
 * while it is not over, else the first of its repeat's dates that is not over,
 * else its own start, which is where a past event stays.
 */
export function nextStartOn(now: string, database: CustomShellDb): SQL<string> {
  const own = startText(siteEvents)
  const nextDate = database
    .select({ at: startText(seriesDates) })
    .from(seriesDates)
    .where(and(eq(seriesDates.seriesId, siteEvents.id), notOverOn(seriesDates, now)))
    .orderBy(asc(seriesDates.startDate), asc(seriesDates.startTime))
    .limit(1)
  return sql<string>`case when ${notOverOn(siteEvents, now)} then ${own} else coalesce((${nextDate}), ${own}) end`
}

/**
 * How many dates each of these main events has made, and how many are today
 * or later by the site's calendar. Events with none are left out.
 */
async function seriesDateCounts(
  workspaceId: string,
  mainIds: string[],
  database: CustomShellDb
): Promise<Map<string, { total: number; upcoming: number }>> {
  if (mainIds.length === 0) return new Map()
  const today = wallClockAt(
    await siteTimeZone(workspaceId, database),
    new Date()
  ).slice(0, 10)
  const rows = await database
    .select({
      mainId: siteEvents.seriesId,
      total: count(),
      upcoming: sql<number>`count(*) filter (where ${siteEvents.seriesDate} >= ${today}::date)::int`,
    })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.workspaceId, workspaceId),
        inArray(siteEvents.seriesId, mainIds)
      )
    )
    .groupBy(siteEvents.seriesId)
  return new Map(
    rows.map((row) => [
      row.mainId ?? "",
      { total: row.total, upcoming: row.upcoming },
    ])
  )
}

export async function findEvent(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<SiteEvent | null> {
  const [row] = await database
    .select()
    .from(siteEvents)
    .where(and(eq(siteEvents.id, id), eq(siteEvents.workspaceId, workspaceId)))
    .limit(1)
  return row ? toEvent(row) : null
}

/**
 * What one event filled in for the site's own event fields, as stored. The
 * caller cleans it against the site's event sections, so a field that was
 * deleted since has no answer.
 */
export async function eventCustomValues(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<unknown> {
  const [row] = await database
    .select({ customValues: siteEvents.customValues })
    .from(siteEvents)
    .where(and(eq(siteEvents.id, id), eq(siteEvents.workspaceId, workspaceId)))
    .limit(1)
  return row?.customValues ?? {}
}

/** One date of a repeating event, as its main event's window lists it. */
export type EventSeriesDate = {
  id: string
  startDate: string
  startTime: string
  status: EventStatus
  editedAlone: boolean
}

/** Where an event sits in a repeating event, for its window. */
export type EventSeries = {
  /** On a date a repeat made: the main event it follows. */
  main: { id: string; title: string } | null
  /** On a main event: every date it has made, soonest first. */
  dates: EventSeriesDate[]
  /** The site's today, "2026-09-23", so past dates can be told apart. */
  today: string
}

export async function seriesForEdit(
  workspaceId: string,
  event: SiteEvent,
  database: CustomShellDb = db
): Promise<EventSeries> {
  const today = wallClockAt(
    await siteTimeZone(workspaceId, database),
    new Date()
  ).slice(0, 10)
  if (event.seriesId) {
    const [main] = await database
      .select({ id: siteEvents.id, title: siteEvents.title })
      .from(siteEvents)
      .where(
        and(
          eq(siteEvents.id, event.seriesId),
          eq(siteEvents.workspaceId, workspaceId)
        )
      )
      .limit(1)
    return { main: main ?? null, dates: [], today }
  }
  const rows = await database
    .select({
      id: siteEvents.id,
      startDate: siteEvents.startDate,
      startTime: siteEvents.startTime,
      status: siteEvents.status,
      editedAlone: siteEvents.editedAlone,
    })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.workspaceId, workspaceId),
        eq(siteEvents.seriesId, event.id)
      )
    )
    .orderBy(asc(siteEvents.seriesDate))
  return {
    main: null,
    dates: rows.map((row) => ({
      ...row,
      startTime: toClock(row.startTime),
      status: row.status === "published" ? "published" : "draft",
    })),
    today,
  }
}

/**
 * A new event: a title, a free address from it, a start, born a draft.
 *
 * There is no way to create one published. `sourceUrl` is the page an
 * automation read to draft it, and only `server/events/ai-drafts.ts` passes it.
 */
export async function createEvent(
  workspaceId: string,
  input: {
    title: string
    slug?: string
    when: EventWhenInput
    sourceUrl?: string
  },
  database: CustomShellDb = db
): Promise<SiteEvent> {
  const title = cleanTitle(input.title)
  const when = cleanEventWhen(input.when)
  const chosen = input.slug?.trim()
  const wanted = chosen || slugFromTitle(title)
  const problem = slugProblem(wanted)
  if (problem) throw new Error(problem)

  const isTaken = (candidate: string) =>
    slugIsTaken(workspaceId, candidate, null, database)
  let slug = wanted
  if (chosen) await requireFreeSlugRule(wanted, isTaken, EVENT_NOUN)
  else slug = await firstFreeSlugRule(wanted, isTaken, EVENT_NOUN)

  const at = now()
  const [row] = await database
    .insert(siteEvents)
    .values({
      id: uuid(),
      workspaceId,
      title,
      slug,
      body: emptyPostBody(),
      ...when,
      sourceUrl: (input.sourceUrl ?? "").slice(0, 600),
      createdAt: at,
      updatedAt: at,
    })
    .returning()

  if (!row) throw new Error("The event was not created.")
  await releaseAddress(database, workspaceId, "event", [row.slug])
  return toEvent(row)
}

export async function updateEvent(
  workspaceId: string,
  id: string,
  input: {
    title?: string
    slug?: string
    coverImage?: string
    summary?: string
    body?: unknown
    status?: EventStatus
    visibility?: EventVisibility
    /** The admin's free featured switch. */
    featured?: boolean
    when?: EventWhenInput
    placeName?: string
    placeAddress?: string
    /** One of this site's listings as the place, or null for a typed one. */
    listingId?: string | null
    takesSignUps?: boolean
    /** Null for no limit. */
    seats?: number | null
    /** Null closes sign-ups when the event starts. */
    signUpsCloseHours?: number | null
    signUpQuestion?: string
    signUpQuestionRequired?: boolean
    ticketsUrl?: string
    /** Answers to the site's own event fields, cleaned against them here. */
    customValues?: unknown
  },
  database: CustomShellDb = db
): Promise<SiteEvent> {
  const at = now()
  const values: PgUpdateSetSource<typeof siteEvents> = { updatedAt: at }

  if (input.title !== undefined) values.title = cleanTitle(input.title)
  if (input.slug !== undefined) {
    const slug = input.slug.trim()
    await requireFreeSlugRule(
      slug,
      (candidate) => slugIsTaken(workspaceId, candidate, id, database),
      EVENT_NOUN
    )
    values.slug = slug
  }
  if (input.coverImage !== undefined) {
    values.coverImage = input.coverImage.trim().slice(0, 600)
  }
  if (input.summary !== undefined) {
    values.summary = input.summary.trim().slice(0, MAX_EVENT_SUMMARY)
  }
  if (input.body !== undefined) values.body = cleanPostBody(input.body)
  if (input.when !== undefined)
    Object.assign(values, cleanEventWhen(input.when))
  if (input.placeName !== undefined) {
    values.placeName = input.placeName.trim().slice(0, PLACE_NAME_MAX)
  }
  if (input.placeAddress !== undefined) {
    values.placeAddress = input.placeAddress.trim().slice(0, PLACE_ADDRESS_MAX)
  }
  if (input.listingId !== undefined) {
    values.listingId = input.listingId
    if (input.listingId) {
      // The listing's own name and address win over anything typed, and stay
      // as the event's if the listing is ever deleted.
      const listing = await listingChoice(
        workspaceId,
        input.listingId,
        database
      )
      if (!listing) throw new Error("That listing is not on this site any more.")
      values.placeName = listing.title.slice(0, PLACE_NAME_MAX)
      values.placeAddress = listing.address.slice(0, PLACE_ADDRESS_MAX)
    }
  }
  if (input.visibility !== undefined) values.visibility = input.visibility
  if (input.featured !== undefined) values.featured = input.featured
  if (input.takesSignUps !== undefined) values.takesSignUps = input.takesSignUps
  if (input.seats !== undefined) values.seats = input.seats
  if (input.signUpsCloseHours !== undefined) {
    values.signUpsCloseHours = cleanCloseHours(input.signUpsCloseHours)
  }
  if (input.signUpQuestion !== undefined) {
    values.signUpQuestion = cleanSignUpQuestion(input.signUpQuestion)
  }
  if (input.signUpQuestionRequired !== undefined) {
    values.signUpQuestionRequired = input.signUpQuestionRequired
  }
  if (input.ticketsUrl !== undefined) {
    values.ticketsUrl = cleanTicketsUrl(input.ticketsUrl)
  }
  if (input.customValues !== undefined) {
    values.customValues = cleanCustomValues(
      await listCustomSections(workspaceId, database, "event"),
      input.customValues
    )
  }
  // A date of a repeating event saved by itself stops following the main one.
  values.editedAlone = sql`${siteEvents.seriesId} IS NOT NULL`
  if (input.status !== undefined) {
    values.status = input.status
    // The first publish dates the event; later ones keep that date.
    if (input.status === "published") {
      values.publishedAt = sql`coalesce(${siteEvents.publishedAt}, ${at.toISOString()}::timestamptz)`
    }
  }

  const thisEvent = and(
    eq(siteEvents.id, id),
    eq(siteEvents.workspaceId, workspaceId)
  )
  // A new address leaves the old one forwarding to it, in the same save.
  const row = await saveKeepingOldAddress(
    database,
    {
      siteId: workspaceId,
      kind: "event",
      changesAddress: values.slug !== undefined,
    },
    async (tx) => {
      const [before] = await tx
        .select({ slug: siteEvents.slug })
        .from(siteEvents)
        .where(thisEvent)
      return before?.slug ?? null
    },
    async (tx) => {
      const [updated] = await tx
        .update(siteEvents)
        .set(values)
        .where(thisEvent)
        .returning()
      return updated
    }
  )

  if (!row) throw new Error("That event no longer exists.")
  const event = toEvent(row)
  // An owner's paid spot lasts until the event ends, wherever it moves to.
  if (input.when !== undefined) {
    await moveEventSpotEnd(workspaceId, id, event, database)
  }
  clearPublicDirectoryCache(workspaceId)
  return event
}

/**
 * Each event's address and status by id, for the business dashboard to link an owner's
 * approved events. Only the ids asked for, which come from the owner's own
 * suggestions.
 */
export async function eventLinksByIds(
  ids: string[],
  database: CustomShellDb = db
): Promise<
  Map<
    string,
    {
      slug: string
      status: EventStatus
      takesSignUps: boolean
      seats: number | null
      coverImage: string
      hasEndTime: boolean
    }
  >
> {
  const unique = [...new Set(ids)].filter(Boolean)
  if (unique.length === 0) return new Map()
  const rows = await database
    .select({
      id: siteEvents.id,
      slug: siteEvents.slug,
      status: siteEvents.status,
      takesSignUps: siteEvents.takesSignUps,
      seats: siteEvents.seats,
      coverImage: siteEvents.coverImage,
      endTime: siteEvents.endTime,
    })
    .from(siteEvents)
    .where(inArray(siteEvents.id, unique))
  return new Map(
    rows.map((row) => [
      row.id,
      {
        slug: row.slug,
        status: row.status === "published" ? "published" : "draft",
        takesSignUps: row.takesSignUps,
        seats: row.seats,
        coverImage: row.coverImage,
        hasEndTime: row.endTime !== null,
      },
    ])
  )
}


/**
 * A copy to start from, for an event that happens again on a new day: the
 * same content, when, where, categories, people and public or private setting,
 * "(copy)" on the title, a fresh address from that title, and always a draft
 * with no published date, so nothing new is public until the admin publishes
 * it.
 */
export async function duplicateEvent(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<SiteEvent> {
  const [source] = await database
    .select()
    .from(siteEvents)
    .where(and(eq(siteEvents.id, id), eq(siteEvents.workspaceId, workspaceId)))
    .limit(1)
  if (!source) throw new Error("That event no longer exists.")

  const title = copyName(source.title, EVENT_TITLE_MAX)
  const slug = await firstFreeSlugRule(
    slugFromTitle(title),
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    EVENT_NOUN
  )
  const categoryIds = await categoryIdsFor(
    workspaceId,
    EVENT_CONTENT_TYPE,
    id,
    database
  )

  const at = now()
  // The copy and its categories together, so a copy never looks untagged.
  const row = await database.transaction(async (tx) => {
    const [created] = await tx
      .insert(siteEvents)
      .values({
        id: uuid(),
        workspaceId,
        title,
        slug,
        coverImage: source.coverImage,
        summary: source.summary,
        body: source.body,
        status: "draft",
        visibility: source.visibility,
        startDate: source.startDate,
        startTime: source.startTime,
        endDate: source.endDate,
        endTime: source.endTime,
        listingId: source.listingId,
        placeName: source.placeName,
        placeAddress: source.placeAddress,
        latitude: source.latitude,
        longitude: source.longitude,
        locatedFor: source.locatedFor,
        // The settings, never the people.
        takesSignUps: source.takesSignUps,
        seats: source.seats,
        signUpsCloseHours: source.signUpsCloseHours,
        signUpQuestion: source.signUpQuestion,
        signUpQuestionRequired: source.signUpQuestionRequired,
        ticketsUrl: source.ticketsUrl,
        customValues: source.customValues,
        createdAt: at,
        updatedAt: at,
      })
      .returning()
    if (!created) throw new Error("The event was not copied.")
    await releaseAddress(tx, workspaceId, "event", [created.slug])
    await copyEventPeople(tx, workspaceId, id, [created.id])

    if (categoryIds.length) {
      await tx.insert(categoryRelationships).values(
        categoryIds.map((categoryId) => ({
          id: uuid(),
          workspaceId,
          categoryId,
          contentType: EVENT_CONTENT_TYPE,
          contentId: created.id,
          isPrimary: false,
          createdAt: at,
        }))
      )
    }
    return created
  })
  return toEvent(row)
}

/**
 * One request for the whole selection. The category rows go in the same
 * transaction, because the relationship table has no foreign key to an event.
 * A main event takes every one of its dates with it; `done` names only the
 * events asked for.
 */
export async function deleteEvents(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (ids.length === 0) return { done: [], kept: [] }

  const done = await database.transaction(async (tx) => {
    const dates = await tx
      .select({ id: siteEvents.id, slug: siteEvents.slug })
      .from(siteEvents)
      .where(
        and(
          eq(siteEvents.workspaceId, workspaceId),
          inArray(siteEvents.seriesId, ids)
        )
      )
    // The database deletes the dates with their main event; their category
    // rows have no such link, so they go here.
    await deleteCategoryRowsFor(
      workspaceId,
      EVENT_CONTENT_TYPE,
      dates.map((row) => row.id),
      tx
    )
    const deleted = await tx
      .delete(siteEvents)
      .where(
        and(
          eq(siteEvents.workspaceId, workspaceId),
          inArray(siteEvents.id, ids)
        )
      )
      .returning({ id: siteEvents.id, slug: siteEvents.slug })
    const removed = deleted.map((row) => row.id)
    await deleteCategoryRowsFor(workspaceId, EVENT_CONTENT_TYPE, removed, tx)
    // A deleted event's old addresses, and its dates', stop forwarding.
    await forgetAddressesOf(
      tx,
      workspaceId,
      "event",
      [...deleted, ...dates].map((row) => row.slug)
    )
    return removed
  })

  if (done.length) clearPublicDirectoryCache(workspaceId)
  const doneSet = new Set(done)
  return { done, kept: ids.filter((id) => !doneSet.has(id)) }
}

/**
 * The Events screen lists main events only, so every action-bar change works
 * on main events. Naming that in the query keeps a stray id from flipping one
 * date of a repeat behind its main event's back.
 */
function mainEventsOnSite(workspaceId: string, ids: string[]) {
  return and(
    eq(siteEvents.workspaceId, workspaceId),
    inArray(siteEvents.id, ids),
    isNull(siteEvents.seriesId)
  )
}

/**
 * Publishes or unpublishes a whole selection from the Events screen's action
 * bar. An event's first publish dates it, the same rule a single save follows.
 *
 * The future dates of a repeating event follow their main event. Copying the
 * change onto them belongs to `changeEventsAndDates`, which does both halves in
 * one transaction; nothing should call this on its own.
 */
export async function setEventsStatus(
  workspaceId: string,
  ids: string[],
  status: EventStatus,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()

  const found = await database
    .select({ id: siteEvents.id, status: siteEvents.status })
    .from(siteEvents)
    .where(mainEventsOnSite(workspaceId, ids))
  const same = found.filter((row) => row.status === status).map((row) => row.id)
  const toChange = found
    .filter((row) => row.status !== status)
    .map((row) => row.id)

  const at = now()
  const changed = toChange.length
    ? await database
        .update(siteEvents)
        .set({
          status,
          updatedAt: at,
          ...(status === "published"
            ? {
                publishedAt: sql`coalesce(${siteEvents.publishedAt}, ${at.toISOString()}::timestamptz)`,
              }
            : {}),
        })
        .where(mainEventsOnSite(workspaceId, toChange))
        .returning({ id: siteEvents.id })
    : []
  if (changed.length) clearPublicDirectoryCache(workspaceId)
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

/**
 * Switches the admin's free featured flag on or off for a whole selection.
 *
 * This is the free switch and nothing else. A listing owner's paid spot is a
 * separate record in `directory_featured_entitlements`, and nothing here reads,
 * writes or ends one, so no money changes hands from this screen. A date of a
 * repeat has no flag of its own either: it reads its main event's.
 */
export async function setEventsFeatured(
  workspaceId: string,
  ids: string[],
  featured: boolean,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()

  const found = await database
    .select({ id: siteEvents.id, featured: siteEvents.featured })
    .from(siteEvents)
    .where(mainEventsOnSite(workspaceId, ids))
  const same = found
    .filter((row) => row.featured === featured)
    .map((row) => row.id)
  const toChange = found
    .filter((row) => row.featured !== featured)
    .map((row) => row.id)

  const changed = toChange.length
    ? await database
        .update(siteEvents)
        .set({ featured, updatedAt: now() })
        .where(mainEventsOnSite(workspaceId, toChange))
        .returning({ id: siteEvents.id })
    : []
  if (changed.length) clearPublicDirectoryCache(workspaceId)
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

/** Files a whole selection under one category, added to or in place of theirs. */
export async function fileEventsUnderCategory(
  workspaceId: string,
  ids: string[],
  categoryId: string,
  mode: "add" | "replace",
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()

  const found = await database
    .select({ id: siteEvents.id })
    .from(siteEvents)
    .where(mainEventsOnSite(workspaceId, ids))
  const { done, same } = await fileContentUnderCategory({
    workspaceId,
    contentType: EVENT_CONTENT_TYPE,
    contentIds: found.map((row) => row.id),
    categoryId,
    mode,
    database,
  })
  return countBulkChange(ids, done, same)
}
