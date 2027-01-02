import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { PageWords } from "@/lib/directory/page-words"
import { pageWordsFor } from "@/server/directory/settings"

import { OWNER_MESSAGE_MAX, OWNER_MESSAGE_NAME_MAX } from "@/lib/directory/field-lengths"
import { JOB_QUESTIONS_CLOSED } from "@/lib/directory/owner-message-sentences"
import {
  APPLICANT_ANSWER_MAX,
  APPLICANT_EMAIL_MAX,
  APPLICANT_NAME_MAX,
  APPLICANT_NOTE_MAX,
  APPLY_TRAP,
  type ApplicationInput,
} from "@/lib/jobs/application-fields"
import { readJobsSearch, type JobsPageSearch } from "@/lib/jobs/jobs-page"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { findCurrentUser } from "@/server/auth/security"
import { enforceHumanCheck, getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { readPageVisibility } from "@/server/content/pages"
import { cleanOwnerMessageInput, countOwnerMessageAttempt } from "@/server/directory/owner-messages"
import { visitorSite, type VisitorSite } from "@/server/directory/public"
import { userGet } from "@/server/guards"
import { dashboardSiteId } from "@/server/my-dashboard/who"
import {
  APPLY_CLOSED,
  applyToJob,
  myApplications,
  type ApplyResult,
  type MyApplication,
} from "@/server/jobs/applications"
import {
  jobsAccessFor,
  readOpenJobs,
  readPublicJob,
  type OpenJobs,
  type PublicJob,
  type PublicJobPage,
  type PublicJobRow,
} from "@/server/jobs/public"
import { askAboutJob } from "@/server/jobs/questions"
import { resumesTaken } from "@/server/jobs/resumes"

export type { ApplyResult, MyApplication, OpenJobs, PublicJob, PublicJobRow }

/**
 * A visitor's doors to a site's jobs (task jobs/01, Parts 1, 9, 14 and 15).
 * All but My applications work with no account, and each of those is written
 * down in `src/app/open-endpoints.ts` with its reason.
 *
 * Each checks the Jobs page's own switch before reading or taking anything. A
 * switched-off Jobs page, or a members-only one asked for by somebody signed
 * out, answers the same as a page that does not exist.
 */

async function siteWithOpenJobs(): Promise<VisitorSite | null> {
  const site = await visitorSite()
  if (!site) return null
  const access = await jobsAccessFor(site.id, async () => Boolean(await findCurrentUser().catch(() => null)))
  return access ? site : null
}

const readJobsPageFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ page: z.number().int().min(1).max(10_000).optional(), q: z.string().max(120).optional() }))
  .handler(async ({ data }): Promise<(OpenJobs & { words: PageWords }) | null> => {
    const site = await siteWithOpenJobs()
    // Read again with the route's rule, because anyone can call this with any text.
    if (!site) return null
    const [page, words] = await Promise.all([readOpenJobs(site, readJobsSearch(data)), pageWordsFor(site, "jobs")])
    return { ...page, words }
  })

/** One page of the visited site's open jobs, or null if the Jobs page is closed. */
export function loadOpenJobs(input: JobsPageSearch) {
  return readJobsPageFn({ data: input })
}

export type JobPageData = PublicJobPage & {
  /** For the check that whoever sends a form is a person, or null when the site has none. */
  humanCheckSiteKey: string | null
  /** Whether this site can keep a résumé, so the form knows to ask for one. */
  takesResumes: boolean
}

const readJobFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(160) }))
  .handler(async ({ data }): Promise<JobPageData | null> => {
    const site = await siteWithOpenJobs()
    const page = site ? await readPublicJob(site, data.slug) : null
    if (!page) return null
    return {
      ...page,
      humanCheckSiteKey: page.open ? getHumanCheckSiteKey() : null,
      takesResumes: page.open && page.job.applyBy === "form" && (await resumesTaken()),
    }
  })

/** One job by its address, or null if there is not one. */
export function loadPublicJob(slug: string) {
  return readJobFn({ data: { slug } })
}

const APPLY_BOXES = {
  name: APPLICANT_NAME_MAX,
  email: APPLICANT_EMAIL_MAX,
  note: APPLICANT_NOTE_MAX,
  answer: APPLICANT_ANSWER_MAX,
} as const satisfies Record<keyof ApplicationInput, number>

const text = (value: FormDataEntryValue | null, max: number) => (typeof value === "string" ? value.slice(0, max) : "")

const applyFn = createServerFn({ method: "POST" })
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error("Expected form data")
    const resume = data.get("resume")
    return {
      jobId: text(data.get("jobId"), 36),
      input: {
        name: text(data.get("name"), APPLY_BOXES.name),
        email: text(data.get("email"), APPLY_BOXES.email),
        note: text(data.get("note"), APPLY_BOXES.note),
        answer: text(data.get("answer"), APPLY_BOXES.answer),
      } satisfies ApplicationInput,
      resume: resume instanceof File && resume.size > 0 ? resume : null,
      trapped: text(data.get(APPLY_TRAP), 10).trim().length > 0,
      humanCheckToken: text(data.get("humanCheckToken"), 4096),
    }
  })
  .handler(async ({ data }): Promise<ApplyResult> => {
    // Guarded by hand because there is no guard for "anybody, but only from
    // our own pages". This is the same check every `adminPost` runs.
    requireAppOrigin()
    const site = await siteWithOpenJobs()
    if (!site || !data.jobId) return { sent: false, problem: APPLY_CLOSED }
    // A bot is told it worked, so it learns nothing, and nothing is kept.
    if (data.trapped) return { sent: true, mailed: true }
    await enforceHumanCheck(data.humanCheckToken || undefined)
    const user = await findCurrentUser().catch(() => null)
    const { resume } = data
    return applyToJob(
      site,
      data.jobId,
      data.input,
      { ip: requestIp(), userId: user?.id ?? null },
      resume && {
        name: resume.name,
        size: resume.size,
        bytes: async () => new Uint8Array(await resume.arrayBuffer()),
      }
    )
  })

/** Sends one application, with its résumé when there is one. */
export function sendApplication(input: ApplicationInput & {
  jobId: string
  resume: File | null
  trap: string
  humanCheckToken?: string
}) {
  const data = new FormData()
  data.set("jobId", input.jobId)
  for (const box of Object.keys(APPLY_BOXES) as (keyof ApplicationInput)[]) data.set(box, input[box])
  if (input.resume) data.set("resume", input.resume)
  data.set(APPLY_TRAP, input.trap)
  if (input.humanCheckToken) data.set("humanCheckToken", input.humanCheckToken)
  return applyFn({ data })
}

/** What an applicant is shown for a fault. A refusal comes back as words of its own. */
export function getApplyErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return message.includes("HUMAN_CHECK_FAILED")
    ? "We could not confirm you are a person. Please try again."
    : "Your application could not be sent. Please try again."
}

const askFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      jobId: z.string().min(1).max(36),
      name: z.string().max(OWNER_MESSAGE_NAME_MAX),
      email: z.string().max(255),
      message: z.string().max(OWNER_MESSAGE_MAX),
      humanCheckToken: z.string().max(4096).optional(),
    })
  )
  .handler(async ({ data }): Promise<{ sent: true }> => {
    requireAppOrigin()
    await enforceHumanCheck(data.humanCheckToken)
    const site = await siteWithOpenJobs()
    if (!site) throw new Error(JOB_QUESTIONS_CLOSED)
    // Before any counting, so an empty box does not cost one of the nine.
    const input = cleanOwnerMessageInput(data)
    await countOwnerMessageAttempt(site.id, requestIp(), input.email, { jobId: data.jobId })
    await askAboutJob(site, data.jobId, input)
    return { sent: true }
  })

/** Passes a visitor's question on to the employer by email. */
export function askAboutThisJob(input: {
  jobId: string
  name: string
  email: string
  message: string
  humanCheckToken?: string
}) {
  return askFn({ data: input })
}

const myApplicationsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<{ applications: MyApplication[]; jobsOn: boolean }> => {
    const siteId = await dashboardSiteId(context.user)
    if (!siteId) return { applications: [], jobsOn: false }
    const [applications, jobsPage] = await Promise.all([
      myApplications(siteId, context.user.id),
      readPageVisibility(siteId, "/jobs"),
    ])
    // The visitor is signed in, so a Jobs page kept for members is open to them.
    return { applications, jobsOn: jobsPage !== "off" }
  })

/**
 * The jobs this account applied to while signed in, on its own site, and
 * whether the Jobs page is there to link to.
 */
export function loadMyApplications() {
  return myApplicationsFn()
}
