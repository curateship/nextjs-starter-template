import { asc, eq, sql } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import type { NoteNode } from "@/lib/notes/note-blocks"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import { isNetwork, type Network } from "@/lib/social/networks"
import {
  DEFAULT_PROJECTS_WIDGETS,
  defaultProjectsPage,
  PROJECTS_PAGE_BLOCK_TYPES,
  PROJECTS_PAGE_ERRORS,
  PROJECTS_WIDGET_IDS,
  withCommentingBlock,
  withEditorsBlock,
  withProjectsSectionsBlock,
  withToolsBlock,
} from "@/lib/social/projects-dashboard-page"
import { COMMENTING_NETWORKS, isCommentingNetwork, type CommentingNetwork } from "@/lib/social/sides"
import { PROJECTS_LIST_SECTIONS, type ProjectsListSection } from "@/lib/social/projects-dashboard-search"
import { isLastProjectsPage, keptProjectsHref, type LastProjectsPage } from "@/lib/content-app/last-projects-page"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readPostCounts } from "@/server/social/post-counts"
import { promoProjects, promoProjectsPages } from "@/server/social/schema"

/**
 * The Projects dashboard's own records (Tyler, 12 Nov 2026: "one cohesive 3
 * panel design"): each person's left page and Overview layout, and the
 * posts that need them, for Overview's first widget. Every read and write is
 * the signed-in person's own row.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

/** A page cleaned to what it may hold, its Dashboards block always kept. */
function cleanPage(text: string) {
  const stored = storedPageBody(text, PROJECTS_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  return JSON.stringify(withProjectsSectionsBlock(JSON.parse(stored)))
}

async function pageRow(userId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database.select().from(promoProjectsPages).where(eq(promoProjectsPages.userId, userId)).limit(1)
  return row
}

function pageOf(row: Awaited<ReturnType<typeof pageRow>>): StoredPage {
  const body = row?.body ? cleanPage(row.body) : ""
  return {
    body: body || JSON.stringify(defaultProjectsPage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

async function upsertPage(
  userId: string,
  values: Partial<{
    body: string
    locked: boolean
    coverUrl: string | null
    coverImages: string[]
    widgets: WidgetLayout
    sections: (typeof promoProjectsPages.$inferSelect)["sections"]
  }>,
  database: CustomShellDb
) {
  const at = now()
  await database
    .insert(promoProjectsPages)
    .values({ userId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: promoProjectsPages.userId, set: { ...values, updatedAt: at } })
}

/** Saves what is written, cleaned first. A locked page refuses. */
export async function saveProjectsPageBody(userId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(PROJECTS_PAGE_ERRORS.tooLong)
  const page = pageOf(await pageRow(userId, database))
  if (page.locked) throw new Error(PROJECTS_PAGE_ERRORS.locked)
  await upsertPage(userId, { body: cleanPage(body) }, database)
}

export async function setProjectsPageLock(userId: string, locked: boolean, database: CustomShellDb = db) {
  await upsertPage(userId, { locked }, database)
}

export async function setProjectsPageCover(
  userId: string,
  cover: { coverUrl: string | null; coverImages: string[] },
  database: CustomShellDb = db
) {
  await upsertPage(userId, cover, database)
}

/** The Dashboards block's sections left out, and the order they were dragged into. Overview is never in either. */
export type ProjectsSections = { hidden: ProjectsListSection[]; order: ProjectsListSection[] }

function readSections(value: unknown): ProjectsListSection[] {
  if (!Array.isArray(value)) return []
  return [
    ...new Set(
      value.filter((section): section is ProjectsListSection => (PROJECTS_LIST_SECTIONS as readonly unknown[]).includes(section))
    ),
  ]
}

function sectionsOf(row: Awaited<ReturnType<typeof pageRow>>): ProjectsSections {
  return { hidden: readSections(row?.sections.hidden), order: readSections(row?.sections.order) }
}

function readNetworks(value: unknown): CommentingNetwork[] {
  return Array.isArray(value) ? COMMENTING_NETWORKS.filter((network) => value.includes(network)) : []
}

/** The networks any of the person's projects comments on, in Reddit, X, Medium and LinkedIn's order. */
async function commentingNetworksInUse(userId: string, database: Pick<CustomShellDb, "select"> = db): Promise<CommentingNetwork[]> {
  const rows = await database.select({ commenting: promoProjects.commentingNetworks }).from(promoProjects).where(eq(promoProjects.userId, userId))
  const used = new Set(rows.flatMap((row) => row.commenting.filter(isCommentingNetwork)))
  return COMMENTING_NETWORKS.filter((network) => used.has(network))
}

/**
 * The page Projects in the left menu goes back to on any computer, kept on
 * the person's page row (`workspace/docs/coming-back.md`). A window's own
 * record wins inside that window; this one serves a new window.
 */
export async function readLastProjectsPage(userId: string, database: Pick<CustomShellDb, "select"> = db): Promise<LastProjectsPage | null> {
  const row = await pageRow(userId, database)
  const kept = (row?.sections as { lastPage?: unknown } | undefined)?.lastPage
  return isLastProjectsPage(kept) && keptProjectsHref(kept.href) ? kept : null
}

/**
 * Keeps the page in one statement that merges it into the row's other
 * memories, so it never undoes a Dashboards block change saved at the same
 * moment.
 */
export async function saveLastProjectsPage(userId: string, page: LastProjectsPage, database: CustomShellDb = db) {
  const href = keptProjectsHref(page.href)
  if (!href) return
  const cameFrom = page.cameFrom && keptCameFrom(page.cameFrom)
  const value = JSON.stringify({ href, cameFrom: cameFrom || null })
  const at = now()
  await database
    .insert(promoProjectsPages)
    .values({ userId, body: "", locked: false, coverUrl: null, coverImages: [], sections: { lastPage: JSON.parse(value) as unknown }, updatedAt: at })
    .onConflictDoUpdate({
      target: promoProjectsPages.userId,
      set: { sections: sql`${promoProjectsPages.sections} || jsonb_build_object('lastPage', ${value}::jsonb)` },
    })
}

/** Forgets the page, once it is found gone. */
export async function forgetLastProjectsPage(userId: string, database: CustomShellDb = db) {
  await database
    .update(promoProjectsPages)
    .set({ sections: sql`${promoProjectsPages.sections} - 'lastPage'` })
    .where(eq(promoProjectsPages.userId, userId))
}

/** An editor's way back is a page of this app, never another site. */
function keptCameFrom(href: string) {
  return href.startsWith("/admin/") && href.length <= 2000 ? href : null
}

/** What the commenting blocks draw from: the networks in use, and those paused on every project. */
export type CommentingState = { inUse: CommentingNetwork[]; pausedEverywhere: CommentingNetwork[] }

/**
 * The page and the Dashboards block's sections from one read of the
 * person's row, as the dashboard opens, with what the Commenting block needs.
 *
 * The Commenting block goes onto the page the first time any project uses a
 * commenting network (`withCommentingBlock`), and the row remembers it was
 * put there (`commentingBlockAdded`), so a block the person deleted is not
 * put back (Tyler, 27 Nov 2026: "Only networks in use").
 */
export async function getProjectsPageAndSections(userId: string, database: CustomShellDb = db) {
  const [row, inUse] = await Promise.all([pageRow(userId, database), commentingNetworksInUse(userId, database)])
  const page = pageOf(row)
  const commenting: CommentingState = { inUse, pausedEverywhere: readNetworks(row?.sections.pausedCommenting) }
  const addCommenting = inUse.length > 0 && row?.sections.commentingBlockAdded !== true
  // The Research block (stored as Tools) and the Editors block each go onto every page once, a page written
  // before they existed too (`tools.md`, `editors-block.md`).
  const addTools = row?.sections.toolsBlockAdded !== true
  const addEditors = row?.sections.editorsBlockAdded !== true
  if (!addCommenting && !addTools && !addEditors) return { page, sections: sectionsOf(row), commenting }
  let body: NoteNode = JSON.parse(page.body)
  // Editors, then Research, then Commenting after them: Dashboards, Editors, Research, Commenting.
  if (addEditors) body = withEditorsBlock(body)
  if (addTools) body = withToolsBlock(body)
  if (addCommenting) body = withCommentingBlock(body)
  const text = JSON.stringify(body)
  await upsertPage(
    userId,
    {
      body: text,
      sections: {
        ...row?.sections,
        ...(addCommenting ? { commentingBlockAdded: true } : {}),
        ...(addTools ? { toolsBlockAdded: true } : {}),
        ...(addEditors ? { editorsBlockAdded: true } : {}),
      },
    },
    database
  )
  return { page: { ...page, body: text }, sections: sectionsOf(row), commenting }
}

/** Saves the Dashboards block's hidden sections and order, keeping the rest of what the row remembers. */
export async function saveProjectsSections(userId: string, sections: ProjectsSections, database: CustomShellDb = db) {
  const row = await pageRow(userId, database)
  await upsertPage(
    userId,
    { sections: { ...row?.sections, hidden: readSections(sections.hidden), order: readSections(sections.order) } },
    database
  )
}

/**
 * Pauses or resumes one network's commenting on every project at once (the
 * block's ⋮, Part 26). Kept apart from each project's own pause, so resuming
 * here leaves a project paused on its own still paused.
 */
export async function setCommentingPausedEverywhere(
  userId: string,
  network: CommentingNetwork,
  paused: boolean,
  database: CustomShellDb = db
): Promise<CommentingNetwork[]> {
  const row = await pageRow(userId, database)
  const rest = readNetworks(row?.sections.pausedCommenting).filter((each) => each !== network)
  const next = COMMENTING_NETWORKS.filter((each) => (paused ? [...rest, network] : rest).includes(each))
  await upsertPage(userId, { sections: { ...row?.sections, pausedCommenting: next } }, database)
  return next
}

/** Overview's layout as stored, or the starting one. */
export async function getProjectsWidgets(userId: string, database: Pick<CustomShellDb, "select"> = db): Promise<WidgetLayout> {
  const row = await pageRow(userId, database)
  return cleanWidgetLayout(row?.widgets ?? DEFAULT_PROJECTS_WIDGETS, PROJECTS_WIDGET_IDS, DEFAULT_PROJECTS_WIDGETS)
}

/** Saves Overview's layout, cleaned, and answers with it as stored. */
export async function saveProjectsWidgets(userId: string, layout: unknown, database: CustomShellDb = db): Promise<WidgetLayout> {
  const cleaned = cleanWidgetLayout(layout, PROJECTS_WIDGET_IDS, DEFAULT_PROJECTS_WIDGETS)
  await upsertPage(userId, { widgets: cleaned }, database)
  return cleaned
}

/** One network of one project with posts that need you: failed ones and drafts not sent. */
export type PostsNeedingYou = { projectId: string; projectName: string; network: Network; count: number }

/**
 * Every project's posts that need you, network by network, for Overview's
 * Posts that need you. The same figure each network's Posts row shows on the
 * project's own page (`readPostCounts`).
 */
export async function listPostsNeedingYou(userId: string, database: CustomShellDb = db): Promise<PostsNeedingYou[]> {
  const projects = await database
    .select({ id: promoProjects.id, name: promoProjects.name, networks: promoProjects.networks })
    .from(promoProjects)
    .where(eq(promoProjects.userId, userId))
    .orderBy(asc(promoProjects.name))
  const rows = await Promise.all(
    projects.map(async (project) => {
      const networks = (project.networks ?? []).filter(isNetwork)
      const counts = await readPostCounts(userId, project.id, networks, database)
      return networks.flatMap((network) =>
        counts[network] ? [{ projectId: project.id, projectName: project.name, network, count: counts[network] }] : []
      )
    })
  )
  return rows.flat()
}
