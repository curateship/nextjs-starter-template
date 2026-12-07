import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import type Stripe from "stripe"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/media/storage", () => ({
  uploadToR2: vi.fn(async () => undefined),
  deleteFromR2: vi.fn(async () => undefined),
  getPublicMediaUrl: async (path: string) =>
    `https://media.example.test/${path}`,
  R2StorageNotConfiguredError: class extends Error {},
}))

import { blankListingHours } from "@/lib/directory/listing-details"
import { eventMomentText } from "@/lib/events/event-time"
import { uuid } from "@/server/auth/security"
import { setPageVisibility } from "@/server/content/pages"
import {
  activateFeaturedSession,
  activeDealSpot,
  createDealFeaturedCheckout,
  dealFeaturedPurchaseState,
  featuredAdminOverview,
  featuredImpactForListings,
  pendingFeaturedImpactForListings,
  prepareFeaturedDealsForDeletion,
  prepareFeaturedListingsForDeletion,
  saveFeaturedPlan,
} from "@/server/directory/featured"
import { createListing, updateListing } from "@/server/directory/listings"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import {
  directoryClaims,
  directoryFeaturedCheckouts,
  directoryFeaturedEntitlements,
} from "@/server/directory/schema"
import {
  decidePromotionRequest,
  endOwnerDeal,
  listPromotionRequests,
  ownerDealsFor,
  sendOwnerDeal,
  sendOwnerDealChange,
} from "@/server/promotions/owner-requests"
import {
  createPromotion,
  deletePromotions,
  listPromotions,
  reopenPromotion,
  updatePromotion,
  type DealContentInput,
  type PromotionInput,
} from "@/server/promotions/promotions"
import { readDeals, readNewestDeals } from "@/server/promotions/public"
import { sitePromotions } from "@/server/promotions/schema"
import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/**
 * Featured deals: free from the deal's window, paid by a listing's owner for
 * a deal they sent, and on top of the Deals page until the paid days run out
 * or the deal ends, whichever comes first. The deals run in 2030 so the real
 * clock, which the paid spots are read against, never makes them the past.
 */

let client: PGlite
let database: TestDatabase
let site: VisitorSite
let ownerId: string
let ownerEmail: string
let adminId: string
let listingId: string
let claimId: string

// Tuesday 1 January 2030, noon on the site's clock.
const now = "2030-01-01T12:00"
const DAY_MS = 24 * 60 * 60 * 1000

/** Midnight after `day` in Toronto, the moment a deal ending that day is over. */
function midnightAfter(day: string) {
  const next = new Date(`${day}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return new Date(
    eventMomentText(next.toISOString().slice(0, 10), "00:00", "America/Toronto")
  )
}

/** A deal's words and days. Its end day is always given, as a saved deal's is. */
function content(
  overrides: Partial<DealContentInput> = {}
): DealContentInput & { endDate: string | null } {
  return {
    title: "Opening week",
    description: "",
    coverImage: "",
    code: "",
    smallPrint: "",
    dealType: "percent_off",
    amount: "20",
    headline: "",
    startDate: "2030-01-01",
    times: blankListingHours(),
    ...overrides,
    endDate: "endDate" in overrides ? (overrides.endDate ?? null) : "2030-01-10",
  }
}

async function adminDeal(
  title: string,
  overrides: Partial<PromotionInput> = {}
) {
  return createPromotion(
    site.id,
    adminId,
    { ...content({ title }), listingId, status: "published", ...overrides },
    database
  )
}

/** A deal the owner sent and an admin approved, so it is theirs. */
async function ownerDeal(overrides: Partial<DealContentInput> = {}) {
  const sent = await sendOwnerDeal(ownerId, claimId, content(overrides), database)
  if (sent.outcome !== "sent") throw new Error(JSON.stringify(sent))
  const [request] = (
    await listPromotionRequests(site.id, { status: "pending" }, database)
  ).requests
  const decided = await decidePromotionRequest(
    site.id,
    request!.id,
    { decision: "approve", reviewerId: adminId },
    database,
    async () => ({ delivered: true })
  )
  return decided.promotionId!
}

async function dealsPage() {
  resetPublicDirectoryCacheForTests()
  return (await readDeals(site, 1, now, database)).deals
}

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  const alpha = await insertWorkspace(database, { name: "Alpha" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.com" }
  const owner = await insertUser(database, { email: "cafe@example.com" })
  ownerId = owner.id
  ownerEmail = owner.email
  adminId = (await insertUser(database, { email: "admin@example.com" })).id
  const cafe = await createListing(site.id, { title: "Café Luna" }, database)
  await updateListing(site.id, cafe.id, { status: "published" }, database)
  listingId = cafe.id
  claimId = uuid()
  await database.insert(directoryClaims).values({
    id: claimId,
    workspaceId: site.id,
    listingId,
    userId: ownerId,
    contactEmail: ownerEmail,
    claimantName: "Ari",
    status: "approved",
    createdAt: new Date(),
    updatedAt: new Date(),
  })
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

describe("the admin's switch", () => {
  it("puts a featured deal on top of the Deals page with the badge", async () => {
    await adminDeal("Ends soonest", { endDate: "2030-01-03" })
    const featured = await adminDeal("Featured one", { endDate: "2030-02-01" })
    await updatePromotion(
      site.id,
      featured.id,
      { ...content({ title: "Featured one", endDate: "2030-02-01" }), listingId, status: "published", slug: featured.slug, featured: true },
      database
    )

    expect((await dealsPage()).map((deal) => [deal.title, deal.featured])).toEqual([
      ["Featured one", true],
      ["Ends soonest", false],
    ])
    const [row] = (await listPromotions(site.id, { search: "Featured one" }, database)).promotions
    expect(row).toMatchObject({ featured: true, featuredNow: true })
  })

  it("leaves the switch alone on a save that does not send it", async () => {
    const deal = await adminDeal("Kept", { featured: true })
    await updatePromotion(
      site.id,
      deal.id,
      { ...content({ title: "Kept again" }), listingId, status: "published", slug: deal.slug },
      database
    )
    const [stored] = await database
      .select({ featured: sitePromotions.featured })
      .from(sitePromotions)
      .where(eq(sitePromotions.id, deal.id))
    expect(stored?.featured).toBe(true)
  })

  it("never pins or marks a deal anywhere but the Deals page", async () => {
    await adminDeal("Plain", { endDate: "2030-01-03" })
    await adminDeal("Featured one", { featured: true })
    const newest = await readNewestDeals(site, now, { limit: 10 }, database)
    expect(newest).toHaveLength(2)
    expect(newest.every((deal) => !("featured" in deal))).toBe(true)
  })
})

describe("deal plans", () => {
  it("keep their days and their kind when edited, and never renew or rank", async () => {
    const plan = await saveFeaturedPlan(
      site.id,
      {
        kind: "deal",
        name: "Two weeks",
        priceCents: 1500,
        currency: "usd",
        durationDays: 14,
        renewsMonthly: true,
        priority: 50,
      },
      database
    )
    expect(plan).toMatchObject({
      kind: "deal",
      durationDays: 14,
      renewsMonthly: false,
      priority: 0,
      categoryId: null,
    })
    const edited = await saveFeaturedPlan(
      site.id,
      { id: plan.id, kind: "listing", name: "Two weeks", priceCents: 2000, currency: "usd", durationDays: 14 },
      database
    )
    expect(edited).toMatchObject({ kind: "deal", priceCents: 2000 })
  })

  it("need days", async () => {
    await expect(
      saveFeaturedPlan(
        site.id,
        { kind: "deal", name: "No days", priceCents: 1500, currency: "usd", durationDays: null },
        database
      )
    ).rejects.toThrow("The period must be between 1 and 3650 days.")
  })
})

describe("an owner paying", () => {
  let planId: string

  beforeEach(async () => {
    planId = (
      await saveFeaturedPlan(
        site.id,
        { kind: "deal", name: "Thirty days", priceCents: 2500, currency: "usd", durationDays: 30 },
        database
      )
    ).id
    // A listing plan and an event plan on the same site, which a deal is never offered.
    await saveFeaturedPlan(site.id, { name: "One week", priceCents: 1500, currency: "usd", durationDays: 7 }, database)
    await saveFeaturedPlan(site.id, { kind: "event", name: "An event", priceCents: 1500, currency: "usd", durationDays: null }, database)
  })

  function fakeStripe() {
    const created: Stripe.Checkout.SessionCreateParams[] = []
    let session: Stripe.Checkout.Session | null = null
    return {
      created,
      expire() {
        session = { ...session!, status: "expired" }
      },
      client: {
        async create(params: Stripe.Checkout.SessionCreateParams) {
          created.push(params)
          session = {
            id: `cs_test_deal_${created.length}`,
            url: "https://checkout.stripe.test/deal",
            status: "open",
            payment_status: "unpaid",
            payment_intent: null,
            amount_total: params.line_items?.[0]?.price_data?.unit_amount,
            currency: params.line_items?.[0]?.price_data?.currency,
            metadata: params.metadata ?? {},
          } as Stripe.Checkout.Session
          return session
        },
        async retrieve() {
          return session!
        },
      },
    }
  }

  /** Checks out and pays for a spot on this deal, as Stripe's webhook would. */
  async function pay(promotionId: string, plan = planId) {
    const stripe = fakeStripe()
    await createDealFeaturedCheckout(
      { id: ownerId, email: ownerEmail },
      { promotionId, planId: plan },
      database,
      stripe.client
    )
    const metadata = stripe.created[0]!.metadata as Stripe.Metadata
    const paid = await activateFeaturedSession(
      ownerId,
      {
        id: "cs_test_deal_1",
        payment_status: "paid",
        payment_intent: `pi_${promotionId}`,
        amount_total: Number(metadata.priceCents),
        currency: "usd",
        metadata,
      },
      database
    )
    const [spot] = await database
      .select()
      .from(directoryFeaturedEntitlements)
      .where(eq(directoryFeaturedEntitlements.promotionId, promotionId))
    return { paid, spot: spot!, metadata }
  }

  it("offers only deal plans, and only for a deal the owner sent", async () => {
    const theirs = await ownerDeal()
    const state = await dealFeaturedPurchaseState(ownerId, theirs, database)
    expect(state.plans.map((plan) => plan.id)).toEqual([planId])
    expect(state).toMatchObject({ active: false, problem: null })

    // An admin's own deal at the owner's listing is not theirs to feature.
    const admins = await adminDeal("Admin's deal")
    await expect(dealFeaturedPurchaseState(ownerId, admins.id, database)).rejects.toThrow(
      "That deal is not one you sent."
    )
    const other = (await insertUser(database, { email: "shop@example.com" })).id
    await expect(
      createDealFeaturedCheckout(
        { id: other, email: "shop@example.com" },
        { promotionId: theirs, planId },
        database,
        fakeStripe().client
      )
    ).rejects.toThrow("That deal is not one you sent.")
  })

  it("says why a deal cannot be featured", async () => {
    const id = await ownerDeal()
    await setPageVisibility(site.id, { path: "/deals", visibility: "off" }, database)
    expect((await dealFeaturedPurchaseState(ownerId, id, database)).problem).toBe(
      "This site has its Deals page switched off."
    )
    await setPageVisibility(site.id, { path: "/deals", visibility: "everyone" }, database)
    await endOwnerDeal(ownerId, id, database)
    expect((await dealFeaturedPurchaseState(ownerId, id, database)).problem).toBe("This deal is over.")
    await expect(
      createDealFeaturedCheckout({ id: ownerId, email: ownerEmail }, { promotionId: id, planId }, database, fakeStripe().client)
    ).rejects.toThrow("This deal is over.")
  })

  it("checks out with the deal and the days on Stripe's session", async () => {
    const id = await ownerDeal()
    const stripe = fakeStripe()
    const { url } = await createDealFeaturedCheckout(
      { id: ownerId, email: ownerEmail },
      { promotionId: id, planId },
      database,
      stripe.client
    )
    expect(url).toBe("https://checkout.stripe.test/deal")
    expect(stripe.created[0]?.metadata).toMatchObject({
      promotionId: id,
      claimId,
      planId,
      priceCents: "2500",
      durationDays: "30",
    })
    expect(stripe.created[0]?.metadata).not.toHaveProperty("listingId")
    const [reservation] = await database.select().from(directoryFeaturedCheckouts)
    expect(reservation).toMatchObject({ promotionId: id, listingId: null, eventId: null, durationDays: 30 })
  })

  it("puts the paid deal on top for its days, and tells the owner and the admin", async () => {
    // No last day, so the 30 paid days decide the end.
    const id = await ownerDeal({ endDate: null })
    await adminDeal("Ends soonest", { endDate: "2030-01-03" })
    const { paid, spot } = await pay(id)
    expect(paid.kind).toBe("deal")
    expect(spot.endsAt.getTime() - spot.startsAt.getTime()).toBe(30 * DAY_MS)
    expect(spot.paidEndsAt?.getTime()).toBe(spot.endsAt.getTime())
    expect(await database.select().from(directoryFeaturedCheckouts)).toEqual([])

    expect((await dealsPage()).map((deal) => [deal.title, deal.featured])).toEqual([
      ["Opening week", true],
      ["Ends soonest", false],
    ])
    const owned = await ownerDealsFor(ownerId, database)
    expect(owned.deals[listingId]?.find((deal) => deal.live?.id === id)?.live?.featured).toBe(true)
    await expect(
      createDealFeaturedCheckout({ id: ownerId, email: ownerEmail }, { promotionId: id, planId }, database, fakeStripe().client)
    ).rejects.toThrow("This deal is already featured.")

    const overview = await featuredAdminOverview(site.id, { search: "opening" }, database)
    expect(overview.entitlementsTotal).toBe(1)
    expect(overview.entitlements).toMatchObject([
      { kind: "deal", promotionId: id, title: "Opening week", status: "active" },
    ])
  })

  it("stops counting the spot when the listing changes hands", async () => {
    const id = await ownerDeal({ endDate: null })
    await pay(id)
    await database
      .update(directoryClaims)
      .set({ status: "rejected" })
      .where(eq(directoryClaims.id, claimId))
    expect(await activeDealSpot(site.id, id, database)).toBeNull()
    expect((await dealsPage())[0]?.featured).toBe(false)
  })

  describe("ending", () => {
    // A plan long enough that the deal's own end always comes first.
    let longPlan: string
    beforeEach(async () => {
      longPlan = (
        await saveFeaturedPlan(
          site.id,
          { kind: "deal", name: "Ten years", priceCents: 9900, currency: "usd", durationDays: 3650 },
          database
        )
      ).id
    })

    it("ends the spot when the deal's last day ends", async () => {
      const id = await ownerDeal({ endDate: "2030-01-10" })
      const { spot } = await pay(id, longPlan)
      expect(spot.endsAt.getTime()).toBe(midnightAfter("2030-01-10").getTime())
      expect(spot.paidEndsAt!.getTime() - spot.startsAt.getTime()).toBe(3650 * DAY_MS)
    })

    it("ends the spot with End now, and gives back what was paid for when the admin starts it again", async () => {
      const id = await ownerDeal({ endDate: "2030-01-10" })
      await pay(id, longPlan)
      await endOwnerDeal(ownerId, id, database)
      const [ended] = await database.select().from(directoryFeaturedEntitlements)
      const [deal] = await database.select().from(sitePromotions).where(eq(sitePromotions.id, id))
      expect(ended!.endsAt.getTime()).toBe(deal!.endedAt!.getTime())
      expect(await activeDealSpot(site.id, id, database)).toBeNull()
      expect((await featuredAdminOverview(site.id, {}, database)).entitlements[0]?.status).toBe("expired")

      await reopenPromotion(site.id, id, database)
      const [back] = await database.select().from(directoryFeaturedEntitlements)
      expect(back!.endsAt.getTime()).toBe(midnightAfter("2030-01-10").getTime())
      expect(await activeDealSpot(site.id, id, database)).not.toBeNull()
    })

    it("moves the end with the admin's and the owner's new last day", async () => {
      const id = await ownerDeal({ endDate: "2030-01-10" })
      await pay(id, longPlan)
      const [deal] = await database.select().from(sitePromotions).where(eq(sitePromotions.id, id))

      await updatePromotion(
        site.id,
        id,
        { ...content({ endDate: "2030-01-20" }), listingId, status: "published", slug: deal!.slug },
        database
      )
      let [spot] = await database.select().from(directoryFeaturedEntitlements)
      expect(spot!.endsAt.getTime()).toBe(midnightAfter("2030-01-20").getTime())

      const sent = await sendOwnerDealChange(ownerId, id, content({ endDate: "2030-01-05" }), database)
      expect(sent.outcome).toBe("sent")
      const change = (await listPromotionRequests(site.id, { status: "pending" }, database)).requests[0]!
      await decidePromotionRequest(
        site.id,
        change.id,
        { decision: "approve", reviewerId: adminId },
        database,
        async () => ({ delivered: true })
      )
      ;[spot] = await database.select().from(directoryFeaturedEntitlements)
      expect(spot!.endsAt.getTime()).toBe(midnightAfter("2030-01-05").getTime())
    })

    it("never runs past the paid days when the deal's end moves later", async () => {
      const id = await ownerDeal({ endDate: "2030-01-10" })
      const { spot } = await pay(id)
      // Thirty days from today comes long before 2030.
      expect(spot.endsAt.getTime()).toBe(spot.paidEndsAt!.getTime())
      const [deal] = await database.select().from(sitePromotions).where(eq(sitePromotions.id, id))
      await updatePromotion(
        site.id,
        id,
        { ...content({ endDate: null }), listingId, status: "published", slug: deal!.slug },
        database
      )
      const [after] = await database.select().from(directoryFeaturedEntitlements)
      expect(after!.endsAt.getTime()).toBe(spot.paidEndsAt!.getTime())
    })
  })

  describe("deleting", () => {
    it("refuses to delete a deal while its checkout is open, and clears an expired one", async () => {
      const id = await ownerDeal()
      const stripe = fakeStripe()
      await createDealFeaturedCheckout(
        { id: ownerId, email: ownerEmail },
        { promotionId: id, planId },
        database,
        stripe.client
      )
      await expect(prepareFeaturedDealsForDeletion(site.id, [id], database, stripe.client)).rejects.toThrow(
        "A featured checkout is still open."
      )
      stripe.expire()
      await prepareFeaturedDealsForDeletion(site.id, [id], database, stripe.client)
      expect(await database.select().from(directoryFeaturedCheckouts)).toEqual([])
      expect((await deletePromotions(site.id, [id], database)).done).toEqual([id])
    })

    it("counts a deal's checkout and spot in its listing's delete warning", async () => {
      const id = await ownerDeal({ endDate: null })
      const stripe = fakeStripe()
      await createDealFeaturedCheckout(
        { id: ownerId, email: ownerEmail },
        { promotionId: id, planId },
        database,
        stripe.client
      )
      expect(await pendingFeaturedImpactForListings(site.id, [listingId], database)).toEqual({ pendingFeatured: 1 })
      await expect(
        prepareFeaturedListingsForDeletion(site.id, [listingId], database, stripe.client)
      ).rejects.toThrow("A featured checkout is still open.")

      stripe.expire()
      await prepareFeaturedListingsForDeletion(site.id, [listingId], database, stripe.client)
      await pay(id)
      expect(await featuredImpactForListings(site.id, [listingId], database)).toEqual({ activeFeatured: 1 })
    })
  })
})
