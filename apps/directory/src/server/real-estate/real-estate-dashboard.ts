import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm"

import { cleanWidgetLayout, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { URGENT_PROPERTY_REPORT_REASONS } from "@/lib/directory/report-reasons"
import { PAGE_MAX_LENGTH, storedPageBody, type StoredPage } from "@/lib/notes/page-body"
import { readCoverImages } from "@/lib/notes/page-cover"
import {
  DEFAULT_REAL_ESTATE_WIDGETS,
  defaultRealEstatePage,
  REAL_ESTATE_PAGE_BLOCK_TYPES,
  REAL_ESTATE_PAGE_ERRORS,
  REAL_ESTATE_WIDGET_IDS,
  withRealEstateSectionsBlock,
} from "@/lib/real-estate/real-estate-dashboard-page"
import {
  REAL_ESTATE_LIST_SECTIONS,
  type RealEstateListSection,
} from "@/lib/real-estate/real-estate-dashboard-search"
import { now } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { directoryCustomSections, directoryListingReports, directoryListings } from "@/server/directory/schema"
import { featuredPropertiesRunning } from "@/server/real-estate/featured-properties"
import { listRealEstateKinds } from "@/server/real-estate/kinds"
import { isAProperty, listingOfRealEstate, realEstateListerName } from "@/server/real-estate/lister"
import { enquiriesSince, mostViewedRealEstate } from "@/server/real-estate/property-counts"
import { readRealEstate, realEstateTabCounts } from "@/server/real-estate/real-estate"
import {
  directoryRealEstatePages,
  realEstateApplications,
  realEstateEnquiries,
  realEstateViewingBookings,
  realEstateViewingTimes,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { siteClock, stillToCome } from "@/server/real-estate/times"

/**
 * The Real estate dashboard's own records (task real-estate/01, Part 1): the
 * site's left page, its Dashboards block's rows and Overview's layout, every
 * row's count, Needs you, the kinds and Overview's figures. The same shape as
 * the Jobs dashboard's (`server/jobs/jobs-dashboard.ts`). Admin only, and
 * every read and write is the site's own.
 */

const EMPTY_PAGE = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })

function cleanPage(text: string) {
  const stored = storedPageBody(text, REAL_ESTATE_PAGE_BLOCK_TYPES) || EMPTY_PAGE
  return JSON.stringify(withRealEstateSectionsBlock(JSON.parse(stored)))
}

async function pageRow(workspaceId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database
    .select()
    .from(directoryRealEstatePages)
    .where(eq(directoryRealEstatePages.workspaceId, workspaceId))
    .limit(1)
  return row
}

function pageOf(row: Awaited<ReturnType<typeof pageRow>>): StoredPage {
  return {
    body: row?.body ? cleanPage(row.body) : JSON.stringify(defaultRealEstatePage()),
    locked: row?.locked ?? false,
    coverUrl: row?.coverUrl ?? null,
    coverImages: readCoverImages(row?.coverImages),
  }
}

/** The Dashboards block's rows left out, and their dragged order. Overview is never in either. */
export type RealEstateSections = { hidden: RealEstateListSection[]; order: RealEstateListSection[] }

async function upsertPage(
  workspaceId: string,
  values: Partial<{
    body: string
    locked: boolean
    coverUrl: string | null
    coverImages: string[]
    widgets: WidgetLayout
    sections: RealEstateSections
  }>,
  database: CustomShellDb
) {
  const at = now()
  await database
    .insert(directoryRealEstatePages)
    .values({ workspaceId, body: "", locked: false, coverUrl: null, coverImages: [], sections: {}, ...values, updatedAt: at })
    .onConflictDoUpdate({ target: directoryRealEstatePages.workspaceId, set: { ...values, updatedAt: at } })
}

export async function saveRealEstatePageBody(workspaceId: string, body: string, database: CustomShellDb = db) {
  if (body.length > PAGE_MAX_LENGTH) throw new Error(REAL_ESTATE_PAGE_ERRORS.tooLong)
  if ((await pageRow(workspaceId, database))?.locked) throw new Error(REAL_ESTATE_PAGE_ERRORS.locked)
  await upsertPage(workspaceId, { body: cleanPage(body) }, database)
}

export async function setRealEstatePageLock(workspaceId: string, locked: boolean, database: CustomShellDb = db) {
  await upsertPage(workspaceId, { locked }, database)
}

export async function setRealEstatePageCover(
  workspaceId: string,
  cover: { coverUrl: string | null; coverImages: string[] },
  database: CustomShellDb = db
) {
  await upsertPage(workspaceId, cover, database)
}

function readSections(value: unknown): RealEstateListSection[] {
  if (!Array.isArray(value)) return []
  return [
    ...new Set(
      value.filter((section): section is RealEstateListSection =>
        (REAL_ESTATE_LIST_SECTIONS as readonly unknown[]).includes(section)
      )
    ),
  ]
}

export async function saveRealEstateSections(
  workspaceId: string,
  sections: RealEstateSections,
  database: CustomShellDb = db
) {
  await upsertPage(
    workspaceId,
    { sections: { hidden: readSections(sections.hidden), order: readSections(sections.order) } },
    database
  )
}

export async function getRealEstateWidgets(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<WidgetLayout> {
  const row = await pageRow(workspaceId, database)
  return cleanWidgetLayout(row?.widgets ?? DEFAULT_REAL_ESTATE_WIDGETS, REAL_ESTATE_WIDGET_IDS, DEFAULT_REAL_ESTATE_WIDGETS)
}

export async function saveRealEstateWidgets(
  workspaceId: string,
  layout: unknown,
  database: CustomShellDb = db
): Promise<WidgetLayout> {
  const cleaned = cleanWidgetLayout(layout, REAL_ESTATE_WIDGET_IDS, DEFAULT_REAL_ESTATE_WIDGETS)
  await upsertPage(workspaceId, { widgets: cleaned }, database)
  return cleaned
}

const total = sql<number>`count(*)::int`

/**
 * A property or a change waiting for an answer, or a report that cannot wait
 * (Part 31): "Looks fake" or "Unfair wording". A report's `id` is the
 * report's own, and it is answered on the Reports row of Listings.
 */
export type RealEstateNeedsRow = {
  id: string
  title: string
  listerName: string
  change: boolean
  waitingSince: Date
  /** Set on a report's row: which of the two it says. */
  report?: UrgentPropertyReportReason
}

type UrgentPropertyReportReason = (typeof URGENT_PROPERTY_REPORT_REASONS)[number]

/** How many rows Needs you shows. Its number counts them all. */
const NEEDS_SHOWN = 6

const waitsForAnswer = (workspaceId: string) =>
  and(eq(siteRealEstate.workspaceId, workspaceId), eq(siteRealEstate.status, "waiting"))

const urgentReports = (workspaceId: string) =>
  and(
    eq(directoryListingReports.workspaceId, workspaceId),
    eq(directoryListingReports.status, "open"),
    isNotNull(directoryListingReports.propertyId),
    inArray(directoryListingReports.reason, [...URGENT_PROPERTY_REPORT_REASONS])
  )

/** The properties and changes waiting for an answer, whoever has waited longest first. */
async function waitingRealEstate(
  workspaceId: string,
  database: CustomShellDb
): Promise<{ rows: RealEstateNeedsRow[]; total: number }> {
  const [rows, [found]] = await Promise.all([
    database
      .select({
        id: siteRealEstate.id,
        title: siteRealEstate.title,
        listerName: realEstateListerName,
        changes: siteRealEstate.changesPropertyId,
        submittedAt: siteRealEstate.submittedAt,
        createdAt: siteRealEstate.createdAt,
      })
      .from(siteRealEstate)
      .leftJoin(directoryListings, listingOfRealEstate)
      .where(waitsForAnswer(workspaceId))
      .orderBy(asc(siteRealEstate.submittedAt), asc(siteRealEstate.id))
      .limit(NEEDS_SHOWN),
    database.select({ total }).from(siteRealEstate).where(waitsForAnswer(workspaceId)),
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

/** The open reports that cannot wait, newest first (Part 31). */
async function urgentRealEstateReports(
  workspaceId: string,
  database: CustomShellDb
): Promise<{ rows: RealEstateNeedsRow[]; total: number }> {
  const [rows, [found]] = await Promise.all([
    database
      .select({
        id: directoryListingReports.id,
        title: siteRealEstate.title,
        reason: directoryListingReports.reason,
        createdAt: directoryListingReports.createdAt,
      })
      .from(directoryListingReports)
      .innerJoin(siteRealEstate, eq(siteRealEstate.id, directoryListingReports.propertyId))
      .where(urgentReports(workspaceId))
      .orderBy(desc(directoryListingReports.createdAt), asc(directoryListingReports.id))
      .limit(NEEDS_SHOWN),
    database.select({ total }).from(directoryListingReports).where(urgentReports(workspaceId)),
  ])
  return {
    rows: rows.map((row) => ({
      id: row.id,
      title: row.title,
      listerName: "",
      change: false,
      waitingSince: row.createdAt,
      report: row.reason as UrgentPropertyReportReason,
    })),
    total: found?.total ?? 0,
  }
}

/**
 * What waits for an admin. The reports that cannot wait come first, then the
 * properties and changes.
 */
export async function realEstateNeedingYou(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<{ rows: RealEstateNeedsRow[]; total: number }> {
  const [reports, waiting] = await Promise.all([
    urgentRealEstateReports(workspaceId, database),
    waitingRealEstate(workspaceId, database),
  ])
  return {
    rows: [...reports.rows, ...waiting.rows].slice(0, NEEDS_SHOWN),
    total: reports.total + waiting.total,
  }
}

/**
 * Each row's pill: every property and change on the four tabs, everybody who
 * asked or applied, the viewings still to come, the featured spots running
 * now, every kind and every field section.
 */
export type RealEstateSectionCounts = Record<RealEstateListSection, number>

/** Everything the left page draws that a change to a property can move. */
export async function realEstateCounts(workspaceId: string, database: CustomShellDb = db) {
  const { wallClock } = await siteClock(workspaceId, database)
  const [tabs, [enquiries], [viewings], [applications], [fields], needs, kinds, featured, visibility] = await Promise.all([
    realEstateTabCounts(workspaceId, database),
    database.select({ total }).from(realEstateEnquiries).where(eq(realEstateEnquiries.workspaceId, workspaceId)),
    database
      .select({ total })
      .from(realEstateViewingBookings)
      .innerJoin(realEstateViewingTimes, eq(realEstateViewingTimes.id, realEstateViewingBookings.timeId))
      .where(
        and(
          eq(realEstateViewingBookings.workspaceId, workspaceId),
          stillToCome(realEstateViewingTimes.day, realEstateViewingTimes.starts, wallClock)
        )
      ),
    database.select({ total }).from(realEstateApplications).where(eq(realEstateApplications.workspaceId, workspaceId)),
    database
      .select({ total })
      .from(directoryCustomSections)
      .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "property"))),
    realEstateNeedingYou(workspaceId, database),
    listRealEstateKinds(workspaceId, database),
    featuredPropertiesRunning(workspaceId, database),
    readPageVisibility(workspaceId, "/real-estate", database),
  ])
  const counts: RealEstateSectionCounts = {
    properties: tabs.active + tabs.waiting + tabs.ended + tabs.draft,
    enquiries: enquiries?.total ?? 0,
    viewings: viewings?.total ?? 0,
    applications: applications?.total ?? 0,
    featured,
    kinds: kinds.length,
    fields: fields?.total ?? 0,
  }
  // The page starts switched off on every site, and nothing an admin adds
  // here shows until it is on. Needs you says so.
  return { counts, needs, kinds, pageOff: visibility === "off" }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getRealEstatePage(workspaceId: string, database: CustomShellDb = db) {
  const [row, counted] = await Promise.all([pageRow(workspaceId, database), realEstateCounts(workspaceId, database)])
  return {
    page: pageOf(row),
    sections: { hidden: readSections(row?.sections.hidden), order: readSections(row?.sections.order) },
    ...counted,
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
const LIST_SHOWN = 5

/** Overview's figures and lists. */
export type RealEstateOverview = {
  waiting: number
  /** When the one that has waited longest was sent. */
  oldestWaiting: Date | null
  active: number
  forSale: number
  forRent: number
  ending: { id: string; title: string; address: string; endsAt: Date }[]
  /** How many people asked about a property in the last seven days. */
  enquiriesThisWeek: number
  /** The active properties opened most in the last 30 days. */
  mostViewed: { id: string; title: string; views: number }[]
}

export async function realEstateOverview(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateOverview> {
  const active = and(eq(siteRealEstate.workspaceId, workspaceId), eq(siteRealEstate.status, "active"), isAProperty)
  const [needs, deals, ending, enquiriesThisWeek, mostViewed] = await Promise.all([
    // Overview counts what waits for a yes or no. A report is answered on the Reports row.
    waitingRealEstate(workspaceId, database),
    database.select({ deal: siteRealEstate.deal, total }).from(siteRealEstate).where(active).groupBy(siteRealEstate.deal),
    readRealEstate(
      and(active, sql`${siteRealEstate.endsAt} <= ${new Date(at.getTime() + 7 * DAY_MS).toISOString()}::timestamptz`),
      database,
      { order: [asc(siteRealEstate.endsAt)], limit: LIST_SHOWN }
    ),
    enquiriesSince(workspaceId, new Date(at.getTime() - 7 * DAY_MS), at, database),
    mostViewedRealEstate(workspaceId, LIST_SHOWN, database, at),
  ])
  const of = (deal: string) => deals.find((row) => row.deal === deal)?.total ?? 0
  return {
    waiting: needs.total,
    oldestWaiting: needs.rows[0]?.waitingSince ?? null,
    active: of("sale") + of("rent"),
    forSale: of("sale"),
    forRent: of("rent"),
    ending: ending.map((property) => ({
      id: property.id,
      title: property.title,
      address: property.address,
      endsAt: property.endsAt!,
    })),
    enquiriesThisWeek,
    mostViewed,
  }
}
