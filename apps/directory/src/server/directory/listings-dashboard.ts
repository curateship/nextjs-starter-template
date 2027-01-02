import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm"

import type { ListingStatus } from "@/lib/directory/listing-status"
import type { ListingsSection } from "@/lib/directory/listings-dashboard-search"
import { readDraftStage } from "@/lib/posts/post-stages"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { readDashboardPage } from "@/server/directory/dashboard-pages"
import { duplicatePairCount, duplicatesOfListing } from "@/server/directory/duplicates"
import { listingNeeds } from "@/server/directory/listing-requests"
import { listingStatusCounts } from "@/server/directory/listings"
import { featuredAdminOverview, runningFeaturedSpot } from "@/server/directory/featured"
import { isOnOutreach, outreachHistory, outreachListings } from "@/server/directory/outreach"
import { weekOfViews } from "@/server/directory/page-views"
import { mostSavedListings } from "@/server/directory/saves"
import { LISTING_PATH_PREFIX } from "@/server/directory/views"
import {
  categories,
  directoryAwards,
  directoryClaimOutreach,
  directoryClaims,
  directoryCustomSections,
  directoryFeaturedEntitlements,
  directoryListingReports,
  directoryListingTypes,
  directoryOwnerEditRequests,
  directorySaveCollections,
  directorySaveItems,
  directorySubmissions,
} from "@/server/directory/schema"
import { siteEvents } from "@/server/events/schema"
import { directoryOwnerQuestions } from "@/server/my-dashboard/schema"
import { sitePosts } from "@/server/posts/schema"
import { promotionRequests, sitePromotions } from "@/server/promotions/schema"

/**
 * The Listings dashboard's own records (Tyler, 18 Nov 2026: "Cosolidate
 * listings into one 3 panel dashboard"): the site's left page, its
 * Dashboards block's rows and Overview's layout, every row's count, what
 * needs an admin, and Overview's figures. One page per site, as the shell's
 * Automations page is, since every admin of a site looks after the same
 * listings. Every read and write is the site's own.
 */

/**
 * Each row's pill: everything in it, or for a queue, what is waiting. The
 * listings by status are the Published, Draft and Closed tabs' counts while a
 * queue tab shows in the Listings header.
 */
export type ListingsSectionCounts = Record<Exclude<ListingsSection, "overview">, number> & {
  listingStatuses: Record<ListingStatus, number>
}

async function countOf(query: PromiseLike<{ total: number }[]>) {
  const [row] = await query
  return row?.total ?? 0
}

const total = sql<number>`count(*)::int`

export async function listingsSectionCounts(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<ListingsSectionCounts> {
  const [
    listingStatuses,
    categoryCount,
    types,
    fields,
    promotions,
    votes,
    submissions,
    claims,
    changes,
    dealRequests,
    reports,
    questions,
    duplicates,
    placements,
    saved,
    outreach,
  ] = await Promise.all([
    listingStatusCounts(workspaceId, {}, database),
    countOf(database.select({ total }).from(categories).where(eq(categories.workspaceId, workspaceId))),
    countOf(database.select({ total }).from(directoryListingTypes).where(eq(directoryListingTypes.workspaceId, workspaceId))),
    countOf(
      database
        .select({ total })
        .from(directoryCustomSections)
        // The event sections have a row of their own on the Events dashboard.
        .where(and(eq(directoryCustomSections.workspaceId, workspaceId), eq(directoryCustomSections.kind, "listing")))
    ),
    countOf(database.select({ total }).from(sitePromotions).where(eq(sitePromotions.workspaceId, workspaceId))),
    countOf(database.select({ total }).from(directoryAwards).where(eq(directoryAwards.workspaceId, workspaceId))),
    countOf(
      database
        .select({ total })
        .from(directorySubmissions)
        .where(and(eq(directorySubmissions.workspaceId, workspaceId), eq(directorySubmissions.status, "pending_review")))
    ),
    countOf(
      database
        .select({ total })
        .from(directoryClaims)
        .where(and(eq(directoryClaims.workspaceId, workspaceId), eq(directoryClaims.status, "pending_review")))
    ),
    countOf(
      database
        .select({ total })
        .from(directoryOwnerEditRequests)
        .where(and(eq(directoryOwnerEditRequests.workspaceId, workspaceId), eq(directoryOwnerEditRequests.status, "pending")))
    ),
    countOf(
      database
        .select({ total })
        .from(promotionRequests)
        .where(and(eq(promotionRequests.workspaceId, workspaceId), eq(promotionRequests.status, "pending")))
    ),
    countOf(
      database
        .select({ total })
        .from(directoryListingReports)
        .where(and(eq(directoryListingReports.workspaceId, workspaceId), eq(directoryListingReports.status, "open")))
    ),
    countOf(
      database
        .select({ total })
        .from(directoryOwnerQuestions)
        .where(and(eq(directoryOwnerQuestions.workspaceId, workspaceId), isNull(directoryOwnerQuestions.answeredAt)))
    ),
    duplicatePairCount(workspaceId, database),
    countOf(
      database
        .select({ total })
        .from(directoryFeaturedEntitlements)
        .where(
          and(
            eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
            ne(directoryFeaturedEntitlements.status, "revoked"),
            sql`${directoryFeaturedEntitlements.endsAt} > now()`
          )
        )
    ),
    countOf(
      database.select({ total }).from(directorySaveCollections).where(eq(directorySaveCollections.workspaceId, workspaceId))
    ),
    outreachListings(workspaceId, { limit: 1 }, database).then((page) => page.total),
  ])
  return {
    listings: listingStatuses.published + listingStatuses.draft + listingStatuses.closed,
    listingStatuses,
    categories: categoryCount,
    types,
    fields,
    promotions,
    votes,
    submissions,
    claims,
    changes,
    dealRequests,
    reports,
    questions,
    duplicates,
    needs: submissions + claims + changes + dealRequests + reports + questions,
    placements,
    saved,
    outreach,
  }
}

/** The page, its rows and the counts, from one visit, as the dashboard opens. */
export async function getListingsPage(workspaceId: string, database: CustomShellDb = db) {
  const [kept, counts] = await Promise.all([readDashboardPage("listings", workspaceId, database), listingsSectionCounts(workspaceId, database)])
  return { ...kept, counts }
}

/** What Overview's widgets draw. */
export async function listingsOverview(workspaceId: string, database: CustomShellDb = db, at: Date = now()) {
  const [needs, week, featured, saved, sends] = await Promise.all([
    // The Needs you tab's own list, oldest first, so the two numbers can't disagree.
    listingNeeds(workspaceId, { limit: 1 }, database),
    weekOfViews(LISTING_PATH_PREFIX, workspaceId, [], database, at),
    featuredAdminOverview(workspaceId, { limit: 1 }, database),
    mostSavedListings(workspaceId, database),
    outreachHistory(workspaceId, { limit: 50 }, database),
  ])
  return {
    waiting: needs.total,
    oldestWaiting: needs.needs[0]?.waitingSince ?? null,
    ...week,
    revenue: featured.revenue,
    running: featured.activeCount,
    plansOffered: featured.plans.filter((plan) => plan.active).length,
    plans: featured.plans.length,
    mostSaved: saved.slice(0, 50).map((row) => ({ id: row.id, title: row.title, saves: Number(row.saves) })),
    sends: sends.history.map((row) => ({
      id: row.id,
      kind: row.kind,
      listingId: row.listingId,
      title: row.listingTitle,
      email: row.email,
      status: row.status,
      at: row.createdAt,
    })),
  }
}

export type ListingsOverview = Awaited<ReturnType<typeof listingsOverview>>

/**
 * What the listing's record on the right shows beside its own fields
 * (Tyler's polish picks, 18 Nov 2026): who looks after it or has asked to,
 * its open reports and how many saved it ("The listing's right panel shows
 * its owner claim, open reports and save count"); its views ("The listing's
 * right panel gets a card with its views"); and where else it appears ("The
 * listing's right panel names its guides, upcoming events and live deals").
 * Guides became posts on 29 Dec 2026, so it names the posts with its card in.
 * Since 21 Dec 2026 also whether its owner can be invited from Outreach, its
 * running featured spot, and the listings that look like the same place.
 * Each one opens its own record.
 */
export async function listingRecordFacts(workspaceId: string, listingId: string, database: CustomShellDb = db) {
  const [claims, reports, [saveRow], posts, events, deals, canInvite, featured, looksLike] = await Promise.all([
    database
      .select({
        id: directoryClaims.id,
        status: directoryClaims.status,
        name: directoryClaims.claimantName,
        at: directoryClaims.createdAt,
      })
      .from(directoryClaims)
      .where(
        and(
          eq(directoryClaims.workspaceId, workspaceId),
          eq(directoryClaims.listingId, listingId),
          sql`${directoryClaims.status} in ('approved', 'pending_review')`
        )
      )
      .orderBy(sql`case ${directoryClaims.status} when 'approved' then 0 else 1 end`, asc(directoryClaims.createdAt))
      .limit(5),
    database
      .select({ id: directoryListingReports.id, reason: directoryListingReports.reason, at: directoryListingReports.createdAt })
      .from(directoryListingReports)
      .where(
        and(
          eq(directoryListingReports.workspaceId, workspaceId),
          eq(directoryListingReports.listingId, listingId),
          eq(directoryListingReports.status, "open")
        )
      )
      .orderBy(asc(directoryListingReports.createdAt))
      .limit(20),
    database
      .select({ total, people: sql<number>`count(distinct ${directorySaveItems.userId})::int` })
      .from(directorySaveItems)
      .where(and(eq(directorySaveItems.workspaceId, workspaceId), eq(directorySaveItems.listingId, listingId))),
    database
      .select({ id: sitePosts.id, title: sitePosts.title, status: sitePosts.status, stage: sitePosts.stage })
      .from(sitePosts)
      .where(and(eq(sitePosts.workspaceId, workspaceId), sql`${sitePosts.listingIds} @> ${JSON.stringify([listingId])}::jsonb`))
      .orderBy(asc(sitePosts.title))
      .limit(20),
    database
      .select({ id: siteEvents.id, title: siteEvents.title, startDate: siteEvents.startDate })
      .from(siteEvents)
      .where(
        and(
          eq(siteEvents.workspaceId, workspaceId),
          eq(siteEvents.listingId, listingId),
          eq(siteEvents.status, "published"),
          sql`coalesce(${siteEvents.endDate}, ${siteEvents.startDate}) >= current_date`
        )
      )
      .orderBy(asc(siteEvents.startDate))
      .limit(10),
    database
      .select({ id: sitePromotions.id, title: sitePromotions.title, endDate: sitePromotions.endDate })
      .from(sitePromotions)
      .where(
        and(
          eq(sitePromotions.workspaceId, workspaceId),
          eq(sitePromotions.listingId, listingId),
          eq(sitePromotions.status, "published"),
          sql`${sitePromotions.startDate} <= current_date`,
          sql`(${sitePromotions.endDate} is null or ${sitePromotions.endDate} >= current_date)`
        )
      )
      .orderBy(asc(sitePromotions.title))
      .limit(10),
    isOnOutreach(workspaceId, listingId, database),
    runningFeaturedSpot(workspaceId, listingId, database),
    duplicatesOfListing(workspaceId, listingId, database),
  ])
  const owner = claims.find((claim) => claim.status === "approved") ?? null
  return {
    owner: owner ? { id: owner.id, name: owner.name } : null,
    waitingClaims: claims.filter((claim) => claim.status === "pending_review").map((claim) => ({ id: claim.id, name: claim.name, at: claim.at })),
    reports: reports.map((report) => ({ id: report.id, reason: report.reason, at: report.at })),
    saves: saveRow?.total ?? 0,
    savedBy: saveRow?.people ?? 0,
    posts: posts.map(({ status, stage, ...post }) => ({
      ...post,
      /** Which tab of the Posts dashboard it is in. Published is the one with none in the address. */
      tab: status === "published" ? undefined : readDraftStage(stage),
    })),
    events,
    deals,
    /** On the Outreach row: published, unclaimed and with an email. */
    canInvite,
    featured,
    looksLike,
  }
}

export type ListingRecordFacts = Awaited<ReturnType<typeof listingRecordFacts>>

/** Every invitation written about one listing, of either kind, newest first, for its Outreach record. */
export async function listingSends(workspaceId: string, listingId: string, database: CustomShellDb = db) {
  return database
    .select({
      id: directoryClaimOutreach.id,
      kind: directoryClaimOutreach.kind,
      email: directoryClaimOutreach.toEmail,
      status: directoryClaimOutreach.status,
      error: directoryClaimOutreach.error,
      at: directoryClaimOutreach.createdAt,
    })
    .from(directoryClaimOutreach)
    .where(and(eq(directoryClaimOutreach.workspaceId, workspaceId), eq(directoryClaimOutreach.listingId, listingId)))
    .orderBy(desc(directoryClaimOutreach.createdAt), asc(directoryClaimOutreach.id))
    .limit(50)
}
