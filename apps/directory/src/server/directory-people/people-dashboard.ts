import { and, asc, desc, eq, sql } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  DEFAULT_PEOPLE_WIDGETS,
  defaultPeoplePage,
  PEOPLE_PAGE_BLOCK_TYPES,
  PEOPLE_PAGE_ERRORS,
  PEOPLE_WIDGET_IDS,
  withPeopleSectionsBlock,
} from "@/lib/directory-people/people-dashboard-page"
import {
  ALL_PEOPLE_TABS,
  PEOPLE_LIST_SECTIONS,
  type AnyPeopleTab,
  type PeopleListSection,
} from "@/lib/directory-people/people-dashboard-search"
import { personName, type PersonGap } from "@/lib/directory-people/person-fields"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { listedPeopleOnSite } from "@/server/directory-people/access"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { BY_NAME, gapsOf, hasGap, peopleStatusCounts, readPeople } from "@/server/directory-people/people"
import { listPeopleRoles } from "@/server/directory-people/roles"
import { directoryPeople, directoryPeoplePages } from "@/server/directory-people/schema"
import { peopleTabCounts } from "@/server/directory-people/tab-counts"
import { personViewTotals, peopleViewsBetween } from "@/server/directory-people/views"
import { directoryCustomSections } from "@/server/directory/schema"

/**
 * The People dashboard's own records (task people/01, Part 1): the site's left
 * page, its Dashboards block's rows and Overview's layout, every count, and
 * Overview's figures. The same shape as the Jobs dashboard's
 * (`server/jobs/jobs-dashboard.ts`). Admin only, and every read and write is
 * the site's own.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

function cleanPage(text: string) {
  const stored = storedPageBody(text, PEOPLE_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  return JSON.stringify(withPeopleSectionsBlock(JSON.parse(stored)))
}

async function pageRow(workspaceId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database
    .select()
    .from(directoryPeoplePages)
    .where(eq(directoryPeoplePages.workspaceId, workspaceId))
    .limit(1)
  return row
}

function pageOf(row: Awaited<ReturnType<typeof pageRow>>): StoredPage {
  return {
    body: row?.body ? cleanPage(row.body) : JSON.stringify(defaultPeoplePage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

/**
 * The Dashboards block's rows left out, and their dragged order. Overview is
 * never in either. `tabs` is the dragged order of the People header's tabs,
 * empty until somebody drags one.
 */
export type PeopleSections = { hidden: PeopleListSection[]; order: PeopleListSection[]; tabs: AnyPeopleTab[] }

async function upsertPage(
  workspaceId: string,
  values: Partial<{
    body: string
    locked: boolean
    coverUrl: string | null
    coverImages: string[]
    widgets: WidgetLayout
    sections: PeopleSections
  }>,
  database: CustomShellDb
) {
  const at = now()
  await database
    .insert(directoryPeoplePages)
    .values({ workspaceId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: directoryPeoplePages.workspaceId, set: { ...values, updatedAt: at } })
}

export async function savePeoplePageBody(workspaceId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(PEOPLE_PAGE_ERRORS.tooLong)
  if ((await pageRow(workspaceId, database))?.locked) throw new Error(PEOPLE_PAGE_ERRORS.locked)
  await upsertPage(workspaceId, { body: cleanPage(body) }, database)
}

export async function setPeoplePageLock(workspaceId: string, locked: boolean, database: CustomShellDb = db) {
  await upsertPage(workspaceId, { locked }, database)
}

export async function setPeoplePageCover(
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

function readSections(value: { hidden?: unknown; order?: unknown; tabs?: unknown } | undefined): PeopleSections {
  return {
    hidden: readNames(value?.hidden, PEOPLE_LIST_SECTIONS),
    order: readNames(value?.order, PEOPLE_LIST_SECTIONS),
    tabs: readNames(value?.tabs, ALL_PEOPLE_TABS),
  }
}

export async function savePeopleSections(workspaceId: string, sections: PeopleSections, database: CustomShellDb = db) {
  await upsertPage(workspaceId, { sections: readSections(sections) }, database)
}

export async function getPeopleWidgets(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<WidgetLayout> {
  const row = await pageRow(workspaceId, database)
  return cleanWidgetLayout(row?.widgets ?? DEFAULT_PEOPLE_WIDGETS, PEOPLE_WIDGET_IDS, DEFAULT_PEOPLE_WIDGETS)
}

export async function savePeopleWidgets(workspaceId: string, layout: unknown, database: CustomShellDb = db): Promise<WidgetLayout> {
  const cleaned = cleanWidgetLayout(layout, PEOPLE_WIDGET_IDS, DEFAULT_PEOPLE_WIDGETS)
  await upsertPage(workspaceId, { widgets: cleaned }, database)
  return cleaned
}

const total = sql<number>`count(*)::int`

/** Each row's number: everybody on the site whatever their status, and every section of fields. */
export type PeopleSectionCounts = Record<PeopleListSection, number>

/** Everything the left page and the tabs draw that a change to a person can move. */
export async function peopleCounts(workspaceId: string, database: CustomShellDb = db) {
  const [tabs, statuses, [fields], roles] = await Promise.all([
    peopleTabCounts(workspaceId, database),
    peopleStatusCounts(workspaceId, database),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "person"))),
    listPeopleRoles(workspaceId, database),
  ])
  const counts: PeopleSectionCounts = {
    people: statuses.published + statuses.draft + statuses.left,
    fields: fields?.total ?? 0,
  }
  return { counts, tabs, roles: roles.length }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getPeoplePage(workspaceId: string, database: CustomShellDb = db) {
  const [row, counted] = await Promise.all([pageRow(workspaceId, database), peopleCounts(workspaceId, database)])
  return {
    page: pageOf(row),
    sections: readSections(row?.sections),
    ...counted,
  }
}

const LIST_SHOWN = 5

/** Overview's figures and lists. */
export type PeopleOverview = {
  waiting: number
  /** When the one that has waited longest arrived. */
  oldestWaiting: Date | null
  published: number
  drafts: number
  viewsThisWeek: number
  viewsWeekBefore: number
  mostViewed: { id: string; name: string; role: string; views: number }[]
  needsWork: { total: number; people: { id: string; name: string; gaps: PersonGap[] }[] }
}

export async function peopleOverview(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PeopleOverview> {
  const listed = listedPeopleOnSite(workspaceId)
  const month = personViewTotals(workspaceId, 30, database, at)
  const [needs, statuses, thisWeek, weekBefore, most, short, [lacking]] = await Promise.all([
    peopleNeedingYou(workspaceId, database),
    peopleStatusCounts(workspaceId, database),
    peopleViewsBetween(workspaceId, 7, 0, database, at),
    peopleViewsBetween(workspaceId, 14, 7, database, at),
    database
      .select({ id: directoryPeople.id, views: sql<number>`${month.views}::int`.mapWith(Number) })
      .from(directoryPeople)
      .innerJoin(month, eq(month.slug, directoryPeople.slug))
      .where(listed)
      .orderBy(desc(month.views), ...BY_NAME, asc(directoryPeople.id))
      .limit(LIST_SHOWN),
    readPeople(and(listed, hasGap("any")), database, { limit: LIST_SHOWN }),
    database
      .select({ total })
      .from(directoryPeople)
      .where(and(listed, hasGap("any"))),
  ])
  const viewed = new Map(
    (most.length
      ? await readPeople(and(listed, sql`${directoryPeople.id} in (${sql.join(most.map((row) => sql`${row.id}`), sql`, `)})`), database)
      : []
    ).map((person) => [person.id, person])
  )
  return {
    waiting: needs.length,
    oldestWaiting: needs.reduce<Date | null>((oldest, need) => (!oldest || need.waitingSince < oldest ? need.waitingSince : oldest), null),
    published: statuses.published,
    drafts: statuses.draft,
    viewsThisWeek: thisWeek,
    viewsWeekBefore: weekBefore,
    mostViewed: most.flatMap((row) => {
      const person = viewed.get(row.id)
      return person ? [{ id: row.id, name: personName(person), role: person.roles[0]?.name ?? "", views: row.views }] : []
    }),
    needsWork: {
      total: lacking?.total ?? 0,
      people: short.map((person) => ({ id: person.id, name: personName(person), gaps: gapsOf(person) })),
    },
  }
}
