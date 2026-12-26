import { and, eq, exists, inArray, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { lastDayOfEvent, listedEventsOnSite, notOverAt } from "@/server/events/listed-events"
import { eventFestivals, siteEvents } from "@/server/events/schema"

/**
 * Which festivals a visitor can open, and what their events say about them.
 * The Events page's reads in `public.ts` and the festivals' own in
 * `public-festivals.ts` both start here, so neither loads the other.
 */

/**
 * Whether this visitor may open festivals: "everyone", "members" when they are
 * signed in and one of the two pages is kept for members, and null otherwise.
 * The Festivals page and the Events page both have to be open, because every
 * line on a festival leads to an event's page.
 */
export async function festivalsAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<"everyone" | "members" | null> {
  const pages = await Promise.all([
    readPageVisibility(siteId, "/festivals", database),
    readPageVisibility(siteId, "/events", database),
  ])
  if (pages.includes("off")) return null
  if (!pages.includes("members")) return "everyone"
  return (await isSignedIn()) ? "members" : null
}

/** Whether festivals may be advertised to somebody who is not signed in. */
export async function festivalsArePublic(siteId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await festivalsAccessFor(siteId, async () => false, database)) === "everyone"
}

/** Published, on this site. A draft festival is in no list and has no page. */
export function publishedFestivalsOnSite(siteId: string) {
  return and(eq(eventFestivals.workspaceId, siteId), eq(eventFestivals.status, "published"))
}

/**
 * Every published festival on the site with at least one event a visitor can
 * find, and what its events say about it: its first and last day, how many
 * there are, and how many are not over yet. One row each, to join on.
 *
 * Only listed events count, so a private event's day never shows through a
 * festival's dates or its number. Nothing here narrows by what a visitor
 * picked: a festival's dates are its own whichever filter is on.
 */
export function festivalSpans(
  siteId: string,
  nowDay: string,
  nowTime: string,
  database: CustomShellDb
) {
  return database
    .select({
      id: eventFestivals.id,
      title: eventFestivals.title,
      slug: eventFestivals.slug,
      summary: eventFestivals.summary,
      coverImage: eventFestivals.coverImage,
      featured: eventFestivals.featured,
      publishedAt: eventFestivals.publishedAt,
      updatedAt: eventFestivals.updatedAt,
      firstDay: sql<string>`min(${siteEvents.startDate})::text`.as("first_day"),
      /** When its first event starts, which places it among that day's events. */
      firstTime: sql<string>`(array_agg(${siteEvents.startTime} order by ${siteEvents.startDate}, ${siteEvents.startTime}, ${siteEvents.id}))[1]::text`.as(
        "first_time"
      ),
      lastDay: sql<string>`max(${lastDayOfEvent})::text`.as("last_day"),
      events: sql<number>`count(*)::int`.as("span_events"),
      /** Zero once its last event is over, which is when the festival is. */
      toCome: sql<number>`(count(*) filter (where ${notOverAt(nowDay, nowTime)}))::int`.as("span_to_come"),
    })
    .from(eventFestivals)
    .innerJoin(siteEvents, eq(siteEvents.festivalId, eventFestivals.id))
    .where(and(publishedFestivalsOnSite(siteId), listedEventsOnSite(siteId)))
    .groupBy(eventFestivals.id)
    .as("festival_spans")
}

/** "Part of Taste of Toronto", on one of its events. */
export type PartOfFestival = { title: string; slug: string }

/**
 * The festival each of these events is part of, by event id. Only a published
 * festival with an event to show, the same ones that have a line on the Events
 * page. Whether this visitor may open festivals at all is the caller's to ask.
 */
export async function festivalNamesFor(
  siteId: string,
  eventIds: string[],
  database: CustomShellDb = db
): Promise<Map<string, PartOfFestival>> {
  const ids = [...new Set(eventIds)]
  if (ids.length === 0) return new Map()
  const member = alias(siteEvents, "member")
  const rows = await database
    .select({ eventId: member.id, title: eventFestivals.title, slug: eventFestivals.slug })
    .from(member)
    .innerJoin(eventFestivals, eq(eventFestivals.id, member.festivalId))
    .where(
      and(
        eq(member.workspaceId, siteId),
        inArray(member.id, ids),
        publishedFestivalsOnSite(siteId),
        exists(
          database
            .select({ one: sql`1` })
            .from(siteEvents)
            .where(and(listedEventsOnSite(siteId), eq(siteEvents.festivalId, eventFestivals.id)))
        )
      )
    )
  return new Map(rows.map(({ eventId, ...festival }) => [eventId, festival]))
}

/**
 * The cards with their festival's name, for a visitor who may open it.
 *
 * Added after the public pages' cache and never inside it: those answers are
 * shared by everybody, and a members-only Festivals page is open to one
 * visitor and shut to the next.
 */
export async function withFestivalNames<Card extends { id: string }>(
  siteId: string,
  cards: Card[],
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<(Card & { partOf?: PartOfFestival })[]> {
  if (cards.length === 0) return cards
  if (!(await festivalsAccessFor(siteId, isSignedIn, database))) return cards
  const names = await festivalNamesFor(siteId, cards.map((card) => card.id), database)
  return cards.map((card) => {
    const partOf = names.get(card.id)
    return partOf ? { ...card, partOf } : card
  })
}
