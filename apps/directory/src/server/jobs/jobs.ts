import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm"
import { alias, type PgUpdateSetSource } from "drizzle-orm/pg-core"

import { countBulkChange, noBulkChange, type BulkChange } from "@/lib/bulk-change"
import { copyName } from "@/lib/directory/copy-name"
import { cleanCustomValues, type CustomValues } from "@/lib/directory/custom-fields"
import { lastMomentOf, siteDay } from "@/lib/directory/last-day"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { slugFromTitle } from "@/lib/directory/slugs"
import {
  copyOfDetails,
  emptyJobDetails,
  JOB_DETAIL_KEYS,
  JOB_OPEN_DAYS,
  JOB_PLACE_ADDRESS_MAX,
  JOB_PLACE_NAME_MAX,
  JOB_REVIEW_NOTE_MAX,
  JOB_TITLE_MAX,
  PAIRED_JOB_DETAILS,
  publishProblem,
  readApplyBy,
  readJobCloseReason,
  readJobExperience,
  readJobHours,
  readJobShifts,
  readJobStatus,
  readPayPer,
  RESERVED_JOB_SLUGS,
  type JobCloseReason,
  type JobDetails,
  type JobStatus,
} from "@/lib/jobs/job-fields"
import { countryOfAddress } from "@/lib/jobs/job-country"
import { cleanJobDetails } from "@/lib/jobs/job-input"
import { jobSortDirection, type JobSortColumn, type JobTab } from "@/lib/jobs/job-sort"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"
import { filledIn } from "@/server/directory/custom-sections"
import { locateAddress } from "@/server/directory/geocode"
import { pageViewCounts, pageViewsOf } from "@/server/directory/page-views"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryListings } from "@/server/directory/schema"
import { siteJobPayRequired, siteTimeZone } from "@/server/directory/settings"
import { firstFreeSlug as firstFreeSlugRule, requireFreeSlug as requireFreeSlugRule } from "@/server/directory/slug-rules"
import { requireJobKind } from "@/server/jobs/kinds"
import {
  isAJob,
  jobPlaceAddress,
  jobPlaceCountry,
  jobPlaceLatitude,
  jobPlaceLongitude,
  jobPlaceName,
  listingOfJob,
} from "@/server/jobs/place"
import { jobApplications, jobKinds, siteJobs, type JobRow } from "@/server/jobs/schema"
import { listingChoice } from "@/server/posts/posts"
import { customShellUsers } from "@/server/schema"

/**
 * The admin's side of jobs (task jobs/01, Part 1). Every read and write takes
 * the site first and filters on it, so one site's jobs never reach another's.
 *
 * An owner's change to a live job is a row here too, waiting beside new jobs
 * (`schema.ts` says why). The dashboard shows one list for both, and
 * `isAJob` leaves changes out everywhere they are not meant.
 */

export const JOB_ERRORS = {
  gone: "That job no longer exists.",
  dealtWith: "Somebody has already dealt with this one.",
  notEditable: "This job is waiting for an answer, so it can't be changed here. Approve it, reject it or delete it.",
  listingClosed: "That place is closed for good, so it can't have an open job.",
  notOpen: "This job isn't open any more, so it has no closing day.",
  reservedSlug: "The address part pay is kept for the typical pay page. Pick another one.",
} as const

/** The words a change carries when its job closed before anybody read it. */
const CLOSED_CHANGE_NOTES: Record<JobCloseReason, string> = {
  filled: "The job was filled before this change was read.",
  expired: "The job closed before this change was read.",
  admin: "The job was closed before this change was read.",
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Every job's page sits under this, and that address is what its views are counted under. */
export const JOB_PATH_PREFIX = "/jobs/"

export type JobPlace = {
  listingId: string | null
  listingSlug: string | null
  listingStatus: string | null
  image: string
  name: string
  address: string
  latitude: number | null
  longitude: number | null
  country: string | null
}

export type JobKindChip = { id: string; name: string; color: ListingTypeColor }

/** One job as the dashboard, an owner and the public page all start from. */
export type SiteJob = JobDetails & {
  id: string
  workspaceId: string
  slug: string
  status: JobStatus
  closeReason: JobCloseReason | null
  submittedAt: Date | null
  openedAt: Date | null
  closesAt: Date | null
  closedAt: Date | null
  fromOwner: boolean
  ownerUserId: string | null
  createdByUserId: string | null
  reviewNote: string
  reviewedAt: Date | null
  changesJobId: string | null
  createdAt: Date
  updatedAt: Date
  kind: JobKindChip | null
  place: JobPlace
  /** Everybody who applied, those the 90-day clean-up has deleted included. */
  applications: number
  /** How many of them can still be opened in Applications. */
  applicationsKept: number
}

/** The columns every full read of a job takes. The query left-joins the listing and the kind. */
const jobColumns = {
  job: siteJobs,
  kindName: jobKinds.name,
  kindColor: jobKinds.color,
  listingSlug: directoryListings.slug,
  listingStatus: directoryListings.status,
  listingImage: directoryListings.featuredImage,
  placeName: jobPlaceName,
  placeAddress: jobPlaceAddress,
  placeLatitude: jobPlaceLatitude,
  placeLongitude: jobPlaceLongitude,
  placeCountry: jobPlaceCountry,
}

const applicationCount = sql<number>`(
  select count(*)::int from ${jobApplications} where ${jobApplications.jobId} = ${siteJobs.id}
) + ${siteJobs.applicationsForgotten}`

type JobColumnsRow = {
  job: JobRow
  kindName: string | null
  kindColor: string | null
  listingSlug: string | null
  listingStatus: string | null
  listingImage: string | null
  placeName: string
  placeAddress: string
  placeLatitude: number | null
  placeLongitude: number | null
  placeCountry: string | null
  applications?: number
}

function toDetails(row: JobRow): Omit<JobDetails, "customValues"> {
  return {
    title: row.title,
    description: row.description,
    kindId: row.kindId,
    payFromCents: row.payFromCents,
    payToCents: row.payToCents,
    payPer: readPayPer(row.payPer),
    payTips: row.payTips,
    hours: readJobHours(row.hours),
    shifts: readJobShifts(row.shifts),
    experience: readJobExperience(row.experience),
    experienceYears: row.experienceYears,
    startsAsap: row.startsAsap,
    startDate: row.startDate,
    openNow: row.openNow,
    usesAi: row.usesAi,
    applyBy: readApplyBy(row.applyBy),
    applyEmail: row.applyEmail,
    applyUrl: row.applyUrl,
    question: row.question,
    questionRequired: row.questionRequired,
  }
}

function toJob(row: JobColumnsRow): SiteJob {
  const { job } = row
  return {
    ...toDetails(job),
    customValues: job.customValues as CustomValues,
    id: job.id,
    workspaceId: job.workspaceId,
    slug: job.slug,
    status: readJobStatus(job.status),
    closeReason: readJobCloseReason(job.closeReason),
    submittedAt: job.submittedAt,
    openedAt: job.openedAt,
    closesAt: job.closesAt,
    closedAt: job.closedAt,
    fromOwner: job.fromOwner,
    ownerUserId: job.ownerUserId,
    createdByUserId: job.createdByUserId,
    reviewNote: job.reviewNote,
    reviewedAt: job.reviewedAt,
    changesJobId: job.changesJobId,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    kind:
      job.kindId && row.kindName !== null
        ? { id: job.kindId, name: row.kindName, color: readListingTypeColor(row.kindColor) }
        : null,
    place: {
      listingId: row.listingSlug === null ? null : job.listingId,
      listingSlug: row.listingSlug,
      listingStatus: row.listingStatus,
      image: row.listingImage ?? "",
      name: row.placeName,
      address: row.placeAddress,
      latitude: row.placeLatitude,
      longitude: row.placeLongitude,
      country: countryOfAddress(row.placeAddress) ?? row.placeCountry,
    },
    applications: row.applications ?? 0,
    applicationsKept: Math.max((row.applications ?? 0) - job.applicationsForgotten, 0),
  }
}

/** Full jobs matching `where`, in `order`. Every caller's `where` names the site. */
export async function readJobs(
  where: SQL | undefined,
  database: CustomShellDb = db,
  options: { order?: SQL[]; limit?: number; offset?: number } = {}
): Promise<SiteJob[]> {
  let query = database
    .select({ ...jobColumns, applications: applicationCount })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .leftJoin(jobKinds, eq(jobKinds.id, siteJobs.kindId))
    .where(where)
    .orderBy(...(options.order ?? [desc(siteJobs.createdAt)]), asc(siteJobs.id))
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  return (await query).map(toJob)
}

export async function findJob(workspaceId: string, id: string, database: CustomShellDb = db): Promise<SiteJob | null> {
  const [job] = await readJobs(and(eq(siteJobs.workspaceId, workspaceId), eq(siteJobs.id, id)), database, { limit: 1 })
  return job ?? null
}

function thisJob(workspaceId: string, id: string) {
  return and(eq(siteJobs.id, id), eq(siteJobs.workspaceId, workspaceId))
}

function theseJobs(workspaceId: string, ids: string[]) {
  return and(eq(siteJobs.workspaceId, workspaceId), inArray(siteJobs.id, ids))
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

/** Waiting for an admin, or approved and waiting for the owner to pay: both are listed under Needs you, and only the first is counted. */
const WAITING_STATUSES = ["waiting", "unpaid"] as const

/** With no tab, every job. An owner's change is a second copy of one, so it is not a job of its own. */
function onTab(tab: JobTab | undefined): SQL {
  if (!tab) return isNull(siteJobs.changesJobId)
  return tab === "waiting" ? inArray(siteJobs.status, [...WAITING_STATUSES]) : eq(siteJobs.status, tab)
}

/** A year of the pay, so $20 an hour and $45,000 a year sort together. */
const yearOfPay = sql`${siteJobs.payFromCents}::bigint * case ${siteJobs.payPer} when 'hour' then 2080 when 'day' then 260 else 1 end`

const TAB_DATE: Record<JobTab, SQL> = {
  open: sql`${siteJobs.closesAt}`,
  waiting: sql`${siteJobs.submittedAt}`,
  closed: sql`${siteJobs.closedAt}`,
  draft: sql`${siteJobs.updatedAt}`,
}

function sortBy(workspaceId: string, { tab, viewDays }: JobsQuery, column: JobSortColumn, database: CustomShellDb): SQL {
  switch (column) {
    case "title":
      return sql`lower(${siteJobs.title})`
    case "kind":
      return sql`lower(${jobKinds.name})`
    case "pay":
      return yearOfPay
    case "applications":
      return applicationCount
    case "views":
      return pageViewsOf(JOB_PATH_PREFIX, workspaceId, siteJobs.slug, viewDays ?? "all", database)
    case "date":
      return TAB_DATE[tab ?? "draft"]
  }
}

/** What narrows the list, and with it every tab's count. */
type JobsNarrowing = { search?: string; kindId?: string; filled?: string }

export type JobsQuery = JobsNarrowing & {
  tab?: JobTab
  /** The days Views are counted over, all of them when left out. */
  viewDays?: ListingViewRange
  sort?: JobSortColumn
  direction?: "asc" | "desc"
  limit?: number
  offset?: number
}

/** Read with the listing joined, whose name is part of the words searched. */
function narrowed(workspaceId: string, { search, kindId, filled }: JobsNarrowing) {
  const pattern = search?.trim() ? `%${search.trim()}%` : null
  return and(
    eq(siteJobs.workspaceId, workspaceId),
    kindId ? eq(siteJobs.kindId, kindId) : undefined,
    filled ? filledIn(siteJobs.customValues, filled) : undefined,
    pattern ? or(ilike(siteJobs.title, pattern), sql`${jobPlaceName} ilike ${pattern}`) : undefined
  )
}

/** One tab of the Jobs list, a page of it, with the total and each job's views. */
export async function listJobs(
  workspaceId: string,
  query: JobsQuery,
  database: CustomShellDb = db
): Promise<{ jobs: (SiteJob & { views: number })[]; total: number }> {
  const where = and(narrowed(workspaceId, query), onTab(query.tab))
  const sort = query.sort ?? "date"
  const by = sortBy(workspaceId, query, sort, database)
  const direction = query.direction ?? jobSortDirection(sort, query.tab ?? "draft")
  const order = [
    // What waits for the admin stands above what waits for the owner.
    ...(query.tab === "waiting" ? [sql`${siteJobs.status} = 'unpaid'`] : []),
    direction === "desc" ? sql`${by} desc nulls last` : sql`${by} asc nulls last`,
  ]
  const [jobs, [found]] = await Promise.all([
    readJobs(where, database, { order, limit: query.limit ?? 50, offset: query.offset ?? 0 }),
    database.select({ total: count() }).from(siteJobs).leftJoin(directoryListings, listingOfJob).where(where),
  ])
  const slugs = jobs.map((job) => job.slug)
  const views = await pageViewCounts(JOB_PATH_PREFIX, workspaceId, slugs, query.viewDays ?? "all", database)
  return { jobs: jobs.map((job) => ({ ...job, views: views.get(job.slug) ?? 0 })), total: found?.total ?? 0 }
}

/** Every job the tab, the search and the type find, over all the pages, for Select. */
export async function matchingJobIds(workspaceId: string, query: JobsNarrowing & { tab?: JobTab }, database: CustomShellDb = db): Promise<string[]> {
  const rows = await database
    .select({ id: siteJobs.id })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .where(and(narrowed(workspaceId, query), onTab(query.tab)))
  return rows.map((row) => row.id)
}

/** How many jobs on this tab each of Filter's choices has. */
export async function jobFilterCounts(
  workspaceId: string,
  query: Omit<JobsNarrowing, "kindId"> & { tab?: JobTab },
  database: CustomShellDb = db
): Promise<{ kind: Record<string, number> }> {
  const rows = await database
    .select({ value: siteJobs.kindId, total: count() })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .where(and(narrowed(workspaceId, query), onTab(query.tab)))
    .groupBy(siteJobs.kindId)
  return { kind: Object.fromEntries(rows.map((row) => [row.value ?? "", row.total])) }
}

/**
 * How many jobs each tab holds, among those the search and the type leave.
 * Needs you counts jobs and changes that wait for an admin, never for the owner.
 */
export async function jobTabCounts(
  workspaceId: string,
  narrowing: JobsNarrowing = {},
  database: CustomShellDb = db
): Promise<Record<JobTab, number>> {
  const rows = await database
    .select({ status: siteJobs.status, total: count() })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .where(narrowed(workspaceId, narrowing))
    .groupBy(siteJobs.status)
  const of = (status: string) => rows.find((row) => row.status === status)?.total ?? 0
  return {
    open: of("open"),
    waiting: of("waiting"),
    closed: of("closed"),
    draft: of("draft"),
  }
}

// ---------------------------------------------------------------------------
// Addresses and places
// ---------------------------------------------------------------------------

const JOB_NOUN = { one: "job", many: "jobs" }

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  if (RESERVED_JOB_SLUGS.includes(slug)) return true
  const [row] = await database
    .select({ id: siteJobs.id })
    .from(siteJobs)
    .where(
      and(
        eq(siteJobs.workspaceId, workspaceId),
        eq(siteJobs.slug, slug),
        isAJob,
        exceptId ? ne(siteJobs.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** The first free address for a title. A title with no letters an address can hold starts at "job". */
export function freeJobSlug(workspaceId: string, title: string, database: CustomShellDb): Promise<string> {
  return firstFreeSlugRule(
    slugFromTitle(title) || "job",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    JOB_NOUN
  )
}

/** One of this site's listings as a job's place, or a refusal in words. */
async function requirePlaceListing(workspaceId: string, listingId: string, database: CustomShellDb) {
  const listing = await listingChoice(workspaceId, listingId, database)
  if (!listing) throw new Error("That listing is not on this site any more.")
  return listing
}

/**
 * Looks a job's address up once it is saved, for the map and for the country
 * Google's job details need. A job at a listing uses the listing's own pin,
 * so its address is asked about only when it does not say its country.
 * Nothing is asked twice about one address, and a failure is not an error:
 * the next save tries again.
 */
async function locateJob(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [row] = await database
    .select({ address: jobPlaceAddress, listing: directoryListings.id, locatedFor: siteJobs.locatedFor })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .where(thisJob(workspaceId, id))
    .limit(1)
  const address = row?.address.trim().slice(0, JOB_PLACE_ADDRESS_MAX) ?? ""
  if (!row || address === (row.locatedFor ?? "")) return
  if (row.listing && (!address || countryOfAddress(address))) return
  const none = { latitude: null, longitude: null, placeCountry: null }
  const found = address ? await locateAddress(workspaceId, address, database) : null
  if (found && !found.found && found.reason === "unavailable" && row.locatedFor === null) return
  await database
    .update(siteJobs)
    .set(
      found?.found
        ? {
            latitude: found.latitude,
            longitude: found.longitude,
            placeCountry: found.country ?? null,
            locatedFor: address,
          }
        : { ...none, locatedFor: found && !found.found && found.reason === "not-found" ? address : null }
    )
    // Somebody may have changed the place while Google was answering.
    .where(
      and(thisJob(workspaceId, id), sql`${siteJobs.locatedFor} is not distinct from ${row.locatedFor}::varchar`)
    )
  clearPublicDirectoryCache(workspaceId)
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** A job's details ready for its columns: checked, and its kind and own fields this site's. */
export async function detailsForSave(
  workspaceId: string,
  details: JobDetails,
  database: CustomShellDb
): Promise<JobDetails> {
  const cleaned = cleanJobDetails(details)
  return {
    ...cleaned,
    kindId: await requireJobKind(workspaceId, cleaned.kindId, database),
    customValues: cleanCustomValues(await listCustomSections(workspaceId, database, "job"), cleaned.customValues),
  }
}

/** Why this job cannot be sent or shown yet, or null. The one door every send, publish and approval goes through. */
export async function jobPublishProblem(
  workspaceId: string,
  job: Pick<SiteJob, "title" | "payFromCents" | "applyBy" | "applyEmail" | "applyUrl"> & {
    place: Pick<JobPlace, "name" | "listingStatus">
  },
  database: CustomShellDb = db
): Promise<string | null> {
  if (job.place.listingStatus === "closed") return JOB_ERRORS.listingClosed
  return publishProblem(
    { ...job, placeName: job.place.name },
    { payRequired: await siteJobPayRequired(workspaceId, database) }
  )
}

/**
 * A new job from the dashboard's New dropdown: a title and a place, always a
 * draft. Applications go to the admin who made it until they say otherwise.
 */
export async function createJob(
  workspaceId: string,
  input: { title: string; listingId: string | null; placeName?: string; kindId?: string | null },
  by: { userId: string; email: string },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const { title } = cleanJobDetails({ ...emptyJobDetails(), title: input.title })
  if (input.listingId) await requirePlaceListing(workspaceId, input.listingId, database)
  const kindId = await requireJobKind(workspaceId, input.kindId ?? null, database)
  const at = now()
  const slug = await freeJobSlug(workspaceId, title, database)
  const id = uuid()
  await database.insert(siteJobs).values({
    id,
    workspaceId,
    title,
    slug,
    kindId,
    listingId: input.listingId,
    placeName: (input.placeName ?? "").trim().slice(0, JOB_PLACE_NAME_MAX),
    applyEmail: by.email.toLowerCase(),
    createdByUserId: by.userId,
    createdAt: at,
    updatedAt: at,
  })
  await releaseAddress(database, workspaceId, "job", [slug])
  return { id }
}

export type JobPatch = Partial<JobDetails> & {
  slug?: string
  /** One of this site's listings as the place, or null for a typed one. */
  listingId?: string | null
  placeName?: string
  placeAddress?: string
  /** The last day an open job is up, as "2027-01-14" on the site's clock. */
  closesOn?: string
}

/** The statuses an admin may change a job in. One that waits was sent by somebody, and is answered instead. */
const EDITABLE: readonly JobStatus[] = ["draft", "open", "closed"]

/**
 * Saves some of a job's fields. The dashboard saves by itself, so a patch
 * holds only what changed. An open job is checked again as a whole, because
 * taking its pay away would leave a published job without one.
 */
export async function updateJob(
  workspaceId: string,
  id: string,
  patch: JobPatch,
  database: CustomShellDb = db
): Promise<SiteJob> {
  const before = await findJob(workspaceId, id, database)
  if (!before || before.changesJobId) throw new Error(JOB_ERRORS.gone)
  if (!EDITABLE.includes(before.status)) throw new Error(JOB_ERRORS.notEditable)

  const { slug: wantedSlug, listingId, placeName, placeAddress, closesOn, ...details } = patch
  const at = now()
  const values: PgUpdateSetSource<typeof siteJobs> = { updatedAt: at }
  if (closesOn !== undefined) {
    if (before.status !== "open" || !before.closesAt) throw new Error(JOB_ERRORS.notOpen)
    const timeZone = await siteTimeZone(workspaceId, database)
    // The day it has already keeps its own hour.
    if (closesOn !== siteDay(timeZone, before.closesAt)) values.closesAt = lastMomentOf(closesOn, timeZone, at)
  }
  const touched = JOB_DETAIL_KEYS.filter((key) => details[key] !== undefined)
  if (touched.length) {
    const next = await detailsForSave(workspaceId, { ...before, ...details }, database)
    // The whole job is checked, and only what was sent is written, so two
    // admins on two fields never undo each other. The pairs go together.
    const write = new Set<keyof JobDetails>(touched)
    for (const pair of PAIRED_JOB_DETAILS) {
      if (pair.some((key) => write.has(key))) for (const key of pair) write.add(key)
    }
    for (const key of write) Object.assign(values, { [key]: next[key] })
  }
  if (listingId !== undefined) {
    if (listingId) await requirePlaceListing(workspaceId, listingId, database)
    values.listingId = listingId
  }
  if (placeName !== undefined) values.placeName = placeName.replace(/\s+/g, " ").trim().slice(0, JOB_PLACE_NAME_MAX)
  if (placeAddress !== undefined) {
    values.placeAddress = placeAddress.replace(/\s+/g, " ").trim().slice(0, JOB_PLACE_ADDRESS_MAX)
  }
  if (wantedSlug !== undefined) {
    const slug = wantedSlug.trim()
    if (RESERVED_JOB_SLUGS.includes(slug)) throw new Error(JOB_ERRORS.reservedSlug)
    await requireFreeSlugRule(slug, (candidate) => slugIsTaken(workspaceId, candidate, id, database), JOB_NOUN)
    values.slug = slug
  }

  const saved = await database.transaction(async (tx) => {
    const row = await saveKeepingOldAddress(
      tx,
      { siteId: workspaceId, kind: "job", changesAddress: values.slug !== undefined },
      async (inner) => {
        const [found] = await inner.select({ slug: siteJobs.slug }).from(siteJobs).where(thisJob(workspaceId, id))
        return found?.slug ?? null
      },
      async (inner) => {
        const [updated] = await inner
          .update(siteJobs)
          .set(values)
          // A day is only for a job that is still open as it is written.
          .where(and(thisJob(workspaceId, id), inArray(siteJobs.status, closesOn === undefined ? [...EDITABLE] : ["open"]), isAJob))
          .returning()
        return updated
      }
    )
    if (!row) throw new Error(JOB_ERRORS.gone)
    const after = (await findJob(workspaceId, id, tx))!
    if (after.status === "open") {
      const problem = await jobPublishProblem(workspaceId, after, tx)
      // Thrown inside the transaction, so nothing of this save is kept.
      if (problem) throw new Error(problem)
    }
    return after
  })
  clearPublicDirectoryCache(workspaceId)
  if (listingId !== undefined || placeAddress !== undefined) await locateJob(workspaceId, id, database)
  return saved
}

/** Puts a draft up for its 30 days. */
export async function publishJob(
  workspaceId: string,
  id: string,
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const job = await findJob(workspaceId, id, database)
  if (!job || job.changesJobId) throw new Error(JOB_ERRORS.gone)
  const problem = await jobPublishProblem(workspaceId, job, database)
  if (problem) throw new Error(problem)
  const [row] = await database
    .update(siteJobs)
    .set({ ...openFor30Days(at), reviewedByUserId: adminId, reviewedAt: at, updatedAt: at })
    .where(and(thisJob(workspaceId, id), eq(siteJobs.status, "draft")))
    .returning({ id: siteJobs.id })
  if (!row) throw new Error(JOB_ERRORS.dealtWith)
  clearPublicDirectoryCache(workspaceId)
  await locateJob(workspaceId, id, database)
}

/** An open job's columns, from now for 30 days. */
function openFor30Days(at: Date) {
  return {
    status: "open" as const,
    openedAt: at,
    closesAt: new Date(at.getTime() + JOB_OPEN_DAYS * DAY_MS),
    closedAt: null,
    closeReason: null,
  }
}

/** A copy as a new draft, at the same place, with an address of its own and nobody's applications. */
export async function duplicateJob(
  workspaceId: string,
  id: string,
  by: { userId: string },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const source = await findJob(workspaceId, id, database)
  if (!source || source.changesJobId) throw new Error(JOB_ERRORS.gone)
  const [typed] = await database
    .select({
      placeName: siteJobs.placeName,
      placeAddress: siteJobs.placeAddress,
      latitude: siteJobs.latitude,
      longitude: siteJobs.longitude,
      placeCountry: siteJobs.placeCountry,
      locatedFor: siteJobs.locatedFor,
    })
    .from(siteJobs)
    .where(thisJob(workspaceId, id))
  const title = copyName(source.title, JOB_TITLE_MAX)
  const slug = await freeJobSlug(workspaceId, title, database)
  const at = now()
  const copyId = uuid()
  await database.insert(siteJobs).values({
    ...copyOfDetails(source),
    ...typed,
    id: copyId,
    workspaceId,
    title,
    slug,
    listingId: source.place.listingId,
    createdByUserId: by.userId,
    createdAt: at,
    updatedAt: at,
  })
  await releaseAddress(database, workspaceId, "job", [slug])
  return { id: copyId }
}

/** What deleting these takes with it, said before anything goes. */
export async function jobDeleteImpact(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ jobs: number; changes: number; applications: number }> {
  if (!ids.length) return { jobs: 0, changes: 0, applications: 0 }
  const [[rows], [people]] = await Promise.all([
    database
      .select({
        jobs: sql<number>`count(*) filter (where ${siteJobs.changesJobId} is null)::int`,
        changes: sql<number>`count(*) filter (where ${siteJobs.changesJobId} is not null)::int`,
      })
      .from(siteJobs)
      .where(theseJobs(workspaceId, ids)),
    database
      .select({ total: count() })
      .from(jobApplications)
      .where(and(eq(jobApplications.workspaceId, workspaceId), inArray(jobApplications.jobId, ids))),
  ])
  return { jobs: rows?.jobs ?? 0, changes: rows?.changes ?? 0, applications: people?.total ?? 0 }
}

/**
 * Deletes jobs, or changes to them. A job's applications, waiting change,
 * reports and questions go with it by foreign key, and a trigger queues the
 * résumés for deletion from storage.
 */
export async function deleteJobs(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (!ids.length) return { done: [], kept: [] }
  const done = await database.transaction(async (tx) => {
    const deleted = await tx
      .delete(siteJobs)
      .where(theseJobs(workspaceId, ids))
      .returning({ id: siteJobs.id, slug: siteJobs.slug })
    await forgetAddressesOf(
      tx,
      workspaceId,
      "job",
      deleted.map((row) => row.slug).filter(Boolean)
    )
    return deleted.map((row) => row.id)
  })
  if (done.length) clearPublicDirectoryCache(workspaceId)
  const doneSet = new Set(done)
  return { done, kept: ids.filter((id) => !doneSet.has(id)) }
}

/** Gives a whole selection one kind, or none. */
export async function setJobsKind(
  workspaceId: string,
  ids: string[],
  kindId: string | null,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const kind = await requireJobKind(workspaceId, kindId, database)
  const asked = and(theseJobs(workspaceId, ids), inArray(siteJobs.status, [...EDITABLE]), isAJob)
  const found = await database.select({ id: siteJobs.id, kindId: siteJobs.kindId }).from(siteJobs).where(asked)
  const same = found.filter((row) => row.kindId === kind).map((row) => row.id)
  const changed =
    found.length > same.length
      ? await database
          .update(siteJobs)
          .set({ kindId: kind, updatedAt: now() })
          .where(and(asked, sql`${siteJobs.kindId} is distinct from ${kind}`))
          .returning({ id: siteJobs.id })
      : []
  if (changed.length) clearPublicDirectoryCache(workspaceId)
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

// ---------------------------------------------------------------------------
// Closing
// ---------------------------------------------------------------------------

/**
 * Closes every open job that matches, and answers any change still waiting on
 * one. A job past its 30 days closed the moment they ended, however late the
 * background step was, because its applications go 90 days after that moment.
 */
export async function closeOpenJobs(
  where: SQL | undefined,
  reason: JobCloseReason,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string; workspaceId: string }[]> {
  const closed = await database.transaction(async (tx) => {
    const rows = await tx
      .update(siteJobs)
      .set({
        status: "closed",
        closeReason: reason,
        closedAt: reason === "expired" ? sql`${siteJobs.closesAt}` : at,
        updatedAt: at,
      })
      .where(and(eq(siteJobs.status, "open"), where))
      .returning({ id: siteJobs.id, workspaceId: siteJobs.workspaceId })
    if (rows.length) {
      await tx
        .update(siteJobs)
        .set({ status: "refused", reviewNote: CLOSED_CHANGE_NOTES[reason], reviewedAt: at, updatedAt: at })
        .where(
          and(
            inArray(
              siteJobs.changesJobId,
              rows.map((row) => row.id)
            ),
            eq(siteJobs.status, "waiting")
          )
        )
    }
    return rows
  })
  for (const site of new Set(closed.map((row) => row.workspaceId))) clearPublicDirectoryCache(site)
  return closed
}

/** Close, on the open job and on Select's action bar. */
export async function closeJobs(workspaceId: string, ids: string[], database: CustomShellDb = db): Promise<BulkChange> {
  if (!ids.length) return noBulkChange()
  const same = await database
    .select({ id: siteJobs.id })
    .from(siteJobs)
    .where(and(theseJobs(workspaceId, ids), eq(siteJobs.status, "closed")))
  const closed = await closeOpenJobs(theseJobs(workspaceId, ids), "admin", database)
  return countBulkChange(
    ids,
    closed.map((row) => row.id),
    same.map((row) => row.id)
  )
}

/**
 * The listing closed for good, so its open jobs close with it, and anything
 * its owner had waiting is answered. Run inside the save that closes it.
 */
export async function closeJobsAtListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb,
  at: Date = now()
): Promise<void> {
  if (!listingIds.length) return
  const here = and(eq(siteJobs.workspaceId, workspaceId), inArray(siteJobs.listingId, listingIds))
  await closeOpenJobs(here, "admin", database, at)
  await database
    .update(siteJobs)
    .set({ status: "refused", reviewNote: "The listing was closed for good.", reviewedAt: at, updatedAt: at })
    .where(and(here, inArray(siteJobs.status, [...WAITING_STATUSES])))
}

/** The jobs and applications that go when these listings are deleted, for the warning. */
export async function jobsAtListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db
): Promise<{ jobs: number; applications: number }> {
  if (!listingIds.length) return { jobs: 0, applications: 0 }
  const here = and(eq(siteJobs.workspaceId, workspaceId), inArray(siteJobs.listingId, listingIds), isAJob)
  const [row] = await database
    .select({
      jobs: count(),
      applications: sql<number>`coalesce(sum((
        select count(*) from ${jobApplications} where ${jobApplications.jobId} = ${siteJobs.id}
      )), 0)::int`,
    })
    .from(siteJobs)
    .where(here)
  return { jobs: row?.jobs ?? 0, applications: row?.applications ?? 0 }
}

/** The listings' jobs go by foreign key when they are deleted; their old addresses have none, so they go here. */
export async function forgetJobAddressesAtListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb
): Promise<void> {
  if (!listingIds.length) return
  const rows = await database
    .select({ slug: siteJobs.slug })
    .from(siteJobs)
    .where(and(eq(siteJobs.workspaceId, workspaceId), inArray(siteJobs.listingId, listingIds), isAJob))
  await forgetAddressesOf(
    database,
    workspaceId,
    "job",
    rows.map((row) => row.slug)
  )
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

/** A job at the same place with the same title, still open or waiting (Part 8). It warns and never stops anything. */
export type SameJob = { id: string; title: string; status: JobStatus }

const plainTitle = (column: SQL | typeof siteJobs.title) => sql`lower(regexp_replace(btrim(${column}), '\\s+', ' ', 'g'))`

async function sameJobPostedTwice(
  workspaceId: string,
  job: Pick<SiteJob, "id" | "title" | "place">,
  database: CustomShellDb = db
): Promise<SameJob | null> {
  const samePlace = job.place.listingId
    ? eq(siteJobs.listingId, job.place.listingId)
    : job.place.name.trim()
      ? and(isNull(siteJobs.listingId), sql`${plainTitle(siteJobs.placeName as unknown as SQL)} = ${plainTitle(sql`${job.place.name}::text`)}`)
      : null
  if (!samePlace) return null
  const [found] = await database
    .select({ id: siteJobs.id, title: siteJobs.title, status: siteJobs.status })
    .from(siteJobs)
    .where(
      and(
        eq(siteJobs.workspaceId, workspaceId),
        ne(siteJobs.id, job.id),
        isAJob,
        inArray(siteJobs.status, ["open", ...WAITING_STATUSES]),
        samePlace,
        sql`${plainTitle(siteJobs.title)} = ${plainTitle(sql`${job.title}::text`)}`
      )
    )
    // An open one first: that is the one visitors can already see.
    .orderBy(sql`${siteJobs.status} = 'open' desc`, asc(siteJobs.createdAt))
    .limit(1)
  return found ? { ...found, status: readJobStatus(found.status) } : null
}

export type JobDecision = {
  /** The live job after an approval, the sent row after a refusal. */
  jobId: string
  change: boolean
  approved: boolean
}

/**
 * Approves a job, which opens it for 30 days from now, or a change, which goes
 * onto the live job and adds no days (Tyler, 21 Dec 2026). The check that it
 * is still waiting is part of the write, so two admins never answer twice.
 */
export async function approveJob(
  workspaceId: string,
  id: string,
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<JobDecision> {
  const sent = await findJob(workspaceId, id, database)
  if (!sent) throw new Error(JOB_ERRORS.gone)
  if (sent.status !== "waiting") throw new Error(JOB_ERRORS.dealtWith)
  const problem = await jobPublishProblem(workspaceId, sent, database)
  if (problem) throw new Error(problem)

  if (!sent.changesJobId) {
    const [row] = await database
      .update(siteJobs)
      .set({ ...openFor30Days(at), reviewNote: "", reviewedByUserId: adminId, reviewedAt: at, updatedAt: at })
      .where(and(thisJob(workspaceId, id), eq(siteJobs.status, "waiting")))
      .returning({ id: siteJobs.id })
    if (!row) throw new Error(JOB_ERRORS.dealtWith)
    clearPublicDirectoryCache(workspaceId)
    await locateJob(workspaceId, id, database)
    return { jobId: id, change: false, approved: true }
  }

  const liveId = sent.changesJobId
  await database.transaction(async (tx) => {
    // The live job is held first, the order closing a job takes them in, so
    // an approval and a closing at the same moment wait for each other.
    await tx.select({ id: siteJobs.id }).from(siteJobs).where(thisJob(workspaceId, liveId)).for("update")
    // Then the change: whoever deletes it is the one who answers it.
    const [gone] = await tx
      .delete(siteJobs)
      .where(and(thisJob(workspaceId, id), eq(siteJobs.status, "waiting")))
      .returning({ id: siteJobs.id })
    if (!gone) throw new Error(JOB_ERRORS.dealtWith)
    // An owner's change carries the job's details only, so the place an admin
    // typed on the live job stays.
    const [live] = await tx
      .update(siteJobs)
      .set({ ...copyOfDetails(sent), reviewedByUserId: adminId, reviewedAt: at, updatedAt: at })
      .where(and(thisJob(workspaceId, liveId), eq(siteJobs.status, "open")))
      .returning({ id: siteJobs.id })
    if (!live) throw new Error("That job is not open any more, so the change can't go onto it.")
  })
  clearPublicDirectoryCache(workspaceId)
  await locateJob(workspaceId, liveId, database)
  return { jobId: liveId, change: true, approved: true }
}

/** Turns a job or a change down with a note. A live job stays as it was. */
export async function rejectJob(
  workspaceId: string,
  id: string,
  note: string,
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<JobDecision> {
  const [row] = await database
    .update(siteJobs)
    .set({
      status: "refused",
      reviewNote: note.trim().slice(0, JOB_REVIEW_NOTE_MAX),
      reviewedByUserId: adminId,
      reviewedAt: at,
      updatedAt: at,
    })
    .where(and(thisJob(workspaceId, id), eq(siteJobs.status, "waiting")))
    .returning({ id: siteJobs.id, changesJobId: siteJobs.changesJobId })
  if (!row) throw new Error(JOB_ERRORS.dealtWith)
  return { jobId: row.id, change: row.changesJobId !== null, approved: false }
}

// ---------------------------------------------------------------------------
// The open record
// ---------------------------------------------------------------------------

export type JobRecord = {
  job: SiteJob
  /** The employer's typed name and address, kept under a listing for when it is taken off. */
  typedPlace: { name: string; address: string }
  postedBy: { name: string; email: string } | null
  /** For a change: the live job as visitors see it now. */
  live: SiteJob | null
  /** For a live job: whether an owner's change to it waits. */
  waitingChangeId: string | null
  sameJob: SameJob | null
}

export async function getJobRecord(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<JobRecord | null> {
  const job = await findJob(workspaceId, id, database)
  if (!job) return null
  const poster = alias(customShellUsers, "poster")
  const change = alias(siteJobs, "change")
  const [[extra], live, sameJob] = await Promise.all([
    database
      .select({
        placeName: siteJobs.placeName,
        placeAddress: siteJobs.placeAddress,
        name: poster.name,
        email: poster.email,
        changeId: change.id,
      })
      .from(siteJobs)
      .leftJoin(poster, eq(poster.id, siteJobs.createdByUserId))
      .leftJoin(change, and(eq(change.changesJobId, siteJobs.id), eq(change.status, "waiting")))
      .where(thisJob(workspaceId, id))
      .limit(1),
    job.changesJobId ? findJob(workspaceId, job.changesJobId, database) : null,
    // A change is the live job over again, so it would always warn about itself.
    job.status === "waiting" && !job.changesJobId ? sameJobPostedTwice(workspaceId, job, database) : null,
  ])
  return {
    job,
    typedPlace: { name: extra?.placeName ?? "", address: extra?.placeAddress ?? "" },
    postedBy: extra?.email ? { name: extra.name ?? "", email: extra.email } : null,
    live,
    waitingChangeId: extra?.changeId ?? null,
    sameJob,
  }
}
