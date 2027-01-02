import { and, count, countDistinct, desc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm"

import type { CustomSection } from "@/lib/directory/custom-fields"
import type { PageWords } from "@/lib/directory/page-words"
import { FEATURED_REMINDER_DAYS } from "@/lib/directory/featured"
import { OWNER_EDITABLE_FIELDS, type EditRequestStatus } from "@/lib/directory/review-status"
import { DEFAULT_SITE_TIME_ZONE } from "@/lib/events/event-time"
import {
  NO_NUMBERS,
  type EndingSpot,
  type InboxItem,
  type ListingNumbers,
  type OwnerQuestion,
  type OwnerReport,
  type PastChange,
} from "@/lib/my-dashboard/desk"
import { db, type CustomShellDb } from "@/server/db"
import { ownerCategoryChoices } from "@/server/directory/claims"
import { listCustomSections } from "@/server/directory/custom-sections"
import {
  directoryClaims,
  directoryFeaturedEntitlements,
  directoryListings,
  directoryOwnerEditRequests,
  directorySaveItems,
} from "@/server/directory/schema"
import { readTypedPageWords, siteTimeZone } from "@/server/directory/settings"
import { signUpsAtListings } from "@/server/events/sign-ups"
import { hasHelpPage } from "@/server/my-dashboard/help"
import { ownerInbox } from "@/server/my-dashboard/inbox"
import { questionsFrom } from "@/server/my-dashboard/owner-questions"
import { reportsForOwner, saidClosed } from "@/server/my-dashboard/owner-reports"
import { dashboardSiteId } from "@/server/my-dashboard/who"
import { codesClaimedAtListings } from "@/server/promotions/claims"
import { listingFollows } from "@/server/promotions/schema"
import type { CustomShellUser } from "@/server/schema"

/**
 * Everything the business dashboard shows beside the listings, deals, events,
 * jobs and properties it already read (task directory/52, Stage 4). One read
 * for every listing the account looks after, so the picker's All listings and
 * one listing are the same numbers.
 */
export type OwnerDesk = {
  inbox: InboxItem[]
  reports: OwnerReport[]
  /** The listings whose owner has told the admin they closed. */
  saidClosed: string[]
  changes: PastChange[]
  questions: OwnerQuestion[]
  endingSpots: EndingSpot[]
  /** By listing id. */
  numbers: Record<string, ListingNumbers>
  /** What the Listing page's boxes offer on this site. */
  form: { sections: CustomSection[]; categories: { id: string; name: string }[] }
  /** The site's own, which its days are counted in. */
  timeZone: string
  /** The site has a Help page for the left list. */
  help: boolean
  /** What the admin typed for the heading, empty where nothing was. */
  words: PageWords
}

const DAY_MS = 24 * 60 * 60 * 1000

export async function ownerDesk(user: Pick<CustomShellUser, "id" | "siteId">, database: CustomShellDb = db, at: Date = new Date()): Promise<OwnerDesk> {
  const nothing: OwnerDesk = {
    inbox: [],
    reports: [],
    saidClosed: [],
    changes: [],
    questions: [],
    endingSpots: [],
    numbers: {},
    form: { sections: [], categories: [] },
    timeZone: DEFAULT_SITE_TIME_ZONE,
    help: false,
    words: { title: "", intro: "" },
  }
  const siteId = await dashboardSiteId(user)
  if (!siteId) return nothing
  const [help, words, timeZone] = await Promise.all([
    hasHelpPage(siteId, database),
    readTypedPageWords(siteId, database),
    siteTimeZone(siteId, database),
  ])
  const frame = { help, timeZone, words: words["my-business"] }
  const claims = await database
    .select({ listingId: directoryClaims.listingId })
    .from(directoryClaims)
    .where(and(eq(directoryClaims.userId, user.id), eq(directoryClaims.workspaceId, siteId), eq(directoryClaims.status, "approved")))
  const listingIds = claims.map((claim) => claim.listingId)
  // Somebody with only a page about themselves has messages and nothing else here.
  if (!listingIds.length) return { ...nothing, ...frame, inbox: await ownerInbox(user.id, siteId, [], database) }

  const [inbox, reports, closed, changes, questions, endingSpots, numbers, sections, categories] = await Promise.all([
    ownerInbox(user.id, siteId, listingIds, database),
    reportsForOwner(listingIds, database),
    saidClosed(listingIds, database),
    pastChanges(user.id, listingIds, database),
    questionsFrom(user.id, listingIds, database),
    spotsEnding(user.id, listingIds, at, database),
    numbersOf(siteId, listingIds, at, database),
    listCustomSections(siteId, database),
    ownerCategoryChoices(siteId, database),
  ])
  return { ...frame, inbox, reports, saidClosed: closed, changes, questions, endingSpots, numbers, form: { sections, categories } }
}

/** Every change this account sent to these listings, newest first. Another owner's are not theirs to read. */
async function pastChanges(userId: string, listingIds: string[], database: CustomShellDb): Promise<PastChange[]> {
  const rows = await database
    .select({ request: directoryOwnerEditRequests })
    .from(directoryOwnerEditRequests)
    .innerJoin(directoryClaims, eq(directoryClaims.id, directoryOwnerEditRequests.claimId))
    .where(and(eq(directoryClaims.userId, userId), inArray(directoryOwnerEditRequests.listingId, listingIds)))
    .orderBy(desc(directoryOwnerEditRequests.createdAt))
    .limit(200)
  return rows.map(({ request }) => {
    const asked = (request.changes ?? {}) as Record<string, unknown>
    return {
      id: request.id,
      listingId: request.listingId,
      fields: OWNER_EDITABLE_FIELDS.map((field) => field.key).filter((key) => asked[key] !== undefined),
      status: request.status as EditRequestStatus,
      note: request.reviewNote,
      sentAt: request.createdAt,
      answeredAt: request.reviewedAt,
    }
  })
}

/** The listings' own spots that run out within the week the reminder email covers, and will not renew. */
async function spotsEnding(userId: string, listingIds: string[], at: Date, database: CustomShellDb): Promise<EndingSpot[]> {
  const spots = directoryFeaturedEntitlements
  const rows = await database
    .select({ id: spots.id, listingId: spots.listingId, title: directoryListings.title, endsAt: spots.endsAt })
    .from(spots)
    .innerJoin(directoryListings, eq(directoryListings.id, spots.listingId))
    .where(
      and(
        eq(spots.buyerUserId, userId),
        inArray(spots.listingId, listingIds),
        eq(spots.status, "active"),
        or(isNull(spots.renewal), eq(spots.renewal, "cancelled")),
        gt(spots.endsAt, at),
        lte(spots.endsAt, new Date(at.getTime() + FEATURED_REMINDER_DAYS[0] * DAY_MS))
      )
    )
  return rows.map((row) => ({ ...row, listingId: row.listingId ?? "" }))
}

async function numbersOf(siteId: string, listingIds: string[], at: Date, database: CustomShellDb): Promise<OwnerDesk["numbers"]> {
  const [saves, follows, codes, signUps] = await Promise.all([
    database
      .select({ listingId: directorySaveItems.listingId, people: countDistinct(directorySaveItems.userId) })
      .from(directorySaveItems)
      .where(and(eq(directorySaveItems.workspaceId, siteId), inArray(directorySaveItems.listingId, listingIds)))
      .groupBy(directorySaveItems.listingId),
    database
      .select({ listingId: listingFollows.listingId, people: count() })
      .from(listingFollows)
      .where(and(eq(listingFollows.workspaceId, siteId), inArray(listingFollows.listingId, listingIds)))
      .groupBy(listingFollows.listingId),
    codesClaimedAtListings(siteId, listingIds, at, database),
    signUpsAtListings(siteId, listingIds, at, database),
  ])
  return Object.fromEntries(
    listingIds.map((id) => [
      id,
      {
        saved: saves.find((row) => row.listingId === id)?.people ?? 0,
        followers: follows.find((row) => row.listingId === id)?.people ?? 0,
        codes: codes.get(id) ?? NO_NUMBERS.codes,
        signUps: signUps.get(id) ?? NO_NUMBERS.signUps,
      },
    ])
  )
}
