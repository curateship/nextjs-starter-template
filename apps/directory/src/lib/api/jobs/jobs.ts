import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { ALL_TAB, filledInput, oneTab, type OrAll } from "@/lib/directory/all-tab"
import type { CustomSection } from "@/lib/directory/custom-fields"
import { type ListingViewRange, viewRangeInput } from "@/lib/directory/listing-sort"
import { type VisitorSort, visitorSortInput } from "@/lib/directory/visitor-sort"
import { STAGES } from "@/lib/jobs/application-fields"
import { JOB_PLACE_ADDRESS_MAX, JOB_PLACE_NAME_MAX, JOB_REVIEW_NOTE_MAX, JOB_TITLE_MAX } from "@/lib/jobs/job-fields"
import { isValidDateString } from "@/lib/events/calendar-grid"
import { jobDetailsShape } from "@/lib/jobs/job-input"
import { JOB_SORT_COLUMNS, JOB_TABS, type JobSortColumn, type JobTab } from "@/lib/jobs/job-sort"
import { listCustomSections } from "@/server/directory/custom-sections"
import { siteJobPayRequired } from "@/server/directory/settings"
import { adminGet, adminPost } from "@/server/guards"
import {
  deleteApplications,
  listApplications,
  markNotAFit,
  setApplicationsStage,
  type JobApplication,
} from "@/server/jobs/applications"
import {
  closeJobs,
  createJob,
  deleteJobs,
  duplicateJob,
  getJobRecord,
  jobDeleteImpact,
  jobTabCounts,
  jobFilterCounts,
  listJobs,
  matchingJobIds,
  publishJob,
  setJobsKind,
  updateJob,
  type JobPatch,
  type JobRecord,
  type SiteJob,
} from "@/server/jobs/jobs"
import { decideJob } from "@/server/jobs/owner-jobs"
import { siteForJobs } from "@/server/jobs/site"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getListingErrorMessage } from "../directory/listings"

export type { JobApplication, JobPatch, JobRecord, SiteJob }

/**
 * The Jobs dashboard's doors for jobs and applications. All admin-only, and
 * all work on the site the admin has open, read on the server rather than
 * sent by the page. The server's refusals are sentences, so they pass through.
 */
export const getJobErrorMessage = getListingErrorMessage

const idInput = z.string().min(1).max(36)
const paging = {
  q: z.string().max(200).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  limit: z.number().int().min(1).max(200).optional(),
}

/** A job on the list, with its page's views over the days picked. */
export type JobListRow = SiteJob & { views: number }

export type JobsPage = {
  jobs: JobListRow[]
  total: number
  page: number
  pageSize: number
  tabCounts: Record<JobTab, number>
}

const loadJobsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      tab: z.enum([...JOB_TABS, ALL_TAB]),
      kindId: idInput.optional(),
      filled: filledInput,
      sort: z.enum(JOB_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      days: viewRangeInput,
      ...paging,
    })
  )
  .handler(async ({ data, context }): Promise<JobsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const narrowing = { search: data.q, kindId: data.kindId, filled: data.filled }
    const [found, tabCounts] = await Promise.all([
      listJobs(site, {
        ...narrowing,
        tab: oneTab(data.tab),
        viewDays: data.days,
        sort: data.sort,
        direction: data.direction,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      jobTabCounts(site, narrowing),
    ])
    return { ...found, page, pageSize, tabCounts }
  })

export function loadJobsPage(input: {
  tab: OrAll<JobTab>
  kindId?: string
  filled?: string
  sort?: JobSortColumn
  direction?: "asc" | "desc"
  days?: ListingViewRange
  q?: string
  page?: number
  limit?: number
}) {
  return loadJobsFn({ data: input })
}

const matchingInput = z.object({ tab: z.enum([...JOB_TABS, ALL_TAB]), kindId: idInput.optional(), filled: filledInput, q: z.string().max(200).optional() })

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) =>
    matchingJobIds(await workspaceIdForRequest(context.user.id), { tab: oneTab(data.tab), kindId: data.kindId, filled: data.filled, search: data.q })
  )

/** Every job these find, over all the pages. */
export function loadMatchingJobs(input: z.input<typeof matchingInput>) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput.omit({ kindId: true }))
  .handler(async ({ data, context }) =>
    jobFilterCounts(await workspaceIdForRequest(context.user.id), { tab: oneTab(data.tab), filled: data.filled, search: data.q })
  )

/** How many jobs on this tab each of Filter's choices has. */
export function loadJobFilterCounts(input: { tab: OrAll<JobTab>; filled?: string; q?: string }) {
  return filterCountsFn({ data: input })
}

export type JobForAdmin = JobRecord & {
  /** The site's own job fields. */
  sections: CustomSection[]
  /** Whether this site needs pay on a job before it can be published. */
  payRequired: boolean
}

const loadJobFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<JobForAdmin | null> => {
    const site = await workspaceIdForRequest(context.user.id)
    const [record, sections, payRequired] = await Promise.all([
      getJobRecord(site, data.id),
      listCustomSections(site, undefined, "job"),
      siteJobPayRequired(site),
    ])
    return record ? { ...record, sections, payRequired } : null
  })

/** One job, or an owner's change to one, for the panel on the right. */
export function loadJob(id: string) {
  return loadJobFn({ data: { id } })
}

const createJobFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      title: z.string().max(JOB_TITLE_MAX),
      listingId: idInput.nullable(),
      placeName: z.string().max(JOB_PLACE_NAME_MAX).optional(),
      kindId: idInput.nullable().optional(),
    })
  )
  .handler(async ({ data, context }) =>
    createJob(await workspaceIdForRequest(context.user.id), data, { userId: context.user.id, email: context.user.email })
  )

/** A new draft with a title and a place. */
export function saveNewJob(input: { title: string; listingId: string | null; placeName?: string; kindId?: string | null }) {
  return createJobFn({ data: input })
}

const patchInput = z
  .object({
    ...jobDetailsShape,
    slug: z.string().max(160),
    listingId: idInput.nullable(),
    placeName: z.string().max(JOB_PLACE_NAME_MAX),
    placeAddress: z.string().max(JOB_PLACE_ADDRESS_MAX),
    closesOn: z.string().refine(isValidDateString, "Pick a day from the calendar."),
  })
  .partial()

const saveJobFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, patch: patchInput }))
  .handler(
    async ({ data, context }): Promise<SiteJob> =>
      updateJob(await workspaceIdForRequest(context.user.id), data.id, data.patch)
  )

/** Saves only the fields that changed. */
export function saveJob(id: string, patch: JobPatch) {
  return saveJobFn({ data: { id, patch } })
}

const publishFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }) =>
    publishJob(await workspaceIdForRequest(context.user.id), data.id, context.user.id)
  )

/** Puts a draft up for its 30 days. */
export function publishDraftJob(id: string) {
  return publishFn({ data: { id } })
}

const decideFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ id: idInput, approve: z.boolean(), note: z.string().max(JOB_REVIEW_NOTE_MAX).optional() })
  )
  .handler(async ({ data, context }) =>
    decideJob(await siteForJobs(await workspaceIdForRequest(context.user.id)), data.id, {
      approve: data.approve,
      note: data.note,
      adminId: context.user.id,
    })
  )

/** Approves or turns down a job or a change. The owner is emailed; `emailed` says whether that went. */
export function answerJob(input: { id: string; approve: boolean; note?: string }) {
  return decideFn({ data: input })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }) =>
    duplicateJob(await workspaceIdForRequest(context.user.id), data.id, { userId: context.user.id })
  )

export function copyJob(id: string) {
  return duplicateFn({ data: { id } })
}

const idsInput = z.object({ ids: bulkIdsInput })

const impactFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => jobDeleteImpact(await workspaceIdForRequest(context.user.id), data.ids))

/** What deleting these jobs takes with it, read before anything goes. */
export function loadJobDeleteImpact(ids: string[]) {
  return impactFn({ data: { ids } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => deleteJobs(await workspaceIdForRequest(context.user.id), data.ids))

export function removeJobs(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const closeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => closeJobs(await workspaceIdForRequest(context.user.id), data.ids))

export function closeJobsNow(ids: string[]) {
  return closeFn({ data: { ids } })
}

const setKindFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput.extend({ kindId: idInput.nullable() }))
  .handler(async ({ data, context }) =>
    setJobsKind(await workspaceIdForRequest(context.user.id), data.ids, data.kindId)
  )

export function saveJobsKind(ids: string[], kindId: string | null) {
  return setKindFn({ data: { ids, kindId } })
}

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

export type ApplicationsPage = {
  applications: JobApplication[]
  total: number
  page: number
  pageSize: number
  /** The job the list is narrowed to, by name, for its Filter. */
  job: { id: string; title: string } | null
}

const loadApplicationsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ stage: z.enum(STAGES).optional(), jobId: idInput.optional(), ...paging, ...visitorSortInput }))
  .handler(async ({ data, context }): Promise<ApplicationsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const [found, record] = await Promise.all([
      listApplications(site, {
        stage: data.stage,
        jobId: data.jobId,
        search: data.q,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sort: data.sort,
        direction: data.direction,
      }),
      data.jobId ? getJobRecord(site, data.jobId) : null,
    ])
    return { ...found, page, pageSize, job: record ? { id: record.job.id, title: record.job.title } : null }
  })

export function loadApplicationsPage(input: {
  stage?: (typeof STAGES)[number]
  jobId?: string
  q?: string
  page?: number
  limit?: number
} & VisitorSort) {
  return loadApplicationsFn({ data: input })
}

const stageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput.extend({ stage: z.enum(STAGES) }))
  .handler(async ({ data, context }) =>
    setApplicationsStage(await workspaceIdForRequest(context.user.id), data.ids, data.stage)
  )

/** Moves applicants to a stage. Nobody is emailed. */
export function saveApplicationsStage(ids: string[], stage: (typeof STAGES)[number]) {
  return stageFn({ data: { ids, stage } })
}

const notAFitFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, emailThem: z.boolean() }))
  .handler(async ({ data, context }) =>
    markNotAFit(await siteForJobs(await workspaceIdForRequest(context.user.id)), data.id, data.emailThem)
  )

/** Marks one applicant Not a fit, and emails them only when it was ticked. */
export function saveNotAFit(input: { id: string; emailThem: boolean }) {
  return notAFitFn({ data: input })
}

const deleteApplicationsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => deleteApplications(await workspaceIdForRequest(context.user.id), data.ids))

/** Deletes applications, their résumés included. */
export function removeApplications(ids: string[]) {
  return deleteApplicationsFn({ data: { ids } })
}
