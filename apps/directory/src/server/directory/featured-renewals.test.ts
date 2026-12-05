import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import type Stripe from "stripe"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/directory/mail", () => ({
  sendDirectoryEmail: vi.fn(async () => ({ delivered: true })),
}))

import { now, uuid } from "@/server/auth/security"
import { applyStripeEvent } from "@/server/billing/stripe"
import { listingsOwnedBy } from "@/server/directory/claims"
import {
  activateFeaturedSession,
  activeFeaturedForListings,
  createFeaturedCheckout,
  revokeFeaturedEntitlement,
  runFeaturedRenewalReminders,
  saveFeaturedPlan,
} from "@/server/directory/featured"
import {
  cancelFeaturedRenewal,
  handleFeaturedStripeEvent,
  runFeaturedRenewalChecks,
  stopFeaturedRenewalsForListings,
  syncFeaturedSubscription,
} from "@/server/directory/featured-renewals"
import type { FeaturedSubscriptionStripe } from "@/server/directory/featured-subscriptions"
import { createListing, updateListing } from "@/server/directory/listings"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import {
  directoryClaims,
  directoryFeaturedEntitlements,
  directoryFeaturedPlans,
} from "@/server/directory/schema"
import { customShellSubscriptions } from "@/server/schema"
import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

const DAY = 24 * 60 * 60 * 1000

let client: PGlite
let database: TestDatabase

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  vi.mocked(sendDirectoryEmail).mockClear()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

type FakeSubscription = {
  status: string
  start: Date
  end: Date
  cancelAtPeriodEnd: boolean
  invoice: { id: string; status: string; amountPaid: number }
  metadata: Record<string, string>
}

/** Stripe as the renewal code sees it: subscriptions it can read, stop and void. */
function fakeStripe() {
  const subscriptions = new Map<string, FakeSubscription>()
  const calls = { cancelNow: [] as string[], cancelAtPeriodEnd: [] as string[], voided: [] as string[] }
  const seconds = (date: Date) => Math.floor(date.getTime() / 1000)
  const api: FeaturedSubscriptionStripe = {
    async retrieve(id) {
      const sub = subscriptions.get(id)
      if (!sub) throw new Error("No such subscription")
      return {
        id,
        status: sub.status,
        cancel_at_period_end: sub.cancelAtPeriodEnd,
        metadata: sub.metadata,
        items: { data: [{ current_period_start: seconds(sub.start), current_period_end: seconds(sub.end) }] },
        latest_invoice: { id: sub.invoice.id, status: sub.invoice.status, amount_paid: sub.invoice.amountPaid },
      } as unknown as Stripe.Subscription
    },
    async cancelAtPeriodEnd(id) {
      calls.cancelAtPeriodEnd.push(id)
      subscriptions.get(id)!.cancelAtPeriodEnd = true
    },
    async cancelNow(id) {
      calls.cancelNow.push(id)
      subscriptions.get(id)!.status = "canceled"
    },
    async voidInvoice(id) {
      calls.voided.push(id)
      for (const sub of subscriptions.values()) {
        if (sub.invoice.id === id) sub.invoice.status = "void"
      }
    },
  }
  return { subscriptions, calls, api }
}

/** A published listing, its approved owner, and a monthly plan for it. */
async function ownerWithMonthlyPlan() {
  const site = await insertWorkspace(database)
  const user = await insertUser(database)
  const draft = await createListing(site.id, { title: "Cafe" }, database)
  const listing = await updateListing(site.id, draft.id, { status: "published" }, database)
  const at = now()
  const [claim] = await database
    .insert(directoryClaims)
    .values({
      id: uuid(),
      workspaceId: site.id,
      listingId: listing.id,
      userId: user.id,
      contactEmail: user.email,
      claimantName: user.name,
      status: "approved",
      reviewedAt: at,
      createdAt: at,
      updatedAt: at,
    })
    .returning()
  const plan = await saveFeaturedPlan(
    site.id,
    { name: "Monthly", priceCents: 4900, currency: "usd", durationDays: null, renewsMonthly: true },
    database
  )
  return { site, user, listing, claim: claim!, plan }
}

/** Starts the checkout, pays it, and turns it into the spot. */
async function buyMonthly(stripe = fakeStripe()) {
  const owner = await ownerWithMonthlyPlan()
  let params: Stripe.Checkout.SessionCreateParams | null = null
  await createFeaturedCheckout(
    owner.user,
    { listingId: owner.listing.id, planId: owner.plan.id },
    database,
    {
      async create(sent) {
        params = sent
        return { id: "cs_test_monthly", url: "https://checkout.stripe.test/m", status: "open", payment_status: "unpaid" } as Stripe.Checkout.Session
      },
      async retrieve() {
        throw new Error("not used")
      },
    }
  )
  const start = new Date(Date.now() - 60 * 1000)
  stripe.subscriptions.set("sub_1", {
    status: "active",
    start,
    end: new Date(start.getTime() + 30 * DAY),
    cancelAtPeriodEnd: false,
    invoice: { id: "in_1", status: "paid", amountPaid: 4900 },
    metadata: { ...(params!.subscription_data?.metadata as Record<string, string>) },
  })
  const session = {
    id: "cs_test_monthly",
    mode: "subscription",
    metadata: params!.metadata as Record<string, string>,
    payment_status: "paid",
    payment_intent: null,
    amount_total: 4900,
    currency: "usd",
    subscription: "sub_1",
  } as unknown as Stripe.Checkout.Session
  return { ...owner, stripe, params: params!, session }
}

async function theSpot() {
  const [spot] = await database.select().from(directoryFeaturedEntitlements)
  return spot!
}

describe("monthly featured plans", () => {
  it("keeps saved plans one-off and gives a monthly plan no days", async () => {
    const { site, plan } = await ownerWithMonthlyPlan()
    expect(plan).toMatchObject({ renewsMonthly: true, durationDays: null })

    const once = await saveFeaturedPlan(site.id, { name: "Week", priceCents: 900, currency: "usd", durationDays: 7 }, database)
    expect(once.renewsMonthly).toBe(false)
    // An edit that does not mention it keeps what the plan was.
    const edited = await saveFeaturedPlan(site.id, { id: plan.id, name: "Monthly+", priceCents: 5900, currency: "usd", durationDays: null }, database)
    expect(edited.renewsMonthly).toBe(true)

    const event = await saveFeaturedPlan(site.id, { kind: "event", name: "Event", priceCents: 900, currency: "usd", renewsMonthly: true }, database)
    expect(event.renewsMonthly).toBe(false)
  })

  it("starts a Stripe subscription that the shell cannot take for the owner's own plan", async () => {
    const { params } = await buyMonthly()
    expect(params.mode).toBe("subscription")
    expect(params.line_items?.[0]?.price_data?.recurring).toEqual({ interval: "month" })
    expect(params.payment_intent_data).toBeUndefined()
    expect(params.subscription_data?.metadata).toMatchObject({ kind: "cms_directory_featured" })
    expect(params.subscription_data?.metadata).not.toHaveProperty("userId")
  })

  it("features the listing at once, to the end of the paid month plus three days", async () => {
    const { session, user, site, listing, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    const spot = await theSpot()
    expect(spot).toMatchObject({ stripeSubscriptionId: "sub_1", renewal: "on", amountTotal: 4900 })
    expect(spot.paidThrough!.getTime()).toBe(Math.floor(stripe.subscriptions.get("sub_1")!.end.getTime() / 1000) * 1000)
    expect(spot.endsAt.getTime()).toBe(spot.paidThrough!.getTime() + 3 * DAY)
    expect((await activeFeaturedForListings(site.id, [listing.id], database)).has(listing.id)).toBe(true)
  })

  it("moves the end date forward for each paid month", async () => {
    const { session, user, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    const first = await theSpot()
    const sub = stripe.subscriptions.get("sub_1")!
    sub.start = sub.end
    sub.end = new Date(sub.end.getTime() + 31 * DAY)
    sub.invoice = { id: "in_2", status: "paid", amountPaid: 4900 }

    await syncFeaturedSubscription("sub_1", database, stripe.api)
    const renewed = await theSpot()
    expect(renewed.paidThrough!.getTime()).toBeGreaterThan(first.paidThrough!.getTime())
    expect(renewed.endsAt.getTime()).toBe(renewed.paidThrough!.getTime() + 3 * DAY)
    expect(renewed.amountTotal).toBe(9800)

    // The same month heard about twice is counted once.
    await syncFeaturedSubscription("sub_1", database, stripe.api)
    expect((await theSpot()).amountTotal).toBe(9800)
  })

  it("keeps a declined card's spot for three days, then ends it, stops Stripe and emails the owner", async () => {
    const { session, user, site, listing, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    const sub = stripe.subscriptions.get("sub_1")!

    // The paid month ran out a day ago and the card was declined.
    const dayAgo = new Date(Date.now() - DAY)
    await database.update(directoryFeaturedEntitlements).set({ paidThrough: dayAgo, endsAt: new Date(dayAgo.getTime() + 3 * DAY) })
    Object.assign(sub, { status: "past_due", start: dayAgo, end: new Date(dayAgo.getTime() + 30 * DAY), invoice: { id: "in_2", status: "open", amountPaid: 0 } })
    await syncFeaturedSubscription("sub_1", database, stripe.api)
    expect((await theSpot()).renewal).toBe("on")
    expect((await activeFeaturedForListings(site.id, [listing.id], database)).has(listing.id)).toBe(true)
    expect(stripe.calls.cancelNow).toEqual([])

    // Four days on, the grace is over.
    const fourDaysAgo = new Date(Date.now() - 4 * DAY)
    await database.update(directoryFeaturedEntitlements).set({ paidThrough: fourDaysAgo, endsAt: new Date(fourDaysAgo.getTime() + 3 * DAY) })
    sub.start = fourDaysAgo
    await runFeaturedRenewalChecks(database, stripe.api)
    expect((await theSpot()).renewal).toBe("ended")
    expect((await activeFeaturedForListings(site.id, [listing.id], database)).size).toBe(0)
    expect(stripe.calls.cancelNow).toEqual(["sub_1"])
    expect(stripe.calls.voided).toEqual(["in_2"])
    expect(vi.mocked(sendDirectoryEmail)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(sendDirectoryEmail).mock.calls[0]![0]).toMatchObject({ to: user.email, subject: "Cafe is no longer featured" })

    // Stripe's own "deleted" event arriving later changes nothing and sends nothing.
    await syncFeaturedSubscription("sub_1", database, stripe.api)
    expect(vi.mocked(sendDirectoryEmail)).toHaveBeenCalledTimes(1)
  })

  it("lets the owner cancel: the paid month runs out and is never charged again", async () => {
    const { session, user, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    const spot = await theSpot()

    const stranger = await insertUser(database)
    await expect(cancelFeaturedRenewal(stranger.id, spot.id, database, stripe.api)).rejects.toThrow("not renewing")

    await cancelFeaturedRenewal(user.id, spot.id, database, stripe.api)
    const cancelled = await theSpot()
    expect(stripe.calls.cancelAtPeriodEnd).toEqual(["sub_1"])
    expect(stripe.calls.cancelNow).toEqual([])
    expect(cancelled.renewal).toBe("cancelled")
    expect(cancelled.endsAt.getTime()).toBe(cancelled.paidThrough!.getTime())

    const [owned] = await listingsOwnedBy(user.id, database)
    expect(owned!.featured.monthly).toMatchObject({ id: spot.id, renewal: "cancelled" })

    // When Stripe ends it at the month's end, the spot ends with no email.
    stripe.subscriptions.get("sub_1")!.status = "canceled"
    await syncFeaturedSubscription("sub_1", database, stripe.api)
    expect((await theSpot()).renewal).toBe("ended")
    expect(vi.mocked(sendDirectoryEmail)).not.toHaveBeenCalled()
  })

  it("ends at once with no email when the owner cancels a month that never paid", async () => {
    const { session, user, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    const dayAgo = new Date(Date.now() - DAY)
    await database.update(directoryFeaturedEntitlements).set({ paidThrough: dayAgo, endsAt: new Date(dayAgo.getTime() + 3 * DAY) })
    Object.assign(stripe.subscriptions.get("sub_1")!, { status: "past_due", start: dayAgo, invoice: { id: "in_2", status: "open", amountPaid: 0 } })

    await cancelFeaturedRenewal(user.id, (await theSpot()).id, database, stripe.api)
    const ended = await theSpot()
    expect(ended.renewal).toBe("ended")
    expect(ended.endsAt.getTime()).toBeLessThanOrEqual(Date.now())
    expect(stripe.calls.cancelNow).toEqual(["sub_1"])
    expect(stripe.calls.voided).toEqual(["in_2"])
    expect(vi.mocked(sendDirectoryEmail)).not.toHaveBeenCalled()
  })

  it("sends no ending-soon reminder for a monthly spot", async () => {
    const { session, user, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    await database.update(directoryFeaturedEntitlements).set({ endsAt: new Date(Date.now() + 2 * DAY) })
    await runFeaturedRenewalReminders(database)
    expect(vi.mocked(sendDirectoryEmail)).not.toHaveBeenCalled()

    // A one-off spot ending as soon still gets it.
    await database.update(directoryFeaturedEntitlements).set({ stripeSubscriptionId: null, paidThrough: null, renewal: null })
    await runFeaturedRenewalReminders(database)
    expect(vi.mocked(sendDirectoryEmail)).toHaveBeenCalledTimes(1)
  })

  it("stops the charge on a revoked spot on the next background pass", async () => {
    const { session, user, site, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    const admin = await insertUser(database)
    await revokeFeaturedEntitlement(site.id, (await theSpot()).id, admin.id, "", database)
    await runFeaturedRenewalChecks(database, stripe.api)
    expect(stripe.calls.cancelNow).toEqual(["sub_1"])
    expect((await theSpot()).renewal).toBe("ended")
    expect(vi.mocked(sendDirectoryEmail)).not.toHaveBeenCalled()
  })

  it("stops the charge before its listing is deleted", async () => {
    const { session, user, site, listing, stripe } = await buyMonthly()
    await activateFeaturedSession(user.id, session, database, stripe.api)
    await stopFeaturedRenewalsForListings(site.id, [listing.id], database, stripe.api)
    expect(stripe.calls.cancelNow).toEqual(["sub_1"])
  })
})

describe("Stripe events for a monthly spot", () => {
  function event(type: string, object: unknown) {
    return { id: `evt_${type}`, type, data: { object } } as unknown as Stripe.Event
  }

  it("leaves a one-off featured payment to the shell, as before", async () => {
    const handled = await handleFeaturedStripeEvent(
      event("checkout.session.completed", { mode: "payment", metadata: { kind: "cms_directory_featured" } }),
      database
    )
    expect(handled).toBe(false)
  })

  it("writes the spot from the webhook even if the owner never came back", async () => {
    const { session, stripe } = await buyMonthly()
    expect(await handleFeaturedStripeEvent(event("checkout.session.completed", session), database, stripe.api)).toBe(true)
    expect((await theSpot()).renewal).toBe("on")
  })

  it("waits for a checkout still being written, and stops a subscription whose spot is gone", async () => {
    const { stripe } = await buyMonthly()
    const created = event("customer.subscription.created", { id: "sub_1", metadata: stripe.subscriptions.get("sub_1")!.metadata })
    expect(await handleFeaturedStripeEvent(created, database, stripe.api)).toBe(true)
    expect(stripe.calls.cancelNow).toEqual([])

    stripe.subscriptions.set("sub_gone", { ...stripe.subscriptions.get("sub_1")!, metadata: { kind: "cms_directory_featured", checkoutId: uuid() } })
    await handleFeaturedStripeEvent(
      event("invoice.created", { parent: { subscription_details: { subscription: "sub_gone", metadata: { kind: "cms_directory_featured" } } } }),
      database,
      stripe.api
    )
    expect(stripe.calls.cancelNow).toEqual(["sub_gone"])
  })

  it("never writes a featured subscription over the owner's own plan in the shell", async () => {
    const { user, stripe } = await buyMonthly()
    const sub = await stripe.api.retrieve("sub_1")
    const applied = await applyStripeEvent(
      event("customer.subscription.created", { ...sub, customer: "cus_featured", trial_end: null, items: { data: [{ price: { id: "price_x" }, current_period_end: 4_000_000_000 }] } }),
      database
    )
    expect(applied).toBe(true)
    const rows = await database.select().from(customShellSubscriptions).where(eq(customShellSubscriptions.userId, user.id))
    expect(rows).toEqual([])
  })

  it("holds the shape in the database: a monthly plan with days is refused", async () => {
    const { site } = await ownerWithMonthlyPlan()
    await expect(
      database.insert(directoryFeaturedPlans).values({
        id: uuid(),
        workspaceId: site.id,
        kind: "listing",
        name: "Broken",
        priceCents: 100,
        currency: "usd",
        durationDays: 30,
        renewsMonthly: true,
        createdAt: now(),
        updatedAt: now(),
      })
    ).rejects.toThrow()
  })
})
