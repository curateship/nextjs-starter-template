import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { PageWords } from "@/lib/directory/page-words"
import { pageWordsFor } from "@/server/directory/settings"

import {
  isValidDateString,
  monthMatrix,
  parseYearMonth,
  type YearMonth,
} from "@/lib/events/calendar-grid"
import {
  EVENT_DATE_FILTERS,
  EVENT_LISTS,
  EVENT_VIEWS,
  eventDateWindow,
  readEventDateFilter,
  readEventNear,
  type EventDateFilter,
  type EventDateSearch,
  type EventNearSearch,
  type EventsPageSearch,
} from "@/lib/events/events-page"
import { parseDirectoryNearPoint } from "@/lib/directory/public-search"
import { readSearchText } from "@/lib/nav/list-search"
import {
  eventDaysText,
  eventHasEnded,
  eventRowText,
  eventWhenLines,
  formatEventClock,
  listedEventsAt,
  timeZoneLabel,
  wallClockAt,
} from "@/lib/events/event-time"
import { findCurrentUser } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import {
  visitorSite,
  type PublicSite,
  type VisitorSite,
} from "@/server/directory/public"
import {
  directoryMapDisplayKey,
  siteTimeZone,
} from "@/server/directory/settings"
import {
  eventsAccessFor,
  findEventPlace,
  readEventCategories,
  readEventDateCounts,
  readEventNeighbours,
  readEventPins,
  readEventsBetween,
  readEventsPageList,
  readFestivalDays,
  readPublicEvent,
  readUpcomingEvents,
  type EventCategory,
  type EventNeighbour,
  type FestivalDays,
  type ListedEvent,
  type PublicEventCard,
  type PublicEventPage,
  type PublicFestivalLine,
} from "@/server/events/public"
import {
  festivalsAccessFor,
  withFestivalNames,
  type PartOfFestival,
} from "@/server/events/open-festivals"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { peopleCardsOnEvents } from "@/server/directory-people/event-people"
import { signUpBoxFor, type SignUpBox } from "@/server/events/sign-ups"

/**
 * The public events pages' two doors. Neither carries a guard, because a
 * public page that needs a session is not a public page; both are written down
 * in `src/app/open-endpoints.ts` with the reason.
 *
 * Each checks the Events page's own switch before reading anything. The route
 * checks it too, but the route only decides what a browser draws, and anyone
 * can call these directly. A switched-off Events page, or a members-only one
 * asked for by somebody signed out, answers null, the same as a page that does
 * not exist.
 *
 * "Now" and "today" are the site's own clock, worked out here on every
 * request, after the cache, and handed to the page. The browser's clock is
 * never asked.
 */

const someoneIsSignedIn = async () =>
  Boolean(await findCurrentUser().catch(() => null))

async function siteWithOpenEvents(): Promise<{
  site: VisitorSite
  access: "everyone" | "members"
} | null> {
  const site = await visitorSite()
  if (!site) return null
  const access = await eventsAccessFor(site.id, someoneIsSignedIn)
  return access ? { site, access } : null
}

/**
 * The number of rows behind each date chip, "Any time" included, and behind
 * the Past chip. A festival is one row, so it counts once.
 */
export type EventDateCounts = { anyTime: number; past: number } & Record<
  EventDateFilter,
  number
>

/** One upcoming event as a pin, with its "when" written by the server. */
export type EventPin = {
  id: string
  title: string
  slug: string
  latitude: number
  longitude: number
  placeName: string
  /** "Sat, Sep 26 · 6:00 PM to 11:00 PM". */
  when: string
  /** The festival it is part of, when this visitor can open it. */
  partOf?: PartOfFestival
}


/** One row of the list: an event, or a festival standing for its events. */
export type ListedLine =
  | { kind: "event"; event: ListedEvent }
  | { kind: "festival"; festival: PublicFestivalLine }

type EventsPageCommon = {
  site: PublicSite
  /** The page's title, and a line under it when its admin wrote one. */
  words: PageWords
  /** "Eastern Time": the zone every time on the page is in. */
  zone: string
  /** "2026-09-23", the site's today. */
  today: string
  /**
   * The site's calendar subscription address, like
   * https://site.test/events.ics. Null unless the Events page is open to
   * everyone, because a calendar app asking for it is never signed in.
   */
  calendarFeedUrl: string | null
  /**
   * Whether the site has a key for the map, so Map is offered beside List and
   * Month. An address that asks for the map still opens it without one.
   */
  hasMap: boolean
  /**
   * Whether the "Suggest an event" button shows: only while the Suggest an
   * event page is open to this visitor, so it never leads to a closed page.
   */
  canSuggest: boolean
  /** Every category the filter offers, in the admin's order. */
  categories: EventCategory[]
  /**
   * The category the page is narrowed to. Null when the address names none,
   * or names one with no listed events here, and then every event shows.
   */
  category: EventCategory | null
}

export type EventsPageData = EventsPageCommon &
  (
    | {
        view: "list"
        /** The events that are over, newest first, instead of the ones to come. */
        past: boolean
        /** Set when the list is narrowed to one day, which is never paged. */
        day: string | null
        /**
         * Set when the list is narrowed to the events at one listing.
         * `linked` is false while the directory is switched off or kept for
         * members, the same rule as a place on an event page.
         */
        place: { title: string; slug: string; linked: boolean } | null
        /** The date filter as read, empty when there is none. */
        dates: EventDateSearch
        /**
         * The distance filter as read, empty when there is none. Events with
         * no position on a map are left out while it is set.
         */
        nearby: EventNearSearch
        lines: ListedLine[]
        /** Every row on every page, a festival counted once. */
        total: number
        page: number
        pageSize: number
        /**
         * The number beside each date chip: how many rows that chip would
         * show with the rest of the filters left alone. Null on one day's
         * list, which has no date chips.
         */
        dateCounts: EventDateCounts | null
      }
    | {
        view: "month"
        month: YearMonth
        /**
         * Every event on any day of the grid's weeks, soonest first, less the
         * ones a festival stands for.
         */
        events: ListedEvent[]
        /** The festivals on those days, soonest first. */
        festivals: FestivalDays[]
      }
    | {
        view: "map"
        place: { title: string; slug: string; linked: boolean } | null
        dates: EventDateSearch
        nearby: EventNearSearch
        /** The list's events with a place on the map, soonest first, capped. */
        pins: EventPin[]
        /** How many of the list's events have a place on the map. */
        total: number
        /** How many match but have no place on the map. */
        unplaced: number
        /** The site's Google Maps browser key, or null when it has none. */
        mapKey: string | null
        dateCounts: EventDateCounts
      }
  )

const readEventsPageFn = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      view: z.enum(EVENT_VIEWS).optional(),
      list: z.enum(EVENT_LISTS).optional(),
      month: z.string().max(7).optional(),
      day: z.string().max(10).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      place: z.string().max(160).optional(),
      category: z.string().max(160).optional(),
      when: z.enum(EVENT_DATE_FILTERS).optional(),
      from: z.string().max(10).optional(),
      to: z.string().max(10).optional(),
      q: z.string().max(120).optional(),
      near: z.string().max(40).optional(),
      radius: z.number().int().optional(),
      area: z.string().max(120).optional(),
    })
  )
  .handler(async ({ data }): Promise<EventsPageData | null> => {
    const open = await siteWithOpenEvents()
    if (!open) return null
    const { site } = open

    const [timeZone, categories, suggestVisibility, festivalsAccess, mapKey, words] =
      await Promise.all([
        siteTimeZone(site.id),
        readEventCategories(site.id),
        readPageVisibility(site.id, "/add-event"),
        festivalsAccessFor(site.id, someoneIsSignedIn),
        directoryMapDisplayKey(site.id),
        pageWordsFor(site, "events"),
      ])
    const at = new Date()
    const now = wallClockAt(timeZone, at)
    // An address that names no category offered here shows every event.
    const category =
      categories.find((row) => row.slug === data.category) ?? null
    const onlyCategory = category ? { categoryId: category.id } : {}
    const common: EventsPageCommon = {
      site: { name: site.name, url: site.url },
      words,
      zone: timeZoneLabel(timeZone),
      today: now.slice(0, 10),
      calendarFeedUrl:
        open.access === "everyone" ? `${site.url}/events.ics` : null,
      hasMap: Boolean(mapKey),
      canSuggest:
        suggestVisibility === "everyone" ||
        (suggestVisibility === "members" && (await someoneIsSignedIn())),
      categories,
      category,
    }

    // A featured spot ends when the event does, so an event that is over
    // loses its mark. Worked out here, after the cache, like "Ended".
    const mark = (events: PublicEventCard[]): ListedEvent[] =>
      listedEventsAt(events, timeZone, at).map((event) => ({
        ...event,
        featured: Boolean(event.featured) && !event.ended,
      }))

    // With each event's festival on it, for a festival this visitor can open.
    const named = <Card extends { id: string }>(cards: Card[]) =>
      withFestivalNames(site.id, cards, someoneIsSignedIn)
    // One festival is one line here and in the month, and only for a visitor
    // who can open it. To anybody else its events are on their own.
    const festivalsOpen = festivalsAccess !== null
    const daysBetween = async (from: string, to: string) => {
      const [events, festivals] = await Promise.all([
        readEventsBetween(site, from, to, undefined, {
          ...onlyCategory,
          ...(festivalsOpen ? { foldFestivalsAt: now } : {}),
        }),
        festivalsOpen
          ? readFestivalDays(site, from, to, now, undefined, onlyCategory)
          : [],
      ])
      return { events: mark(events), festivals }
    }

    if (data.view === "month") {
      const month = parseYearMonth(data.month) ?? parseYearMonth(common.today)!
      const cells = monthMatrix(month)
      return {
        ...common,
        view: "month",
        month,
        ...(await daysBetween(cells[0]!.date, cells[cells.length - 1]!.date)),
      }
    }

    if (isValidDateString(data.day)) {
      const { events, festivals } = await daysBetween(data.day, data.day)
      const lines: ListedLine[] = [
        ...festivals.map(({ festival }) => ({ kind: "festival" as const, festival })),
        ...(await named(events)).map((event) => ({ kind: "event" as const, event })),
      ]
      return {
        ...common,
        view: "list",
        day: data.day,
        place: null,
        dates: {},
        nearby: {},
        lines,
        total: lines.length,
        page: 1,
        pageSize: Math.max(lines.length, 1),
        dateCounts: null,
        past: false,
      }
    }

    const page = data.page ?? 1
    // An address that is not a published listing here shows every event.
    const [place, directoryVisibility] = data.place
      ? await Promise.all([
          findEventPlace(site.id, data.place),
          readPageVisibility(site.id, "/directory"),
        ])
      : [null, null]
    // Read again with the route's rule, because anyone can call this endpoint
    // with any text.
    const dates = readEventDateFilter(data)
    const typed = readSearchText(data.q)
    const nearby = readEventNear(data)
    const point = parseDirectoryNearPoint(nearby.near)
    // What every chip and the list share: the place, the category, the typed
    // words and the distance. The dates are the one thing the chips change,
    // so they are the one thing the counts leave out.
    const narrowed = {
      ...onlyCategory,
      ...(place ? { placeId: place.id } : {}),
      ...(point ? { near: point, radius: nearby.radius } : {}),
      ...(typed ? { q: typed } : {}),
    }
    const past = data.view !== "map" && data.list === "past"
    const placeFound = place
      ? {
          title: place.title,
          slug: place.slug,
          linked: directoryVisibility === "everyone",
        }
      : null
    // One place's list keeps single events, and so does the map.
    const festivals = festivalsOpen && !place && data.view !== "map"
    const readCounts = async () => {
      const counts = await readEventDateCounts(
        site,
        now,
        EVENT_DATE_FILTERS.map(
          (when) => eventDateWindow({ when }, common.today) ?? {}
        ),
        undefined,
        { ...narrowed, festivals }
      )
      return {
        anyTime: counts.anyTime,
        past: counts.past,
        ...(Object.fromEntries(
          EVENT_DATE_FILTERS.map((when, index) => [
            when,
            counts.windows[index] ?? 0,
          ])
        ) as Record<EventDateFilter, number>),
      }
    }

    if (data.view === "map") {
      const [found, dateCounts] = await Promise.all([
        readEventPins(site, now, undefined, {
          ...narrowed,
          ...eventDateWindow(dates, common.today),
        }),
        readCounts(),
      ])
      return {
        ...common,
        view: "map",
        place: placeFound,
        dates,
        nearby,
        pins: (await named(found.pins)).map((pin) => ({
          id: pin.id,
          title: pin.title,
          slug: pin.slug,
          latitude: pin.latitude,
          longitude: pin.longitude,
          placeName: pin.placeName,
          when: eventRowText(pin),
          partOf: pin.partOf,
        })),
        total: found.total,
        unplaced: found.unplaced,
        mapKey,
        dateCounts,
      }
    }

    // The Past list keeps the place, the category and the typed words. The
    // dates and the distance belong to the upcoming list.
    const pastNarrowed = {
      ...onlyCategory,
      ...(place ? { placeId: place.id } : {}),
      ...(typed ? { q: typed } : {}),
    }
    const [listed, dateCounts] = await Promise.all([
      past
        ? readEventsPageList(site, page, now, undefined, {
            past: true,
            festivals,
            ...pastNarrowed,
          })
        : readEventsPageList(site, page, now, undefined, {
            festivals,
            ...narrowed,
            ...eventDateWindow(dates, common.today),
          }),
      readCounts(),
    ])
    const events = new Map(
      (
        await named(
          mark(listed.lines.flatMap((line) => (line.kind === "event" ? [line.event] : [])))
        )
      ).map((event) => [event.id, event])
    )
    return {
      ...common,
      view: "list",
      past,
      day: null,
      place: placeFound,
      dates: past ? {} : dates,
      nearby: past ? {} : nearby,
      lines: listed.lines.map((line): ListedLine =>
        line.kind === "event" ? { kind: "event", event: events.get(line.event.id)! } : line
      ),
      total: listed.total,
      page,
      pageSize: listed.pageSize,
      dateCounts,
    }
  })

/** One view of the visited site's Events page, or null if it is closed. */
export function loadEventsPage(input: EventsPageSearch) {
  return readEventsPageFn({ data: input })
}

type PublicEventView = PublicEventPage & {
  ended: boolean
  /** Another event is coming up, so an event that is off can point to them. */
  moreComingUp: boolean
  /**
   * The page's two "when" lines, written here so the server and the browser
   * never name the time zone in two different ways.
   */
  when: { day: string; times: string }
  /**
   * The site's Google Maps key for drawing the map, the same browser key the
   * directory's map uses. Null when the event has no position or the site has
   * no key, and then the page draws no map.
   */
  mapKey: string | null
  /** The sign-up box, or null when the event takes no sign-ups. */
  signUps: SignUpBox | null
  /** "Also on": the repeat's next dates, this one left out. */
  otherDates: EventNeighbourRow[]
  /** "Also at": the place's next events, when the place is a listing. */
  atPlace: EventNeighbourRow[]
  /** The festival it is part of, when this visitor can open it. */
  partOf: PartOfFestival | null
  /** The people on it, while the People page is open to this visitor (task people/01, Part 43). */
  people: PublicPersonCard[]
}

/** One row of "Also on" or "Also at", its words written by the server. */
export type EventNeighbourRow = {
  id: string
  title: string
  slug: string
  /** "Fri, Nov 28", or "Fri, Nov 28 to Sun, Nov 30" for several days. */
  day: string
  /** "7:00 PM". */
  time: string
}

const readEventFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(160) }))
  .handler(async ({ data }): Promise<PublicEventView | null> => {
    const open = await siteWithOpenEvents()
    if (!open) return null

    const page = await readPublicEvent(open.site, data.slug)
    if (!page) return null
    // Worked out on every request, after the cache, by the site's clock.
    const at = new Date()
    const now = wallClockAt(page.timeZone, at)
    const ended = eventHasEnded(page.event, page.timeZone, at)
    const [mapKey, signUps, neighbours, [named], people, moreComingUp] = await Promise.all([
      page.event.position ? directoryMapDisplayKey(open.site.id) : null,
      signUpBoxFor(open.site.id, page.event.id, page.timeZone, at),
      readEventNeighbours(
        open.site,
        page.event,
        now
      ),
      withFestivalNames(open.site.id, [{ id: page.event.id }], someoneIsSignedIn),
      peopleCardsOnEvents(open.site.id, [page.event.id], someoneIsSignedIn),
      // Only asked where the page says the event is off or over.
      ended || page.event.scheduleStatus === "cancelled"
        ? readUpcomingEvents(open.site, 1, now).then((upcoming) =>
            // A cancelled event still to come is on that list itself.
            upcoming.events.some((event) => event.id !== page.event.id)
          )
        : false,
    ])
    const asRow = (row: EventNeighbour): EventNeighbourRow => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      day: eventDaysText(row),
      time: formatEventClock(row.startTime),
    })
    return {
      ...page,
      ended,
      moreComingUp,
      when: eventWhenLines(page.event, page.timeZone),
      mapKey,
      signUps,
      otherDates: neighbours.dates.map(asRow),
      atPlace: neighbours.atPlace.map(asRow),
      partOf: named?.partOf ?? null,
      people,
    }
  })

/** One published event by its address, or null if there is not one. */
export function loadEvent(slug: string) {
  return readEventFn({ data: { slug } })
}

export type {
  EventCategory,
  FestivalDays,
  ListedEvent,
  PublicFestivalLine,
} from "@/server/events/public"
export type { PartOfFestival } from "@/server/events/open-festivals"
export type { SignUpBox } from "@/server/events/sign-ups"
