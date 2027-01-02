import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"

import { cleanListingHours, type ListingHours } from "@/lib/directory/listing-details"
import { DEFAULT_SITE_TIME_ZONE, timeZoneLabel, wallClockAt } from "@/lib/events/event-time"
import { dealStage } from "@/lib/promotions/deal-times"
import type { RequestSort } from "@/lib/directory/request-sort"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { now, uuid } from "@/server/auth/security"
import {
  requireMembershipsToJoin,
  sellsMemberships,
} from "@/server/promotions/members"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { featuredDealIds, fitDealSpotsToDeal } from "@/server/directory/featured"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { requestOrder } from "@/server/directory/request-order"
import { directoryClaims, directoryListings } from "@/server/directory/schema"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { siteTimeZone } from "@/server/directory/settings"
import { isOwnedImageUrl } from "@/server/media/library"
import { ringBell } from "@/server/my-dashboard/notices"
import { listClaims, type DealClaim } from "@/server/promotions/claims"
import { dealCountsFor, shownCodeTaps } from "@/server/promotions/counts"
import {
  cleanDealContent,
  createPromotion,
  type DealContentInput,
} from "@/server/promotions/promotions"
import { promotionRequests, sitePromotions } from "@/server/promotions/schema"
import { customShellUsers } from "@/server/schema"

/**
 * Deals a listing's owner sends from the business dashboard for their own place, the
 * changes they send to them, and "End now".
 *
 * Every new deal and every change waits in `promotion_requests` for an admin,
 * which Tyler chose on 24 Sep 2026; "End now" is the one thing that does not.
 * The listing always comes from the owner's approved claim, looked up by the
 * claim **and** the account, so an id from somebody else's claim is simply not
 * found. A deal can be changed or ended only by the account that sent it, and
 * only while that account still looks after the listing. What still waits can
 * be withdrawn, and a deal that was not approved can be fixed and sent again,
 * the same as a job (polish/21, Part 3).
 */

/** How many deals and changes one owner may send in an hour. */
export const OWNER_DEALS_PER_HOUR = 20

const NOT_YOURS = "That deal is not one of yours."
const DEALT_WITH = "Somebody has already dealt with this one."

export type OwnerSendOutcome =
  | {
      outcome: "sent"
      workspaceId: string
      listingTitle: string
      title: string
    }
  | { outcome: "refused"; problem: string }

/** The owner's approved claim on one listing, with the listing and the site. */
async function ownerClaim(
  userId: string,
  claim: { claimId: string } | { listingId: string },
  database: CustomShellDb
) {
  const [row] = await database
    .select({
      workspaceId: directoryClaims.workspaceId,
      listingId: directoryListings.id,
      listingTitle: directoryListings.title,
      hours: directoryListings.hours,
    })
    .from(directoryClaims)
    .innerJoin(
      directoryListings,
      and(
        eq(directoryListings.id, directoryClaims.listingId),
        eq(directoryListings.workspaceId, directoryClaims.workspaceId)
      )
    )
    .where(
      and(
        "claimId" in claim
          ? eq(directoryClaims.id, claim.claimId)
          : eq(directoryClaims.listingId, claim.listingId),
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved")
      )
    )
    .limit(1)
  return row ?? null
}

/** One of this owner's own live deals, while they still look after its listing. */
async function ownersDeal(
  userId: string,
  promotionId: string,
  database: CustomShellDb
) {
  const [deal] = await database
    .select()
    .from(sitePromotions)
    .where(
      and(
        eq(sitePromotions.id, promotionId),
        eq(sitePromotions.ownerUserId, userId)
      )
    )
    .limit(1)
  if (!deal) return null
  const claim = await ownerClaim(userId, { listingId: deal.listingId }, database)
  return claim && claim.workspaceId === deal.workspaceId ? { deal, claim } : null
}

/** One deal this owner sent, as the row that asked for it, while they still look after its listing. */
async function ownersRequest(userId: string, requestId: string, database: CustomShellDb) {
  const [request] = await database
    .select()
    .from(promotionRequests)
    .where(
      and(
        eq(promotionRequests.id, requestId),
        eq(promotionRequests.ownerUserId, userId),
        eq(promotionRequests.kind, "new")
      )
    )
    .limit(1)
  if (!request) return null
  const claim = await ownerClaim(userId, { listingId: request.listingId }, database)
  return claim && claim.workspaceId === request.workspaceId ? { request, claim } : null
}

/** The refusals every owner send shares: the switch, the words, the photo, the limit. */
async function checkOwnerSend(
  userId: string,
  workspaceId: string,
  input: DealContentInput,
  /** The live deal's cover and tick on a change; "" and false on a new one. */
  keep: { cover: string; membersOnly: boolean },
  database: CustomShellDb,
  at: Date
): Promise<
  | { ok: true; content: ReturnType<typeof cleanDealContent> }
  | { ok: false; problem: string }
> {
  if ((await readPageVisibility(workspaceId, "/deals", database)) === "off") {
    return {
      ok: false,
      problem:
        "This site has its Deals page switched off, so there is nowhere for the deal to appear.",
    }
  }
  let content: ReturnType<typeof cleanDealContent>
  try {
    content = cleanDealContent(input)
  } catch (error) {
    return { ok: false, problem: (error as Error).message }
  }
  // The tick is hidden while the site sells no paid plan (Tyler, 14 Dec 2026:
  // "Hide the tick"), so one sent anyway is refused rather than kept: nobody
  // could unlock the code.
  try {
    await requireMembershipsToJoin(
      content.membersOnly,
      keep.membersOnly,
      database
    )
  } catch (error) {
    return { ok: false, problem: (error as Error).message }
  }
  const today = wallClockAt(await siteTimeZone(workspaceId, database), at).slice(
    0,
    10
  )
  if (content.endDate && content.endDate < today) {
    return {
      ok: false,
      problem: "That end day has been. Pick today or a later day.",
    }
  }
  // An unchanged cover on a change may be the admin's own upload.
  if (
    content.coverImage &&
    content.coverImage !== keep.cover &&
    !(await isOwnedImageUrl(userId, content.coverImage, database))
  ) {
    return {
      ok: false,
      problem: "That photo is not one of your uploads. Pick it again.",
    }
  }
  try {
    await enforceRateLimit(
      `promotion-owner-request:${userId}`,
      { maxAttempts: OWNER_DEALS_PER_HOUR, windowSeconds: 60 * 60 },
      database
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      return {
        ok: false,
        problem: `You have sent ${OWNER_DEALS_PER_HOUR} deals and changes in the last hour. Please send the rest in an hour.`,
      }
    }
    throw error
  }
  return { ok: true, content }
}

/** An owner's new deal, into the admin's queue. */
export async function sendOwnerDeal(
  userId: string,
  claimId: string,
  input: DealContentInput,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<OwnerSendOutcome> {
  const claim = await ownerClaim(userId, { claimId }, database)
  if (!claim) {
    return { outcome: "refused", problem: "You do not look after that listing." }
  }
  // "Run again" copies an old deal, whose photo may be the admin's own upload.
  const [copied] = input.coverImage
    ? await database
        .select({ cover: sitePromotions.coverImage })
        .from(sitePromotions)
        .where(
          and(
            eq(sitePromotions.ownerUserId, userId),
            eq(sitePromotions.listingId, claim.listingId),
            eq(sitePromotions.coverImage, input.coverImage)
          )
        )
        .limit(1)
    : []
  const checked = await checkOwnerSend(
    userId,
    claim.workspaceId,
    input,
    { cover: copied?.cover ?? "", membersOnly: false },
    database,
    at
  )
  if (!checked.ok) return { outcome: "refused", problem: checked.problem }

  const saved = now()
  await database.insert(promotionRequests).values({
    id: uuid(),
    workspaceId: claim.workspaceId,
    listingId: claim.listingId,
    ownerUserId: userId,
    kind: "new",
    ...checked.content,
    createdAt: saved,
    updatedAt: saved,
  })
  return {
    outcome: "sent",
    workspaceId: claim.workspaceId,
    listingTitle: claim.listingTitle,
    title: checked.content.title,
  }
}

/**
 * New wording for one of the owner's live deals, into the admin's queue. The
 * live deal stays exactly as it is until an admin approves the change, and
 * only one change per deal waits at a time.
 */
export async function sendOwnerDealChange(
  userId: string,
  promotionId: string,
  input: DealContentInput,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<OwnerSendOutcome> {
  const found = await ownersDeal(userId, promotionId, database)
  if (!found) {
    return { outcome: "refused", problem: NOT_YOURS }
  }
  const { deal, claim } = found
  const clock = wallClockAt(await siteTimeZone(deal.workspaceId, database), at)
  if (dealStage({ ...deal, times: cleanListingHours(deal.times) }, clock) === "ended") {
    return {
      outcome: "refused",
      problem: "That deal has ended, so there is nothing to change.",
    }
  }
  const [waiting] = await database
    .select({ id: promotionRequests.id })
    .from(promotionRequests)
    .where(
      and(
        eq(promotionRequests.promotionId, deal.id),
        eq(promotionRequests.kind, "change"),
        eq(promotionRequests.status, "pending")
      )
    )
    .limit(1)
  if (waiting) {
    return {
      outcome: "refused",
      problem:
        "Your last change to this deal is still waiting for the admin. You can send another once it has been read.",
    }
  }
  const checked = await checkOwnerSend(
    userId,
    deal.workspaceId,
    input,
    { cover: deal.coverImage, membersOnly: deal.membersOnly },
    database,
    at
  )
  if (!checked.ok) return { outcome: "refused", problem: checked.problem }

  const saved = now()
  await database.insert(promotionRequests).values({
    id: uuid(),
    workspaceId: deal.workspaceId,
    listingId: deal.listingId,
    ownerUserId: userId,
    kind: "change",
    promotionId: deal.id,
    ...checked.content,
    createdAt: saved,
    updatedAt: saved,
  })
  return {
    outcome: "sent",
    workspaceId: deal.workspaceId,
    listingTitle: claim.listingTitle,
    title: checked.content.title,
  }
}

/**
 * "Fix": a deal that was not approved, sent again with new wording. The same
 * request goes back in the queue with the old note cleared, so the admin and
 * the owner each see one deal and not two. It counts as sent now, because the
 * queue reads newest first.
 */
export async function sendOwnerDealAgain(
  userId: string,
  requestId: string,
  input: DealContentInput,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<OwnerSendOutcome> {
  const found = await ownersRequest(userId, requestId, database)
  if (!found) return { outcome: "refused", problem: NOT_YOURS }
  const { request, claim } = found
  if (request.status !== "rejected") return { outcome: "refused", problem: DEALT_WITH }
  const checked = await checkOwnerSend(
    userId,
    claim.workspaceId,
    input,
    { cover: "", membersOnly: false },
    database,
    at
  )
  if (!checked.ok) return { outcome: "refused", problem: checked.problem }

  const sent = now()
  const [row] = await database
    .update(promotionRequests)
    .set({
      ...checked.content,
      status: "pending",
      reviewNote: "",
      reviewedAt: null,
      reviewedByUserId: null,
      createdAt: sent,
      updatedAt: sent,
    })
    // Still not approved in the same write, so two sends at once put it back once.
    .where(and(eq(promotionRequests.id, request.id), eq(promotionRequests.status, "rejected")))
    .returning({ id: promotionRequests.id })
  return row
    ? {
        outcome: "sent",
        workspaceId: claim.workspaceId,
        listingTitle: claim.listingTitle,
        title: checked.content.title,
      }
    : { outcome: "refused", problem: DEALT_WITH }
}

/**
 * "Withdraw" and "Withdraw change": the owner takes back what still waits for
 * the admin. A new deal that waits is deleted. A change that waits beside a
 * live deal is deleted, and the deal stays as it was. Anything the admin has
 * already answered is not touched, so an approval and a withdraw at the same
 * moment never both happen.
 */
export async function withdrawOwnerDeal(
  userId: string,
  requestId: string,
  database: CustomShellDb = db
): Promise<{ withdrawn: true } | { withdrawn: false; problem: string }> {
  const found = await ownersRequest(userId, requestId, database)
  if (!found) return { withdrawn: false, problem: NOT_YOURS }
  const { request } = found
  const waiting = and(eq(promotionRequests.status, "pending"), eq(promotionRequests.ownerUserId, userId))
  const deleted = await database
    .delete(promotionRequests)
    .where(
      request.promotionId
        ? and(eq(promotionRequests.promotionId, request.promotionId), eq(promotionRequests.kind, "change"), waiting)
        : and(eq(promotionRequests.id, request.id), waiting)
    )
    .returning({ id: promotionRequests.id })
  return deleted.length ? { withdrawn: true } : { withdrawn: false, problem: DEALT_WITH }
}

/**
 * "End now": the owner's deal is over from this moment, on every public page
 * at once, and a paid featured spot on it ends with it, with no refund. A
 * change still waiting has nothing left to change, so it is closed with a
 * note saying why. Ending twice is the same as ending once.
 */
export async function endOwnerDeal(
  userId: string,
  promotionId: string,
  database: CustomShellDb = db
): Promise<{ ended: true } | { ended: false; problem: string }> {
  const found = await ownersDeal(userId, promotionId, database)
  if (!found) return { ended: false, problem: NOT_YOURS }
  const at = now()
  await database.transaction(async (tx) => {
    await tx
      .update(sitePromotions)
      // The first press is the moment it ended; pressing again changes nothing.
      .set({
        endedAt: sql`coalesce(${sitePromotions.endedAt}, ${at.toISOString()}::timestamptz)`,
        updatedAt: at,
      })
      .where(eq(sitePromotions.id, promotionId))
    await tx
      .update(promotionRequests)
      .set({
        status: "rejected",
        reviewNote: "The deal was ended before this change was read.",
        reviewedAt: at,
        updatedAt: at,
      })
      .where(
        and(
          eq(promotionRequests.promotionId, promotionId),
          eq(promotionRequests.status, "pending")
        )
      )
    await fitDealSpotsToDeal(found.deal.workspaceId, promotionId, tx)
  })
  clearPublicDirectoryCache(found.deal.workspaceId)
  return { ended: true }
}

/** The owner's listing's opening hours, for "Same as the listing's hours". */
export async function ownerListingHours(
  userId: string,
  claimId: string,
  database: CustomShellDb = db
): Promise<ListingHours | null> {
  const claim = await ownerClaim(userId, { claimId }, database)
  return claim ? cleanListingHours(claim.hours) : null
}

/** A deal's content as the owner's Change window opens with it. */
export type OwnerDealContent = {
  title: string
  description: string
  coverImage: string
  startDate: string
  endDate: string | null
  code: string
  smallPrint: string
  dealType: string
  amount: number | null
  headline: string
  times: ListingHours
  takesClaims: boolean
  claimLimit: number | null
  membersOnly: boolean
}

/** One thing an owner sent, as the business dashboard shows it. */
export type OwnerDeal = {
  requestId: string
  status: "pending" | "approved" | "rejected"
  title: string
  headline: string
  startDate: string
  endDate: string | null
  /** The admin's note on a deal that was not approved. */
  reviewNote: string
  /** When the admin turned down the deal, or its newest change. */
  refusedAt: Date | null
  /** A deal that was not approved, as it was sent, so Fix opens filled in. Null on any other. */
  sent: OwnerDealContent | null
  /** The deal approving it made, while it exists. */
  live: {
    id: string
    slug: string
    /** Where it stands now, by the site's clock. */
    stage: "on" | "soon" | "ended"
    /** Ended with "End now", rather than by its days. */
    endedEarly: boolean
    /**
     * At the top of the Deals page now: an admin switched it on, or the owner
     * paid. The Feature button says "Featured now" before it has asked.
     */
    featured: boolean
    /** A change is waiting for the admin. */
    changeWaiting: boolean
    /** The admin's note on the latest change, when it was not approved. */
    changeRefused: string | null
    /** People who opened its page, one a day each, over all time. */
    views: number
    /**
     * People who tapped Show code, one a day each. Null for a deal with no
     * Show code button and no taps from before.
     */
    codeTaps: number | null
    content: OwnerDealContent
  } | null
}

export type OwnerDeals = {
  /** By listing id, newest first. */
  deals: Record<string, OwnerDeal[]>
  /**
   * By site id: whether the Deals page is on, so there is an Add deal button,
   * and the site's time zone in words, "Eastern Time".
   */
  sites: Record<string, { dealsOn: boolean; zone: string }>
  /** The site sells a paid plan, so the window shows the "Members only" tick. */
  sellsMemberships: boolean
}

/** How many deals the business dashboard shows for one listing. */
const OWNER_DEALS_SHOWN = 20

/**
 * The deals this account sent, newest first, by listing. **Only this
 * account's**: a listing that changes hands shows its new owner none of the
 * old owner's deals.
 */
export async function ownerDealsFor(
  userId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<OwnerDeals> {
  const claims = await database
    .selectDistinct({ workspaceId: directoryClaims.workspaceId })
    .from(directoryClaims)
    .where(
      and(
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved")
      )
    )
  const sites: OwnerDeals["sites"] = {}
  const clocks = new Map<string, string>()
  const sells = sellsMemberships(database)
  await Promise.all(
    claims.map(async ({ workspaceId }) => {
      const [visibility, timeZone] = await Promise.all([
        readPageVisibility(workspaceId, "/deals", database),
        siteTimeZone(workspaceId, database),
      ])
      sites[workspaceId] = { dealsOn: visibility !== "off", zone: timeZoneLabel(timeZone) }
      clocks.set(workspaceId, wallClockAt(timeZone, at))
    })
  )

  const sent = await database
    .select()
    .from(promotionRequests)
    .where(
      and(
        eq(promotionRequests.ownerUserId, userId),
        eq(promotionRequests.kind, "new")
      )
    )
    .orderBy(desc(promotionRequests.createdAt))
    .limit(500)

  const liveIds = sent
    .map((row) => row.promotionId)
    .filter((id): id is string => Boolean(id))
  const [deals, changes] = liveIds.length
    ? await Promise.all([
        database
          .select()
          .from(sitePromotions)
          .where(
            and(
              inArray(sitePromotions.id, liveIds),
              eq(sitePromotions.ownerUserId, userId)
            )
          ),
        database
          .select({
            promotionId: promotionRequests.promotionId,
            status: promotionRequests.status,
            reviewNote: promotionRequests.reviewNote,
            reviewedAt: promotionRequests.reviewedAt,
          })
          .from(promotionRequests)
          .where(
            and(
              inArray(promotionRequests.promotionId, liveIds),
              eq(promotionRequests.kind, "change"),
              eq(promotionRequests.ownerUserId, userId)
            )
          )
          .orderBy(desc(promotionRequests.createdAt)),
      ])
    : [[], []]
  const dealById = new Map(deals.map((deal) => [deal.id, deal]))
  // Only the deals this account owns, so the numbers are only ever theirs.
  const [counts, featured] = await Promise.all([
    dealCountsFor(
      deals.map((deal) => deal.id),
      database
    ),
    featuredDealIds(
      deals.map((deal) => deal.id),
      database
    ),
  ])
  // The newest change per deal decides what its row says.
  const latestChange = new Map<string, (typeof changes)[number]>()
  for (const change of changes) {
    if (change.promotionId && !latestChange.has(change.promotionId)) {
      latestChange.set(change.promotionId, change)
    }
  }

  const byListing: OwnerDeals["deals"] = {}
  for (const row of sent) {
    const list = (byListing[row.listingId] ??= [])
    if (list.length >= OWNER_DEALS_SHOWN) continue
    const deal = row.promotionId ? dealById.get(row.promotionId) : undefined
    const times = deal ? cleanListingHours(deal.times) : null
    const change = deal ? latestChange.get(deal.id) : undefined
    list.push({
      requestId: row.id,
      status: row.status as OwnerDeal["status"],
      title: deal?.title ?? row.title,
      headline: deal?.headline ?? row.headline,
      startDate: deal?.startDate ?? row.startDate,
      endDate: deal ? deal.endDate : row.endDate,
      reviewNote: row.status === "rejected" ? row.reviewNote : "",
      refusedAt: row.status === "rejected" ? row.reviewedAt : change?.status === "rejected" ? change.reviewedAt : null,
      sent: row.status === "rejected" ? contentOf(row) : null,
      live:
        deal && times
          ? {
              id: deal.id,
              slug: deal.slug,
              stage: dealStage(
                { ...deal, times },
                clocks.get(deal.workspaceId) ??
                  wallClockAt(DEFAULT_SITE_TIME_ZONE, at)
              ),
              endedEarly: Boolean(deal.endedAt),
              featured: featured.has(deal.id),
              changeWaiting: change?.status === "pending",
              changeRefused:
                change?.status === "rejected" ? change.reviewNote || "" : null,
              views: counts.get(deal.id)?.views ?? 0,
              codeTaps: shownCodeTaps(deal, counts.get(deal.id)?.codeTaps ?? 0),
              content: contentOf(deal),
            }
          : null,
    })
  }
  return { deals: byListing, sites, sellsMemberships: await sells }
}

/** A request as the admin's queue shows it. */
export type PromotionRequest = {
  id: string
  kind: "new" | "change"
  status: "pending" | "approved" | "rejected"
  /** The owner's listing, for the request's "Open the listing". */
  listingId: string
  listingTitle: string
  /** The listing's photo, for the row of a deal with none. */
  listingImage: string
  /** Empty once the owner's account is gone. */
  ownerName: string
  ownerEmail: string
  /** The deal as the owner wrote it. */
  content: OwnerDealContent
  /** On a change, the deal as it is live now, for the side-by-side view. */
  live: { title: string; content: OwnerDealContent } | null
  /** The deal it made or changed, for a link to it. */
  promotionId: string | null
  reviewNote: string
  reviewedAt: Date | null
  createdAt: Date
}

type RequestStatus = PromotionRequest["status"]

function contentOf(row: {
  title: string
  description: string
  coverImage: string
  startDate: string
  endDate: string | null
  code: string
  smallPrint: string
  dealType: string | null
  amount: number | null
  headline: string
  times: unknown
  takesClaims: boolean
  claimLimit: number | null
  membersOnly: boolean
}): OwnerDealContent {
  return {
    title: row.title,
    description: row.description,
    coverImage: row.coverImage,
    startDate: row.startDate,
    endDate: row.endDate,
    code: row.code,
    smallPrint: row.smallPrint,
    dealType: row.dealType ?? "",
    amount: row.amount,
    headline: row.headline,
    times: cleanListingHours(row.times),
    takesClaims: row.takesClaims,
    claimLimit: row.claimLimit,
    membersOnly: row.membersOnly,
  }
}

/** Stored content, as the save rules read a window's boxes. */
function asInput(
  content: OwnerDealContent
): DealContentInput & { endDate: string | null } {
  return {
    ...content,
    amount: content.amount === null ? "" : String(content.amount),
    claimLimit: content.claimLimit === null ? "" : String(content.claimLimit),
  }
}

/** One status of the queue, or every one, newest first, with the listing and the owner named. */
export async function listPromotionRequests(
  workspaceId: string,
  options: {
    /** None is every status: the dashboard row's All filter. */
    status?: RequestStatus
    search?: string
    /** One of them alone. */
    id?: string
    limit?: number
    offset?: number
  } & RequestSort,
  database: CustomShellDb = db
): Promise<{ requests: PromotionRequest[]; total: number }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const search = options.search?.trim()
  const pattern = search ? `%${search}%` : null
  const where = and(
    eq(promotionRequests.workspaceId, workspaceId),
    options.status ? eq(promotionRequests.status, options.status) : undefined,
    options.id ? eq(promotionRequests.id, options.id) : undefined,
    pattern
      ? or(
          ilike(promotionRequests.title, pattern),
          ilike(directoryListings.title, pattern),
          ilike(customShellUsers.email, pattern)
        )
      : undefined
  )
  const [rows, [countRow]] = await Promise.all([
    database
      .select({
        row: promotionRequests,
        listingTitle: directoryListings.title,
        listingImage: directoryListings.featuredImage,
        ownerName: customShellUsers.name,
        ownerEmail: customShellUsers.email,
      })
      .from(promotionRequests)
      .innerJoin(
        directoryListings,
        eq(directoryListings.id, promotionRequests.listingId)
      )
      .leftJoin(
        customShellUsers,
        eq(customShellUsers.id, promotionRequests.ownerUserId)
      )
      .where(where)
      .orderBy(...requestOrder(options, { name: promotionRequests.title, at: promotionRequests.createdAt, id: promotionRequests.id }))
      .limit(limit)
      .offset(offset),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(promotionRequests)
      .innerJoin(
        directoryListings,
        eq(directoryListings.id, promotionRequests.listingId)
      )
      .leftJoin(
        customShellUsers,
        eq(customShellUsers.id, promotionRequests.ownerUserId)
      )
      .where(where),
  ])

  const changed = rows
    .filter(({ row }) => row.kind === "change" && row.promotionId)
    .map(({ row }) => row.promotionId!)
  const liveRows = changed.length
    ? await database
        .select()
        .from(sitePromotions)
        .where(
          and(
            eq(sitePromotions.workspaceId, workspaceId),
            inArray(sitePromotions.id, changed)
          )
        )
    : []
  const liveById = new Map(liveRows.map((deal) => [deal.id, deal]))

  return {
    requests: rows.map(({ row, listingTitle, listingImage, ownerName, ownerEmail }) => {
      const live =
        row.kind === "change" && row.promotionId
          ? liveById.get(row.promotionId)
          : undefined
      return {
        id: row.id,
        kind: row.kind === "change" ? "change" : "new",
        status: row.status as RequestStatus,
        listingId: row.listingId,
        listingTitle,
        listingImage,
        ownerName: ownerName ?? "",
        ownerEmail: ownerEmail ?? "",
        content: contentOf(row),
        live: live ? { title: live.title, content: contentOf(live) } : null,
        promotionId: row.promotionId,
        reviewNote: row.reviewNote,
        reviewedAt: row.reviewedAt,
        createdAt: row.createdAt,
      }
    }),
    total: countRow?.total ?? 0,
  }
}

/**
 * An admin's answer. Approving a new deal publishes it at the owner's listing,
 * with the owner as the one who may change or end it, which Tyler chose on
 * 24 Sep 2026. Approving a change swaps the new wording into the live deal and
 * leaves its address, status and listing alone. Rejecting keeps the request as
 * a record. **Deciding twice does nothing twice**: the status is part of the
 * final match, and the second finds nothing to change.
 */
async function reviewPromotionRequest(
  workspaceId: string,
  id: string,
  input: { decision: "approve" | "reject"; note?: string; reviewerId: string },
  database: CustomShellDb = db
): Promise<{
  kind: "new" | "change"
  title: string
  ownerEmail: string
  ownerUserId: string | null
  listingId: string | null
  reviewNote: string
  promotionId: string | null
}> {
  const [found] = await database
    .select({ row: promotionRequests, ownerEmail: customShellUsers.email })
    .from(promotionRequests)
    .leftJoin(
      customShellUsers,
      eq(customShellUsers.id, promotionRequests.ownerUserId)
    )
    .where(
      and(
        eq(promotionRequests.id, id),
        eq(promotionRequests.workspaceId, workspaceId)
      )
    )
    .limit(1)
  if (!found) throw new Error("That request no longer exists.")
  const { row } = found
  if (row.status !== "pending") {
    throw new Error("Somebody has already dealt with this one.")
  }

  const at = now()
  const note = (input.note ?? "").trim().slice(0, 500)
  const decided = {
    reviewedAt: at,
    reviewedByUserId: input.reviewerId,
    reviewNote: note,
    updatedAt: at,
  }
  const stillPending = and(
    eq(promotionRequests.id, row.id),
    eq(promotionRequests.status, "pending")
  )
  const kind: "new" | "change" = row.kind === "change" ? "change" : "new"
  const answer = (promotionId: string | null) => ({
    kind,
    title: row.title,
    ownerEmail: found.ownerEmail ?? "",
    ownerUserId: row.ownerUserId,
    listingId: row.listingId,
    reviewNote: note,
    promotionId,
  })

  if (input.decision === "reject") {
    const [updated] = await database
      .update(promotionRequests)
      .set({ ...decided, status: "rejected" })
      .where(stillPending)
      .returning({ id: promotionRequests.id })
    if (!updated) throw new Error("Somebody has already dealt with this one.")
    return answer(row.promotionId)
  }

  if (kind === "new") {
    const promotionId = await database.transaction(async (tx) => {
      const made = await createPromotion(
        workspaceId,
        row.ownerUserId ?? input.reviewerId,
        {
          ...asInput(contentOf(row)),
          listingId: row.listingId,
          status: "published",
        },
        tx
      )
      await tx
        .update(sitePromotions)
        .set({ ownerUserId: row.ownerUserId })
        .where(eq(sitePromotions.id, made.id))
      const [updated] = await tx
        .update(promotionRequests)
        .set({ ...decided, status: "approved", promotionId: made.id })
        .where(stillPending)
        .returning({ id: promotionRequests.id })
      if (!updated) throw new Error("Somebody has already dealt with this one.")
      return made.id
    })
    // Again after the commit, so a visitor reading in between cannot put the
    // old list back for a minute.
    clearPublicDirectoryCache(workspaceId)
    return answer(promotionId)
  }

  const [deal] = row.promotionId
    ? await database
        .select({ id: sitePromotions.id, endedAt: sitePromotions.endedAt })
        .from(sitePromotions)
        .where(
          and(
            eq(sitePromotions.id, row.promotionId),
            eq(sitePromotions.workspaceId, workspaceId)
          )
        )
        .limit(1)
    : []
  if (!deal) throw new Error("That deal no longer exists, so there is nothing to change.")
  if (deal.endedAt) {
    throw new Error("That deal has ended, so there is nothing to change.")
  }
  const content = cleanDealContent(asInput(contentOf(row)))
  await database.transaction(async (tx) => {
    await tx
      .update(sitePromotions)
      .set({ ...content, updatedAt: at })
      .where(eq(sitePromotions.id, deal.id))
    // The owner's new days can move the deal's end, and a paid spot with it.
    await fitDealSpotsToDeal(workspaceId, deal.id, tx)
    const [updated] = await tx
      .update(promotionRequests)
      .set({ ...decided, status: "approved" })
      .where(stillPending)
      .returning({ id: promotionRequests.id })
    if (!updated) throw new Error("Somebody has already dealt with this one.")
  })
  clearPublicDirectoryCache(workspaceId)
  return answer(deal.id)
}

/**
 * The decision, then the email to the owner about it. The same rule as a
 * listing's and an event's: the decision is saved first, and a failed email is
 * caught rather than thrown, so it never undoes the decision. `emailed` is
 * whether the owner was actually told.
 */
export async function decidePromotionRequest(
  workspaceId: string,
  id: string,
  input: { decision: "approve" | "reject"; note?: string; reviewerId: string },
  database: CustomShellDb = db,
  send: typeof sendDirectoryEmail = sendDirectoryEmail
): Promise<{ promotionId: string | null; emailed: boolean }> {
  const decided = await reviewPromotionRequest(workspaceId, id, input, database)
  const { title, kind, reviewNote } = decided
  const yes = input.decision === "approve"
  await ringBell(
    {
      siteId: workspaceId,
      to: { userId: decided.ownerUserId },
      text:
        kind === "new"
          ? yes
            ? `${title} is on the Deals page`
            : `${title} was not approved`
          : yes
            ? `Your change to ${title} is live`
            : `Your change to ${title} was not made`,
      href: `/my/business/deals?listing=${decided.listingId}`,
    },
    database
  )
  let emailed = false
  if (decided.ownerEmail) {
    try {
      const approve = input.decision === "approve"
      const sent = await send(
        {
          workspaceId,
          to: decided.ownerEmail,
          subject: approve
            ? kind === "new"
              ? `${title} is on the Deals page`
              : `Your change to ${title} is live`
            : kind === "new"
              ? `About your deal, ${title}`
              : `About your change to ${title}`,
          lines: approve
            ? [
                kind === "new"
                  ? `${title} has been approved and is on the site's Deals page now.`
                  : `Your change to ${title} has been approved and is on the site now.`,
                reviewNote,
              ].filter(Boolean)
            : [
                kind === "new"
                  ? `We are not adding ${title} to the site at the moment.`
                  : `We are keeping ${title} as it was.`,
                reviewNote ||
                  "If you think this is a mistake, reply to this email.",
              ],
        },
        database
      )
      emailed = sent.delivered
    } catch {
      // The decision stands. `emailed` stays false, and the screen says so.
    }
  }
  return { promotionId: decided.promotionId, emailed }
}

/**
 * The site one of this owner's own live deals belongs to, or null when the
 * deal is not theirs. The counter's doors take the site from here rather than
 * from the browser, so an owner can only ever work on their own deal.
 */
export async function ownersDealSite(
  userId: string,
  promotionId: string,
  database: CustomShellDb = db
): Promise<string | null> {
  const found = await ownersDeal(userId, promotionId, database)
  return found?.deal.workspaceId ?? null
}

/**
 * Who claimed one of the owner's own deals, for the business dashboard. Only a deal this
 * account sent and whose listing it still looks after; anything else is null.
 */
export async function ownerDealClaims(
  userId: string,
  promotionId: string,
  database: CustomShellDb = db
): Promise<DealClaim[] | null> {
  const found = await ownersDeal(userId, promotionId, database)
  return found
    ? listClaims(found.deal.workspaceId, promotionId, database)
    : null
}
