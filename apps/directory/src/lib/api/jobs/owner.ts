import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { CustomSection } from "@/lib/directory/custom-fields"
import { wallClockAt } from "@/lib/events/event-time"
import { STAGES, type Stage } from "@/lib/jobs/application-fields"
import type { JobDetails } from "@/lib/jobs/job-fields"
import { jobDetailsSchema } from "@/lib/jobs/job-input"
import type { JobKind } from "@/lib/jobs/job-kinds"
import { listCustomSections } from "@/server/directory/custom-sections"
import { siteJobPayRequired, siteTimeZone } from "@/server/directory/settings"
import { userGet, userPost } from "@/server/guards"
import type { JobApplication } from "@/server/jobs/applications"
import { tellAdminsAboutJob } from "@/server/jobs/job-mail"
import { listJobKinds } from "@/server/jobs/kinds"
import {
  changeOwnerJob,
  fillOwnerJob,
  ownerApplicants,
  ownerJobsFor,
  ownerSiteOf,
  postOwnerJobAgain,
  sendOwnerJob,
  setOwnerApplicantStage,
  withdrawOwnerJob,
  type OwnerJob,
  type OwnerJobs,
  type OwnerJobSend,
} from "@/server/jobs/owner-jobs"
import { siteForJobs } from "@/server/jobs/site"

import { getClaimErrorMessage } from "../directory/claims"

export type { JobApplication, OwnerJob, OwnerJobs }

/**
 * A listing owner's doors for their own jobs, on the business dashboard (task jobs/01,
 * Parts 4 to 7 and 12). Every one needs a signed-in account, and each checks
 * on the server that the account looks after the listing, so an id sent by
 * hand for somebody else's gets nowhere. Refusals come back as words for the
 * owner rather than as failures.
 */
export const getOwnerJobErrorMessage = getClaimErrorMessage

type Sent = { sent: true } | { sent: false; problem: string }

const idInput = z.string().min(1).max(36)

async function answer(result: OwnerJobSend): Promise<Sent> {
  if (result.outcome === "refused") return { sent: false, problem: result.problem }
  await tellAdminsAboutJob(result, result.kind)
  return { sent: true }
}

const sendJobFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ claimId: idInput, details: jobDetailsSchema }))
  .handler(async ({ data, context }) => answer(await sendOwnerJob(context.user.id, data.claimId, data.details)))

/** A new job at the owner's listing, onto the admin's Waiting tab. */
export function sendJobForMyListing(claimId: string, details: JobDetails) {
  return sendJobFn({ data: { claimId, details } })
}

const changeJobFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ jobId: idInput, details: jobDetailsSchema }))
  .handler(async ({ data, context }) => answer(await changeOwnerJob(context.user.id, data.jobId, data.details)))

/** New details for one of the owner's jobs: a change to a live one, or a fix to one that was not approved. */
export function sendChangeToMyJob(jobId: string, details: JobDetails) {
  return changeJobFn({ data: { jobId, details } })
}

const jobInput = z.object({ jobId: idInput })

const fillJobFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(jobInput)
  .handler(async ({ data, context }) => fillOwnerJob(context.user.id, data.jobId))

/** "Mark as filled": the job closes at once, with no review. */
export function markMyJobFilled(jobId: string) {
  return fillJobFn({ data: { jobId } })
}

const againFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(jobInput)
  .handler(async ({ data, context }): Promise<Sent> => {
    const siteId = await ownerSiteOf(context.user.id, { jobId: data.jobId })
    if (!siteId) return { sent: false, problem: "That job is not one of yours." }
    const today = wallClockAt(await siteTimeZone(siteId), new Date()).slice(0, 10)
    return answer(await postOwnerJobAgain(context.user.id, data.jobId, today))
  })

/** "Post again": a new job with a closed one's details, onto the Waiting tab. */
export function postMyJobAgain(jobId: string) {
  return againFn({ data: { jobId } })
}

const withdrawFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(jobInput)
  .handler(async ({ data, context }) => withdrawOwnerJob(context.user.id, data.jobId))

/** "Withdraw": a job, or a change to a live one, taken back while it still waits for the admin. */
export function withdrawMyJob(jobId: string) {
  return withdrawFn({ data: { jobId } })
}

const loadJobsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<OwnerJobs> => ownerJobsFor(context.user.id))

/** The jobs this account posted, by listing, and whether each site's Jobs page is on. */
export function loadMyListingJobs() {
  return loadJobsFn()
}

/** What the owner's window needs from the site: its kinds, its own fields, and whether pay must be there. */
export type OwnerJobForm = {
  kinds: JobKind[]
  sections: CustomSection[]
  payRequired: boolean
  /** Where applications go until the owner types another address. */
  email: string
}

const loadFormFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ claimId: idInput }))
  .handler(async ({ data, context }): Promise<OwnerJobForm | null> => {
    const siteId = await ownerSiteOf(context.user.id, { claimId: data.claimId })
    if (!siteId) return null
    const [kinds, sections, payRequired] = await Promise.all([
      listJobKinds(siteId),
      listCustomSections(siteId, undefined, "job"),
      siteJobPayRequired(siteId),
    ])
    return { kinds: kinds.map((kind) => ({ ...kind, jobCount: 0 })), sections, payRequired, email: context.user.email }
  })

export function loadMyJobForm(claimId: string) {
  return loadFormFn({ data: { claimId } })
}

export type MyApplicants = { job: { id: string; title: string; placeName: string }; applicants: JobApplication[] }

const applicantsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(jobInput)
  .handler(async ({ data, context }): Promise<MyApplicants | null> => ownerApplicants(context.user.id, data.jobId))

/** Everybody who applied to one of the owner's jobs, or null when it is not theirs. */
export function loadMyApplicants(jobId: string) {
  return applicantsFn({ data: { jobId } })
}

const stageFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({ jobId: idInput, applicationId: idInput, stage: z.enum(STAGES), emailThem: z.boolean() })
  )
  .handler(async ({ data, context }) => setOwnerApplicantStage(context.user.id, data, siteForJobs))

/** Moves one applicant to a stage. `emailThem` counts only for Not a fit. */
export function saveMyApplicantStage(input: { jobId: string; applicationId: string; stage: Stage; emailThem: boolean }) {
  return stageFn({ data: input })
}
