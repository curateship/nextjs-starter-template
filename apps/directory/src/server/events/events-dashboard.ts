import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm"

import { type FeaturedSpot, FREE_SPOT, pageOfSpots, type SpotQuery } from "@/lib/directory/featured-spots"
import { addDays } from "@/lib/events/event-repeat"
import { wallClockAt } from "@/lib/events/event-time"
import {
  type EventsListSection,
  type EventsTab,
  signUpSortDirection,
  type SignUpFilter,
  type SignUpSortColumn,
} from "@/lib/events/events-dashboard-search"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import { directoryCustomSections, directoryFeaturedEntitlements, directoryFeaturedPlans } from "@/server/directory/schema"
import { weekOfViews, type WeekOfViews } from "@/server/directory/page-views"
import { siteTimeZone } from "@/server/directory/settings"
import { eventTabCounts, eventTabFilters, listEvents, nextStartOn, notOverOn, type EventListTab } from "@/server/events/events"
import { countFestivals } from "@/server/events/festivals"
import { eventSignUps, siteEvents } from "@/server/events/schema"
import { pendingEventSubmissionCount, waitingEventSubmissions } from "@/server/events/submissions"
import { EVENT_PATH_PREFIX } from "@/server/events/views"
import { customShellUsers } from "@/server/schema"

/**
 * The Events dashboard's own records (task events/37, Part 1): the site's
 * left page, its Dashboards block's rows and Overview's layout, every row's
 * count, Coming up, the categories, Overview's figures, and the Sign-ups and
 * Featured events rows. The same shape as the Listings dashboard's
 * (`server/directory/listings-dashboard.ts`). Admin only, and every read and
 * write is the site's own.
 */

/** The site's wall clock now, "2026-11-19T15:00". */
async function siteClock(workspaceId: string, database: CustomShellDb, at: Date) {
  return wallClockAt(await siteTimeZone(workspaceId, database), at)
}

const total = sql<number>`count(*)::int`

/** Each row's pill. */
export type EventsSectionCounts = Record<EventsListSection, number>

/** The number on each of the Events header's tabs. Featured events counts the spots running now. */
export async function eventsTabCounts(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<Record<EventsTab, number>> {
  const [tabs, needs, featured] = await Promise.all([
    siteClock(workspaceId, database, at).then((clock) => eventTabCounts(workspaceId, clock, database)),
    pendingEventSubmissionCount(workspaceId, database),
    featuredEvents(workspaceId, { spots: "running", limit: 0, offset: 0 }, database, at),
  ])
  return { ...tabs, needs, featured: featured.total }
}

/**
 * Each pill counts what its row opens on: Events every event, a repeat once;
 * Festivals every festival; Sign-ups everyone coming, the row's default
 * filter; Custom fields every event section.
 */
export async function eventsSectionCounts(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<EventsSectionCounts> {
  const [events, festivals, signups, fields] = await Promise.all([
    database
      .select({ total })
      .from(siteEvents)
      .where(and(eq(siteEvents.workspaceId, workspaceId), isNull(siteEvents.seriesId))),
    countFestivals(workspaceId, database),
    database
      .select({ total })
      .from(eventSignUps)
      .where(and(eq(eventSignUps.workspaceId, workspaceId), eq(eventSignUps.status, "confirmed"))),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "event"))),
  ])
  return {
    events: events[0]?.total ?? 0,
    festivals,
    signups: signups[0]?.total ?? 0,
    fields: fields[0]?.total ?? 0,
  }
}

/** The left page, its rows, and every row's count, in one read. */
export async function getEventsPage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counts, tabs] = await Promise.all([
    readDashboardPage("events", workspaceId, database),
    eventsSectionCounts(workspaceId, database),
    eventsTabCounts(workspaceId, database),
  ])
  return { ...kept, counts, tabs }
}

/** Overview's figures and lists. */
export type EventsOverview = WeekOfViews & {
  comingThisWeek: number
  signUpsThisWeek: number
  signUpsWeekBefore: number
  /** Suggestions, the one thing on Events that waits for an answer. */
  waiting: number
  oldestWaiting: Date | null
  /** `tab` is the Events row's tab that lists it, where a press opens it. */
  mostViewed: { id: string; title: string; views: number; tab: EventListTab }[]
  filling: { id: string; title: string; startDate: string; taken: number; seats: number }[]
}

const DAY_MS = 24 * 60 * 60 * 1000

export async function eventsOverview(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<EventsOverview> {
  const clock = await siteClock(workspaceId, database, at)
  const today = clock.slice(0, 10)
  const live = and(
    eq(siteEvents.workspaceId, workspaceId),
    eq(siteEvents.status, "published"),
    notOverOn(siteEvents, clock)
  )
  const held = sql<number>`count(${eventSignUps.id})::int`
  const signUpsFrom = (days: number, until: Date) =>
    database
      .select({ total })
      .from(eventSignUps)
      .where(
        and(
          eq(eventSignUps.workspaceId, workspaceId),
          eq(eventSignUps.status, "confirmed"),
          gte(eventSignUps.createdAt, new Date(at.getTime() - days * DAY_MS)),
          lte(eventSignUps.createdAt, until)
        )
      )
  const [week, views, signUps, signUpsBefore, suggestions, viewed, filling] = await Promise.all([
    database
      .select({ total })
      .from(siteEvents)
      .where(and(live, lte(siteEvents.startDate, addDays(today, 6)))),
    weekOfViews(EVENT_PATH_PREFIX, workspaceId, [], database, at),
    signUpsFrom(7, at),
    signUpsFrom(14, new Date(at.getTime() - 7 * DAY_MS)),
    waitingEventSubmissions(workspaceId, database),
    listEvents(workspaceId, { sort: "views", direction: "desc", viewDays: 30, limit: 5 }, database),
    database
      .select({
        id: siteEvents.id,
        title: siteEvents.title,
        startDate: siteEvents.startDate,
        seats: siteEvents.seats,
        taken: held,
      })
      .from(siteEvents)
      .leftJoin(
        eventSignUps,
        and(eq(eventSignUps.eventId, siteEvents.id), inArray(eventSignUps.status, ["confirmed", "offered"]))
      )
      .where(and(live, eq(siteEvents.takesSignUps, true), isNotNull(siteEvents.seats)))
      .groupBy(siteEvents.id)
      .orderBy(desc(sql`${held}::float / nullif(${siteEvents.seats}, 0)`), asc(siteEvents.startDate))
      .limit(5),
  ])
  return {
    comingThisWeek: week[0]?.total ?? 0,
    ...views,
    signUpsThisWeek: signUps[0]?.total ?? 0,
    signUpsWeekBefore: signUpsBefore[0]?.total ?? 0,
    waiting: suggestions.total,
    oldestWaiting: suggestions.since,
    mostViewed: viewed.events
      .filter((event) => event.views > 0)
      .map((event) => ({ id: event.id, title: event.title, views: event.views, tab: event.tab })),
    filling: filling.map((row) => ({
      id: row.id,
      title: row.title,
      startDate: row.startDate,
      taken: row.taken,
      seats: row.seats ?? 0,
    })),
  }
}

/** One person on the Sign-ups row: who, for which event, and where they stand. */
export type SignUpRow = {
  id: string
  eventId: string
  eventTitle: string
  eventStart: string
  name: string
  email: string
  answer: string
  /** The event's own sign-up question, empty when it asks none. */
  question: string
  status: "confirmed" | "waiting" | "offered"
  /** The event has been and gone, by the site's clock. */
  over: boolean
  createdAt: Date
}

/**
 * Everyone signed up, or waiting for a seat, across the site's events,
 * newest first unless sorted. Searched by the person's name or email or the event's title.
 */
export async function listAllSignUps(
  workspaceId: string,
  options: {
    who: SignUpFilter
    search?: string
    sort?: SignUpSortColumn
    direction?: "asc" | "desc"
    limit: number
    offset: number
  },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ rows: SignUpRow[]; total: number; /** The site's day, "2026-12-29". */ today: string }> {
  const clock = await siteClock(workspaceId, database, at)
  const statuses =
    options.who === "coming"
      ? ["confirmed"]
      : options.who === "waiting"
        ? ["waiting", "offered"]
        : ["confirmed", "waiting", "offered"]
  const pattern = options.search?.trim() ? `%${options.search.trim()}%` : null
  const where = and(
    eq(eventSignUps.workspaceId, workspaceId),
    inArray(eventSignUps.status, statuses),
    pattern
      ? or(ilike(eventSignUps.name, pattern), ilike(eventSignUps.email, pattern), ilike(siteEvents.title, pattern))
      : undefined
  )
  const sort = options.sort ?? "when"
  const order = (options.direction ?? signUpSortDirection(sort)) === "asc" ? asc : desc
  const by = {
    person: [sql`lower(${eventSignUps.name})`],
    event: [sql`lower(${siteEvents.title})`, siteEvents.startDate],
    day: [siteEvents.startDate, siteEvents.startTime],
    status: [eventSignUps.status],
    when: [eventSignUps.createdAt],
  }[sort]
  const [rows, [count]] = await Promise.all([
    database
      .select({
        id: eventSignUps.id,
        eventId: eventSignUps.eventId,
        eventTitle: siteEvents.title,
        startDate: siteEvents.startDate,
        startTime: siteEvents.startTime,
        name: eventSignUps.name,
        email: eventSignUps.email,
        answer: eventSignUps.answer,
        question: siteEvents.signUpQuestion,
        status: eventSignUps.status,
        over: sql<boolean>`not (${notOverOn(siteEvents, clock)})`,
        createdAt: eventSignUps.createdAt,
      })
      .from(eventSignUps)
      .innerJoin(siteEvents, eq(siteEvents.id, eventSignUps.eventId))
      .where(where)
      .orderBy(...by.map((column) => order(column)), desc(eventSignUps.createdAt), asc(eventSignUps.id))
      .limit(options.limit)
      .offset(options.offset),
    database
      .select({ total })
      .from(eventSignUps)
      .innerJoin(siteEvents, eq(siteEvents.id, eventSignUps.eventId))
      .where(where),
  ])
  return {
    rows: rows.map(({ startDate, startTime, status, over, ...row }) => ({
      ...row,
      eventStart: `${startDate}T${startTime.slice(0, 5)}`,
      status: status as SignUpRow["status"],
      over: Boolean(over),
    })),
    total: count?.total ?? 0,
    today: clock.slice(0, 10),
  }
}

/** One featured event: featured by an admin for free, or a spot an owner paid for. */
export type FeaturedEventRow = FeaturedSpot & {
  eventId: string
  /** The date it happens next, "2026-11-19T15:00". */
  eventStart: string
}

/**
 * The site's featured events: the admin's free switch on a main event that is
 * not over, and every spot an owner paid for. "running" keeps paid spots that
 * are active and not past their end.
 */
export async function featuredEvents(
  workspaceId: string,
  options: SpotQuery,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ rows: FeaturedEventRow[]; total: number; /** The site's day, "2026-12-29". */ today: string }> {
  const clock = await siteClock(workspaceId, database, at)
  // Published and still to come, a repeat while any of its dates is: the
  // Events row's Upcoming rule, so a weekly event stays featured here.
  const toCome = eventTabFilters(clock, database).upcoming
  // A repeat shows the date it happens next, not its first night, as the
  // Events row's Date column does.
  const nextStart = nextStartOn(clock, database)
  const [admin, paid] = await Promise.all([
    database
      .select({
        id: siteEvents.id,
        title: siteEvents.title,
        status: siteEvents.status,
        nextStart,
        running: sql<boolean>`coalesce(${toCome}, false)`,
      })
      .from(siteEvents)
      .where(
        and(
          eq(siteEvents.workspaceId, workspaceId),
          eq(siteEvents.featured, true),
          isNull(siteEvents.seriesId),
          options.spots === "running" ? toCome : undefined
        )
      ),
    database
      .select({
        id: directoryFeaturedEntitlements.id,
        eventId: siteEvents.id,
        title: siteEvents.title,
        nextStart,
        startsAt: directoryFeaturedEntitlements.startsAt,
        endsAt: directoryFeaturedEntitlements.endsAt,
        status: directoryFeaturedEntitlements.status,
        revokedAt: directoryFeaturedEntitlements.revokedAt,
        amount: directoryFeaturedEntitlements.amountTotal,
        currency: directoryFeaturedEntitlements.currency,
        buyerEmail: customShellUsers.email,
        plan: directoryFeaturedPlans.name,
      })
      .from(directoryFeaturedEntitlements)
      .innerJoin(siteEvents, eq(siteEvents.id, directoryFeaturedEntitlements.eventId))
      .leftJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
      .leftJoin(directoryFeaturedPlans, eq(directoryFeaturedPlans.id, directoryFeaturedEntitlements.planId))
      .where(
        and(
          eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
          isNotNull(directoryFeaturedEntitlements.eventId),
          options.spots === "running"
            ? and(eq(directoryFeaturedEntitlements.status, "active"), sql`${directoryFeaturedEntitlements.endsAt} > ${at.toISOString()}::timestamptz`)
            : undefined
        )
      ),
  ])
  const found = pageOfSpots<FeaturedEventRow>(
    [
      ...admin.map((row) => ({
        ...FREE_SPOT,
        id: row.id,
        eventId: row.id,
        title: row.title,
        eventStart: row.nextStart,
        running: row.running,
        endedWords: row.running ? "" : row.status === "published" ? "The event is over" : "The event is a draft",
        endedAt: null,
      })),
      ...paid.map(({ nextStart: eventStart, status, revokedAt, ...row }) => {
        const running = status === "active" && row.endsAt > at
        const revoked = status === "revoked"
        return {
          ...row,
          kind: "paid" as const,
          eventStart,
          running,
          endedWords: running ? "" : revoked ? "An admin ended it" : "The event is over",
          endedAt: running ? null : revoked ? revokedAt : row.endsAt,
        }
      }),
    ],
    options
  )
  return { ...found, today: clock.slice(0, 10) }
}
