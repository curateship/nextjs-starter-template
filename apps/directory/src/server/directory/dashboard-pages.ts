import { eq } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { DASHBOARD_NAMES, DASHBOARD_PAGE_ERRORS, type DashboardName, type DashboardSections, dashboardSetup } from "@/lib/directory/dashboards"
import { readNames } from "@/lib/directory/saved-names"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import { now } from "@/server/auth/security"
import { cityTrackerPages } from "@/server/city-tracker/schema"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeoplePages } from "@/server/directory-people/schema"
import { directoryListingPages } from "@/server/directory/schema"
import { directoryEventPages } from "@/server/events/schema"
import { directoryJobPages } from "@/server/jobs/schema"
import { newsletterPages } from "@/server/newsletters/schema"
import { directoryPostPages } from "@/server/posts/schema"
import { directoryRealEstatePages } from "@/server/real-estate/schema"

/**
 * What each content dashboard keeps for a site, one row per dashboard: its left
 * page, its rows and tabs as arranged, and Overview's layout. Admin only, and
 * every read and write is the site's own. What a dashboard counts and what its
 * Overview shows is in its own file.
 */

type PagesTable = typeof directoryListingPages

/** The eight tables have the same columns, so one type stands for them all. */
const TABLES: Record<DashboardName, PagesTable> = {
  listings: directoryListingPages,
  events: directoryEventPages as unknown as PagesTable,
  jobs: directoryJobPages as unknown as PagesTable,
  posts: directoryPostPages as unknown as PagesTable,
  "real-estate": directoryRealEstatePages as unknown as PagesTable,
  people: directoryPeoplePages as unknown as PagesTable,
  "city-tracker": cityTrackerPages as unknown as PagesTable,
  newsletters: newsletterPages as unknown as PagesTable,
}

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

/** A page cleaned to what it may hold, its Dashboards block always kept. */
function cleanPage(name: DashboardName, text: string) {
  const { node } = dashboardSetup(name)
  return JSON.stringify(withFixedBlock(JSON.parse(storedPageBody(text, [node]) || EMPTY_PAGE), node))
}

async function pageRow(name: DashboardName, workspaceId: string, database: Pick<CustomShellDb, "select">) {
  const table = TABLES[name]
  const [row] = await database.select().from(table).where(eq(table.workspaceId, workspaceId)).limit(1)
  return row
}

async function upsertPage(
  name: DashboardName,
  workspaceId: string,
  values: Partial<Omit<PagesTable["$inferInsert"], "workspaceId" | "updatedAt">>,
  database: CustomShellDb
) {
  const table = TABLES[name]
  const updatedAt = now()
  await database
    .insert(table)
    .values({ workspaceId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt })
    .onConflictDoUpdate({ target: table.workspaceId, set: { ...values, updatedAt } })
}

/** Only real names, each once. */
function readSections(name: DashboardName, value: { hidden?: unknown; order?: unknown; tabs?: unknown } | undefined): DashboardSections {
  const { rows, tabs = [] } = dashboardSetup(name)
  return { hidden: readNames(value?.hidden, rows), order: readNames(value?.order, rows), tabs: readNames(value?.tabs, tabs) }
}

/** The left page and its rows as arranged. */
export async function readDashboardPage(
  name: DashboardName,
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<{ page: StoredPage; sections: DashboardSections }> {
  const row = await pageRow(name, workspaceId, database)
  return {
    page: {
      body: cleanPage(name, row?.body ?? ""),
      locked: row?.locked ?? false,
      coverUrl: row?.coverUrl ?? null,
      coverImages: readCoverImages(row?.coverImages),
    },
    sections: readSections(name, row?.sections),
  }
}

/** Saves what is written, cleaned first. A locked page refuses. */
export async function saveDashboardPageBody(name: DashboardName, workspaceId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(DASHBOARD_PAGE_ERRORS.tooLong)
  if ((await pageRow(name, workspaceId, database))?.locked) throw new Error(DASHBOARD_PAGE_ERRORS.locked)
  await upsertPage(name, workspaceId, { body: cleanPage(name, body) }, database)
}

export const setDashboardPageLock = (name: DashboardName, workspaceId: string, locked: boolean, database: CustomShellDb = db) =>
  upsertPage(name, workspaceId, { locked }, database)

export type PageCover = { coverUrl: string | null; coverImages: string[] }

/** The cover picked (none, the sky or a picture) and the page's pictures, saved together. */
export const setDashboardPageCover = (name: DashboardName, workspaceId: string, cover: PageCover, database: CustomShellDb = db) =>
  upsertPage(name, workspaceId, cover, database)

/** Puts one cover on every content dashboard of a site, all or none of them. */
export async function setCoverEverywhere(workspaceId: string, cover: PageCover, database: CustomShellDb = db) {
  await database.transaction(async (tx) => {
    for (const name of DASHBOARD_NAMES) await setDashboardPageCover(name, workspaceId, cover, tx as unknown as CustomShellDb)
  })
}

export const saveDashboardSections = (
  name: DashboardName,
  workspaceId: string,
  sections: { hidden: unknown; order: unknown; tabs?: unknown },
  database: CustomShellDb = db
) => upsertPage(name, workspaceId, { sections: readSections(name, sections) }, database)

function cleanWidgets(name: DashboardName, layout: unknown): WidgetLayout {
  const { widgets, starts } = dashboardSetup(name)
  return cleanWidgetLayout(layout, widgets.choices.map((widget) => widget.id), starts)
}

/** Overview's layout as stored, or the starting one. */
export async function dashboardWidgets(name: DashboardName, workspaceId: string, database: Pick<CustomShellDb, "select"> = db) {
  return cleanWidgets(name, (await pageRow(name, workspaceId, database))?.widgets ?? dashboardSetup(name).starts)
}

/** Saves Overview's layout, cleaned, and answers with it as stored. */
export async function saveDashboardWidgets(name: DashboardName, workspaceId: string, layout: unknown, database: CustomShellDb = db) {
  const cleaned = cleanWidgets(name, layout)
  await upsertPage(name, workspaceId, { widgets: cleaned }, database)
  return cleaned
}
