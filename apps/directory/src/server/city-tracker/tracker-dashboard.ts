import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { dayPlus, trackerDateText } from "@/lib/city-tracker/tracker-date"
import {
  DEFAULT_TRACKER_WIDGETS,
  defaultTrackerPage,
  TRACKER_PAGE_BLOCK_TYPES,
  TRACKER_PAGE_ERRORS,
  TRACKER_WIDGET_IDS,
  withTrackerSectionsBlock,
} from "@/lib/city-tracker/tracker-dashboard-page"
import { TRACKER_LIST_SECTIONS, type TrackerListSection } from "@/lib/city-tracker/tracker-dashboard-search"
import { standingLabel, type TrackerGap } from "@/lib/city-tracker/tracker-fields"
import type { TrackerNeed } from "@/lib/city-tracker/tracker-needs"
import type { TrackerTab } from "@/lib/city-tracker/tracker-sort"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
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
  trackerStateCounts,
} from "@/server/city-tracker/places"
import { cityTrackerPages, cityTrackerPlaces } from "@/server/city-tracker/schema"
import { dateEndsNow, trackerToday } from "@/server/city-tracker/status-now"
import { placesViewsBetween, placeViewTotals } from "@/server/city-tracker/views"
import { db, type CustomShellDb } from "@/server/db"
import { directoryCustomSections } from "@/server/directory/schema"
import { directorySettingsFor } from "@/server/directory/settings"

/**
 * The City tracker dashboard's own records (task city-tracker/01, Part 1): the
 * site's left page, its Dashboards block's rows and Overview's layout, every
 * count, and Overview's figures. The same shape as the People dashboard's
 * (`server/directory-people/people-dashboard.ts`). Admin only, and every read
 * and write is the site's own.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

function cleanPage(text: string) {
  const stored = storedPageBody(text, TRACKER_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  return JSON.stringify(withTrackerSectionsBlock(JSON.parse(stored)))
}

async function pageRow(workspaceId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database
    .select()
    .from(cityTrackerPages)
    .where(eq(cityTrackerPages.workspaceId, workspaceId))
    .limit(1)
  return row
}

function pageOf(row: Awaited<ReturnType<typeof pageRow>>): StoredPage {
  return {
    body: row?.body ? cleanPage(row.body) : JSON.stringify(defaultTrackerPage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

/** The Dashboards block's rows left out, and their dragged order. Overview is never in either. */
export type TrackerSections = { hidden: TrackerListSection[]; order: TrackerListSection[] }

async function upsertPage(
  workspaceId: string,
  values: Partial<{
    body: string
    locked: boolean
    coverUrl: string | null
    coverImages: string[]
    widgets: WidgetLayout
    sections: TrackerSections
  }>,
  database: CustomShellDb
) {
  const at = now()
  await database
    .insert(cityTrackerPages)
    .values({ workspaceId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: cityTrackerPages.workspaceId, set: { ...values, updatedAt: at } })
}

export async function saveTrackerPageBody(workspaceId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(TRACKER_PAGE_ERRORS.tooLong)
  if ((await pageRow(workspaceId, database))?.locked) throw new Error(TRACKER_PAGE_ERRORS.locked)
  await upsertPage(workspaceId, { body: cleanPage(body) }, database)
}

export async function setTrackerPageLock(workspaceId: string, locked: boolean, database: CustomShellDb = db) {
  await upsertPage(workspaceId, { locked }, database)
}

export async function setTrackerPageCover(
  workspaceId: string,
  cover: { coverUrl: string | null; coverImages: string[] },
  database: CustomShellDb = db
) {
  await upsertPage(workspaceId, cover, database)
}

/** Only real names, each once. */
function readNames<Name extends string>(value: unknown, names: readonly Name[]): Name[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((name): name is Name => (names as readonly unknown[]).includes(name)))]
}

function readSections(value: { hidden?: unknown; order?: unknown } | undefined): TrackerSections {
  return {
    hidden: readNames(value?.hidden, TRACKER_LIST_SECTIONS),
    order: readNames(value?.order, TRACKER_LIST_SECTIONS),
  }
}

export async function saveTrackerSections(workspaceId: string, sections: TrackerSections, database: CustomShellDb = db) {
  await upsertPage(workspaceId, { sections: readSections(sections) }, database)
}

export async function getTrackerWidgets(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<WidgetLayout> {
  const row = await pageRow(workspaceId, database)
  return cleanWidgetLayout(row?.widgets ?? DEFAULT_TRACKER_WIDGETS, TRACKER_WIDGET_IDS, DEFAULT_TRACKER_WIDGETS)
}

export async function saveTrackerWidgets(workspaceId: string, layout: unknown, database: CustomShellDb = db): Promise<WidgetLayout> {
  const cleaned = cleanWidgetLayout(layout, TRACKER_WIDGET_IDS, DEFAULT_TRACKER_WIDGETS)
  await upsertPage(workspaceId, { widgets: cleaned }, database)
  return cleaned
}

const total = sql<number>`count(*)::int`

/** The number on every tab of the Places row. */
export type TrackerTabCounts = Record<TrackerTab, number>

/** `reading` is the Needs you list, when the caller reads it anyway. */
export async function trackerTabCounts(
  workspaceId: string,
  database: CustomShellDb = db,
  reading: Promise<TrackerNeed[]> = trackerNeeds(workspaceId, database)
): Promise<TrackerTabCounts> {
  const [needs, states] = await Promise.all([reading, trackerStateCounts(workspaceId, database)])
  return { ...states, needs: needs.length, tips: needs.filter((need) => need.kind === "tip").length }
}

/** Each row's number: every place whatever its state, and every section of fields. */
export type TrackerSectionCounts = Record<TrackerListSection, number>

/** Everything the left page and the tabs draw that a change to a place can move. */
export async function trackerCounts(workspaceId: string, database: CustomShellDb = db) {
  const [tabs, [fields], kinds] = await Promise.all([
    trackerTabCounts(workspaceId, database),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "tracker"))),
    listTrackerKinds(workspaceId, database),
  ])
  const counts: TrackerSectionCounts = { places: tabs.published + tabs.draft, fields: fields?.total ?? 0 }
  return { counts, tabs, kinds: kinds.length }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getTrackerPage(workspaceId: string, database: CustomShellDb = db) {
  const [row, counted] = await Promise.all([pageRow(workspaceId, database), trackerCounts(workspaceId, database)])
  return { page: pageOf(row), sections: readSections(row?.sections), ...counted }
}

const LIST_SHOWN = 5
const OPENING_DAYS = 30

/** Overview's figures and lists. */
export type TrackerOverview = {
  waiting: number
  /** When the one that has waited longest arrived. */
  oldestWaiting: Date | null
  published: number
  drafts: number
  viewsThisWeek: number
  viewsWeekBefore: number
  openingNext: { id: string; name: string; when: string }[]
  mostViewed: { id: string; name: string; status: string; views: number }[]
  needsWork: { total: number; places: { id: string; name: string; gaps: TrackerGap[] }[] }
}

export async function trackerOverview(workspaceId: string, database: CustomShellDb = db, at: Date = now()): Promise<TrackerOverview> {
  const today = await trackerToday(workspaceId, database, at)
  const listed = placesOnSite(workspaceId)
  const month = placeViewTotals(workspaceId, 30, database, at)
  const ends = dateEndsNow(today)
  const [needs, states, thisWeek, weekBefore, opening, most, short, [lacking], { neighbourhoodCategoryId }] = await Promise.all([
    trackerNeeds(workspaceId, database, at),
    trackerStateCounts(workspaceId, database),
    placesViewsBetween(workspaceId, 7, 0, database, at),
    placesViewsBetween(workspaceId, 14, 7, database, at),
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
    viewsThisWeek: thisWeek,
    viewsWeekBefore: weekBefore,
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
