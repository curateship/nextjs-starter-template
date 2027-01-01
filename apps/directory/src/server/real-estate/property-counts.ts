import { and, asc, count, desc, eq, gte, inArray, lte, sql } from "drizzle-orm"

import type { ListingViewRange } from "@/lib/directory/listing-sort"
import type { RealEstateCounts } from "@/lib/real-estate/real-estate-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { pageViewCounts, pageViewTotals } from "@/server/directory/page-views"
import { activeRealEstateOnSite } from "@/server/real-estate/public-filters"
import {
  realEstateApplications,
  realEstateEnquiries,
  realEstateViewingBookings,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { REAL_ESTATE_PATH_PREFIX } from "@/server/real-estate/views"

/**
 * How many times a property's page was opened, and how many people asked
 * about it, booked a viewing and applied to rent it (task real-estate/01,
 * Part 38).
 *
 * Views come from the site's daily traffic, counted under the page's own
 * address the way an event's are (`server/events/views.ts`), so views from
 * before a property's address changed stay under the old one. The other three
 * add the people still on file to the number deleted after their days.
 */

const byProperty = (rows: { propertyId: string; people: number }[]) => new Map(rows.map((row) => [row.propertyId, row.people]))

/** The four numbers for each of these properties, by id. */
export async function realEstateCountsFor(
  workspaceId: string,
  properties: readonly { id: string; slug: string }[],
  database: CustomShellDb = db,
  /** The days its views are counted over. The people are always all of them. */
  days: ListingViewRange = "all"
): Promise<Record<string, RealEstateCounts>> {
  if (!properties.length) return {}
  const ids = properties.map((property) => property.id)
  const [views, forgotten, enquiries, viewings, applications] = await Promise.all([
    pageViewCounts(REAL_ESTATE_PATH_PREFIX, workspaceId, properties.map((property) => property.slug), days, database),
    database
      .select({
        id: siteRealEstate.id,
        enquiries: siteRealEstate.enquiriesForgotten,
        viewings: siteRealEstate.viewingsForgotten,
        applications: siteRealEstate.applicationsForgotten,
      })
      .from(siteRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, workspaceId), inArray(siteRealEstate.id, ids))),
    database
      .select({ propertyId: realEstateEnquiries.propertyId, people: count() })
      .from(realEstateEnquiries)
      .where(inArray(realEstateEnquiries.propertyId, ids))
      .groupBy(realEstateEnquiries.propertyId)
      .then(byProperty),
    database
      .select({ propertyId: realEstateViewingBookings.propertyId, people: count() })
      .from(realEstateViewingBookings)
      .where(inArray(realEstateViewingBookings.propertyId, ids))
      .groupBy(realEstateViewingBookings.propertyId)
      .then(byProperty),
    database
      .select({ propertyId: realEstateApplications.propertyId, people: count() })
      .from(realEstateApplications)
      .where(inArray(realEstateApplications.propertyId, ids))
      .groupBy(realEstateApplications.propertyId)
      .then(byProperty),
  ])
  const gone = new Map(forgotten.map((row) => [row.id, row]))
  return Object.fromEntries(
    properties.map((property) => [
      property.id,
      {
        views: views.get(property.slug) ?? 0,
        enquiries: (enquiries.get(property.id) ?? 0) + (gone.get(property.id)?.enquiries ?? 0),
        viewings: (viewings.get(property.id) ?? 0) + (gone.get(property.id)?.viewings ?? 0),
        applications: (applications.get(property.id) ?? 0) + (gone.get(property.id)?.applications ?? 0),
      },
    ])
  )
}

/** How many people asked about a property from one moment up to another, for Overview's "Enquiries this week". */
export async function enquiriesSince(workspaceId: string, since: Date, until: Date, database: CustomShellDb = db): Promise<number> {
  const [row] = await database
    .select({ total: count() })
    .from(realEstateEnquiries)
    .where(
      and(
        eq(realEstateEnquiries.workspaceId, workspaceId),
        gte(realEstateEnquiries.createdAt, since),
        lte(realEstateEnquiries.createdAt, until)
      )
    )
  return row?.total ?? 0
}

/** How many days "Most viewed" looks back. */
const MOST_VIEWED_DAYS = 30

/** The active properties opened most in the last 30 days, most first, for Overview's "Most viewed in 30 days". */
export async function mostViewedRealEstate(
  workspaceId: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string; title: string; views: number }[]> {
  const month = pageViewTotals(REAL_ESTATE_PATH_PREFIX, workspaceId, MOST_VIEWED_DAYS, database, at)
  return database
    .select({ id: siteRealEstate.id, title: siteRealEstate.title, views: sql<number>`${month.views}::int`.mapWith(Number) })
    .from(siteRealEstate)
    .innerJoin(month, eq(month.slug, siteRealEstate.slug))
    .where(activeRealEstateOnSite(workspaceId, at))
    .orderBy(desc(month.views), asc(siteRealEstate.title), asc(siteRealEstate.id))
    .limit(limit)
}
