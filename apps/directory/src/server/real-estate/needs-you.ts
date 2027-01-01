import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm"

import { URGENT_PROPERTY_REPORT_REASONS } from "@/lib/directory/report-reasons"
import { db, type CustomShellDb } from "@/server/db"
import { directoryListingReports, directoryListings } from "@/server/directory/schema"
import { listingOfRealEstate, narrowedRealEstate, type RealEstateNarrowing } from "@/server/real-estate/lister"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * What the Real estate dashboard's Needs you counts (task real-estate/01):
 * the properties and changes waiting for an answer, and the open reports that
 * cannot wait, "Looks fake" and "Unfair wording" (Part 31). A report is
 * answered on Listings' Reports.
 */

const urgent = (workspaceId: string) =>
  and(
    eq(directoryListingReports.workspaceId, workspaceId),
    eq(directoryListingReports.status, "open"),
    isNotNull(directoryListingReports.propertyId),
    inArray(directoryListingReports.reason, [...URGENT_PROPERTY_REPORT_REASONS])
  )

/** How many wait, among those the search and Filter leave, and since when the longest has. The tab and Overview both read it here. */
export async function realEstateNeedingYou(
  workspaceId: string,
  narrowing: RealEstateNarrowing = {},
  database: CustomShellDb = db
): Promise<{ total: number; since: Date | null }> {
  const total = sql<number>`count(*)::int`
  const [[properties], [reports]] = await Promise.all([
    database
      .select({
        total,
        since: sql`min(coalesce(${siteRealEstate.submittedAt}, ${siteRealEstate.createdAt}))`.mapWith(siteRealEstate.createdAt),
      })
      .from(siteRealEstate)
      .leftJoin(directoryListings, listingOfRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, workspaceId), eq(siteRealEstate.status, "waiting"), narrowedRealEstate(narrowing))),
    database
      .select({ total, since: sql`min(${directoryListingReports.createdAt})`.mapWith(directoryListingReports.createdAt) })
      .from(directoryListingReports)
      .innerJoin(siteRealEstate, eq(siteRealEstate.id, directoryListingReports.propertyId))
      .leftJoin(directoryListings, listingOfRealEstate)
      .where(and(urgent(workspaceId), narrowedRealEstate(narrowing))),
  ])
  // The first of nothing is null, which the column's own reading would call 1970.
  const since = [properties, reports].flatMap((each) => (each?.total ? [each.since.getTime()] : []))
  return { total: (properties?.total ?? 0) + (reports?.total ?? 0), since: since.length ? new Date(Math.min(...since)) : null }
}

/** A person reads these one at a time, and more than this waiting is a flood of one property's reports. */
const REPORTS_SHOWN = 50

/** The reports that cannot wait, whichever has waited longest first, each with the property it is about. */
export async function urgentPropertyReports(
  workspaceId: string,
  narrowing: RealEstateNarrowing = {},
  database: CustomShellDb = db
) {
  const rows = await database
    .select({
      id: directoryListingReports.id,
      reason: directoryListingReports.reason,
      createdAt: directoryListingReports.createdAt,
      propertyId: siteRealEstate.id,
    })
    .from(directoryListingReports)
    .innerJoin(siteRealEstate, eq(siteRealEstate.id, directoryListingReports.propertyId))
    .leftJoin(directoryListings, listingOfRealEstate)
    .where(and(urgent(workspaceId), narrowedRealEstate(narrowing)))
    .orderBy(asc(directoryListingReports.createdAt), asc(directoryListingReports.id))
    .limit(REPORTS_SHOWN)
  return rows.map((row) => ({ ...row, reason: row.reason as (typeof URGENT_PROPERTY_REPORT_REASONS)[number] }))
}
