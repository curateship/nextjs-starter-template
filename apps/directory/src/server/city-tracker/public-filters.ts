import { and, eq, ilike, or, sql, type SQL } from "drizzle-orm"

import { yearBefore } from "@/lib/city-tracker/tracker-date"
import { STAGES_BEING_BUILT, type TrackerStatus } from "@/lib/city-tracker/tracker-fields"
import type { TrackerPublicSort } from "@/lib/city-tracker/city-tracker-page"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { placesOnSite } from "@/server/city-tracker/access"
import { BY_PLACE_NAME, filedUnder } from "@/server/city-tracker/places"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { dateEndsNow, isOverdue, statusNow } from "@/server/city-tracker/status-now"
import { placeViewTotals } from "@/server/city-tracker/views"
import { db, type CustomShellDb } from "@/server/db"
import { answerWhere, type AnsweringTable, type AnswerFilter } from "@/server/directory/field-answers"

/**
 * The one place that decides which places a visitor's list holds, and in what
 * order (task city-tracker/01, Parts 33 to 36). The City tracker page, a
 * status's and a kind's page, a category's row and the home page's rows all go
 * through `trackerMatching` and `pickTrackerPlaces`, so no two can disagree.
 *
 * `today` is the site's own day, from `trackerToday`.
 */

export type TrackerFilters = {
  /** Words typed in the search box. They look at every published place, older ones too. */
  q?: string
  /** One of the page's groups. A place in its last weeks is in Closed's (Part 20). */
  status?: TrackerStatus
  /** Building and Finishing only. */
  built?: boolean
  kindId?: string
  areaId?: string
  categoryId?: string
  fieldConditions?: AnswerFilter[]
  /** Places that haven't opened. */
  upcoming?: boolean
}

/** The group a place is in: its status, or Closed once it has said when its last day is. */
export const groupNow = (today: string): SQL<TrackerStatus | null> =>
  sql<TrackerStatus | null>`(case when "city_tracker_places"."status" = 'open' and "city_tracker_places"."last_day" is not null then 'closed' else ${statusNow(today)} end)`

/** In its last weeks today. */
export const isClosingSoon = (today: string): SQL<boolean> =>
  sql<boolean>`("city_tracker_places"."status" = 'open' and "city_tracker_places"."last_day" is not null and not ${isOverdue(today)})`

const UPCOMING = sql`"city_tracker_places"."status" in ('soon', 'building')`

export const IS_BEING_BUILT = sql`("city_tracker_places"."status" = 'building' and "city_tracker_places"."stage" in (${sql.join(
  STAGES_BEING_BUILT.map((stage) => sql`${stage}`),
  sql`, `
)}))`

/**
 * Still news: it hasn't opened, it has announced its last day, or it opened or
 * closed in the last 12 months (Tyler, 30 Dec 2026). An open place whose day
 * nobody knows is not, so only a search finds it.
 */
const isRecent = (today: string) => sql`(${UPCOMING} or ${isClosingSoon(today)} or ${dateEndsNow(today)} >= ${yearBefore(today)}::date)`

/** A place whose name has these words, for a search that puts names first. */
export const matchesPlaceName = (q: string): SQL => ilike(cityTrackerPlaces.name, siteSearchPattern(q))

function matchesWords(q: string): SQL {
  const pattern = siteSearchPattern(q)
  return or(
    matchesPlaceName(q),
    ilike(cityTrackerPlaces.address, pattern),
    ilike(cityTrackerPlaces.summary, pattern),
    sql`exists (
      select 1 from city_tracker_kinds kind
      where kind.id = "city_tracker_places"."kind_id" and (kind.name ilike ${pattern} or kind.plural_name ilike ${pattern})
    )`,
    sql`exists (
      select 1 from category_relationships filed join categories area on area.id = filed.category_id
      where filed.content_type = 'city_tracker_place' and filed.content_id = "city_tracker_places"."id" and area.name ilike ${pattern}
    )`
  )!
}

/** Places' answers to the site's own fields, by their kind. */
export const TRACKER_ANSWERS: AnsweringTable = {
  name: "city_tracker_places",
  isOneOf: (ids) => sql`"city_tracker_places"."kind_id" = any(${ids})`,
}

/** The site's published places that fit these filters. Every public list of places is built on this. */
export function trackerMatching(siteId: string, filters: TrackerFilters, today: string): SQL {
  const q = filters.q?.trim()
  return and(
    placesOnSite(siteId),
    q ? matchesWords(q) : isRecent(today),
    filters.status ? sql`${groupNow(today)} = ${filters.status}` : undefined,
    filters.built ? IS_BEING_BUILT : undefined,
    filters.upcoming ? UPCOMING : undefined,
    filters.kindId ? eq(cityTrackerPlaces.kindId, filters.kindId) : undefined,
    filters.areaId ? filedUnder(filters.areaId) : undefined,
    filters.categoryId ? filedUnder(filters.categoryId) : undefined,
    ...(filters.fieldConditions ?? []).map((condition) => answerWhere(TRACKER_ANSWERS, condition))
  )!
}

/** A page's own order inside one group (Part 33): the next to open first, or the newest first with the last weeks on top. */
export function groupOrder(status: TrackerStatus, today: string): SQL[] {
  const ends = dateEndsNow(today)
  if (status === "soon" || status === "building") {
    return [sql`${ends} asc nulls last`, sql`${cityTrackerPlaces.dateStart} asc nulls last`, BY_PLACE_NAME]
  }
  return [
    // Null for every place but one in its last weeks, so those come first, the soonest of them on top.
    sql`(case when ${isClosingSoon(today)} then "city_tracker_places"."last_day" end) asc nulls last`,
    sql`${ends} desc nulls last`,
    sql`${cityTrackerPlaces.dateStart} desc nulls last`,
    BY_PLACE_NAME,
  ]
}

/** When visitors last had something new to see: a change, or the place itself. */
const LATEST = sql`greatest("city_tracker_places"."changed_at", "city_tracker_places"."first_published_at") desc nulls last`

/** "group" is the page's own order inside one status. */
export type TrackerOrder = TrackerPublicSort | { group: TrackerStatus }

/** The ids of the places matching `where`, in their order. */
export async function pickTrackerPlaces(
  siteId: string,
  where: SQL,
  options: { order: TrackerOrder; today: string; limit: number; offset?: number },
  database: CustomShellDb = db
): Promise<string[]> {
  const { order, today, limit, offset = 0 } = options
  const totals = placeViewTotals(siteId, "all", database)
  const by: SQL[] =
    typeof order === "object"
      ? groupOrder(order.group, today)
      : {
          latest: [LATEST, BY_PLACE_NAME],
          soonest: groupOrder("soon", today),
          name: [BY_PLACE_NAME],
          views: [sql`coalesce(${totals.views}, 0) desc`, BY_PLACE_NAME],
        }[order]
  const query = database.select({ id: cityTrackerPlaces.id }).from(cityTrackerPlaces).$dynamic()
  // Adding up every view there has been is only worth it for the one order that uses it.
  if (order === "views") query.leftJoin(totals, eq(totals.slug, cityTrackerPlaces.slug))
  const rows = await query
    .where(where)
    .orderBy(...by, cityTrackerPlaces.id)
    .limit(limit)
    .offset(offset)
  return rows.map((row) => row.id)
}

export async function countTrackerPlaces(where: SQL, database: CustomShellDb = db): Promise<number> {
  const [row] = await database.select({ total: sql<number>`count(*)::int` }).from(cityTrackerPlaces).where(where)
  return row?.total ?? 0
}
