import { and, asc, desc, eq, isNull, sql } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  DEFAULT_JOBS_WIDGETS,
  defaultJobsPage,
  JOBS_PAGE_BLOCK_TYPES,
  JOBS_PAGE_ERRORS,
  JOBS_WIDGET_IDS,
  withJobsSectionsBlock,
} from "@/lib/jobs/jobs-dashboard-page"
import { readJobStatus, type JobStatus } from "@/lib/jobs/job-fields"
import { JOBS_LIST_SECTIONS, type JobsListSection } from "@/lib/jobs/jobs-dashboard-search"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryCustomSections, directoryListings } from "@/server/directory/schema"
import { applicationsSince } from "@/server/jobs/applications"
import { jobTabCounts, readJobs } from "@/server/jobs/jobs"
import { listJobKinds } from "@/server/jobs/kinds"
import { isAJob, jobPlaceName, listingOfJob } from "@/server/jobs/place"
import { directoryJobPages, jobApplications, siteJobs } from "@/server/jobs/schema"

/**
 * The Jobs dashboard's own records (task jobs/01, Part 1): the site's left
 * page, its Dashboards block's rows and Overview's layout, every row's count,
 * Needs you, the kinds and Overview's figures. The same shape as the Events
 * dashboard's (`server/events/events-dashboard.ts`). Admin only, and every
 * read and write is the site's own.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

function cleanPage(text: string) {
  const stored = storedPageBody(text, JOBS_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  return JSON.stringify(withJobsSectionsBlock(JSON.parse(stored)))
}

async function pageRow(workspaceId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database
    .select()
    .from(directoryJobPages)
    .where(eq(directoryJobPages.workspaceId, workspaceId))
    .limit(1)
  return row
}

function pageOf(row: Awaited<ReturnType<typeof pageRow>>): StoredPage {
  return {
    body: row?.body ? cleanPage(row.body) : JSON.stringify(defaultJobsPage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

/** The Dashboards block's rows left out, and their dragged order. Overview is never in either. */
export type JobsSections = { hidden: JobsListSection[]; order: JobsListSection[] }

async function upsertPage(
  workspaceId: string,
  values: Partial<{
    body: string
    locked: boolean
    coverUrl: string | null
    coverImages: string[]
    widgets: WidgetLayout
    sections: JobsSections
  }>,
  database: CustomShellDb
) {
  const at = now()
  await database
    .insert(directoryJobPages)
    .values({ workspaceId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: directoryJobPages.workspaceId, set: { ...values, updatedAt: at } })
}

export async function saveJobsPageBody(workspaceId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(JOBS_PAGE_ERRORS.tooLong)
  if ((await pageRow(workspaceId, database))?.locked) throw new Error(JOBS_PAGE_ERRORS.locked)
  await upsertPage(workspaceId, { body: cleanPage(body) }, database)
}

export async function setJobsPageLock(workspaceId: string, locked: boolean, database: CustomShellDb = db) {
  await upsertPage(workspaceId, { locked }, database)
}

export async function setJobsPageCover(
  workspaceId: string,
  cover: { coverUrl: string | null; coverImages: string[] },
  database: CustomShellDb = db
) {
  await upsertPage(workspaceId, cover, database)
}

function readSections(value: unknown): JobsListSection[] {
  if (!Array.isArray(value)) return []
  return [
    ...new Set(
      value.filter((section): section is JobsListSection => (JOBS_LIST_SECTIONS as readonly unknown[]).includes(section))
    ),
  ]
}

export async function saveJobsSections(workspaceId: string, sections: JobsSections, database: CustomShellDb = db) {
  await upsertPage(
    workspaceId,
    { sections: { hidden: readSections(sections.hidden), order: readSections(sections.order) } },
    database
  )
}

export async function getJobsWidgets(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<WidgetLayout> {
  const row = await pageRow(workspaceId, database)
  return cleanWidgetLayout(row?.widgets ?? DEFAULT_JOBS_WIDGETS, JOBS_WIDGET_IDS, DEFAULT_JOBS_WIDGETS)
}

export async function saveJobsWidgets(workspaceId: string, layout: unknown, database: CustomShellDb = db): Promise<WidgetLayout> {
  const cleaned = cleanWidgetLayout(layout, JOBS_WIDGET_IDS, DEFAULT_JOBS_WIDGETS)
  await upsertPage(workspaceId, { widgets: cleaned }, database)
  return cleaned
}

const total = sql<number>`count(*)::int`

/** A job or a change waiting for an answer. */
export type JobNeedsRow = { id: string; title: string; placeName: string; change: boolean; waitingSince: Date }

/** How many rows Needs you shows. Its number counts them all. */
const NEEDS_SHOWN = 6

const waitsForAnswer = (workspaceId: string) => and(eq(siteJobs.workspaceId, workspaceId), eq(siteJobs.status, "waiting"))

/** What waits for an admin, whoever has waited longest first. */
export async function jobsNeedingYou(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<{ rows: JobNeedsRow[]; total: number }> {
  const [rows, [found]] = await Promise.all([
    database
      .select({
        id: siteJobs.id,
        title: siteJobs.title,
        placeName: jobPlaceName,
        changes: siteJobs.changesJobId,
        submittedAt: siteJobs.submittedAt,
        createdAt: siteJobs.createdAt,
      })
      .from(siteJobs)
      .leftJoin(directoryListings, listingOfJob)
      .where(waitsForAnswer(workspaceId))
      .orderBy(asc(siteJobs.submittedAt), asc(siteJobs.id))
      .limit(NEEDS_SHOWN),
    database.select({ total }).from(siteJobs).where(waitsForAnswer(workspaceId)),
  ])
  return {
    rows: rows.map(({ changes, submittedAt, createdAt, ...row }) => ({
      ...row,
      change: changes !== null,
      waitingSince: submittedAt ?? createdAt,
    })),
    total: found?.total ?? 0,
  }
}

/** Each row's pill: every job and change on the four tabs, every application, every kind and every field section. */
export type JobsSectionCounts = Record<JobsListSection, number>

/** Everything the left page draws that a change to a job can move. */
export async function jobsCounts(workspaceId: string, database: CustomShellDb = db) {
  const [tabs, [people], [fields], needs, kinds] = await Promise.all([
    jobTabCounts(workspaceId, database),
    database.select({ total }).from(jobApplications).where(eq(jobApplications.workspaceId, workspaceId)),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "job"))),
    jobsNeedingYou(workspaceId, database),
    listJobKinds(workspaceId, database),
  ])
  const counts: JobsSectionCounts = {
    jobs: tabs.open + tabs.waiting + tabs.closed + tabs.draft,
    applications: people?.total ?? 0,
    kinds: kinds.length,
    fields: fields?.total ?? 0,
  }
  return { counts, needs, kinds }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getJobsPage(workspaceId: string, database: CustomShellDb = db) {
  const [row, counted] = await Promise.all([pageRow(workspaceId, database), jobsCounts(workspaceId, database)])
  return {
    page: pageOf(row),
    sections: { hidden: readSections(row?.sections.hidden), order: readSections(row?.sections.order) },
    ...counted,
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
const LIST_SHOWN = 5

/** Overview's figures and lists. */
export type JobsOverview = {
  waiting: number
  /** When the one that has waited longest was sent. */
  oldestWaiting: Date | null
  applicationsThisWeek: number
  applicationsWeekBefore: number
  open: number
  closing: { id: string; title: string; placeName: string; closesAt: Date }[]
  /** With each job's status, so a row opens on the tab the job is on. */
  mostApplied: { id: string; title: string; placeName: string; applications: number; status: JobStatus }[]
}

export async function jobsOverview(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<JobsOverview> {
  const weekAgo = new Date(at.getTime() - 7 * DAY_MS)
  const open = and(eq(siteJobs.workspaceId, workspaceId), eq(siteJobs.status, "open"), isAJob)
  const people = database
    .select({ jobId: jobApplications.jobId, people: sql<number>`count(*)::int`.as("people") })
    .from(jobApplications)
    .where(eq(jobApplications.workspaceId, workspaceId))
    .groupBy(jobApplications.jobId)
    .as("people")
  const [needs, thisWeek, weekBefore, [opened], closing, most] = await Promise.all([
    jobsNeedingYou(workspaceId, database),
    applicationsSince(workspaceId, weekAgo, at, database),
    applicationsSince(workspaceId, new Date(at.getTime() - 14 * DAY_MS), weekAgo, database),
    database.select({ total }).from(siteJobs).where(open),
    readJobs(and(open, sql`${siteJobs.closesAt} <= ${new Date(at.getTime() + 7 * DAY_MS).toISOString()}::timestamptz`), database, {
      order: [asc(siteJobs.closesAt)],
      limit: LIST_SHOWN,
    }),
    database
      .select({ id: siteJobs.id, title: siteJobs.title, placeName: jobPlaceName, applications: people.people, status: siteJobs.status })
      .from(siteJobs)
      .innerJoin(people, eq(people.jobId, siteJobs.id))
      .leftJoin(directoryListings, listingOfJob)
      .where(and(eq(siteJobs.workspaceId, workspaceId), isNull(siteJobs.changesJobId)))
      .orderBy(desc(people.people), desc(siteJobs.createdAt), asc(siteJobs.id))
      .limit(LIST_SHOWN),
  ])
  return {
    waiting: needs.total,
    oldestWaiting: needs.rows[0]?.waitingSince ?? null,
    applicationsThisWeek: thisWeek,
    applicationsWeekBefore: weekBefore,
    open: opened?.total ?? 0,
    closing: closing.map((job) => ({ id: job.id, title: job.title, placeName: job.place.name, closesAt: job.closesAt! })),
    mostApplied: most.map((job) => ({ ...job, status: readJobStatus(job.status) })),
  }
}
