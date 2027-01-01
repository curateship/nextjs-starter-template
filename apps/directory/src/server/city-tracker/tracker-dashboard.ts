import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import { dayPlus, trackerDateText } from "@/lib/city-tracker/tracker-date"
import type { TrackerListSection } from "@/lib/city-tracker/tracker-dashboard-search"
import { standingLabel, type TrackerGap } from "@/lib/city-tracker/tracker-fields"
import type { TrackerNeed } from "@/lib/city-tracker/tracker-needs"
import type { TrackerTab } from "@/lib/city-tracker/tracker-sort"
import { now } from "@/server/auth/security"
import { placesOnSite } from "@/server/city-tracker/access"
import { listTrackerKinds } from "@/server/city-tracker/kinds"
import { trackerNeeds } from "@/server/city-tracker/needs"
import {
  BY_PLACE_NAME,
  hasTrackerGap,
  placesByIds,
  readTrackerPlaces,
  trackerGapsOf,
  type TrackerNarrowing,
  trackerStateCounts,
} from "@/server/city-tracker/places"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { dateEndsNow, trackerToday } from "@/server/city-tracker/status-now"
import { placeViewTotals, weekOfPlaceViews } from "@/server/city-tracker/views"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import type { WeekOfViews } from "@/server/directory/page-views"
import { directoryCustomSections } from "@/server/directory/schema"
import { directorySettingsFor } from "@/server/directory/settings"

/**
 * The City tracker dashboard's own records (task city-tracker/01, Part 1): the
 * site's left page, its Dashboards block's rows and Overview's layout, every
 * count, and Overview's figures. The same shape as the People dashboard's
 * (`server/directory-people/people-dashboard.ts`). Admin only, and every read
 * and write is the site's own.
 */

const total = sql<number>`count(*)::int`

/** The number on every tab of the Places row. */
export type TrackerTabCounts = Record<TrackerTab, number>

/**
 * How many each tab holds, among those the search and Filter leave, with the
 * requests that wait. Those are searched by name, and the filters, which are
 * about places, leave them alone.
 */
export async function trackerTabs(
  workspaceId: string,
  narrowing: TrackerNarrowing = {},
  database: CustomShellDb = db
): Promise<{ counts: TrackerTabCounts; needs: TrackerNeed[] }> {
  const [every, states] = await Promise.all([trackerNeeds(workspaceId, database), trackerStateCounts(workspaceId, narrowing, database)])
  const words = narrowing.search?.trim().toLowerCase()
  const needs = every.filter((need) => !words || need.name.toLowerCase().includes(words))
  return { counts: { ...states, needs: needs.length, tips: needs.filter((need) => need.kind === "tip").length }, needs }
}

/** Each row's number: every place whatever its state, and every section of fields. */
export type TrackerSectionCounts = Record<TrackerListSection, number>

/** Everything the left page and the tabs draw that a change to a place can move. */
export async function trackerCounts(workspaceId: string, database: CustomShellDb = db) {
  const [{ counts: tabs }, [fields], kinds] = await Promise.all([
    trackerTabs(workspaceId, {}, database),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "tracker"))),
    listTrackerKinds(workspaceId, database),
  ])
  const counts: TrackerSectionCounts = { places: tabs.published + tabs.draft, kinds: kinds.length, fields: fields?.total ?? 0 }
  return { counts, tabs }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getTrackerPage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counted] = await Promise.all([readDashboardPage("city-tracker", workspaceId, database), trackerCounts(workspaceId, database)])
  return { ...kept, ...counted }
}

const LIST_SHOWN = 5
const OPENING_DAYS = 30

/** Overview's figures and lists. */
export type TrackerOverview = WeekOfViews & {
  waiting: number
  /** When the one that has waited longest arrived. */
  oldestWaiting: Date | null
  published: number
  drafts: number
  openingNext: { id: string; name: string; when: string }[]
  mostViewed: { id: string; name: string; status: string; views: number }[]
  needsWork: { total: number; places: { id: string; name: string; gaps: TrackerGap[] }[] }
}

export async function trackerOverview(workspaceId: string, database: CustomShellDb = db, at: Date = now()): Promise<TrackerOverview> {
  const today = await trackerToday(workspaceId, database, at)
  const listed = placesOnSite(workspaceId)
  const month = placeViewTotals(workspaceId, 30, database, at)
  const ends = dateEndsNow(today)
  const [needs, states, views, opening, most, short, [lacking], { neighbourhoodCategoryId }] = await Promise.all([
    trackerNeeds(workspaceId, database, at),
    trackerStateCounts(workspaceId, {}, database),
    weekOfPlaceViews(workspaceId, database, at),
    readTrackerPlaces(
      workspaceId,
      and(
        listed,
        inArray(cityTrackerPlaces.status, ["soon", "building"]),
        sql`${ends} between ${today}::date and ${dayPlus(today, OPENING_DAYS)}::date`
      ),
      today,
      database,
      { order: [sql`${ends}`, BY_PLACE_NAME] }
    ),
    database
      .select({ id: cityTrackerPlaces.id, views: sql<number>`${month.views}::int`.mapWith(Number) })
      .from(cityTrackerPlaces)
      .innerJoin(month, eq(month.slug, cityTrackerPlaces.slug))
      .where(listed)
      .orderBy(desc(month.views), BY_PLACE_NAME, asc(cityTrackerPlaces.id))
      .limit(LIST_SHOWN),
    readTrackerPlaces(workspaceId, and(listed, hasTrackerGap("any")), today, database, { limit: LIST_SHOWN }),
    database
      .select({ total })
      .from(cityTrackerPlaces)
      .where(and(listed, hasTrackerGap("any"))),
    directorySettingsFor(workspaceId, database),
  ])
  const viewed = new Map(
    (await placesByIds(workspaceId, most.map((row) => row.id), today, database)).map((place) => [place.id, place])
  )
  return {
    waiting: needs.length,
    oldestWaiting: needs.reduce<Date | null>((oldest, need) => (!oldest || need.waitingSince < oldest ? need.waitingSince : oldest), null),
    published: states.published,
    drafts: states.draft,
    ...views,
    openingNext: opening.map((place) => ({ id: place.id, name: place.name, when: place.date ? trackerDateText(place.date) : "" })),
    mostViewed: most.flatMap((row) => {
      const place = viewed.get(row.id)
      return place ? [{ id: row.id, name: place.name, status: standingLabel(place), views: row.views }] : []
    }),
    needsWork: {
      total: lacking?.total ?? 0,
      places: short.map((place) => ({ id: place.id, name: place.name, gaps: trackerGapsOf(place, Boolean(neighbourhoodCategoryId)) })),
    },
  }
}
