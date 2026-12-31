import { and, asc, desc, eq, exists, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm"

import {
  cleanCustomValues,
  customSectionsForDisplay,
  type CustomSectionView,
} from "@/lib/directory/custom-fields"
import { LISTING_PAGE_STATUSES, readListingStatus } from "@/lib/directory/listing-status"
import { DIRECTORY_SUGGESTION_MIN_LENGTH } from "@/lib/directory/public-search"
import { wallClockAt } from "@/lib/events/event-time"
import {
  experienceText,
  JOB_HOURS_LABELS,
  payText,
  shiftsText,
  startDateText,
  type ApplyBy,
  type JobHours,
  type PayPer,
} from "@/lib/jobs/job-fields"
import { JOBS_PAGE_SIZE, postedText, SIMILAR_JOBS_COUNT } from "@/lib/jobs/jobs-page"
import { searchSnippet, siteSearchPattern, type SiteSearchResult } from "@/lib/pages/site-search"
import type { SitemapChunkFile, SitemapEntry } from "@/server/app-options"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"
import { categoryForCards, type PublicSite, type VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import {
  categories,
  categoryRelationships,
  directoryListings,
  LISTING_CONTENT_TYPE,
} from "@/server/directory/schema"
import { directorySettingsFor, siteTimeZone } from "@/server/directory/settings"
import {
  numberedSitemapChunk,
  numberedSitemapFiles,
  type NumberedSitemapSource,
} from "@/server/directory/sitemap"
import { readJobs, type JobKindChip, type SiteJob } from "@/server/jobs/jobs"
import { isAJob, jobPlaceAddress, jobPlaceName, listingOfJob } from "@/server/jobs/place"
import { jobKinds, siteJobs } from "@/server/jobs/schema"

/**
 * What a visitor may read of a site's jobs (task jobs/01, Parts 1 and 16).
 * Every read takes the site from the visited address.
 *
 * A list only ever shows jobs that are open and whose 30 days have not ended,
 * so a background step that runs late never shows a job that is over. A
 * closed job's own page still opens, says so, and offers open ones instead.
 * A draft, a job waiting for an answer, one that was turned down and an
 * owner's waiting change have no public page at all.
 *
 * The address applications go to, and who posted a job, never leave the
 * server.
 */

/** Open on this site at this moment. Every list and every search starts here. */
export function openJobsOnSite(siteId: string, at: Date) {
  return and(
    eq(siteJobs.workspaceId, siteId),
    isAJob,
    eq(siteJobs.status, "open"),
    sql`${siteJobs.closesAt} > ${at.toISOString()}::timestamptz`
  )
}

/** Jobs with a page of their own: open ones, and those that were open once. */
function jobPagesOnSite(siteId: string) {
  return and(eq(siteJobs.workspaceId, siteId), isAJob, inArray(siteJobs.status, ["open", "closed"]))
}

/** The minute, for a cache key: a job never stays in a remembered list past the minute it closed. */
const minuteOf = (at: Date) => Math.floor(at.getTime() / 60_000)

/** Whether anyone at all may read the site's jobs, for the search, sitemap and feed, which nobody signs in to. */
async function jobsArePublic(siteId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await readPageVisibility(siteId, "/jobs", database)) === "everyone"
}

/** Whether this visitor may read the site's jobs. `isSignedIn` is only asked while the page is kept for members. */
export async function jobsAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<boolean> {
  const visibility = await readPageVisibility(siteId, "/jobs", database)
  return visibility === "everyone" || (visibility === "members" && (await isSignedIn()))
}

/** Which of these addresses open a job's page, for old addresses deciding where to forward. */
export async function jobPagesThatExist(
  siteId: string,
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ slug: siteJobs.slug })
    .from(siteJobs)
    .where(and(jobPagesOnSite(siteId), inArray(siteJobs.slug, slugs)))
  return rows.map((row) => row.slug)
}

/** A job this site shows, by id, for Report a problem and Ask about this job. */
export async function findPublicJob(
  siteId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string; title: string } | null> {
  const [row] = await database
    .select({ id: siteJobs.id, title: siteJobs.title })
    .from(siteJobs)
    .where(and(jobPagesOnSite(siteId), eq(siteJobs.id, id)))
    .limit(1)
  return row ?? null
}

// ---------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------

/** One job as a row of the Jobs page, already in a visitor's words. */
export type PublicJobCard = {
  slug: string
  title: string
  kind: JobKindChip | null
  placeName: string
  /** The listing's neighbourhood, or empty. */
  area: string
  image: string
  pay: string
  /** "Full time", or empty. */
  hours: string
  /** "Evenings and weekends", or empty. */
  shifts: string
  /** The site's own day it opened, "2026-12-21". */
  openedDay: string
}

export type PublicJobRow = PublicJobCard & { posted: string }

async function cardsOf(siteId: string, jobs: SiteJob[], database: CustomShellDb): Promise<PublicJobCard[]> {
  if (!jobs.length) return []
  const [settings, timeZone] = await Promise.all([
    directorySettingsFor(siteId, database),
    siteTimeZone(siteId, database),
  ])
  const listingIds = [...new Set(jobs.flatMap((job) => job.place.listingId ?? []))]
  const { neighbourhood } = await categoryForCards(siteId, listingIds, settings.neighbourhoodCategoryId, database)
  return jobs.map((job) => ({
    slug: job.slug,
    title: job.title,
    kind: job.kind,
    placeName: job.place.name,
    area: (job.place.listingId && neighbourhood.get(job.place.listingId)?.name) || "",
    image: job.place.image,
    pay: payText(job),
    hours: job.hours ? JOB_HOURS_LABELS[job.hours] : "",
    shifts: shiftsText(job.shifts),
    openedDay: wallClockAt(timeZone, job.openedAt ?? job.createdAt).slice(0, 10),
  }))
}

/** The words typed into the search box, looked for in the job, its place, its kind and its neighbourhood. */
function matchesText(siteId: string, typed: string, database: CustomShellDb): SQL | undefined {
  const pattern = siteSearchPattern(typed)
  return or(
    ilike(siteJobs.title, pattern),
    sql`${jobPlaceName} ilike ${pattern}`,
    sql`${jobPlaceAddress} ilike ${pattern}`,
    ilike(jobKinds.name, pattern),
    exists(
      database
        .select({ one: sql`1` })
        .from(categoryRelationships)
        .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
        .where(
          and(
            eq(categoryRelationships.workspaceId, siteId),
            eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
            eq(categoryRelationships.contentId, siteJobs.listingId),
            ilike(categories.name, pattern)
          )
        )
    )
  )
}

export type OpenJobs = { site: PublicSite; jobs: PublicJobRow[]; total: number; page: number; pageSize: number }

/** One page of the site's open jobs, newest first. */
export async function readOpenJobs(
  site: VisitorSite,
  options: { page?: number; q?: string } = {},
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<OpenJobs> {
  const page = options.page ?? 1
  const q = options.q?.trim() || null
  const [found, today] = await Promise.all([
    cachedPublicDirectoryRead(site.id, "open-jobs", { page, q, minute: minuteOf(at) }, async () => {
      const where = and(openJobsOnSite(site.id, at), q ? matchesText(site.id, q, database) : undefined)
      const [rows, [counted]] = await Promise.all([
        readJobs(where, database, {
          order: [desc(siteJobs.openedAt)],
          limit: JOBS_PAGE_SIZE,
          offset: (page - 1) * JOBS_PAGE_SIZE,
        }),
        database
          .select({ total: sql<number>`count(*)::int` })
          .from(siteJobs)
          .leftJoin(directoryListings, listingOfJob)
          .leftJoin(jobKinds, eq(jobKinds.id, siteJobs.kindId))
          .where(where),
      ])
      return { cards: await cardsOf(site.id, rows, database), total: counted?.total ?? 0 }
    }),
    siteToday(site.id, database, at),
  ])
  return {
    site: { name: site.name, url: site.url },
    jobs: found.cards.map((card) => ({ ...card, posted: postedText(card.openedDay, today) })),
    total: found.total,
    page,
    pageSize: JOBS_PAGE_SIZE,
  }
}

async function siteToday(siteId: string, database: CustomShellDb, at: Date) {
  return wallClockAt(await siteTimeZone(siteId, database), at).slice(0, 10)
}

// ---------------------------------------------------------------------------
// One job
// ---------------------------------------------------------------------------

/** A job's page. The email applications go to is deliberately not here. */
export type PublicJob = {
  id: string
  title: string
  slug: string
  description: string
  kind: JobKindChip | null
  /** "$18 to $22 an hour, plus tips", or empty. */
  pay: string
  payFromCents: number | null
  payToCents: number | null
  payPer: PayPer
  hours: JobHours | null
  shifts: string
  /** "None", "Some", "2 years", or empty. */
  experience: string
  startsAsap: boolean
  /** "Feb 1, 2027", or empty. */
  startDay: string
  openNow: boolean
  usesAi: boolean
  applyBy: ApplyBy
  applyUrl: string
  question: string
  questionRequired: boolean
  customSections: CustomSectionView[]
  placeName: string
  placeAddress: string
  /** Google's two letters for the country, or null when nobody knows it. */
  placeCountry: string | null
  /** The listing's page, or null when there is none to open. */
  placeSlug: string | null
  image: string
  openedAt: Date | null
  closesAt: Date | null
}

export type PublicJobPage = {
  site: PublicSite
  job: PublicJob
  open: boolean
  /** "Apply by Jan 20, 2027" while it is open, "Closed Dec 2, 2026" after. */
  dateLine: string
  /** Open jobs to look at instead, only on a closed one. */
  similar: PublicJobRow[]
}

async function readJobUncached(site: VisitorSite, slug: string, database: CustomShellDb) {
  const [job] = await readJobs(and(jobPagesOnSite(site.id), eq(siteJobs.slug, slug)), database, { limit: 1 })
  if (!job) return null
  const [timeZone, directoryVisibility, sections] = await Promise.all([
    siteTimeZone(site.id, database),
    readPageVisibility(site.id, "/directory", database),
    listCustomSections(site.id, database, "job"),
  ])
  const { place } = job
  const shown: PublicJob = {
    id: job.id,
    title: job.title,
    slug: job.slug,
    description: job.description,
    kind: job.kind,
    pay: payText(job),
    payFromCents: job.payFromCents,
    payToCents: job.payToCents,
    payPer: job.payPer,
    hours: job.hours,
    shifts: shiftsText(job.shifts),
    experience: experienceText(job),
    startsAsap: job.startsAsap,
    startDay: job.startDate ? startDateText(job.startDate) : "",
    openNow: job.openNow,
    usesAi: job.usesAi,
    applyBy: job.applyBy,
    applyUrl: job.applyBy === "link" ? job.applyUrl : "",
    question: job.applyBy === "form" ? job.question : "",
    questionRequired: job.applyBy === "form" && job.questionRequired,
    customSections: customSectionsForDisplay(sections, cleanCustomValues(sections, job.customValues)),
    placeName: place.name,
    placeAddress: place.address,
    placeCountry: place.country,
    // A draft listing, or a directory kept from visitors, is never linked.
    placeSlug:
      place.listingStatus !== null &&
      LISTING_PAGE_STATUSES.includes(readListingStatus(place.listingStatus)) &&
      directoryVisibility === "everyone"
        ? place.listingSlug
        : null,
    image: place.image,
    openedAt: job.openedAt,
    closesAt: job.closesAt,
  }
  return { job: shown, status: job.status, closedAt: job.closedAt, timeZone, listingId: place.listingId }
}

/**
 * One job by its address, or null. Whether it is still open is worked out on
 * every visit, after the cache, so its page never takes an application for a
 * job that is over.
 */
export async function readPublicJob(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicJobPage | null> {
  const found = await cachedPublicDirectoryRead(site.id, "job", { slug }, () => readJobUncached(site, slug, database))
  if (!found) return null
  const { job } = found
  const open = found.status === "open" && job.closesAt !== null && job.closesAt > at
  const endedAt = open ? job.closesAt : (found.closedAt ?? job.closesAt)
  const endDay = endedAt ? startDateText(wallClockAt(found.timeZone, endedAt).slice(0, 10)) : ""
  return {
    site: { name: site.name, url: site.url },
    job,
    open,
    dateLine: endDay ? (open ? `Apply by ${endDay}` : `Closed ${endDay}`) : "",
    similar: open
      ? []
      : await readSimilarJobs(site.id, { id: job.id, kindId: job.kind?.id ?? null, listingId: found.listingId }, database, at),
  }
}

/** Open jobs of the same kind first, then at the same place, then the newest. */
async function readSimilarJobs(
  siteId: string,
  to: { id: string; kindId: string | null; listingId: string | null },
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicJobRow[]> {
  const [cards, today] = await Promise.all([
    cachedPublicDirectoryRead(siteId, "similar-jobs", { ...to, minute: minuteOf(at) }, async () =>
      cardsOf(
        siteId,
        await readJobs(and(openJobsOnSite(siteId, at), ne(siteJobs.id, to.id)), database, {
          order: [
            sql`(${siteJobs.kindId} is not distinct from ${to.kindId}::varchar and ${siteJobs.kindId} is not null) desc`,
            sql`(${siteJobs.listingId} is not distinct from ${to.listingId}::varchar and ${siteJobs.listingId} is not null) desc`,
            desc(siteJobs.openedAt),
          ],
          limit: SIMILAR_JOBS_COUNT,
        }),
        database
      )
    ),
    siteToday(siteId, database, at),
  ])
  return cards.map((card) => ({ ...card, posted: postedText(card.openedDay, today) }))
}

// ---------------------------------------------------------------------------
// Search, sitemap and feed. Open jobs only, and only while anyone may read them.
// ---------------------------------------------------------------------------

/** Jobs for the site's own search page. */
export async function jobSearchResults(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<SiteSearchResult[]> {
  const query = rawQuery.trim()
  if (!query || limit < 1 || !(await jobsArePublic(siteId, database))) return []
  const pattern = siteSearchPattern(query)
  const rows = await database
    .select({
      title: siteJobs.title,
      slug: siteJobs.slug,
      description: siteJobs.description,
      placeName: jobPlaceName,
    })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .leftJoin(jobKinds, eq(jobKinds.id, siteJobs.kindId))
    .where(
      and(
        openJobsOnSite(siteId, at),
        or(matchesText(siteId, query, database), ilike(siteJobs.description, pattern))
      )
    )
    .orderBy(desc(ilike(siteJobs.title, pattern)), desc(siteJobs.openedAt), asc(siteJobs.id))
    .limit(limit)
  return rows.map((row) => ({
    type: "Job",
    title: `${row.title} at ${row.placeName}`,
    snippet: searchSnippet(row.description, query),
    path: `/jobs/${row.slug}`,
  }))
}

/** The open jobs the directory's search box offers as somebody types, matched on the title or the place. */
export async function readJobSuggestions(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ title: string; slug: string }[]> {
  const query = rawQuery.trim()
  if (query.length < DIRECTORY_SUGGESTION_MIN_LENGTH || !(await jobsArePublic(siteId, database))) return []
  const pattern = siteSearchPattern(query)
  const rows = await database
    .select({ title: siteJobs.title, slug: siteJobs.slug, placeName: jobPlaceName })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .where(and(openJobsOnSite(siteId, at), or(ilike(siteJobs.title, pattern), sql`${jobPlaceName} ilike ${pattern}`)))
    .orderBy(desc(ilike(siteJobs.title, pattern)), desc(siteJobs.openedAt), asc(siteJobs.id))
    .limit(limit)
  return rows.map((row) => ({ title: `${row.title} at ${row.placeName}`, slug: row.slug }))
}

async function jobSitemapSource(siteId: string, database: CustomShellDb, at: Date) {
  const open = await jobsArePublic(siteId, database)
  const source: NumberedSitemapSource = {
    table: siteJobs,
    where: open ? openJobsOnSite(siteId, at) : sql`false`,
    order: [siteJobs.createdAt, siteJobs.id],
    slug: siteJobs.slug,
    updatedAt: siteJobs.updatedAt,
    folder: "/job-sitemaps",
    pagePath: (slug) => `/jobs/${slug}`,
  }
  // The minute is part of the key, so a closed job leaves the sitemap at once.
  return { source, key: { open, minute: minuteOf(at) } }
}

/** The numbered files this site's open jobs come in, for the sitemap index. */
export async function jobSitemapFiles(
  siteId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<readonly SitemapChunkFile[]> {
  const { source, key } = await jobSitemapSource(siteId, database, at)
  return cachedPublicDirectoryRead(siteId, "job-sitemap-files", key, () => numberedSitemapFiles(source, database))
}

/** One numbered file's job addresses, or null when that file does not exist. */
export async function jobSitemapFile(
  siteId: string,
  chunk: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<readonly SitemapEntry[] | null> {
  const { source, key } = await jobSitemapSource(siteId, database, at)
  return cachedPublicDirectoryRead(siteId, "job-sitemap-file", { ...key, chunk }, () =>
    numberedSitemapChunk(source, chunk, database)
  )
}

/** The newest open jobs for the feed, by the day each opened. */
export async function newestJobsForFeed(
  siteId: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ title: string; slug: string; openedAt: Date; kind: string | null; description: string }[]> {
  if (!(await jobsArePublic(siteId, database))) return []
  const jobs = await readJobs(openJobsOnSite(siteId, at), database, { order: [desc(siteJobs.openedAt)], limit })
  return jobs.map((job) => ({
    title: `${job.title} at ${job.place.name}`,
    slug: job.slug,
    openedAt: job.openedAt!,
    kind: job.kind?.name ?? null,
    description: payText(job) || job.description,
  }))
}
