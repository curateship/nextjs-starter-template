import { type BulkChange, countBulkChange } from "@/lib/bulk-change"
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm"

import { copyName } from "@/lib/directory/copy-name"
import { slugFromTitle } from "@/lib/directory/slugs"
import {
  toClock,
  wallClockAt,
  type EventWhen,
} from "@/lib/events/event-time"
import {
  FESTIVAL_EVENT_CHOICES,
  festivalDatesText,
  festivalPublishProblem,
  MAX_FESTIVAL_BODY,
  MAX_FESTIVAL_EVENTS,
  MAX_FESTIVAL_SUMMARY,
  MAX_FESTIVAL_TITLE,
  type FestivalSortColumn,
  type FestivalStatus,
} from "@/lib/events/festivals"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  forgetAddressesOf,
  releaseAddress,
  saveKeepingOldAddress,
} from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryListings } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import {
  firstFreeSlug as firstFreeSlugRule,
  requireFreeSlug as requireFreeSlugRule,
} from "@/server/directory/slug-rules"
import { listingOfEvent, livePlaceName } from "@/server/events/place"
import { eventFestivals, siteEvents } from "@/server/events/schema"

/**
 * Festivals as the admin works on them: Admin → Events → Festivals (task
 * events/38). A festival is one page that gathers many events, and the only
 * thing joining the two is `events.festival_id`.
 *
 * Three rules sit here rather than in a screen:
 *
 * - **An event is in one festival at most.** Moving one out of another
 *   festival has to be agreed to first, whoever asks.
 * - **Joining never goes through the event's own save.** That save marks one
 *   date of a repeat as changed on its own, and joining a festival must not
 *   stop a date following its main event.
 * - **On a repeat's main event the festival means that one date**, the first.
 *   No other date joins with it.
 *
 * What a visitor reads is in `public-festivals.ts`.
 */

export type EventFestival = {
  id: string
  title: string
  slug: string
  summary: string
  body: string
  coverImage: string
  status: FestivalStatus
  featured: boolean
  publishedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

/** A row on the Festivals list. */
export type FestivalSummary = Omit<EventFestival, "body"> & {
  /** "Jul 3 to 5", or null while no event in it is published and public. */
  dates: string | null
  /** Every event in it. */
  events: number
  /** How many of those Events has a row for. A repeat's later dates are under its first one there. */
  listed: number
  /** How many of those a visitor sees. */
  shown: number
}

/** One event on the open festival's Events card. */
export type FestivalEvent = EventWhen & {
  id: string
  title: string
  placeName: string
  status: "draft" | "published"
  visibility: "public" | "private"
}

export type FestivalForEdit = {
  festival: EventFestival
  /** Its events, soonest first. */
  events: FestivalEvent[]
  /** The site's today, "2026-12-26", which the dates' year is read against. */
  today: string
}

/** A festival to pick, on an event's record and in Select. */
export type FestivalChoice = { id: string; title: string }

/** An event "Add an event" offers. Each date of a repeat is one of its own. */
export type FestivalEventChoice = FestivalEvent & {
  /** The festival it is in now, or null. */
  festival: FestivalChoice | null
}

const FESTIVAL_NOUN = { one: "festival", many: "festivals" }
const GONE = "That festival no longer exists."

type FestivalRow = typeof eventFestivals.$inferSelect

function toFestival(row: FestivalRow): EventFestival {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    body: row.body,
    coverImage: row.coverImage,
    status: row.status === "published" ? "published" : "draft",
    featured: row.featured,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function cleanTitle(raw: string): string {
  const title = raw.trim().slice(0, MAX_FESTIVAL_TITLE)
  if (!title) throw new Error("A festival needs a title.")
  return title
}

const onSite = (workspaceId: string, id: string) =>
  and(eq(eventFestivals.id, id), eq(eventFestivals.workspaceId, workspaceId))

async function slugIsTaken(
  workspaceId: string,
  slug: string,
  exceptId: string | null,
  database: CustomShellDb
): Promise<boolean> {
  const [row] = await database
    .select({ id: eventFestivals.id })
    .from(eventFestivals)
    .where(
      and(
        eq(eventFestivals.workspaceId, workspaceId),
        eq(eventFestivals.slug, slug),
        exceptId ? ne(eventFestivals.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

async function siteToday(workspaceId: string, database: CustomShellDb) {
  return wallClockAt(await siteTimeZone(workspaceId, database), new Date()).slice(0, 10)
}

/** What each festival on the site holds: its events, the ones shown, and their days. */
function heldBy(workspaceId: string, database: CustomShellDb) {
  const shown = sql`${siteEvents.status} = 'published' and ${siteEvents.visibility} = 'public'`
  return database
    .select({
      festivalId: siteEvents.festivalId,
      events: sql<number>`count(*)::int`.as("held_events"),
      listed: sql<number>`(count(*) filter (where ${siteEvents.seriesId} is null))::int`.as("held_listed"),
      shown: sql<number>`(count(*) filter (where ${shown}))::int`.as("held_shown"),
      firstDay: sql<
        string | null
      >`(min(${siteEvents.startDate}) filter (where ${shown}))::text`.as("held_first_day"),
      lastDay: sql<
        string | null
      >`(max(coalesce(${siteEvents.endDate}, ${siteEvents.startDate})) filter (where ${shown}))::text`.as(
        "held_last_day"
      ),
    })
    .from(siteEvents)
    .where(and(eq(siteEvents.workspaceId, workspaceId), isNotNull(siteEvents.festivalId)))
    .groupBy(siteEvents.festivalId)
    .as("held")
}

/** Which festivals a list shows: the site's own, always, narrowed by the search and the filters. */
const festivalListWhere = (workspaceId: string, { search: typed, status }: { search?: string; status?: FestivalStatus }) => {
  const search = typed?.trim()
  return and(
    eq(eventFestivals.workspaceId, workspaceId),
    search
      ? or(ilike(eventFestivals.title, siteSearchPattern(search)), ilike(eventFestivals.slug, siteSearchPattern(search)))
      : undefined,
    status ? eq(eventFestivals.status, status) : undefined
  )
}

/** Every festival the search and the filters find, over all the pages, for Select. */
export async function matchingFestivalIds(
  workspaceId: string,
  query: { search?: string; status?: FestivalStatus },
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database.select({ id: eventFestivals.id }).from(eventFestivals).where(festivalListWhere(workspaceId, query))
  return rows.map((row) => row.id)
}

/** How many festivals each of Filter's choices would leave. */
export async function festivalFilterCounts(
  workspaceId: string,
  query: { search?: string },
  database: CustomShellDb = db
): Promise<Record<"status", Record<string, number>>> {
  const rows = await database
    .select({ status: eventFestivals.status, total: count() })
    .from(eventFestivals)
    .where(festivalListWhere(workspaceId, { search: query.search }))
    .groupBy(eventFestivals.status)
  return { status: Object.fromEntries(rows.map((row) => [row.status, row.total])) }
}

export async function listFestivals(
  workspaceId: string,
  options: {
    search?: string
    status?: FestivalStatus
    sort?: FestivalSortColumn
    direction?: "asc" | "desc"
    limit?: number
    offset?: number
  } = {},
  database: CustomShellDb = db
): Promise<{ festivals: FestivalSummary[]; total: number }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const where = festivalListWhere(workspaceId, options)
  const held = heldBy(workspaceId, database)
  const sort = options.sort ?? "dates"
  const column = {
    title: sql`${eventFestivals.title}`,
    status: sql`${eventFestivals.status}`,
    events: sql`coalesce(${held.events}, 0)`,
    dates: sql`${held.firstDay}`,
  }[sort]
  // A festival with no dates yet is last either way round, after the ones that have them.
  const order =
    options.direction === "asc" ? sql`${column} asc nulls last` : sql`${column} desc nulls last`

  const [rows, [countRow], today] = await Promise.all([
    database
      .select({
        festival: eventFestivals,
        events: held.events,
        listed: held.listed,
        shown: held.shown,
        firstDay: held.firstDay,
        lastDay: held.lastDay,
      })
      .from(eventFestivals)
      .leftJoin(held, eq(held.festivalId, eventFestivals.id))
      .where(where)
      // The id breaks ties, so a page boundary cannot show a festival twice.
      .orderBy(order, asc(eventFestivals.id))
      .limit(limit)
      .offset(offset),
    database.select({ total: count() }).from(eventFestivals).where(where),
    siteToday(workspaceId, database),
  ])

  return {
    festivals: rows.map((row) => {
      const { body: _body, ...festival } = toFestival(row.festival)
      return {
        ...festival,
        dates:
          row.firstDay && row.lastDay
            ? festivalDatesText({ startDate: row.firstDay, endDate: row.lastDay }, today)
            : null,
        events: row.events ?? 0,
        listed: row.listed ?? 0,
        shown: row.shown ?? 0,
      }
    }),
    total: countRow?.total ?? 0,
  }
}

/** Every festival on the site to pick from, A to Z. */
export async function festivalChoices(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<FestivalChoice[]> {
  return database
    .select({ id: eventFestivals.id, title: eventFestivals.title })
    .from(eventFestivals)
    .where(eq(eventFestivals.workspaceId, workspaceId))
    .orderBy(asc(eventFestivals.title), asc(eventFestivals.id))
}

const festivalEventColumns = {
  id: siteEvents.id,
  title: siteEvents.title,
  startDate: siteEvents.startDate,
  startTime: siteEvents.startTime,
  endDate: siteEvents.endDate,
  endTime: siteEvents.endTime,
  placeName: livePlaceName,
  status: siteEvents.status,
  visibility: siteEvents.visibility,
}

function toFestivalEvent(row: {
  id: string
  title: string
  startDate: string
  startTime: string
  endDate: string | null
  endTime: string | null
  placeName: string
  status: string
  visibility: string
}): FestivalEvent {
  return {
    id: row.id,
    title: row.title,
    startDate: row.startDate,
    startTime: toClock(row.startTime),
    endDate: row.endDate,
    endTime: row.endTime ? toClock(row.endTime) : null,
    placeName: row.placeName,
    status: row.status === "published" ? "published" : "draft",
    visibility: row.visibility === "private" ? "private" : "public",
  }
}

/** One festival with its events, or null when it is not on this site. */
export async function findFestivalForEdit(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<FestivalForEdit | null> {
  const [row] = await database
    .select()
    .from(eventFestivals)
    .where(onSite(workspaceId, id))
    .limit(1)
  if (!row) return null

  const [events, today] = await Promise.all([
    database
      .select(festivalEventColumns)
      .from(siteEvents)
      .leftJoin(directoryListings, listingOfEvent)
      .where(and(eq(siteEvents.workspaceId, workspaceId), eq(siteEvents.festivalId, id)))
      .orderBy(asc(siteEvents.startDate), asc(siteEvents.startTime), asc(siteEvents.id)),
    siteToday(workspaceId, database),
  ])
  return { festival: toFestival(row), events: events.map(toFestivalEvent), today }
}

/** A new festival: a title, a free address from it, born a draft and empty. */
export async function createFestival(
  workspaceId: string,
  input: { title: string },
  database: CustomShellDb = db
): Promise<EventFestival> {
  return insertFestival(workspaceId, { title: cleanTitle(input.title) }, database)
}

/** The one way a festival is made, new or copied. */
async function insertFestival(
  workspaceId: string,
  values: { title: string; summary?: string; body?: string; coverImage?: string },
  database: CustomShellDb
): Promise<EventFestival> {
  const slug = await firstFreeSlugRule(
    // A title with nothing an address can hold, like one in Chinese, still gets one.
    slugFromTitle(values.title) || "festival",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    FESTIVAL_NOUN
  )
  const at = now()
  return database.transaction(async (tx) => {
    const [row] = await tx
      .insert(eventFestivals)
      .values({ id: uuid(), workspaceId, ...values, slug, createdAt: at, updatedAt: at })
      .returning()
    if (!row) throw new Error("The festival was not created.")
    await releaseAddress(tx, workspaceId, "festival", [row.slug])
    return toFestival(row)
  })
}

/**
 * Next year's festival to start from: the words and the cover, a fresh
 * address, a draft, not featured, and none of the events.
 */
export async function duplicateFestival(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<EventFestival> {
  const [source] = await database
    .select()
    .from(eventFestivals)
    .where(onSite(workspaceId, id))
    .limit(1)
  if (!source) throw new Error(GONE)
  return insertFestival(
    workspaceId,
    {
      title: copyName(source.title, MAX_FESTIVAL_TITLE),
      summary: source.summary,
      body: source.body,
      coverImage: source.coverImage,
    },
    database
  )
}

/** How many of a festival's events its page shows. */
async function shownInFestival(festivalId: string, tx: CustomShellDb): Promise<number> {
  const [row] = await tx
    .select({ shown: count() })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.festivalId, festivalId),
        eq(siteEvents.status, "published"),
        eq(siteEvents.visibility, "public")
      )
    )
  return row?.shown ?? 0
}

/** Saves what was typed on the open festival. Its events have doors of their own below. */
export async function updateFestival(
  workspaceId: string,
  id: string,
  input: {
    title?: string
    slug?: string
    summary?: string
    body?: string
    coverImage?: string
    status?: FestivalStatus
    featured?: boolean
  },
  database: CustomShellDb = db
): Promise<EventFestival> {
  const at = now()
  const values: Partial<typeof eventFestivals.$inferInsert> = { updatedAt: at }
  if (input.title !== undefined) values.title = cleanTitle(input.title)
  if (input.slug !== undefined) {
    const slug = input.slug.trim()
    await requireFreeSlugRule(
      slug,
      (candidate) => slugIsTaken(workspaceId, candidate, id, database),
      FESTIVAL_NOUN
    )
    values.slug = slug
  }
  if (input.summary !== undefined) values.summary = input.summary.trim().slice(0, MAX_FESTIVAL_SUMMARY)
  if (input.body !== undefined) values.body = input.body.trim().slice(0, MAX_FESTIVAL_BODY)
  if (input.coverImage !== undefined) values.coverImage = input.coverImage.trim().slice(0, 600)
  if (input.featured !== undefined) values.featured = input.featured
  if (input.status !== undefined) values.status = input.status

  const row = await database.transaction((tx) =>
    saveKeepingOldAddress(
      tx,
      { siteId: workspaceId, kind: "festival", changesAddress: input.slug !== undefined },
      async (inner) => {
        const [before] = await inner
          .select({ slug: eventFestivals.slug })
          .from(eventFestivals)
          .where(onSite(workspaceId, id))
        return before?.slug ?? null
      },
      async (inner) => {
        const [before] = await inner
          .select({ status: eventFestivals.status })
          .from(eventFestivals)
          .where(onSite(workspaceId, id))
          .for("update")
        // Counted here, not trusted from the screen, which may be a minute
        // old. One already public stays up when its last event leaves.
        if (before?.status === "draft" && input.status === "published") {
          const problem = festivalPublishProblem(await shownInFestival(id, inner))
          if (problem) throw new Error(problem)
        }
        const [updated] = await inner
          .update(eventFestivals)
          .set({
            ...values,
            // The first publish dates the festival; later ones keep that date.
            ...(input.status === "published"
              ? {
                  publishedAt: sql`coalesce(${eventFestivals.publishedAt}, ${at.toISOString()}::timestamptz)`,
                }
              : {}),
          })
          .where(onSite(workspaceId, id))
          .returning()
        return updated
      }
    )
  )
  if (!row) throw new Error(GONE)
  clearPublicDirectoryCache(workspaceId)
  return toFestival(row)
}

/** Publishes or unpublishes several. One with no event to show stays a draft, and is named. */
export async function setFestivalsStatus(
  workspaceId: string,
  ids: string[],
  status: FestivalStatus,
  database: CustomShellDb = db
): Promise<BulkChange> {
  const rows = await database
    .select({ id: eventFestivals.id, status: eventFestivals.status })
    .from(eventFestivals)
    .where(and(eq(eventFestivals.workspaceId, workspaceId), inArray(eventFestivals.id, ids)))
  const same = rows.filter((row) => row.status === status).map((row) => row.id)
  const done: string[] = []
  const refused: BulkChange["kept"] = []
  for (const { id } of rows.filter((row) => row.status !== status)) {
    try {
      await updateFestival(workspaceId, id, { status }, database)
      done.push(id)
    } catch (error) {
      if (!(error instanceof Error) || error.message !== festivalPublishProblem(0)) throw error
      refused.push({ id, reason: "it has no event that is published and public" })
    }
  }
  const { kept: gone } = countBulkChange(ids, done, [...same, ...refused.map((each) => each.id)])
  return { done, same, kept: [...refused, ...gone] }
}

/**
 * One request for the whole selection; `kept` is what was already gone. The
 * events stay: the database empties their link, and they go back to being
 * listed on their own.
 */
export async function deleteFestivals(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (ids.length === 0) return { done: [], kept: [] }
  const deleted = await database.transaction(async (tx) => {
    const rows = await tx
      .delete(eventFestivals)
      .where(and(eq(eventFestivals.workspaceId, workspaceId), inArray(eventFestivals.id, ids)))
      .returning({ id: eventFestivals.id, slug: eventFestivals.slug })
    // A deleted festival's old addresses stop forwarding.
    await forgetAddressesOf(
      tx,
      workspaceId,
      "festival",
      rows.map((row) => row.slug)
    )
    return rows
  })
  const done = deleted.map((row) => row.id)
  if (done.length) clearPublicDirectoryCache(workspaceId)
  const doneSet = new Set(done)
  return { done, kept: ids.filter((id) => !doneSet.has(id)) }
}

/**
 * The events "Add an event" offers: the ones to come first, soonest first,
 * then the ones that are over, newest first. Every date of a repeat is its
 * own result, the first one too, because a show from Friday to Sunday needs
 * its Friday. With nothing typed, the festival's own events are left out; a
 * search finds them, so somebody looking for one is told it is already in.
 */
export async function searchEventsForFestival(
  workspaceId: string,
  festivalId: string,
  rawQuery: string,
  database: CustomShellDb = db
): Promise<FestivalEventChoice[]> {
  const query = rawQuery.trim()
  const today = await siteToday(workspaceId, database)
  const isOver = sql`coalesce(${siteEvents.endDate}, ${siteEvents.startDate}) < ${today}::date`
  const rows = await database
    .select({
      ...festivalEventColumns,
      festivalId: eventFestivals.id,
      festivalTitle: eventFestivals.title,
    })
    .from(siteEvents)
    .leftJoin(directoryListings, listingOfEvent)
    .leftJoin(eventFestivals, eq(eventFestivals.id, siteEvents.festivalId))
    .where(
      and(
        eq(siteEvents.workspaceId, workspaceId),
        query
          ? ilike(siteEvents.title, siteSearchPattern(query))
          : or(isNull(siteEvents.festivalId), ne(siteEvents.festivalId, festivalId))
      )
    )
    .orderBy(
      sql`${isOver}`,
      sql`case when ${isOver} then null else ${siteEvents.startDate} + ${siteEvents.startTime} end asc`,
      desc(siteEvents.startDate),
      desc(siteEvents.startTime),
      asc(siteEvents.id)
    )
    .limit(FESTIVAL_EVENT_CHOICES)
  return rows.map(({ festivalId: inId, festivalTitle, ...row }) => ({
    ...toFestivalEvent(row),
    festival: inId && festivalTitle !== null ? { id: inId, title: festivalTitle } : null,
  }))
}

/** What came of asking for events to join a festival. */
export type FestivalJoin =
  | { kind: "added"; ids: string[] }
  /**
   * Nothing was written, because something has to be said first: an event
   * would leave another festival, or a repeating event is left out.
   */
  | {
      kind: "asks"
      festival: FestivalChoice
      /** The events that would join, in the order they were asked for. */
      joining: { id: string; title: string }[]
      /** The ones among them that would leave another festival, and which. */
      moving: { title: string; from: string }[]
      /** Repeating events that are left out. Each of their dates joins by itself. */
      repeats: { id: string; title: string }[]
    }

/**
 * Puts events into a festival. An event already in another one is moved only
 * with `agreed`; without it the answer says what would move, so the admin can
 * be asked. `fromSelect` is Select on the Events row, whose rows are main
 * events: a repeating one is left out there, because its row stands for the
 * whole repeat and the link would only ever mean its first date.
 */
export async function addEventsToFestival(
  workspaceId: string,
  festivalId: string,
  eventIds: string[],
  options: { agreed?: boolean; fromSelect?: boolean } = {},
  database: CustomShellDb = db
): Promise<FestivalJoin> {
  const wanted = [...new Set(eventIds)]
  const answer = await database.transaction(async (tx): Promise<FestivalJoin> => {
    // Held until the end, so two adds at once cannot both pass the limit.
    const [festival] = await tx
      .select({ id: eventFestivals.id, title: eventFestivals.title })
      .from(eventFestivals)
      .where(onSite(workspaceId, festivalId))
      .for("update")
    if (!festival) throw new Error(GONE)

    const found = wanted.length
      ? await tx
          .select({
            id: siteEvents.id,
            title: siteEvents.title,
            festivalId: siteEvents.festivalId,
            from: eventFestivals.title,
            repeats: sql<boolean>`(${siteEvents.repeatRule} is not null or exists (
              select 1 from events later where later.series_id = ${siteEvents.id}
            ))`,
          })
          .from(siteEvents)
          .leftJoin(eventFestivals, eq(eventFestivals.id, siteEvents.festivalId))
          .where(and(eq(siteEvents.workspaceId, workspaceId), inArray(siteEvents.id, wanted)))
      : []
    // An event from another site, or one deleted since, is not found here.
    if (found.length === 0) throw new Error("That event is not on this site any more.")

    const inOrder = wanted.flatMap((id) => found.filter((row) => row.id === id))
    const repeats = options.fromSelect ? inOrder.filter((row) => row.repeats) : []
    const joining = inOrder.filter((row) => row.festivalId !== festivalId && !repeats.includes(row))
    const moving = joining.flatMap((row) => (row.from === null ? [] : [{ title: row.title, from: row.from }]))
    if (!options.agreed && (moving.length || repeats.length)) {
      return {
        kind: "asks",
        festival,
        joining: joining.map(({ id, title }) => ({ id, title })),
        moving,
        repeats: repeats.map(({ id, title }) => ({ id, title })),
      }
    }
    if (joining.length === 0) return { kind: "added", ids: [] }

    const [held] = await tx
      .select({ events: count() })
      .from(siteEvents)
      .where(eq(siteEvents.festivalId, festivalId))
    if ((held?.events ?? 0) + joining.length > MAX_FESTIVAL_EVENTS) {
      throw new Error(`A festival holds up to ${MAX_FESTIVAL_EVENTS} events. ${festival.title} has ${held?.events ?? 0} already.`)
    }
    const ids = joining.map((row) => row.id)
    await tx
      .update(siteEvents)
      .set({ festivalId })
      .where(and(eq(siteEvents.workspaceId, workspaceId), inArray(siteEvents.id, ids)))
    const left = joining.flatMap((row) => (row.festivalId ? [row.festivalId] : []))
    await touch(workspaceId, [festivalId, ...left], tx)
    return { kind: "added", ids }
  })
  if (answer.kind === "added" && answer.ids.length) clearPublicDirectoryCache(workspaceId)
  return answer
}

/** Takes an event out of whichever festival it is in. The event itself is not changed. */
export async function takeEventOutOfFestival(
  workspaceId: string,
  eventId: string,
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    const thisEvent = and(eq(siteEvents.id, eventId), eq(siteEvents.workspaceId, workspaceId))
    const [event] = await tx.select({ festivalId: siteEvents.festivalId }).from(siteEvents).where(thisEvent)
    if (!event) throw new Error("That event is not on this site any more.")
    if (!event.festivalId) return
    await tx.update(siteEvents).set({ festivalId: null }).where(thisEvent)
    await touch(workspaceId, [event.festivalId], tx)
  })
  clearPublicDirectoryCache(workspaceId)
}

/** Its page changed with its events, so the sitemap and the share card see a new day. */
async function touch(workspaceId: string, ids: string[], tx: CustomShellDb): Promise<void> {
  await tx
    .update(eventFestivals)
    .set({ updatedAt: now() })
    .where(and(eq(eventFestivals.workspaceId, workspaceId), inArray(eventFestivals.id, [...new Set(ids)])))
}

/** The festival of an event, and of each of its later dates, for the event's record. */
export type EventFestivals = {
  choices: FestivalChoice[]
  /** The event's own. On a repeat's main event this is its first date's. */
  festivalId: string | null
  /** By event id, for the Later dates tab of a repeating event. */
  dates: Record<string, string | null>
}

export async function festivalsForEvent(
  workspaceId: string,
  eventId: string,
  database: CustomShellDb = db
): Promise<EventFestivals> {
  const [choices, rows] = await Promise.all([
    festivalChoices(workspaceId, database),
    database
      .select({ id: siteEvents.id, festivalId: siteEvents.festivalId })
      .from(siteEvents)
      .where(
        and(
          eq(siteEvents.workspaceId, workspaceId),
          or(eq(siteEvents.id, eventId), eq(siteEvents.seriesId, eventId))
        )
      ),
  ])
  const byId = Object.fromEntries(rows.map((row) => [row.id, row.festivalId]))
  const { [eventId]: own = null, ...dates } = byId
  return { choices, festivalId: own, dates }
}

export async function countFestivals(workspaceId: string, database: CustomShellDb = db): Promise<number> {
  const [row] = await database
    .select({ total: count() })
    .from(eventFestivals)
    .where(eq(eventFestivals.workspaceId, workspaceId))
  return row?.total ?? 0
}
