import { and, count, desc, eq, gte, inArray, like, lte, sql } from "drizzle-orm"

import type { RealEstateCounts } from "@/lib/real-estate/real-estate-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { activeRealEstateOnSite } from "@/server/real-estate/public-filters"
import {
  realEstateApplications,
  realEstateEnquiries,
  realEstateViewingBookings,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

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

const DAY_MS = 24 * 60 * 60 * 1000

/** Every property's page sits under this, and that address is the traffic key. */
const PATH_PREFIX = "/real-estate/"

const facts = customShellTrafficDailyFacts
const viewsSum = sql<number>`coalesce(sum(${facts.views}), 0)::int`

const byProperty = (rows: { propertyId: string; people: number }[]) => new Map(rows.map((row) => [row.propertyId, row.people]))

/** The four numbers for each of these properties, by id. */
export async function realEstateCountsFor(
  workspaceId: string,
  properties: readonly { id: string; slug: string }[],
  database: CustomShellDb = db
): Promise<Record<string, RealEstateCounts>> {
  if (!properties.length) return {}
  const ids = properties.map((property) => property.id)
  const [views, forgotten, enquiries, viewings, applications] = await Promise.all([
    database
      .select({ key: facts.key, views: viewsSum })
      .from(facts)
      .where(
        and(
          eq(facts.workspaceId, workspaceId),
          eq(facts.dimension, "path"),
          inArray(
            facts.key,
            properties.map((property) => `${PATH_PREFIX}${property.slug}`)
          )
        )
      )
      .groupBy(facts.key),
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
  const viewsOf = new Map(views.map((row) => [row.key, Number(row.views)]))
  const gone = new Map(forgotten.map((row) => [row.id, row]))
  return Object.fromEntries(
    properties.map((property) => [
      property.id,
      {
        views: viewsOf.get(`${PATH_PREFIX}${property.slug}`) ?? 0,
        enquiries: (enquiries.get(property.id) ?? 0) + (gone.get(property.id)?.enquiries ?? 0),
        viewings: (viewings.get(property.id) ?? 0) + (gone.get(property.id)?.viewings ?? 0),
        applications: (applications.get(property.id) ?? 0) + (gone.get(property.id)?.applications ?? 0),
      },
    ])
  )
}

/** How many people asked about a property since a moment, for Overview's "Enquiries this week". */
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
/** Enough addresses to still find five that are active properties. */
const MOST_VIEWED_READ = 60

/** The active properties opened most in the last 30 days, most first, for Overview's "Most viewed". */
export async function mostViewedRealEstate(
  workspaceId: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string; title: string; views: number }[]> {
  const firstDay = trafficDay(new Date(at.getTime() - (MOST_VIEWED_DAYS - 1) * DAY_MS))
  const viewed = await database
    .select({ key: facts.key, views: viewsSum })
    .from(facts)
    .where(
      and(
        eq(facts.workspaceId, workspaceId),
        eq(facts.dimension, "path"),
        like(facts.key, `${PATH_PREFIX}%`),
        gte(facts.day, firstDay)
      )
    )
    .groupBy(facts.key)
    .orderBy(desc(viewsSum))
    .limit(MOST_VIEWED_READ)
  if (!viewed.length) return []
  const bySlug = new Map(viewed.map((row) => [row.key.slice(PATH_PREFIX.length), Number(row.views)]))
  const rows = await database
    .select({ id: siteRealEstate.id, title: siteRealEstate.title, slug: siteRealEstate.slug })
    .from(siteRealEstate)
    .where(and(activeRealEstateOnSite(workspaceId, at), inArray(siteRealEstate.slug, [...bySlug.keys()])))
  return rows
    .map((row) => ({ id: row.id, title: row.title, views: bySlug.get(row.slug) ?? 0 }))
    .sort((a, b) => b.views - a.views)
    .slice(0, limit)
}
