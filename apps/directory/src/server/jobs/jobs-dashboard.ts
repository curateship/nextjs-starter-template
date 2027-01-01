import { and, asc, desc, eq, isNull, sql } from "drizzle-orm"

import { readJobStatus, RESERVED_JOB_SLUGS, type JobStatus } from "@/lib/jobs/job-fields"
import type { JobsListSection } from "@/lib/jobs/jobs-dashboard-search"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import { weekOfViews, type WeekOfViews } from "@/server/directory/page-views"
import { directoryCustomSections, directoryListings } from "@/server/directory/schema"
import { applicationsSince } from "@/server/jobs/applications"
import { JOB_PATH_PREFIX, jobTabCounts, readJobs } from "@/server/jobs/jobs"
import { isAJob, jobPlaceName, listingOfJob } from "@/server/jobs/place"
import { jobApplications, jobKinds, siteJobs } from "@/server/jobs/schema"

/**
 * The Jobs dashboard's own records (task jobs/01, Part 1): the site's left
 * page, its Dashboards block's rows and Overview's layout, every row's count,
 * and Overview's figures. The same shape as the Events
 * dashboard's (`server/events/events-dashboard.ts`). Admin only, and every
 * read and write is the site's own.
 */

const total = sql<number>`count(*)::int`

/** Each row's pill: every job and change on the four tabs, every application, every kind and every field section. */
export type JobsSectionCounts = Record<JobsListSection, number>

/** Everything the left page draws that a change to a job can move. */
export async function jobsCounts(workspaceId: string, database: CustomShellDb = db) {
  const [tabs, [people], [fields], [kinds]] = await Promise.all([
    jobTabCounts(workspaceId, {}, database),
    database.select({ total }).from(jobApplications).where(eq(jobApplications.workspaceId, workspaceId)),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "job"))),
    database.select({ total }).from(jobKinds).where(eq(jobKinds.workspaceId, workspaceId)),
  ])
  const counts: JobsSectionCounts = {
    jobs: tabs.open + tabs.waiting + tabs.closed + tabs.draft,
    applications: people?.total ?? 0,
    kinds: kinds?.total ?? 0,
    fields: fields?.total ?? 0,
  }
  return { counts }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getJobsPage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counted] = await Promise.all([readDashboardPage("jobs", workspaceId, database), jobsCounts(workspaceId, database)])
  return { ...kept, ...counted }
}

const DAY_MS = 24 * 60 * 60 * 1000
const LIST_SHOWN = 5

/** Overview's figures and lists. */
export type JobsOverview = WeekOfViews & {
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
  const [views, tabs, [longest], thisWeek, weekBefore, closing, most] = await Promise.all([
    weekOfViews(JOB_PATH_PREFIX, workspaceId, RESERVED_JOB_SLUGS, database, at),
    // The number on the Needs you tab, so the two can't disagree.
    jobTabCounts(workspaceId, {}, database),
    database
      .select({ since: sql`coalesce(${siteJobs.submittedAt}, ${siteJobs.createdAt})`.mapWith(siteJobs.createdAt) })
      .from(siteJobs)
      .where(and(eq(siteJobs.workspaceId, workspaceId), eq(siteJobs.status, "waiting")))
      .orderBy(sql`coalesce(${siteJobs.submittedAt}, ${siteJobs.createdAt})`)
      .limit(1),
    applicationsSince(workspaceId, weekAgo, at, database),
    applicationsSince(workspaceId, new Date(at.getTime() - 14 * DAY_MS), weekAgo, database),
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
    ...views,
    waiting: tabs.waiting,
    oldestWaiting: longest?.since ?? null,
    applicationsThisWeek: thisWeek,
    applicationsWeekBefore: weekBefore,
    open: tabs.open,
    closing: closing.map((job) => ({ id: job.id, title: job.title, placeName: job.place.name, closesAt: job.closesAt! })),
    mostApplied: most.map((job) => ({ ...job, status: readJobStatus(job.status) })),
  }
}
