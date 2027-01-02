import { isDeepStrictEqual } from "node:util"

import { and, count, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm"

import type { Stage } from "@/lib/jobs/application-fields"
import { copyOfDetails, type JobCloseReason, type JobDetails, type JobStatus } from "@/lib/jobs/job-fields"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { now, uuid } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { forgetAddressesOf, releaseAddress } from "@/server/directory/old-addresses"
import { directoryClaims, directoryListings } from "@/server/directory/schema"
import { applicationsForJob, findApplication, markNotAFit, setApplicationsStage } from "@/server/jobs/applications"
import { mailJobDecision, type SendJobMail } from "@/server/jobs/job-mail"
import {
  approveJob,
  closeOpenJobs,
  detailsForSave,
  findJob,
  freeJobSlug,
  JOB_ERRORS,
  jobPublishProblem,
  readJobs,
  rejectJob,
} from "@/server/jobs/jobs"
import { isAJob } from "@/server/jobs/place"
import { jobApplications, siteJobs } from "@/server/jobs/schema"
import { ringBell } from "@/server/my-dashboard/notices"
import { customShellUsers } from "@/server/schema"

/**
 * Jobs a listing's owner posts from the business dashboard (task jobs/01, Parts 4 to 7
 * and 12), the same rules as the owner's deals
 * (`server/promotions/owner-requests.ts`).
 *
 * Every new job and every change waits for an admin. "Mark as filled" is the
 * one thing that does not. The listing always comes from the owner's approved
 * claim, looked up by the claim **and** the account, so an id from somebody
 * else's claim is simply not found. A job, and the people who applied to it,
 * can be opened only by the account that posted it, and only while that
 * account still looks after the listing.
 */

/** How many jobs and changes one owner may send in an hour. */
const OWNER_JOBS_PER_HOUR = 20

const NOT_YOURS = "That job is not one of yours."

export type OwnerJobSend =
  | { outcome: "sent"; id: string; workspaceId: string; title: string; placeName: string; kind: "new" | "change" }
  | { outcome: "refused"; problem: string }

const refused = (problem: string): OwnerJobSend => ({ outcome: "refused", problem })

/** The owner's approved claim on one listing, with the listing and the site. */
async function ownerClaim(
  userId: string,
  claim: { claimId: string } | { listingId: string },
  database: CustomShellDb
) {
  const [row] = await database
    .select({
      workspaceId: directoryClaims.workspaceId,
      listingId: directoryListings.id,
      listingTitle: directoryListings.title,
      listingStatus: directoryListings.status,
    })
    .from(directoryClaims)
    .innerJoin(
      directoryListings,
      and(
        eq(directoryListings.id, directoryClaims.listingId),
        eq(directoryListings.workspaceId, directoryClaims.workspaceId)
      )
    )
    .where(
      and(
        "claimId" in claim ? eq(directoryClaims.id, claim.claimId) : eq(directoryClaims.listingId, claim.listingId),
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved")
      )
    )
    .limit(1)
  return row ?? null
}

/** One of this owner's own jobs, while they still look after its listing. */
async function ownersJob(userId: string, jobId: string, database: CustomShellDb) {
  const [job] = await readJobs(and(eq(siteJobs.id, jobId), eq(siteJobs.ownerUserId, userId), isAJob), database, { limit: 1 })
  if (!job?.place.listingId) return null
  const claim = await ownerClaim(userId, { listingId: job.place.listingId }, database)
  return claim && claim.workspaceId === job.workspaceId ? { job, claim } : null
}

/** The site one of this owner's own claims or jobs is on, or null when it is not theirs. */
export async function ownerSiteOf(
  userId: string,
  of: { claimId: string } | { jobId: string },
  database: CustomShellDb = db
): Promise<string | null> {
  const claim = "jobId" in of ? (await ownersJob(userId, of.jobId, database))?.claim : await ownerClaim(userId, of, database)
  return claim?.workspaceId ?? null
}

/** The refusals every owner send shares: the page switch, the details, the pay, the limit. */
async function checkOwnerSend(
  userId: string,
  claim: NonNullable<Awaited<ReturnType<typeof ownerClaim>>>,
  input: JobDetails,
  database: CustomShellDb
): Promise<{ ok: true; details: JobDetails } | { ok: false; problem: string }> {
  if ((await readPageVisibility(claim.workspaceId, "/jobs", database)) === "off") {
    return { ok: false, problem: "This site has its Jobs page switched off, so there is nowhere for the job to appear." }
  }
  let details: JobDetails
  try {
    details = await detailsForSave(claim.workspaceId, input, database)
  } catch (error) {
    return { ok: false, problem: (error as Error).message }
  }
  const problem = await jobPublishProblem(
    claim.workspaceId,
    { ...details, place: { name: claim.listingTitle, listingStatus: claim.listingStatus } },
    database
  )
  if (problem) return { ok: false, problem }
  try {
    await enforceRateLimit(
      `job-owner-request:${userId}`,
      { maxAttempts: OWNER_JOBS_PER_HOUR, windowSeconds: 60 * 60 },
      database
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      return {
        ok: false,
        problem: `You have sent ${OWNER_JOBS_PER_HOUR} jobs and changes in the last hour. Please send the rest in an hour.`,
      }
    }
    throw error
  }
  return { ok: true, details }
}

/** An owner's new job, onto the Waiting tab. */
export async function sendOwnerJob(
  userId: string,
  claimId: string,
  input: JobDetails,
  database: CustomShellDb = db
): Promise<OwnerJobSend> {
  const claim = await ownerClaim(userId, { claimId }, database)
  if (!claim) return refused("You do not look after that listing.")
  const checked = await checkOwnerSend(userId, claim, input, database)
  if (!checked.ok) return refused(checked.problem)

  const at = now()
  const id = uuid()
  const slug = await freeJobSlug(claim.workspaceId, checked.details.title, database)
  await database.insert(siteJobs).values({
    ...checked.details,
    id,
    workspaceId: claim.workspaceId,
    slug,
    listingId: claim.listingId,
    status: "waiting",
    submittedAt: at,
    createdByUserId: userId,
    ownerUserId: userId,
    fromOwner: true,
    createdAt: at,
    updatedAt: at,
  })
  await releaseAddress(database, claim.workspaceId, "job", [slug])
  return {
    outcome: "sent",
    id,
    workspaceId: claim.workspaceId,
    title: checked.details.title,
    placeName: claim.listingTitle,
    kind: "new",
  }
}

/**
 * New details for one of the owner's jobs. One that was not approved is fixed
 * and waits again. One that is open stays exactly as it is, and the change
 * waits beside it: one at a time, and it never adds days.
 */
export async function changeOwnerJob(
  userId: string,
  jobId: string,
  input: JobDetails,
  database: CustomShellDb = db
): Promise<OwnerJobSend> {
  const found = await ownersJob(userId, jobId, database)
  if (!found) return refused(NOT_YOURS)
  const { job, claim } = found
  if (job.status !== "open" && job.status !== "refused") {
    return refused(
      job.status === "closed"
        ? "That job is closed. Post it again instead."
        : "That job is still waiting for the admin. You can change it once it has been read."
    )
  }
  const [change] =
    job.status === "open"
      ? await database
          .select({ id: siteJobs.id, status: siteJobs.status })
          .from(siteJobs)
          .where(eq(siteJobs.changesJobId, job.id))
          .limit(1)
      : []
  if (change?.status === "waiting") {
    return refused(
      "Your last change to this job is still waiting for the admin. You can send another once it has been read."
    )
  }
  const checked = await checkOwnerSend(userId, claim, input, database)
  if (!checked.ok) return refused(checked.problem)
  const { details } = checked

  const at = now()
  const sent = { workspaceId: job.workspaceId, title: details.title, placeName: claim.listingTitle }

  if (job.status === "refused") {
    const [row] = await database
      .update(siteJobs)
      .set({ ...details, status: "waiting", reviewNote: "", submittedAt: at, updatedAt: at })
      .where(and(eq(siteJobs.id, job.id), eq(siteJobs.status, "refused")))
      .returning({ id: siteJobs.id })
    return row ? { outcome: "sent", id: row.id, ...sent, kind: "new" } : refused(JOB_ERRORS.dealtWith)
  }

  if (isDeepStrictEqual(copyOfDetails(job), details)) {
    return refused("Nothing is different from the live job.")
  }
  const id = uuid()
  const saved = await database.transaction(async (tx) => {
    // The answer to the last change goes, because this one takes its place.
    if (change) await tx.delete(siteJobs).where(and(eq(siteJobs.id, change.id), eq(siteJobs.status, "refused")))
    const [row] = await tx
      .insert(siteJobs)
      .values({
        ...details,
        id,
        workspaceId: job.workspaceId,
        listingId: job.place.listingId,
        status: "waiting",
        submittedAt: at,
        createdByUserId: userId,
        ownerUserId: userId,
        fromOwner: true,
        changesJobId: job.id,
        createdAt: at,
        updatedAt: at,
      })
      // Sent twice at once: the job has room for one.
      .onConflictDoNothing()
      .returning({ id: siteJobs.id })
    return row
  })
  return saved
    ? { outcome: "sent", id, ...sent, kind: "change" }
    : refused("Your last change to this job is still waiting for the admin.")
}

/**
 * "Mark as filled": the job closes at once with no review, and a change still
 * waiting is answered with a note. Pressing it twice is the same as once.
 */
export async function fillOwnerJob(
  userId: string,
  jobId: string,
  database: CustomShellDb = db
): Promise<{ filled: true } | { filled: false; problem: string }> {
  const found = await ownersJob(userId, jobId, database)
  if (!found) return { filled: false, problem: NOT_YOURS }
  if (found.job.status === "closed") return { filled: true }
  if (found.job.status !== "open") return { filled: false, problem: "That job is not open." }
  await closeOpenJobs(eq(siteJobs.id, jobId), "filled", database)
  return { filled: true }
}

/**
 * "Post again": a new job with a closed one's details, onto the Waiting tab
 * like any other. A start date that has been is left out.
 */
export async function postOwnerJobAgain(
  userId: string,
  jobId: string,
  today: string,
  database: CustomShellDb = db
): Promise<OwnerJobSend> {
  const found = await ownersJob(userId, jobId, database)
  if (!found) return refused(NOT_YOURS)
  if (found.job.status !== "closed") return refused("That job is not closed, so there is nothing to post again.")
  const [claim] = await database
    .select({ id: directoryClaims.id })
    .from(directoryClaims)
    .where(
      and(
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.listingId, found.claim.listingId),
        eq(directoryClaims.status, "approved")
      )
    )
    .limit(1)
  if (!claim) return refused(NOT_YOURS)
  const details = copyOfDetails(found.job)
  return sendOwnerJob(
    userId,
    claim.id,
    { ...details, startDate: details.startDate && details.startDate >= today ? details.startDate : null },
    database
  )
}

/**
 * "Withdraw" (polish/16, Part 3): the owner takes back what still waits for
 * the admin, as they can with an event. A new job that waits is deleted, and
 * a change that waits beside a live job is deleted while the live job stays
 * as it was. Anything the admin has already answered is not touched, so an
 * approval and a withdraw at the same moment never both happen.
 */
export async function withdrawOwnerJob(
  userId: string,
  jobId: string,
  database: CustomShellDb = db
): Promise<{ withdrawn: true } | { withdrawn: false; problem: string }> {
  const found = await ownersJob(userId, jobId, database)
  if (!found) return { withdrawn: false, problem: NOT_YOURS }
  const { job } = found
  const waiting = and(eq(siteJobs.status, "waiting"), eq(siteJobs.ownerUserId, userId))
  if (job.status === "waiting") {
    const gone = await database.transaction(async (tx) => {
      const deleted = await tx
        .delete(siteJobs)
        .where(and(eq(siteJobs.id, job.id), isNull(siteJobs.changesJobId), waiting))
        .returning({ slug: siteJobs.slug })
      await forgetAddressesOf(tx, job.workspaceId, "job", deleted.map((row) => row.slug).filter(Boolean))
      return deleted.length > 0
    })
    return gone ? { withdrawn: true } : { withdrawn: false, problem: JOB_ERRORS.dealtWith }
  }
  if (job.status === "open") {
    const deleted = await database
      .delete(siteJobs)
      .where(and(eq(siteJobs.changesJobId, job.id), waiting))
      .returning({ id: siteJobs.id })
    return deleted.length ? { withdrawn: true } : { withdrawn: false, problem: JOB_ERRORS.dealtWith }
  }
  return { withdrawn: false, problem: "Only a job or a change that is still waiting for the admin can be withdrawn." }
}

// ---------------------------------------------------------------------------
// The card on the business dashboard
// ---------------------------------------------------------------------------

/** One of the owner's jobs, as the "Jobs at" card shows it. */
export type OwnerJob = {
  id: string
  slug: string
  status: JobStatus
  closeReason: JobCloseReason | null
  openedAt: Date | null
  closesAt: Date | null
  closedAt: Date | null
  /** The admin's note on a job that was not approved. */
  reviewNote: string
  /** When the admin turned down the job, or its change. */
  refusedAt: Date | null
  /** Everybody who applied, those already deleted included. */
  applications: number
  /** How many can still be opened. */
  applicants: number
  /** A change to this live job: waiting, or turned down with its note. */
  change: { status: "waiting" | "refused"; note: string } | null
  details: JobDetails
}

export type OwnerJobs = {
  /** By listing id, newest first. */
  jobs: Record<string, OwnerJob[]>
  /** By site id: whether the Jobs page is on, so there is an Add job button. */
  sites: Record<string, { jobsOn: boolean }>
}

/** How many jobs the business dashboard shows for one listing. */
const OWNER_JOBS_SHOWN = 20

const CARD_ORDER: Record<JobStatus, number> = { open: 0, unpaid: 1, waiting: 1, refused: 2, closed: 3, draft: 4 }

/** The jobs this account posted, by listing. A new owner of a listing sees none of the old owner's. */
export async function ownerJobsFor(userId: string, database: CustomShellDb = db): Promise<OwnerJobs> {
  const claims = await database
    .selectDistinct({ workspaceId: directoryClaims.workspaceId, listingId: directoryClaims.listingId })
    .from(directoryClaims)
    .where(and(eq(directoryClaims.userId, userId), eq(directoryClaims.status, "approved")))
  const sites: OwnerJobs["sites"] = {}
  await Promise.all(
    [...new Set(claims.map((claim) => claim.workspaceId))].map(async (workspaceId) => {
      sites[workspaceId] = { jobsOn: (await readPageVisibility(workspaceId, "/jobs", database)) !== "off" }
    })
  )
  if (!claims.length) return { jobs: {}, sites }

  const mine = and(
    eq(siteJobs.ownerUserId, userId),
    inArray(
      siteJobs.listingId,
      claims.map((claim) => claim.listingId)
    )
  )
  const [rows, changes, people] = await Promise.all([
    readJobs(and(mine, isAJob), database, { order: [desc(siteJobs.createdAt)], limit: 500 }),
    database
      .select({ jobId: siteJobs.changesJobId, status: siteJobs.status, note: siteJobs.reviewNote, reviewedAt: siteJobs.reviewedAt })
      .from(siteJobs)
      .where(and(mine, isNotNull(siteJobs.changesJobId))),
    database
      .select({ jobId: jobApplications.jobId, people: count() })
      .from(jobApplications)
      .innerJoin(siteJobs, eq(siteJobs.id, jobApplications.jobId))
      .where(mine)
      .groupBy(jobApplications.jobId),
  ])
  const changeOf = new Map(changes.map((row) => [row.jobId, row]))
  const peopleOf = new Map(people.map((row) => [row.jobId, row.people]))

  const jobs: OwnerJobs["jobs"] = {}
  for (const job of [...rows].sort((a, b) => CARD_ORDER[a.status] - CARD_ORDER[b.status])) {
    const listingId = job.place.listingId
    if (!listingId) continue
    const list = (jobs[listingId] ??= [])
    if (list.length >= OWNER_JOBS_SHOWN) continue
    const change = changeOf.get(job.id)
    list.push({
      id: job.id,
      slug: job.slug,
      status: job.status,
      closeReason: job.closeReason,
      openedAt: job.openedAt,
      closesAt: job.closesAt,
      closedAt: job.closedAt,
      reviewNote: job.status === "refused" ? job.reviewNote : "",
      refusedAt: job.status === "refused" ? job.reviewedAt : change?.status === "refused" ? change.reviewedAt : null,
      applications: job.applications,
      applicants: peopleOf.get(job.id) ?? 0,
      change: change ? { status: change.status === "waiting" ? "waiting" : "refused", note: change.note } : null,
      details: copyOfDetails(job),
    })
  }
  return { jobs, sites }
}

// ---------------------------------------------------------------------------
// The people who applied
// ---------------------------------------------------------------------------

/** Everybody who applied to one of this owner's jobs, or null when it is not theirs. */
export async function ownerApplicants(userId: string, jobId: string, database: CustomShellDb = db) {
  const found = await ownersJob(userId, jobId, database)
  if (!found) return null
  return {
    job: { id: found.job.id, title: found.job.title, placeName: found.claim.listingTitle },
    applicants: await applicationsForJob(found.job.workspaceId, jobId, database),
  }
}

/** Whether this account may open one job's applications: it posted the job and still looks after the listing. */
export async function ownerMayOpenJob(userId: string, jobId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await ownersJob(userId, jobId, database)) !== null
}

/** Moves one applicant to a stage, for the owner whose job it is. */
export async function setOwnerApplicantStage(
  userId: string,
  input: { jobId: string; applicationId: string; stage: Stage; emailThem: boolean },
  site: (workspaceId: string) => Promise<{ id: string; name: string }>,
  options: { database?: CustomShellDb; send?: SendJobMail } = {}
): Promise<{ emailed: boolean }> {
  const database = options.database ?? db
  const found = await ownersJob(userId, input.jobId, database)
  const application = found ? await findApplication(found.job.workspaceId, input.applicationId, database) : null
  if (!found || !application || application.jobId !== input.jobId) throw new Error("That application is not one of yours.")
  if (input.stage !== "not_a_fit") {
    await setApplicationsStage(found.job.workspaceId, [application.id], input.stage, database)
    return { emailed: false }
  }
  return markNotAFit(await site(found.job.workspaceId), application.id, input.emailThem, options)
}

// ---------------------------------------------------------------------------
// The admin's answer
// ---------------------------------------------------------------------------

/**
 * The decision, then the email to the owner about it. The decision is saved
 * first, and a failed email never undoes it. `emailed` is whether the owner
 * was actually told.
 */
export async function decideJob(
  site: { id: string; url: string },
  id: string,
  input: { approve: boolean; note?: string; adminId: string },
  options: { database?: CustomShellDb; send?: SendJobMail } = {}
): Promise<{ jobId: string; change: boolean; emailed: boolean }> {
  const database = options.database ?? db
  const sent = await findJob(site.id, id, database)
  if (!sent) throw new Error(JOB_ERRORS.gone)
  const decided = input.approve
    ? await approveJob(site.id, id, input.adminId, database)
    : await rejectJob(site.id, id, input.note ?? "", input.adminId, database)

  const href = `/my/business/jobs?listing=${sent.place.listingId}` as const
  await ringBell(
    {
      siteId: site.id,
      to: { userId: sent.ownerUserId },
      text: `${decided.change ? "Your change to " : ""}${sent.title} was ${decided.approved ? "" : "not "}approved`,
      href,
    },
    database
  )
  const [owner] = sent.ownerUserId
    ? await database
        .select({ email: customShellUsers.email })
        .from(customShellUsers)
        .where(eq(customShellUsers.id, sent.ownerUserId))
        .limit(1)
    : []
  const live = decided.approved ? await findJob(site.id, decided.jobId, database) : null
  const emailed = owner
    ? await mailJobDecision(
        {
          job: { workspaceId: site.id, title: sent.title, placeName: sent.place.name },
          to: owner.email,
          change: decided.change,
          approved: decided.approved,
          note: input.approve ? "" : (input.note ?? "").trim(),
          url: live ? `${site.url}/jobs/${live.slug}` : `${site.url}${href}`,
        },
        options.send,
        database
      )
    : false
  return { jobId: decided.jobId, change: decided.change, emailed }
}
