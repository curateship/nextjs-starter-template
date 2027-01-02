import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm"

import { countBulkChange, noBulkChange, type BulkChange } from "@/lib/bulk-change"
import { type VisitorSort } from "@/lib/directory/visitor-sort"
import {
  APPLICANT_ANSWER_MAX,
  APPLICANT_EMAIL_MAX,
  APPLICANT_NAME_MAX,
  APPLICANT_NOTE_MAX,
  APPLICATION_KEEP_DAYS,
  applicationProblems,
  cleanApplicantLine,
  cleanApplicantText,
  readStage,
  type ApplicationInput,
  type ApplicationProblems,
  type Stage,
  STAGES,
} from "@/lib/jobs/application-fields"
import { readJobStatus, type JobStatus } from "@/lib/jobs/job-fields"
import { resumeProblem, resumeTypeOf } from "@/lib/jobs/resume-files"
import { APPLICATION_ALREADY_GONE } from "@/lib/my-dashboard/sentences"
import { appUrlFor } from "@/server/app-url"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { now, uuid } from "@/server/auth/security"
import { safeFileName } from "@/server/crm/attachments"
import { db, type CustomShellDb } from "@/server/db"
import { stageOrder, visitorOrder } from "@/server/directory/visitor-order"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { directoryListings } from "@/server/directory/schema"
import { mailApplicationReceived, mailApplicationToEmployer, mailNotAFit, type SendJobMail } from "@/server/jobs/job-mail"
import { isAJob, jobPlaceName, listingOfJob } from "@/server/jobs/place"
import { queueResumeDelete, resumesTaken, storeResume } from "@/server/jobs/resumes"
import { jobApplications, siteJobs } from "@/server/jobs/schema"
import { ringBell } from "@/server/my-dashboard/notices"

/**
 * People who applied on the site (task jobs/01, Parts 9 to 14).
 *
 * **Who can open one:** an admin of the site, and the owner who posted the
 * job. Nobody else, and never a later owner of the same listing.
 *
 * **How long it is kept:** 90 days after the job closes, then the row and its
 * file go and the job keeps only the number.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** One person, by internet address and by email, on one site in an hour. */
const PER_PERSON_PER_HOUR = 9
/** Everybody together, to one job in an hour. A popular job gets more than a listing's messages do. */
const PER_JOB_PER_HOUR = 60

export const APPLY_CLOSED = "This job is not taking applications any more."
const APPLY_PERSON_BUSY = "You have sent a lot of applications in the last hour. Please try again in an hour."
const APPLY_JOB_BUSY = "A lot of people are applying for this job right now. Please try again in an hour."

/** `mailed`: the applicant was emailed that it arrived, now or the first time they sent it. */
export type ApplyResult = { sent: true; mailed: boolean } | { sent: false; problem?: string; problems?: ApplicationProblems }

export type ResumeUpload = { name: string; size: number; bytes: () => Promise<Uint8Array> }

async function countApply(key: string, limit: number, refusal: string, database: CustomShellDb) {
  try {
    await enforceRateLimit(key, { maxAttempts: limit, windowSeconds: 60 * 60 }, database)
  } catch (error) {
    if (error instanceof RateLimitError) throw new Error(refusal)
    throw error
  }
}

/** The open job a form is for, as the application needs it. */
async function openJobForApplying(workspaceId: string, jobId: string, at: Date, database: CustomShellDb) {
  const [job] = await database
    .select({
      id: siteJobs.id,
      workspaceId: siteJobs.workspaceId,
      title: siteJobs.title,
      slug: siteJobs.slug,
      question: siteJobs.question,
      questionRequired: siteJobs.questionRequired,
      applyEmail: siteJobs.applyEmail,
      ownerUserId: siteJobs.ownerUserId,
      placeName: jobPlaceName,
    })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .where(
      and(
        eq(siteJobs.workspaceId, workspaceId),
        eq(siteJobs.id, jobId),
        eq(siteJobs.status, "open"),
        eq(siteJobs.applyBy, "form"),
        sql`${siteJobs.closesAt} > ${at.toISOString()}::timestamptz`
      )
    )
    .limit(1)
  return job ?? null
}

/**
 * Takes one application: saved first, then the employer's email and the
 * applicant's. The same person applying twice for one job is told the same
 * thing both times, and nothing is saved or sent the second time.
 */
export async function applyToJob(
  site: { id: string; name: string; url: string },
  jobId: string,
  input: ApplicationInput,
  from: { ip: string; userId: string | null },
  resume: ResumeUpload | null = null,
  options: {
    database?: CustomShellDb
    send?: SendJobMail
    at?: Date
    store?: typeof storeResume
    takesResumes?: boolean
  } = {}
): Promise<ApplyResult> {
  const database = options.database ?? db
  const send = options.send ?? sendDirectoryEmail
  const at = options.at ?? now()

  const job = await openJobForApplying(site.id, jobId, at, database)
  if (!job) return { sent: false, problem: APPLY_CLOSED }

  // Before anything is counted, so an empty box does not cost one of the nine.
  const problems = applicationProblems(input, job)
  if (Object.keys(problems).length) return { sent: false, problems }
  const fileProblem = resume ? resumeProblem(resume) : null
  if (fileProblem) return { sent: false, problem: fileProblem }

  const email = input.email.trim().toLowerCase().slice(0, APPLICANT_EMAIL_MAX)
  // It becomes the reply-to of the employer's email, where a comma or a
  // bracket could name a second person.
  if (/[,;<>"]/.test(email)) return { sent: false, problems: { email: "Add an email they can reply to." } }

  try {
    await countApply(`job-apply-ip:${site.id}:${from.ip}`, PER_PERSON_PER_HOUR, APPLY_PERSON_BUSY, database)
    await countApply(`job-apply-email:${site.id}:${email}`, PER_PERSON_PER_HOUR, APPLY_PERSON_BUSY, database)
    await countApply(`job-apply-job:${job.id}`, PER_JOB_PER_HOUR, APPLY_JOB_BUSY, database)
  } catch (error) {
    return { sent: false, problem: (error as Error).message }
  }

  const [already] = await database
    .select({ id: jobApplications.id })
    .from(jobApplications)
    .where(and(eq(jobApplications.jobId, job.id), eq(jobApplications.email, email)))
    .limit(1)
  if (already) return { sent: true, mailed: true }

  let file: { resumePath: string; resumeName: string; resumeType: string; resumeSize: number } | null = null
  if (resume) {
    if (!(options.takesResumes ?? (await resumesTaken(database)))) {
      return { sent: false, problem: "This site can't take résumés right now. Send your application without it." }
    }
    const bytes = await resume.bytes()
    const type = resumeTypeOf(resume.name, bytes)
    if (!type) return { sent: false, problem: "That file is not a PDF or a Word file. Pick another one." }
    try {
      file = {
        resumePath: await (options.store ?? storeResume)(site.id, bytes),
        resumeName: safeFileName(resume.name),
        resumeType: type,
        resumeSize: bytes.byteLength,
      }
    } catch (error) {
      console.warn(`[directory jobs] a résumé could not be stored: ${String(error)}`)
      return { sent: false, problem: "The résumé could not be saved. Try again, or send your application without it." }
    }
  }

  const name = cleanApplicantLine(input.name, APPLICANT_NAME_MAX)
  const note = cleanApplicantText(input.note, APPLICANT_NOTE_MAX)
  const answer = job.question ? cleanApplicantText(input.answer, APPLICANT_ANSWER_MAX) : ""
  const id = uuid()
  let saved: { id: string } | undefined
  try {
    ;[saved] = await database
      .insert(jobApplications)
      .values({
        id,
        workspaceId: site.id,
        jobId: job.id,
        userId: from.userId,
        name,
        email,
        note,
        question: job.question,
        answer,
        ...file,
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoNothing()
      .returning({ id: jobApplications.id })
  } finally {
    // Sent twice at once, or not saved at all: this file belongs to nobody.
    if (!saved && file) await queueResumeDelete(file.resumePath, database)
  }
  if (!saved) return { sent: true, mailed: true }

  const mailJob = { workspaceId: site.id, title: job.title, placeName: job.placeName }
  await ringBell(
    {
      siteId: site.id,
      to: { userId: job.ownerUserId },
      text: `New applicant for ${job.title}`,
      href: `/my/business/jobs?applicants=${job.id}`,
    },
    database
  )
  const told = job.applyEmail
    ? await mailApplicationToEmployer(
        {
          site,
          job: mailJob,
          to: job.applyEmail,
          applicant: { name, email, note, question: job.question, answer, hasResume: file !== null },
          url: job.ownerUserId
            ? `${site.url}/my/business/jobs?applicants=${job.id}`
            : appUrlFor(`/admin/jobs?section=applications&open=${id}`),
          urlLabel: "Open the application",
        },
        send,
        database
      )
    : false
  if (!told) console.warn(`[directory jobs] application ${id} was saved, but its employer was not emailed.`)
  return { sent: true, mailed: await mailApplicationReceived({ site, job: mailJob, to: email }, send, database) }
}

// ---------------------------------------------------------------------------
// Reading them
// ---------------------------------------------------------------------------

/** One applicant as the dashboard and the owner's window show them. */
export type JobApplication = {
  id: string
  jobId: string
  jobTitle: string
  jobStatus: JobStatus
  jobClosedAt: Date | null
  placeName: string
  name: string
  email: string
  note: string
  question: string
  answer: string
  resume: { name: string; size: number } | null
  stage: Stage
  refusalSentAt: Date | null
  createdAt: Date
}

const applicationColumns = {
  id: jobApplications.id,
  jobId: jobApplications.jobId,
  jobTitle: siteJobs.title,
  jobStatus: siteJobs.status,
  jobClosedAt: siteJobs.closedAt,
  placeName: jobPlaceName,
  name: jobApplications.name,
  email: jobApplications.email,
  note: jobApplications.note,
  question: jobApplications.question,
  answer: jobApplications.answer,
  resumeName: jobApplications.resumeName,
  resumeSize: jobApplications.resumeSize,
  stage: jobApplications.stage,
  refusalSentAt: jobApplications.refusalSentAt,
  createdAt: jobApplications.createdAt,
}

async function readApplications(
  where: SQL | undefined,
  database: CustomShellDb,
  options: { limit?: number; offset?: number } & VisitorSort = {}
): Promise<JobApplication[]> {
  let query = database
    .select(applicationColumns)
    .from(jobApplications)
    .innerJoin(siteJobs, eq(siteJobs.id, jobApplications.jobId))
    .leftJoin(directoryListings, listingOfJob)
    .where(where)
    .orderBy(
      ...visitorOrder(options, {
        person: jobApplications.name,
        about: siteJobs.title,
        place: jobPlaceName,
        stage: stageOrder(jobApplications.stage, STAGES),
        when: jobApplications.createdAt,
        id: jobApplications.id,
      })
    )
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  return (await query).map(({ resumeName, resumeSize, ...row }) => ({
    ...row,
    jobStatus: readJobStatus(row.jobStatus),
    stage: readStage(row.stage),
    resume: resumeName ? { name: resumeName, size: resumeSize ?? 0 } : null,
  }))
}

export async function listApplications(
  workspaceId: string,
  query: { stage?: Stage; jobId?: string; search?: string; limit?: number; offset?: number } & VisitorSort,
  database: CustomShellDb = db
): Promise<{ applications: JobApplication[]; total: number }> {
  const pattern = query.search?.trim() ? `%${query.search.trim()}%` : null
  const where = and(
    eq(jobApplications.workspaceId, workspaceId),
    query.stage ? eq(jobApplications.stage, query.stage) : undefined,
    query.jobId ? eq(jobApplications.jobId, query.jobId) : undefined,
    pattern
      ? or(ilike(jobApplications.name, pattern), ilike(jobApplications.email, pattern), ilike(siteJobs.title, pattern))
      : undefined
  )
  const [applications, [found]] = await Promise.all([
    readApplications(where, database, { ...query, limit: query.limit ?? 50 }),
    database
      .select({ total: count() })
      .from(jobApplications)
      .innerJoin(siteJobs, eq(siteJobs.id, jobApplications.jobId))
      .where(where),
  ])
  return { applications, total: found?.total ?? 0 }
}

export async function findApplication(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<JobApplication | null> {
  const [row] = await readApplications(
    and(eq(jobApplications.workspaceId, workspaceId), eq(jobApplications.id, id)),
    database,
    { limit: 1 }
  )
  return row ?? null
}

/** Everybody who applied to one job, newest first, for its owner's window. The caller proves whose job it is. */
export function applicationsForJob(workspaceId: string, jobId: string, database: CustomShellDb = db) {
  return readApplications(
    and(eq(jobApplications.workspaceId, workspaceId), eq(jobApplications.jobId, jobId)),
    database,
    { limit: 500 }
  )
}

/** A résumé's place in storage, for the guarded route. The caller proves who is asking. */
export async function resumeOf(
  where: { id: string; workspaceId?: string },
  database: CustomShellDb = db
): Promise<{ jobId: string; path: string; name: string } | null> {
  const [row] = await database
    .select({ jobId: jobApplications.jobId, path: jobApplications.resumePath, name: jobApplications.resumeName })
    .from(jobApplications)
    .where(
      and(
        eq(jobApplications.id, where.id),
        where.workspaceId ? eq(jobApplications.workspaceId, where.workspaceId) : undefined
      )
    )
    .limit(1)
  return row?.path ? { jobId: row.jobId, path: row.path, name: row.name ?? "resume" } : null
}

/** One line of My applications. It never carries the stage. */
export type MyApplication = {
  id: string
  jobTitle: string
  jobSlug: string
  placeName: string
  /** Whether the job is still up. */
  open: boolean
  appliedAt: Date
  closedAt: Date | null
}

/** The jobs this account applied to while signed in, on this site, newest first (Part 14). */
export async function myApplications(
  workspaceId: string,
  userId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<MyApplication[]> {
  const rows = await database
    .select({
      id: jobApplications.id,
      jobTitle: siteJobs.title,
      jobSlug: siteJobs.slug,
      placeName: jobPlaceName,
      status: siteJobs.status,
      closesAt: siteJobs.closesAt,
      closedAt: siteJobs.closedAt,
      appliedAt: jobApplications.createdAt,
    })
    .from(jobApplications)
    .innerJoin(siteJobs, eq(siteJobs.id, jobApplications.jobId))
    .leftJoin(directoryListings, listingOfJob)
    .where(and(eq(jobApplications.workspaceId, workspaceId), eq(jobApplications.userId, userId)))
    .orderBy(desc(jobApplications.createdAt), asc(jobApplications.id))
    .limit(200)
  return rows.map(({ status, closesAt, ...row }) => {
    const open = status === "open" && closesAt !== null && closesAt > at
    return { ...row, open, closedAt: open ? null : (row.closedAt ?? closesAt) }
  })
}

// ---------------------------------------------------------------------------
// Changing them
// ---------------------------------------------------------------------------

/** Moves applicants to a stage. Nobody is emailed by this. */
export async function setApplicationsStage(
  workspaceId: string,
  ids: string[],
  stage: Stage,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const asked = and(eq(jobApplications.workspaceId, workspaceId), inArray(jobApplications.id, ids))
  const found = await database
    .select({ id: jobApplications.id, stage: jobApplications.stage })
    .from(jobApplications)
    .where(asked)
  const same = found.filter((row) => row.stage === stage).map((row) => row.id)
  const changed =
    found.length > same.length
      ? await database
          .update(jobApplications)
          .set({ stage, updatedAt: now() })
          .where(and(asked, sql`${jobApplications.stage} <> ${stage}`))
          .returning({ id: jobApplications.id })
      : []
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

/**
 * Marks one applicant Not a fit and, when the employer ticked it, sends the
 * short fixed email (Tyler, 21 Dec 2026: "Employer chooses each time"). The
 * email goes once however many times it is pressed. `emailed` is whether this
 * press sent it.
 */
export async function markNotAFit(
  site: { id: string; name: string },
  id: string,
  emailThem: boolean,
  options: { database?: CustomShellDb; send?: SendJobMail } = {}
): Promise<{ emailed: boolean }> {
  const database = options.database ?? db
  const application = await findApplication(site.id, id, database)
  if (!application) throw new Error("That application no longer exists.")
  await setApplicationsStage(site.id, [id], "not_a_fit", database)
  if (!emailThem) return { emailed: false }

  const at = now()
  const thisOne = and(eq(jobApplications.workspaceId, site.id), eq(jobApplications.id, id))
  // Claimed before it is sent, so two presses at once send one email.
  const [mine] = await database
    .update(jobApplications)
    .set({ refusalSentAt: at })
    .where(and(thisOne, isNull(jobApplications.refusalSentAt)))
    .returning({ id: jobApplications.id })
  // They were told the first time, and are not told twice.
  if (!mine) return { emailed: true }
  const emailed = await mailNotAFit(
    {
      site,
      job: { workspaceId: site.id, title: application.jobTitle, placeName: application.placeName },
      to: application.email,
    },
    options.send,
    database
  )
  if (!emailed) await database.update(jobApplications).set({ refusalSentAt: null }).where(thisOne)
  return { emailed }
}

/**
 * Takes one of this account's own applications back (task directory/52, Part
 * 25). The employer no longer sees it, and its résumé goes the way every
 * deleted application's does.
 */
export async function withdrawMyApplication(
  workspaceId: string,
  userId: string,
  applicationId: string,
  database: CustomShellDb = db
): Promise<void> {
  const [gone] = await database
    .delete(jobApplications)
    .where(
      and(
        eq(jobApplications.id, applicationId),
        eq(jobApplications.workspaceId, workspaceId),
        eq(jobApplications.userId, userId)
      )
    )
    .returning({ id: jobApplications.id })
  if (!gone) throw new Error(APPLICATION_ALREADY_GONE)
}

/** Deletes applications. A trigger queues their files, and the next pass deletes those from storage. */
export async function deleteApplications(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  const rows = await database
    .delete(jobApplications)
    .where(and(eq(jobApplications.workspaceId, workspaceId), inArray(jobApplications.id, ids)))
    .returning({ id: jobApplications.id })
  const done = new Set(rows.map((row) => row.id))
  return { done: [...done], kept: ids.filter((id) => !done.has(id)) }
}

/**
 * Deletes every application whose job closed 90 days ago or more, and leaves
 * the number on the job, in one statement so the two never disagree.
 */
export async function forgetOldApplications(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const cutoff = new Date(at.getTime() - APPLICATION_KEEP_DAYS * DAY_MS)
  const result = await database.execute(sql`
    WITH gone AS (
      DELETE FROM ${jobApplications} AS application
      USING ${siteJobs} AS job
      WHERE application.job_id = job.id AND job.status = 'closed' AND job.closed_at <= ${cutoff.toISOString()}::timestamptz
      RETURNING application.job_id
    ), counted AS (
      SELECT job_id, count(*)::int AS people FROM gone GROUP BY job_id
    )
    UPDATE ${siteJobs} AS job
    SET applications_forgotten = job.applications_forgotten + counted.people
    FROM counted
    WHERE job.id = counted.job_id
    RETURNING counted.people
  `)
  return (result.rows as { people: number }[]).reduce((sum, row) => sum + Number(row.people), 0)
}

/** How many applied since a moment, for Overview's "Applications this week". */
export async function applicationsSince(workspaceId: string, since: Date, until: Date, database: CustomShellDb = db): Promise<number> {
  const [row] = await database
    .select({ total: count() })
    .from(jobApplications)
    .innerJoin(siteJobs, and(eq(siteJobs.id, jobApplications.jobId), isAJob))
    .where(
      and(
        eq(jobApplications.workspaceId, workspaceId),
        gte(jobApplications.createdAt, since),
        lte(jobApplications.createdAt, until)
      )
    )
  return row?.total ?? 0
}
