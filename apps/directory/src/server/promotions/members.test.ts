import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { blankListingHours } from "@/lib/directory/listing-details"
import { wallClockAt } from "@/lib/events/event-time"
import { now as clockNow, uuid } from "@/server/auth/security"
import { createListing, updateListing } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import type { VisitorSite } from "@/server/directory/public"
import { directoryClaims } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { claimDeal, MEMBERS_ONLY_CLAIM } from "@/server/promotions/claims"
import { shownCodeAt } from "@/server/promotions/deal-view"
import { followEmail } from "@/server/promotions/follow-mail"
import {
  buildMemberDealStopUrl,
  handleMemberDealStopLink,
  runMemberDealMailPass,
} from "@/server/promotions/member-deal-mail"
import {
  isSiteMember,
  NO_MEMBERSHIPS_TO_JOIN,
  sellsMemberships,
} from "@/server/promotions/members"
import {
  decidePromotionRequest,
  listPromotionRequests,
  sendOwnerDeal,
} from "@/server/promotions/owner-requests"
import {
  createPromotion,
  findPromotion,
  updatePromotion,
  type PromotionInput,
} from "@/server/promotions/promotions"
import {
  readDeals,
  readDealWhenCounts,
  readPublicDeal,
} from "@/server/promotions/public"
import { sitePromotions } from "@/server/promotions/schema"
import {
  customShellPlans,
  customShellSubscriptions,
  type CustomShellUser,
} from "@/server/schema"
import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/**
 * Members-only deals (directory task 50, Part 3): only the site's paying
 * members see the code or claim; the tick is offered only while the site
 * sells a paid plan; the Deals page's Members tab; and the members' email,
 * one a day at most.
 */

let client: PGlite
let database: TestDatabase
let site: VisitorSite
let otherSiteId: string
let listingId: string
let adminId: string
let planId: string
let today: string
let nowText: string
/** Paying members, one here and one on the other site. */
let memberHere: CustomShellUser
let memberElsewhere: CustomShellUser
let lapsed: CustomShellUser
let noPlan: CustomShellUser
let admin: CustomShellUser

const DAY_MS = 24 * 60 * 60 * 1000

async function payingUser(
  siteId: string,
  subscription: { status?: string; currentPeriodEnd?: Date } = {}
) {
  const user = await insertUser(database, { siteId })
  const at = clockNow()
  await database.insert(customShellSubscriptions).values({
    id: uuid(),
    userId: user.id,
    planId,
    status: subscription.status ?? "active",
    currentPeriodEnd:
      subscription.currentPeriodEnd ?? new Date(at.getTime() + 30 * DAY_MS),
    createdAt: at,
    updatedAt: at,
  })
  return user
}

function deal(overrides: Partial<PromotionInput> = {}): PromotionInput {
  return {
    title: "Half-price wine",
    listingId,
    description: "",
    coverImage: "",
    code: "SECRET",
    smallPrint: "",
    dealType: "other",
    amount: "",
    headline: "Half-price wine",
    status: "published",
    startDate: today,
    endDate: null,
    membersOnly: true,
    ...overrides,
  }
}

beforeEach(async () => {
  vi.stubEnv("CUSTOM_SHELL_BILLING_ENABLED", "true")
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-signing-key")
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db

  const alpha = await insertWorkspace(database, { name: "Alpha" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.com" }
  otherSiteId = (await insertWorkspace(database, { name: "Beta" })).id
  const timestamp = clockNow()
  const [plan] = await database
    .insert(customShellPlans)
    .values({
      id: uuid(),
      slug: "member-test",
      name: "Member",
      priceMonthlyCents: 500,
      active: true,
      isPublic: true,
      isDefault: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()
  planId = plan!.id

  memberHere = await payingUser(site.id)
  memberElsewhere = await payingUser(otherSiteId)
  lapsed = await payingUser(site.id, {
    currentPeriodEnd: new Date(timestamp.getTime() - DAY_MS),
  })
  noPlan = await insertUser(database, { siteId: site.id })
  admin = await insertUser(database, { role: "admin", siteId: null })
  adminId = admin.id

  const listing = await createListing(site.id, { title: "Bar Raval" }, database)
  await updateListing(site.id, listing.id, { status: "published" }, database)
  listingId = listing.id

  nowText = wallClockAt(await siteTimeZone(site.id, database), timestamp)
  today = nowText.slice(0, 10)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  resetPublicDirectoryCacheForTests()
  await client.close()
})

describe("who sees a members-only deal's code", () => {
  it("is a paying member of this site, or an admin", async () => {
    const at = clockNow()
    expect(await isSiteMember(site.id, memberHere, at, database)).toBe(true)
    expect(await isSiteMember(site.id, admin, at, database)).toBe(true)
    expect(await isSiteMember(site.id, null, at, database)).toBe(false)
    expect(await isSiteMember(site.id, noPlan, at, database)).toBe(false)
  })

  it("is never a member of another site", async () => {
    expect(
      await isSiteMember(site.id, memberElsewhere, clockNow(), database)
    ).toBe(false)
  })

  it("stops the moment a plan lapses", async () => {
    expect(await isSiteMember(site.id, lapsed, clockNow(), database)).toBe(false)
    // A cancelled plan is the same, even inside its paid month.
    await database
      .update(customShellSubscriptions)
      .set({ status: "canceled" })
      .where(eq(customShellSubscriptions.userId, memberHere.id))
    expect(await isSiteMember(site.id, memberHere, clockNow(), database)).toBe(
      false
    )
  })

  it("hands the code to a member and to nobody else", async () => {
    const made = await createPromotion(site.id, adminId, deal(), database)
    const page = await readPublicDeal(site, made.slug, database)
    expect(page).not.toBeNull()
    const at = clockNow()
    expect(shownCodeAt(page!, at)).toBe("")
    expect(shownCodeAt(page!, at, false)).toBe("")
    expect(shownCodeAt(page!, at, true)).toBe("SECRET")
  })

  it("leaves an ordinary deal's code for everyone", async () => {
    const made = await createPromotion(
      site.id,
      adminId,
      deal({ membersOnly: false }),
      database
    )
    const page = await readPublicDeal(site, made.slug, database)
    expect(shownCodeAt(page!, clockNow())).toBe("SECRET")
  })

  it("lets only a member claim one that takes claims", async () => {
    const made = await createPromotion(
      site.id,
      adminId,
      deal({ takesClaims: true, claimLimit: "" }),
      database
    )
    const visitor = { ip: "10.0.0.1", at: clockNow() }
    expect(
      await claimDeal(
        site.id,
        made.id,
        { name: "Ana", email: "ana@example.com" },
        { ...visitor, member: false },
        database
      )
    ).toEqual({ outcome: "refused", problem: MEMBERS_ONLY_CLAIM })
    expect(
      await claimDeal(
        site.id,
        made.id,
        { name: "Bo", email: "bo@example.com" },
        { ...visitor, ip: "10.0.0.2", member: true },
        database
      )
    ).toMatchObject({ outcome: "claimed" })
  })
})

describe("the Members only tick", () => {
  it("is offered only while the site sells a paid plan", async () => {
    expect(await sellsMemberships(database)).toBe(true)
    vi.stubEnv("CUSTOM_SHELL_BILLING_ENABLED", "false")
    expect(await sellsMemberships(database)).toBe(false)
  })

  it("cannot be switched on while nothing is sold, and never locks a deal already kept for members", async () => {
    const plain = await createPromotion(
      site.id,
      adminId,
      deal({ membersOnly: false }),
      database
    )
    const kept = await createPromotion(site.id, adminId, deal(), database)
    vi.stubEnv("CUSTOM_SHELL_BILLING_ENABLED", "false")
    await expect(
      updatePromotion(
        site.id,
        plain.id,
        { ...deal(), slug: plain.slug },
        database
      )
    ).rejects.toThrow(NO_MEMBERSHIPS_TO_JOIN)
    const saved = await updatePromotion(
      site.id,
      kept.id,
      { ...deal({ title: "Half-price wine, Mondays" }), slug: kept.slug },
      database
    )
    expect(saved.membersOnly).toBe(true)
    // A new one, an admin's or an owner's being approved, is refused too.
    await expect(
      createPromotion(site.id, adminId, deal({ title: "Late" }), database)
    ).rejects.toThrow(NO_MEMBERSHIPS_TO_JOIN)
  })

  it("on an owner's deal, takes effect only once the admin approves it", async () => {
    const ownerId = (await insertUser(database, { siteId: site.id })).id
    const claimId = uuid()
    await database.insert(directoryClaims).values({
      id: claimId,
      workspaceId: site.id,
      listingId,
      userId: ownerId,
      contactEmail: "owner@example.com",
      claimantName: "Owner",
      status: "approved",
      createdAt: clockNow(),
      updatedAt: clockNow(),
    })
    const sent = await sendOwnerDeal(
      ownerId,
      claimId,
      {
        ...deal(),
        times: blankListingHours(),
      },
      database
    )
    expect(sent.outcome).toBe("sent")
    // Nothing is on the site while it waits.
    const waiting = await readDeals(site, 1, nowText, database, {
      on: "members",
    })
    expect(waiting.deals).toEqual([])

    const [request] = (
      await listPromotionRequests(site.id, { status: "pending" }, database)
    ).requests
    expect(request!.content.membersOnly).toBe(true)
    const decided = await decidePromotionRequest(
      site.id,
      request!.id,
      { decision: "approve", reviewerId: adminId },
      database,
      async () => ({ delivered: true })
    )
    const live = await findPromotion(site.id, decided.promotionId!, database)
    expect(live?.promotion.membersOnly).toBe(true)
  })

  it("is refused on an owner's deal while nothing is sold", async () => {
    vi.stubEnv("CUSTOM_SHELL_BILLING_ENABLED", "false")
    const ownerId = (await insertUser(database, { siteId: site.id })).id
    const claimId = uuid()
    await database.insert(directoryClaims).values({
      id: claimId,
      workspaceId: site.id,
      listingId,
      userId: ownerId,
      contactEmail: "owner@example.com",
      claimantName: "Owner",
      status: "approved",
      createdAt: clockNow(),
      updatedAt: clockNow(),
    })
    expect(
      await sendOwnerDeal(
        ownerId,
        claimId,
        { ...deal(), times: blankListingHours() },
        database
      )
    ).toEqual({ outcome: "refused", problem: NO_MEMBERSHIPS_TO_JOIN })
  })
})

describe("the Deals page's Members tab", () => {
  it("shows only members-only deals, and counts them", async () => {
    await createPromotion(site.id, adminId, deal(), database)
    await createPromotion(
      site.id,
      adminId,
      deal({ title: "Free olives", headline: "Free olives", membersOnly: false }),
      database
    )
    const members = await readDeals(site, 1, nowText, database, {
      on: "members",
    })
    expect(members.deals.map((row) => row.title)).toEqual(["Half-price wine"])
    expect(members.deals[0]!.membersOnly).toBe(true)
    const counts = await readDealWhenCounts(site, nowText, database)
    expect(counts.anyTime).toBe(2)
    expect(counts.members).toBe(1)
  })
})

describe("the follower email", () => {
  it("says which deals are for members", () => {
    const email = followEmail({
      siteName: "Alpha",
      siteUrl: "https://alpha.example.com",
      listingTitle: "Bar Raval",
      listingUrl: null,
      deals: [
        {
          id: "d1",
          listingId: "l1",
          title: "Half-price wine",
          headline: "Half-price wine",
          slug: "half-price-wine",
          startDate: "2026-12-14",
          endDate: null,
          times: blankListingHours(),
          endedAt: null,
          publishedAt: new Date(),
          membersOnly: true,
        },
      ],
    })
    expect(email.lines[1]).toContain("Members only.")
  })
})

describe("the members' email", () => {
  /** Publishes a members-only deal and dates it, so the hour of quiet is exact. */
  async function published(title: string, publishedAt: Date) {
    const made = await createPromotion(
      site.id,
      adminId,
      deal({ title, headline: title }),
      database
    )
    await database
      .update(sitePromotions)
      .set({ publishedAt })
      .where(eq(sitePromotions.id, made.id))
    return made
  }

  function sender() {
    const sent: { to: string; subject: string }[] = []
    const send = async (email: { to: string; subject: string }) => {
      sent.push({ to: email.to, subject: email.subject })
      return { delivered: true }
    }
    return { sent, send }
  }

  it("goes to this site's paying members, and nobody else", async () => {
    const at = clockNow()
    await published("Half-price wine", new Date(at.getTime() - 2 * 60 * 60 * 1000))
    const { sent, send } = sender()
    expect(await runMemberDealMailPass(database, at, send)).toEqual({ sent: 1 })
    expect(sent.map((email) => email.to)).toEqual([memberHere.email])
    expect(sent[0]!.subject).toBe(
      "New members-only deal at Bar Raval: Half-price wine"
    )
  })

  it("waits for an hour of quiet", async () => {
    const at = clockNow()
    await published("Half-price wine", new Date(at.getTime() - 10 * 60 * 1000))
    const { sent, send } = sender()
    await runMemberDealMailPass(database, at, send)
    expect(sent).toEqual([])
  })

  it("sends one a day at most, and the next day names only what is new", async () => {
    const at = clockNow()
    await published("Half-price wine", new Date(at.getTime() - 3 * 60 * 60 * 1000))
    const first = sender()
    await runMemberDealMailPass(database, at, first.send)
    expect(first.sent).toHaveLength(1)

    // A second deal the same day waits, even after its hour of quiet.
    await published("Free olives", new Date(at.getTime() - 2 * 60 * 60 * 1000))
    const second = sender()
    await runMemberDealMailPass(database, new Date(at.getTime() + 1000), second.send)
    expect(second.sent).toEqual([])

    const third = sender()
    await runMemberDealMailPass(database, new Date(at.getTime() + DAY_MS), third.send)
    expect(third.sent).toHaveLength(1)
    expect(third.sent[0]!.subject).toBe(
      "New members-only deal at Bar Raval: Free olives"
    )
  })

  it("stops for a member who tapped the link in one", async () => {
    const link = buildMemberDealStopUrl(
      "https://alpha.example.com",
      site.id,
      memberHere.id
    )
    const answer = await handleMemberDealStopLink(new Request(link), database)
    expect(answer.status).toBe(200)

    const at = clockNow()
    await published("Half-price wine", new Date(at.getTime() - 2 * 60 * 60 * 1000))
    const { sent, send } = sender()
    await runMemberDealMailPass(database, at, send)
    expect(sent).toEqual([])
  })

  it("refuses a stop link somebody altered", async () => {
    const link = new URL(
      buildMemberDealStopUrl("https://alpha.example.com", site.id, memberHere.id)
    )
    link.searchParams.set("u", noPlan.id)
    const answer = await handleMemberDealStopLink(new Request(link), database)
    expect(answer.status).toBe(400)
  })
})
