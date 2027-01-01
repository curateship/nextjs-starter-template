import { and, asc, eq, inArray, sql } from "drizzle-orm"

import type { RealEstateListSection, RealEstateListTab } from "@/lib/real-estate/real-estate-dashboard-search"
import { RESERVED_REAL_ESTATE_SLUGS } from "@/lib/real-estate/real-estate-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import { weekOfViews, type WeekOfViews } from "@/server/directory/page-views"
import { directoryCustomSections } from "@/server/directory/schema"
import { featuredPropertiesRunning } from "@/server/real-estate/featured-properties"
import { isAProperty } from "@/server/real-estate/lister"
import { enquiriesSince, mostViewedRealEstate } from "@/server/real-estate/property-counts"
import { realEstateNeedingYou } from "@/server/real-estate/needs-you"
import { readRealEstate, realEstateTabCounts } from "@/server/real-estate/real-estate"
import {
  realEstateApplications,
  realEstateKinds,
  realEstateEnquiries,
  realEstateViewingBookings,
  realEstateViewingTimes,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { siteClock, stillToCome } from "@/server/real-estate/times"
import { REAL_ESTATE_PATH_PREFIX } from "@/server/real-estate/views"

/**
 * The Real estate dashboard's own records (task real-estate/01, Part 1): the
 * site's left page, its Dashboards block's rows and Overview's layout, every
 * row's count and Overview's figures. The same shape as
 * the Jobs dashboard's (`server/jobs/jobs-dashboard.ts`). Admin only, and
 * every read and write is the site's own.
 */

const total = sql<number>`count(*)::int`

/**
 * Each row's pill: every property and change on the four tabs, everybody who
 * asked or applied, the viewings still to come, every type and every field
 * section.
 */
export type RealEstateSectionCounts = Record<RealEstateListSection, number>

/** Everything the left page draws that a change to a property can move. */
export async function realEstateCounts(workspaceId: string, database: CustomShellDb = db) {
  const { wallClock } = await siteClock(workspaceId, database)
  const [[properties], [enquiries], [viewings], [applications], [fields], [kinds], tabs, featured] = await Promise.all([
    database
      .select({ total })
      .from(siteRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, workspaceId), inArray(siteRealEstate.status, ["active", "waiting", "ended", "draft"]))),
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
    database.select({ total }).from(realEstateKinds).where(eq(realEstateKinds.workspaceId, workspaceId)),
    realEstateTabCounts(workspaceId, {}, database),
    featuredPropertiesRunning(workspaceId, database),
  ])
  const counts: RealEstateSectionCounts = {
    properties: properties?.total ?? 0,
    enquiries: enquiries?.total ?? 0,
    viewings: viewings?.total ?? 0,
    applications: applications?.total ?? 0,
    kinds: kinds?.total ?? 0,
    fields: fields?.total ?? 0,
  }
  return { counts, tabs: { ...tabs, featured } satisfies Record<RealEstateListTab, number> }
}

/** The left page, its rows and everything it counts, in one read. */
export async function getRealEstatePage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counted] = await Promise.all([readDashboardPage("real-estate", workspaceId, database), realEstateCounts(workspaceId, database)])
  return { ...kept, ...counted }
}

const DAY_MS = 24 * 60 * 60 * 1000
const LIST_SHOWN = 5

/** Overview's figures and lists. */
export type RealEstateOverview = WeekOfViews & {
  waiting: number
  /** When the one that has waited longest was sent. */
  oldestWaiting: Date | null
  active: number
  forSale: number
  forRent: number
  ending: { id: string; title: string; address: string; endsAt: Date }[]
  /** How many people asked about a property in the last seven days. */
  enquiriesThisWeek: number
  enquiriesWeekBefore: number
  /** The active properties opened most in the last 30 days. */
  mostViewed: { id: string; title: string; views: number }[]
}

export async function realEstateOverview(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateOverview> {
  const active = and(eq(siteRealEstate.workspaceId, workspaceId), eq(siteRealEstate.status, "active"), isAProperty)
  const weekAgo = new Date(at.getTime() - 7 * DAY_MS)
  const [needs, views, deals, ending, enquiriesThisWeek, enquiriesWeekBefore, mostViewed] = await Promise.all([
    realEstateNeedingYou(workspaceId, {}, database),
    weekOfViews(REAL_ESTATE_PATH_PREFIX, workspaceId, RESERVED_REAL_ESTATE_SLUGS, database, at),
    database.select({ deal: siteRealEstate.deal, total }).from(siteRealEstate).where(active).groupBy(siteRealEstate.deal),
    readRealEstate(
      and(active, sql`${siteRealEstate.endsAt} <= ${new Date(at.getTime() + 7 * DAY_MS).toISOString()}::timestamptz`),
      database,
      { order: [asc(siteRealEstate.endsAt)], limit: LIST_SHOWN }
    ),
    enquiriesSince(workspaceId, weekAgo, at, database),
    enquiriesSince(workspaceId, new Date(at.getTime() - 14 * DAY_MS), weekAgo, database),
    mostViewedRealEstate(workspaceId, LIST_SHOWN, database, at),
  ])
  const of = (deal: string) => deals.find((row) => row.deal === deal)?.total ?? 0
  return {
    ...views,
    waiting: needs.total,
    oldestWaiting: needs.since,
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
    enquiriesWeekBefore,
    mostViewed,
  }
}
