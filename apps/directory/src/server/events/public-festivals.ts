import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm"

import { listingShareImageVersion } from "@/lib/directory/listing-share-image"
import { DIRECTORY_SUGGESTION_MIN_LENGTH } from "@/lib/directory/public-search"
import { wallClockAt } from "@/lib/events/event-time"
import {
  festivalDatesText,
  festivalEventsText,
  type FestivalGroup,
  type PublicFestivalCard,
} from "@/lib/events/festivals"
import { searchSnippet, siteSearchPattern, type SiteSearchResult } from "@/lib/pages/site-search"
import type { SitemapEntry } from "@/server/app-options"
import { db, type CustomShellDb } from "@/server/db"
import type { PublicSite, VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { siteTimeZone } from "@/server/directory/settings"
import { festivalsArePublic, festivalSpans, publishedFestivalsOnSite } from "@/server/events/open-festivals"
import {
  readFestivalCalendarEvents,
  readFestivalEvents,
  type FestivalScheduleEvent,
} from "@/server/events/public"
import { eventFestivals } from "@/server/events/schema"

/**
 * What a visitor may read of a site's festivals (task events/38): published
 * ones only, on the visited site only, and of their events only the ones that
 * visitor could find anyway. Private and draft events are dropped by the one
 * filter in `listed-events.ts`, so neither shows as a row, a day or a number.
 *
 * The page reads leave the on/off switches to their endpoint, which asks
 * `festivalsAccessFor`. Search, the suggestions, the sitemap, the feed and the
 * share card are read by nobody signed in, so they ask `festivalsArePublic`
 * themselves and say nothing unless both pages are open to everyone.
 */

async function siteClock(siteId: string, at: Date, database: CustomShellDb) {
  const now = wallClockAt(await siteTimeZone(siteId, database), at)
  const [day = "", time = ""] = now.split("T")
  return { now, day, time }
}

/**
 * Whether a festival's page opens at this address. Asked when an old address
 * is followed, so a forward never lands on a draft.
 */
export async function festivalPageExists(
  siteId: string,
  slug: string,
  database: CustomShellDb = db
): Promise<boolean> {
  const [row] = await database
    .select({ id: eventFestivals.id })
    .from(eventFestivals)
    .where(and(publishedFestivalsOnSite(siteId), eq(eventFestivals.slug, slug)))
    .limit(1)
  return Boolean(row)
}

export type PublicFestival = {
  id: string
  title: string
  slug: string
  summary: string
  /** Plain text, where an empty line starts a new paragraph. */
  body: string
  coverImage: string
  /** "Jul 3 to 5", or null while nothing on its schedule can be shown. */
  dates: string | null
}

export type PublicFestivalPage = {
  site: PublicSite
  festival: PublicFestival
  /** Its events, soonest first, over or not. */
  events: FestivalScheduleEvent[]
  /** The zone the times are in, like 'America/Toronto'. */
  timeZone: string
  shareImageVersion: string
}

/** The first and last day of a schedule, or null when it holds nothing. */
function spanOf(events: { startDate: string; endDate: string | null }[]) {
  const first = events[0]
  if (!first) return null
  return {
    startDate: events.reduce((day, event) => (event.startDate < day ? event.startDate : day), first.startDate),
    endDate: events.reduce((day, event) => {
      const last = event.endDate ?? event.startDate
      return last > day ? last : day
    }, first.startDate),
  }
}

/** The share card's words, read by the page and by the card's own address. */
function festivalShareInput(
  site: VisitorSite,
  festival: { title: string; updatedAt: Date },
  dates: string | null,
  events: number
) {
  return {
    title: festival.title,
    kicker: ["Festival", dates, festivalEventsText(events)].filter(Boolean).join(" · "),
    siteName: site.name,
    accentColor: site.accentColor ?? "",
    updatedAt: festival.updatedAt,
  }
}

async function festivalAt(siteId: string, slug: string, database: CustomShellDb) {
  const [row] = await database
    .select()
    .from(eventFestivals)
    .where(and(publishedFestivalsOnSite(siteId), eq(eventFestivals.slug, slug)))
    .limit(1)
  return row ?? null
}

/**
 * One published festival's page, or null. Null covers no such address, a draft
 * and another site's festival alike. One whose events have all left still
 * opens, with an empty schedule, as a guide with nothing in it does.
 *
 * `today` is the site's own day, which decides whether the dates name a year.
 */
export function readPublicFestival(
  site: VisitorSite,
  slug: string,
  today: string,
  database: CustomShellDb = db
): Promise<PublicFestivalPage | null> {
  return cachedPublicDirectoryRead(
    site.id,
    "festival",
    { site: { name: site.name, url: site.url, accentColor: site.accentColor }, slug, today },
    async () => {
      const row = await festivalAt(site.id, slug, database)
      if (!row) return null
      const [events, timeZone] = await Promise.all([
        readFestivalEvents(site.id, row.id, database),
        siteTimeZone(site.id, database),
      ])
      const span = spanOf(events)
      const dates = span ? festivalDatesText(span, today) : null
      return {
        site: { name: site.name, url: site.url },
        festival: {
          id: row.id,
          title: row.title,
          slug: row.slug,
          summary: row.summary,
          body: row.body,
          coverImage: row.coverImage,
          dates,
        },
        events,
        timeZone,
        shareImageVersion: listingShareImageVersion(festivalShareInput(site, row, dates, events.length)),
      }
    }
  )
}

/** The most festivals the Festivals page draws. No site plans this many. */
const FESTIVALS_ON_THE_PAGE = 200

/**
 * The site's festivals as cards, in the order of the page: on now, coming up,
 * then past. Inside a group the featured ones come first, then the soonest, or
 * the latest for the past. One with no event to show is left out.
 *
 * `toCome` is the home page row: no past ones, and soonest first whether they
 * are featured or not, because the row stops at its own number.
 */
async function festivalCards(
  siteId: string,
  now: string,
  only: { toCome: boolean; limit: number },
  database: CustomShellDb
): Promise<PublicFestivalCard[]> {
  const [nowDay = "", nowTime = ""] = now.split("T")
  const spans = festivalSpans(siteId, nowDay, nowTime, database)
  const group = sql<FestivalGroup>`case
    when ${spans.toCome} = 0 then 'past'
    when ${spans.firstDay}::date <= ${nowDay}::date then 'on'
    else 'coming' end`
  const place = sql`case when ${spans.toCome} = 0 then 2 when ${spans.firstDay}::date <= ${nowDay}::date then 0 else 1 end`
  const rows = await database
    .select({
      id: spans.id,
      title: spans.title,
      slug: spans.slug,
      summary: spans.summary,
      coverImage: spans.coverImage,
      firstDay: spans.firstDay,
      lastDay: spans.lastDay,
      events: spans.events,
      group,
    })
    .from(spans)
    .where(only.toCome ? sql`${spans.toCome} > 0` : undefined)
    .orderBy(
      sql`${place}`,
      ...(only.toCome ? [] : [desc(spans.featured)]),
      sql`case when ${spans.toCome} = 0 then ${spans.firstDay} end desc nulls last`,
      asc(spans.firstDay),
      asc(spans.firstTime),
      asc(spans.id)
    )
    .limit(only.limit)
  return rows.map(({ firstDay, lastDay, ...row }) => ({
    ...row,
    dates: festivalDatesText({ startDate: firstDay, endDate: lastDay }, nowDay),
  }))
}

/** Every festival with something to show, for the Festivals page. */
export function readPublicFestivals(
  site: VisitorSite,
  now: string,
  database: CustomShellDb = db
): Promise<{ site: PublicSite; festivals: PublicFestivalCard[] }> {
  return cachedPublicDirectoryRead(
    site.id,
    "festivals",
    { site: { name: site.name, url: site.url }, now },
    async () => ({
      site: { name: site.name, url: site.url },
      festivals: await festivalCards(site.id, now, { toCome: false, limit: FESTIVALS_ON_THE_PAGE }, database),
    })
  )
}

/** The festivals on now and coming up, for a home page row. */
export function readUpcomingFestivals(
  site: VisitorSite,
  now: string,
  limit: number,
  database: CustomShellDb = db
): Promise<PublicFestivalCard[]> {
  return cachedPublicDirectoryRead(site.id, "upcoming-festivals", { now, limit }, () =>
    festivalCards(site.id, now, { toCome: true, limit }, database)
  )
}

/** How long a festival stays in the sitemap after its last day, as an event does. */
const PAST_FESTIVAL_SITEMAP_DAYS = 30

/** Festivals for the sitemap, while the Festivals page is public. */
export async function festivalSitemapEntries(
  siteId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<SitemapEntry[]> {
  if (!(await festivalsArePublic(siteId, database))) return []
  const { day, time } = await siteClock(siteId, at, database)
  const spans = festivalSpans(siteId, day, time, database)
  const rows = await database
    .select({ slug: spans.slug, updatedAt: spans.updatedAt })
    .from(spans)
    .where(sql`${spans.lastDay}::date >= ${day}::date - ${PAST_FESTIVAL_SITEMAP_DAYS}::int`)
    .orderBy(asc(spans.slug))
  return rows.map((row) => ({ path: `/festivals/${row.slug}`, updatedAt: row.updatedAt }))
}

/** Published festivals contributed to the shell's whole-site search. */
export async function festivalSearchResults(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<SiteSearchResult[]> {
  const query = rawQuery.trim()
  if (!query || limit < 1) return []
  if (!(await festivalsArePublic(siteId, database))) return []

  const { day, time } = await siteClock(siteId, at, database)
  const spans = festivalSpans(siteId, day, time, database)
  const pattern = siteSearchPattern(query)
  const rows = await database
    .select({
      title: spans.title,
      slug: spans.slug,
      summary: spans.summary,
      firstDay: spans.firstDay,
      lastDay: spans.lastDay,
    })
    .from(spans)
    .where(or(ilike(spans.title, pattern), ilike(spans.summary, pattern)))
    .orderBy(desc(ilike(spans.title, pattern)), asc(spans.title), asc(spans.id))
    .limit(limit)
  return rows.map((row) => ({
    type: "Festival",
    title: row.title,
    snippet: [
      festivalDatesText({ startDate: row.firstDay, endDate: row.lastDay }, day),
      searchSnippet(row.summary, query),
    ]
      .filter(Boolean)
      .join(" · "),
    path: `/festivals/${row.slug}`,
  }))
}

/** One festival the directory's search box offers as somebody types. */
export type FestivalSuggestion = { title: string; slug: string; dates: string }

/** The festivals the search box offers: ones not over yet, soonest first. */
export async function readFestivalSuggestions(
  siteId: string,
  rawQuery: string,
  at: Date,
  limit: number,
  database: CustomShellDb = db
): Promise<FestivalSuggestion[]> {
  const query = rawQuery.trim()
  if (query.length < DIRECTORY_SUGGESTION_MIN_LENGTH) return []
  if (!(await festivalsArePublic(siteId, database))) return []

  const { day, time } = await siteClock(siteId, at, database)
  const spans = festivalSpans(siteId, day, time, database)
  const pattern = siteSearchPattern(query)
  const rows = await database
    .select({ title: spans.title, slug: spans.slug, firstDay: spans.firstDay, lastDay: spans.lastDay })
    .from(spans)
    .where(and(sql`${spans.toCome} > 0`, or(ilike(spans.title, pattern), ilike(spans.summary, pattern))))
    .orderBy(asc(spans.firstDay), asc(spans.firstTime), asc(spans.id))
    .limit(limit)
  return rows.map((row) => ({
    title: row.title,
    slug: row.slug,
    dates: festivalDatesText({ startDate: row.firstDay, endDate: row.lastDay }, day),
  }))
}

/** The newest festivals for the feed, by the day each was first published. */
export async function newestFestivalsForFeed(
  siteId: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ title: string; slug: string; summary: string; dates: string; publishedAt: Date }[]> {
  if (!(await festivalsArePublic(siteId, database))) return []
  const { day, time } = await siteClock(siteId, at, database)
  const spans = festivalSpans(siteId, day, time, database)
  const rows = await database
    .select()
    .from(spans)
    .orderBy(desc(spans.publishedAt), asc(spans.id))
    .limit(limit)
  return rows.map((row) => ({
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    dates: festivalDatesText({ startDate: row.firstDay, endDate: row.lastDay }, day),
    // A published festival always has one; the check in 0183 says so.
    publishedAt: row.publishedAt ?? row.updatedAt,
  }))
}

/**
 * What the drawn share card says for a published festival, or null. Read by
 * the card's own address, which a link preview fetches without signing in.
 */
export async function festivalShareInputFor(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb = db,
  at: Date = new Date()
) {
  if (!(await festivalsArePublic(site.id, database))) return null
  const row = await festivalAt(site.id, slug, database)
  if (!row) return null
  const [events, { day }] = await Promise.all([
    readFestivalEvents(site.id, row.id, database),
    siteClock(site.id, at, database),
  ])
  const span = spanOf(events)
  return festivalShareInput(site, row, span ? festivalDatesText(span, day) : null, events.length)
}

/** Everything "Add all to calendar" writes, or null when no such festival is published. */
export async function readFestivalCalendar(siteId: string, slug: string, database: CustomShellDb = db) {
  const row = await festivalAt(siteId, slug, database)
  if (!row) return null
  const [events, timeZone] = await Promise.all([
    readFestivalCalendarEvents(siteId, row.id, database),
    siteTimeZone(siteId, database),
  ])
  return { title: row.title, slug: row.slug, timeZone, events }
}
