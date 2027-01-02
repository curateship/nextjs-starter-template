import { and, eq, gt, gte, isNotNull, lte, sql, type SQL } from "drizzle-orm"
import type { PgColumn, PgTable } from "drizzle-orm/pg-core"

import type { MonthCount } from "@/lib/my-dashboard/desk"
import type { SiteSummary } from "@/lib/my-dashboard/site-summary"
import { now } from "@/server/auth/security"
import { trackerNeeds } from "@/server/city-tracker/needs"
import { db, type CustomShellDb } from "@/server/db"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { listingNeeds } from "@/server/directory/listing-requests"
import { directoryOwnerMessages } from "@/server/directory/schema"
import { eventSignUps } from "@/server/events/schema"
import { pendingEventSubmissionCount } from "@/server/events/submissions"
import { jobTabCounts } from "@/server/jobs/jobs"
import { jobApplications } from "@/server/jobs/schema"
import { newsletterSignUps } from "@/server/newsletter/schema"
import { newsletterNeeds } from "@/server/newsletters/needs"
import { postsNeedingYou, readPostUpkeep } from "@/server/posts/upkeep"
import { promotionClaims } from "@/server/promotions/schema"
import { realEstateNeedingYou } from "@/server/real-estate/needs-you"
import { realEstateEnquiries } from "@/server/real-estate/schema"
import { customShellTrafficDailyFacts, customShellUsers, customShellWorkspaces } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

/**
 * The admin's summary page (task directory/52, Ask C).
 *
 * **Every Needs you number is asked of the function that dashboard's own tab
 * asks**, never counted again here, so the two can't disagree
 * (`workspace/docs/shared-dashboards.md`).
 */
export type { SiteSummary }

const DAY_MS = 24 * 60 * 60 * 1000

export async function siteSummary(siteId: string, database: CustomShellDb = db, at: Date = now()): Promise<SiteSummary> {
  const month = (table: PgTable, site: PgColumn, when: PgColumn, only?: SQL) => monthOf(table, and(eq(site, siteId), only), when, at, database)
  const [[site], listings, events, jobs, posts, realEstate, people, cityTracker, newsletters, views, members, signUps, codes, applications, enquiries, subscribers, messages] =
    await Promise.all([
      database.select({ name: customShellWorkspaces.name }).from(customShellWorkspaces).where(eq(customShellWorkspaces.id, siteId)),
      listingNeeds(siteId, { limit: 1 }, database).then(({ total }) => total),
      pendingEventSubmissionCount(siteId, database),
      jobTabCounts(siteId, {}, database).then(({ waiting }) => waiting),
      readPostUpkeep(siteId, database, at).then((upkeep) => postsNeedingYou(upkeep).length),
      realEstateNeedingYou(siteId, {}, database).then(({ total }) => total),
      peopleNeedingYou(siteId, database).then(({ length }) => length),
      trackerNeeds(siteId, database, at).then(({ length }) => length),
      newsletterNeeds(siteId, database).then(({ length }) => length),
      viewsOf(siteId, at, database),
      month(customShellUsers, customShellUsers.siteId, customShellUsers.createdAt),
      month(eventSignUps, eventSignUps.workspaceId, eventSignUps.createdAt, eq(eventSignUps.status, "confirmed")),
      month(promotionClaims, promotionClaims.workspaceId, promotionClaims.createdAt, eq(promotionClaims.status, "claimed")),
      month(jobApplications, jobApplications.workspaceId, jobApplications.createdAt),
      month(realEstateEnquiries, realEstateEnquiries.workspaceId, realEstateEnquiries.createdAt),
      month(newsletterSignUps, newsletterSignUps.workspaceId, newsletterSignUps.confirmedAt, isNotNull(newsletterSignUps.confirmedAt)),
      month(directoryOwnerMessages, directoryOwnerMessages.workspaceId, directoryOwnerMessages.createdAt),
    ])
  return {
    siteName: site?.name ?? "",
    needs: { listings, events, jobs, posts, realEstate, people, cityTracker, newsletters },
    numbers: { views, members, signUps, codes, applications, enquiries, subscribers, messages },
  }
}

/** How many rows are from the last 30 days, and how many from the 30 before. */
async function monthOf(table: PgTable, where: SQL | undefined, when: PgColumn, at: Date, database: CustomShellDb): Promise<MonthCount> {
  const from = new Date(at.getTime() - 30 * DAY_MS)
  const [row] = await database
    .select({
      now: sql<number>`(count(*) filter (where ${gt(when, from)}))::int`,
      before: sql<number>`(count(*) filter (where ${lte(when, from)}))::int`,
    })
    .from(table)
    .where(and(where, gt(when, new Date(at.getTime() - 60 * DAY_MS)), lte(when, at)))
  return { now: row?.now ?? 0, before: row?.before ?? 0 }
}

/** Every page opened by somebody who is not an admin. The daily counts are whole days, so today is one of the 30. */
async function viewsOf(siteId: string, at: Date, database: CustomShellDb): Promise<MonthCount> {
  const facts = customShellTrafficDailyFacts
  const first = trafficDay(new Date(at.getTime() - 29 * DAY_MS))
  const [row] = await database
    .select({
      now: sql<number>`coalesce(sum(${facts.views}) filter (where ${facts.day} >= ${first}), 0)::int`,
      before: sql<number>`coalesce(sum(${facts.views}) filter (where ${facts.day} < ${first}), 0)::int`,
    })
    .from(facts)
    .where(and(eq(facts.workspaceId, siteId), eq(facts.dimension, "path"), gte(facts.day, trafficDay(new Date(at.getTime() - 59 * DAY_MS)))))
  return { now: row?.now ?? 0, before: row?.before ?? 0 }
}
