import { eq } from "drizzle-orm"
import type Stripe from "stripe"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { createCategory } from "@/server/directory/categories"
import {
  activateFeaturedSession,
  createPropertyFeaturedCheckout,
  featuredAdminOverview,
  fitPropertySpots,
  prepareFeaturedPropertiesForDeletion,
  propertyFeaturedPurchaseState,
  saveFeaturedPlan,
} from "@/server/directory/featured"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { directoryClaims, directoryFeaturedCheckouts, directoryFeaturedEntitlements } from "@/server/directory/schema"
import { saveDirectoryNeighbourhoodCategory } from "@/server/directory/settings"
import { decideRealEstate } from "@/server/real-estate/decisions"
import {
  featuredProperties,
  propertyFeaturedState,
  setRealEstateFeatured,
  stopFeaturingProperty,
} from "@/server/real-estate/featured-properties"
import { ownerPropertiesFor, sendOwnerRealEstate } from "@/server/real-estate/owner-real-estate"
import { readOpenRealEstate } from "@/server/real-estate/public"
import { createRealEstate, deleteRealEstate, markRealEstateEnded, updateRealEstate } from "@/server/real-estate/real-estate"
import { realEstateCounts } from "@/server/real-estate/real-estate-dashboard"
import {
  activeProperty,
  agentSend,
  agentWorld,
  DAY_MS,
  flat,
  house,
  mailbox,
  propertyRow,
  type AgentWorld,
} from "@/server/real-estate/test-real-estate"
import { insertUser } from "@/server/test-support"

/**
 * Featured properties (task real-estate/01, Parts 42 and 43): the admin's
 * free switch, a plan an agent pays for, and a plan for the top of one
 * neighbourhood's page. Everything here runs on the real clock, which a paid
 * spot's start and end are read against, so the properties go up today.
 */

let world: AgentWorld
let leslieville: { id: string; slug: string }
let annex: { id: string; slug: string }

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await agentWorld()
  const { database, alpha } = world
  const parent = await createCategory(alpha.id, { name: "Neighbourhoods" }, database)
  leslieville = await createCategory(alpha.id, { name: "Leslieville", parentId: parent.id }, database)
  annex = await createCategory(alpha.id, { name: "Annex", parentId: parent.id }, database)
  await saveDirectoryNeighbourhoodCategory(alpha.id, parent.id, database)
})
afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await world.client.close()
})

const ago = (minutes: number) => new Date(Date.now() - minutes * 60 * 1000)

/** The Real estate page's cards now, as [title, featured]. */
async function page(search: Parameters<typeof readOpenRealEstate>[1] = {}) {
  resetPublicDirectoryCacheForTests()
  const read = await readOpenRealEstate(world.alpha, search, world.database, new Date())
  return read.properties.map((each) => [each.title, each.featured])
}

/** A property the agent posted from the business dashboard and an admin approved, so it is theirs and up. */
async function agentProperty(overrides: Parameters<typeof agentSend>[0] = {}) {
  const { database, alpha, agent, admin, claimId } = world
  const sent = await sendOwnerRealEstate(agent.id, claimId, agentSend(overrides), database)
  if (sent.outcome !== "sent") throw new Error(sent.problem)
  await decideRealEstate(alpha, sent.id, { approve: true, note: "", adminId: admin.id }, { database, send: mailbox().send })
  return sent.id
}

/** Stripe's checkout, kept in memory. */
function fakeStripe() {
  const created: Stripe.Checkout.SessionCreateParams[] = []
  const sessions: Stripe.Checkout.Session[] = []
  return {
    created,
    expireAll() {
      for (const session of sessions) Object.assign(session, { status: "expired" })
    },
    client: {
      async create(params: Stripe.Checkout.SessionCreateParams) {
        created.push(params)
        const session = {
          id: `cs_test_property_${created.length}`,
          url: "https://checkout.stripe.test/property",
          status: "open",
          payment_status: "unpaid",
          payment_intent: null,
          amount_total: params.line_items?.[0]?.price_data?.unit_amount,
          currency: params.line_items?.[0]?.price_data?.currency,
          metadata: params.metadata ?? {},
        } as Stripe.Checkout.Session
        sessions.push(session)
        return session
      },
      async retrieve(id: string) {
        return sessions.find((session) => session.id === id)!
      },
    },
  }
}

/** Checks out and pays for a spot, as Stripe's webhook would. */
async function pay(propertyId: string, planId: string) {
  const { database, agent } = world
  const stripe = fakeStripe()
  await createPropertyFeaturedCheckout({ id: agent.id, email: agent.email }, { propertyId, planId }, database, stripe.client)
  const metadata = stripe.created[0]!.metadata as Stripe.Metadata
  return activateFeaturedSession(
    agent.id,
    {
      id: "cs_test_property_1",
      payment_status: "paid",
      payment_intent: `pi_${propertyId}`,
      amount_total: Number(metadata.priceCents),
      currency: "cad",
      metadata,
    },
    database
  )
}

const plan = (input: Partial<Parameters<typeof saveFeaturedPlan>[1]> = {}) =>
  saveFeaturedPlan(
    world.alpha.id,
    { kind: "property", name: "Featured, 30 days", priceCents: 4000, currency: "cad", durationDays: 30, active: true, ...input },
    world.database
  )

describe("the admin's switch", () => {
  it("puts a property first on its tab, whatever the order, with the tag", async () => {
    const { database, alpha } = world
    const older = await activeProperty(world, house({ title: "Older", priceCents: 90_000_000 }), ago(120))
    await activeProperty(world, house({ title: "Newer", priceCents: 50_000_000 }), ago(60))
    await activeProperty(world, flat({ title: "A rental" }), ago(30))
    expect(await page()).toEqual([
      ["Newer", false],
      ["Older", false],
    ])

    await setRealEstateFeatured(alpha.id, older, true, database)
    expect(await page()).toEqual([
      ["Older", true],
      ["Newer", false],
    ])
    // Cheapest first still starts with the featured one, which is the dearest.
    expect(await page({ sort: "price_low" })).toEqual([
      ["Older", true],
      ["Newer", false],
    ])
    expect(await page({ tab: "rent" })).toEqual([["A rental", false]])
    expect(await propertyFeaturedState(alpha.id, older, database)).toEqual({ on: true, paid: null })

    await setRealEstateFeatured(alpha.id, older, false, database)
    expect((await page())[0]).toEqual(["Newer", false])
  })

  it("is only for a property that is up, and ends with it", async () => {
    const { database, alpha, beta, admin } = world
    const draft = await createRealEstate(
      alpha.id,
      { title: "Still a draft", deal: "sale", listingId: null, listerName: "Corner Agency" },
      { userId: admin.id, email: admin.email },
      database
    )
    await expect(setRealEstateFeatured(alpha.id, draft.id, true, database)).rejects.toThrow("up on the site")

    const id = await activeProperty(world, house(), ago(60))
    // Another site's admin cannot switch it.
    await expect(setRealEstateFeatured(beta.id, id, true, database)).rejects.toThrow("up on the site")
    await setRealEstateFeatured(alpha.id, id, true, database)
    expect((await realEstateCounts(alpha.id, database)).tabs.featured).toBe(1)
    expect((await featuredProperties(alpha.id, { spots: "running", limit: 50, offset: 0 }, database)).rows).toEqual([
      expect.objectContaining({ id, kind: "admin", title: "Brick house", running: true, plan: null, amount: null }),
    ])
    expect((await featuredProperties(beta.id, { spots: "all", limit: 50, offset: 0 }, database)).rows).toEqual([])

    await markRealEstateEnded(alpha.id, id, { how: "done", showAsEnded: true, by: "admin" }, database)
    expect((await propertyRow(database, id))!.featured).toBe(false)
    expect((await featuredProperties(alpha.id, { spots: "all", limit: 50, offset: 0 }, database)).rows).toEqual([])
    expect((await realEstateCounts(alpha.id, database)).tabs.featured).toBe(0)
  })

  it("is switched off from the Featured properties row", async () => {
    const { database, alpha, beta, admin } = world
    const id = await activeProperty(world, house(), ago(60))
    await setRealEstateFeatured(alpha.id, id, true, database)
    await expect(stopFeaturingProperty(beta.id, { kind: "admin", id }, admin.id, database)).rejects.toThrow()
    await stopFeaturingProperty(alpha.id, { kind: "admin", id }, admin.id, database)
    expect((await propertyRow(database, id))!.featured).toBe(false)
  })
})

describe("property plans", () => {
  it("have days, never renew or rank, and keep their kind", async () => {
    const made = await plan({ renewsMonthly: true, priority: 50 })
    expect(made).toMatchObject({ kind: "property", durationDays: 30, renewsMonthly: false, priority: 0, categoryId: null })
    const edited = await saveFeaturedPlan(
      world.alpha.id,
      { id: made.id, kind: "listing", name: "Featured, 30 days", priceCents: 5000, currency: "cad", durationDays: 30 },
      world.database
    )
    expect(edited).toMatchObject({ kind: "property", priceCents: 5000 })
    await expect(plan({ durationDays: null })).rejects.toThrow("The period must be between 1 and 3650 days.")
  })

  it("can sell the top of a neighbourhood, with spots, and of nothing else", async () => {
    const { database, alpha, beta } = world
    const local = await plan({ name: "Top of Leslieville", categoryId: leslieville.id, categorySpots: 2, durationDays: 14 })
    expect(local).toMatchObject({ kind: "property", categoryId: leslieville.id, categoryName: "Leslieville", categorySpots: 2 })

    const cuisine = await createCategory(alpha.id, { name: "Italian" }, database)
    await expect(plan({ categoryId: cuisine.id, categorySpots: 2 })).rejects.toThrow("one of the site's neighbourhoods")
    await expect(plan({ categoryId: leslieville.id, categorySpots: 0 })).rejects.toThrow("between 1 and 100")
    // Another site's neighbourhood is not this site's.
    await expect(
      saveFeaturedPlan(
        beta.id,
        { kind: "property", name: "Theirs", priceCents: 100, currency: "cad", durationDays: 7, categoryId: leslieville.id, categorySpots: 1 },
        database
      )
    ).rejects.toThrow("one of the site's neighbourhoods")
  })
})

describe("an agent paying", () => {
  let wholePage: string
  let topOfLeslieville: string

  beforeEach(async () => {
    wholePage = (await plan()).id
    topOfLeslieville = (
      await plan({ name: "Top of Leslieville", priceCents: 1500, categoryId: leslieville.id, categorySpots: 1, durationDays: 14 })
    ).id
    await plan({ name: "Top of the Annex", priceCents: 1500, categoryId: annex.id, categorySpots: 1, durationDays: 14 })
    // A listing plan and a deal plan on the same site, which a property is never offered.
    await saveFeaturedPlan(world.alpha.id, { name: "One week", priceCents: 1500, currency: "cad", durationDays: 7, active: true }, world.database)
    await saveFeaturedPlan(
      world.alpha.id,
      { kind: "deal", name: "A deal", priceCents: 1500, currency: "cad", durationDays: 7, active: true },
      world.database
    )
  })

  it("is offered the page's plans and its own neighbourhood's, for a property of theirs that is up", async () => {
    const { database, alpha, agent, stranger } = world
    const id = await agentProperty({ neighbourhoodId: leslieville.id })
    const offer = await propertyFeaturedPurchaseState(agent.id, id, database)
    expect(offer).toMatchObject({ active: false, problem: null })
    expect(offer.plans.map((each) => [each.name, each.spotsLeft])).toEqual(
      expect.arrayContaining([
        ["Featured, 30 days", null],
        ["Top of Leslieville", 1],
      ])
    )
    expect(offer.plans).toHaveLength(2)

    // Somebody else's, and an admin's own, are not theirs to feature.
    await expect(propertyFeaturedPurchaseState(stranger.id, id, database)).rejects.toThrow("not one of yours")
    const admins = await activeProperty(world, house({ title: "An admin's" }), ago(60))
    await expect(propertyFeaturedPurchaseState(agent.id, admins, database)).rejects.toThrow("not one of yours")
    await expect(
      createPropertyFeaturedCheckout({ id: agent.id, email: agent.email }, { propertyId: admins, planId: wholePage }, database, fakeStripe().client)
    ).rejects.toThrow("not one of yours")

    // Ended, it says why and sells nothing.
    await markRealEstateEnded(alpha.id, id, { how: "down", by: "poster" }, database)
    expect((await propertyFeaturedPurchaseState(agent.id, id, database)).problem).toContain("up on the site")
    await expect(
      createPropertyFeaturedCheckout({ id: agent.id, email: agent.email }, { propertyId: id, planId: wholePage }, database, fakeStripe().client)
    ).rejects.toThrow("up on the site")
  })

  it("comes first with the tag once paid, and the admin sees who paid what", async () => {
    const { database, alpha, agent } = world
    const id = await agentProperty({ title: "Agent's house" })
    await activeProperty(world, house({ title: "Newer" }), new Date(Date.now() + 1000))
    expect((await page())[0]).toEqual(["Newer", false])

    expect(await pay(id, wholePage)).toMatchObject({ kind: "property" })
    expect(await page()).toEqual([
      ["Agent's house", true],
      ["Newer", false],
    ])
    expect((await propertyFeaturedPurchaseState(agent.id, id, database)).active).toBe(true)
    await expect(pay(id, wholePage)).rejects.toThrow("already featured")
    const mine = (await ownerPropertiesFor(agent.id, database)).properties[world.realty.id]!
    expect(mine[0]).toMatchObject({ id, featured: true })

    const { rows } = await featuredProperties(alpha.id, { spots: "running", limit: 50, offset: 0 }, database)
    expect(rows).toEqual([
      expect.objectContaining({
        kind: "paid",
        propertyId: id,
        plan: "Featured, 30 days",
        neighbourhood: null,
        running: true,
        amount: 4000,
        currency: "cad",
        buyerEmail: "agent@harbour.test",
      }),
    ])
    expect((await propertyFeaturedState(alpha.id, id, database)).paid).toMatchObject({ plan: "Featured, 30 days", neighbourhood: null })
    // The Listings dashboard's Featured listings and the plans window count it too.
    const overview = await featuredAdminOverview(alpha.id, {}, database)
    expect(overview.entitlements[0]).toMatchObject({ kind: "property", propertyId: id, title: "Agent's house" })
    expect(overview.spotsTaken[wholePage]).toBe(1)
  })

  it("ends with its days or its property, whichever is first", async () => {
    const { database, alpha, admin } = world
    const id = await agentProperty({ title: "Agent's house" })
    await pay(id, wholePage)
    const spot = async () => (await database.select().from(directoryFeaturedEntitlements))[0]!
    const bought = await spot()
    // Thirty days were paid for, and the property has more days than that left.
    expect(Math.round((bought.paidEndsAt!.getTime() - bought.startsAt.getTime()) / DAY_MS)).toBe(30)
    expect(bought.endsAt).toEqual(bought.paidEndsAt)
    expect(await fitPropertySpots(database)).toBe(0)

    await markRealEstateEnded(alpha.id, id, { how: "done", showAsEnded: true, by: "poster" }, database)
    // Off the page at once, before the background step has run.
    expect(await page()).toEqual([])
    expect(await fitPropertySpots(database)).toBe(1)
    const ended = await spot()
    expect(ended.endsAt.getTime()).toBeLessThan(ended.paidEndsAt!.getTime())
    expect(ended.endsAt).toEqual((await propertyRow(database, id))!.endedAt)
    expect((await featuredProperties(alpha.id, { spots: "running", limit: 50, offset: 0 }, database)).rows).toEqual([])
    // Still there under "Ended ones too", for the record of what was paid.
    expect((await featuredProperties(alpha.id, { spots: "all", limit: 50, offset: 0 }, database)).rows).toEqual([
      expect.objectContaining({
        kind: "paid",
        running: false,
        propertyUp: false,
        endedWords: "Its property ended",
        endedAt: ended.endsAt,
        amount: 4000,
      }),
    ])
    await expect(stopFeaturingProperty(alpha.id, { kind: "paid", id: ended.id }, admin.id, database)).resolves.toBeUndefined()
  })

  it("leads a neighbourhood's page only, with a neighbourhood's plan", async () => {
    const { database, alpha } = world
    const id = await agentProperty({ title: "In Leslieville", neighbourhoodId: leslieville.id })
    await activeProperty(world, house({ title: "Newer in Leslieville", neighbourhoodId: leslieville.id }), new Date(Date.now() + 1000))
    await pay(id, topOfLeslieville)

    // The whole Real estate page is not what was bought.
    expect(await page()).toEqual([
      ["Newer in Leslieville", false],
      ["In Leslieville", false],
    ])
    expect(await page({ area: leslieville.slug })).toEqual([
      ["In Leslieville", true],
      ["Newer in Leslieville", false],
    ])
    const { rows } = await featuredProperties(alpha.id, { spots: "running", limit: 50, offset: 0 }, database)
    expect(rows[0]).toMatchObject({ plan: "Top of Leslieville", neighbourhood: "Leslieville", running: true })
    expect((await featuredAdminOverview(alpha.id, {}, database)).spotsTaken[topOfLeslieville]).toBe(1)

    // Moved to another neighbourhood, it leads neither page, and the dashboard says so.
    await updateRealEstate(alpha.id, id, { neighbourhoodId: annex.id }, database)
    expect(await page({ area: annex.slug })).toEqual([["In Leslieville", false]])
    expect((await featuredProperties(alpha.id, { spots: "all", limit: 50, offset: 0 }, database)).rows).toEqual([
      expect.objectContaining({ running: false, endedWords: "The property is no longer in Leslieville", endedAt: null }),
    ])
  })

  it("holds the last spot when two properties go for it at once", async () => {
    const { database, agent } = world
    const first = await agentProperty({ title: "First", neighbourhoodId: leslieville.id })
    const second = await agentProperty({ title: "Second", neighbourhoodId: leslieville.id })
    const stripe = fakeStripe()
    const buyer = { id: agent.id, email: agent.email }
    const tries = await Promise.allSettled([
      createPropertyFeaturedCheckout(buyer, { propertyId: first, planId: topOfLeslieville }, database, stripe.client),
      createPropertyFeaturedCheckout(buyer, { propertyId: second, planId: topOfLeslieville }, database, stripe.client),
    ])
    expect(tries.map((each) => each.status).sort()).toEqual(["fulfilled", "rejected"])
    const refused = tries.find((each) => each.status === "rejected") as PromiseRejectedResult
    expect(String(refused.reason)).toContain("Every featured spot on Leslieville is taken")
    expect(await database.select().from(directoryFeaturedCheckouts)).toHaveLength(1)

    // The one still paying holds the spot, so the plan shows none left.
    const loser = tries[0]!.status === "rejected" ? first : second
    const offer = await propertyFeaturedPurchaseState(agent.id, loser, database)
    expect(offer.plans.find((each) => each.name === "Top of Leslieville")!.spotsLeft).toBe(0)
  })

  it("is refused for a property that is not in the plan's neighbourhood", async () => {
    const { database, agent } = world
    const id = await agentProperty({ neighbourhoodId: annex.id })
    await expect(
      createPropertyFeaturedCheckout({ id: agent.id, email: agent.email }, { propertyId: id, planId: topOfLeslieville }, database, fakeStripe().client)
    ).rejects.toThrow("is not in Leslieville")
  })

  it("stops counting once the agent no longer looks after the listing", async () => {
    const { database, alpha, agent, claimId } = world
    const id = await agentProperty({ title: "Agent's house" })
    await pay(id, wholePage)
    expect(await page()).toEqual([["Agent's house", true]])

    await database.update(directoryClaims).set({ status: "rejected" }).where(eq(directoryClaims.id, claimId))
    expect(await page()).toEqual([["Agent's house", false]])
    // The dashboard says what the page does: the spot is not running, and why.
    expect((await featuredProperties(alpha.id, { spots: "running", limit: 50, offset: 0 }, database)).rows).toEqual([])
    expect((await realEstateCounts(alpha.id, database)).tabs.featured).toBe(0)
    expect((await propertyFeaturedState(alpha.id, id, database)).paid).toBeNull()
    expect((await featuredProperties(alpha.id, { spots: "all", limit: 50, offset: 0 }, database)).rows).toEqual([
      expect.objectContaining({
        running: false,
        propertyUp: true,
        endedWords: "Its agent no longer looks after the listing",
        endedAt: null,
      }),
    ])
    await expect(propertyFeaturedPurchaseState(agent.id, id, database)).rejects.toThrow("not one of yours")
  })

  it("is ended by an admin of its own site, with no refund", async () => {
    const { database, alpha, admin } = world
    const id = await agentProperty({ title: "Agent's house" })
    await pay(id, wholePage)
    const [spot] = await database.select().from(directoryFeaturedEntitlements)
    const outsider = await insertUser(database, { email: "admin@beta.test" })
    await expect(stopFeaturingProperty(world.beta.id, { kind: "paid", id: spot!.id }, outsider.id, database)).rejects.toThrow()
    expect(await page()).toEqual([["Agent's house", true]])

    await stopFeaturingProperty(alpha.id, { kind: "paid", id: spot!.id }, admin.id, database)
    expect(await page()).toEqual([["Agent's house", false]])
    const [revoked] = await database.select().from(directoryFeaturedEntitlements).where(eq(directoryFeaturedEntitlements.id, spot!.id))
    expect(revoked).toMatchObject({ status: "revoked", revokedByUserId: admin.id })
    // The property is still up, and the row gives the day an admin ended the spot, not the day paid to.
    expect((await featuredProperties(alpha.id, { spots: "all", limit: 50, offset: 0 }, database)).rows).toEqual([
      expect.objectContaining({ running: false, propertyUp: true, endedWords: "An admin ended it", endedAt: revoked!.revokedAt }),
    ])
    expect((await propertyFeaturedState(alpha.id, id, database)).paid).toBeNull()
  })

  it("stops a delete while a payment is open, and clears one that expired", async () => {
    const { database, alpha, agent } = world
    const id = await agentProperty()
    const stripe = fakeStripe()
    await createPropertyFeaturedCheckout({ id: agent.id, email: agent.email }, { propertyId: id, planId: wholePage }, database, stripe.client)
    await expect(prepareFeaturedPropertiesForDeletion(alpha.id, [id], database, stripe.client)).rejects.toThrow(
      "A featured checkout is still open."
    )
    stripe.expireAll()
    await prepareFeaturedPropertiesForDeletion(alpha.id, [id], database, stripe.client)
    expect(await database.select().from(directoryFeaturedCheckouts)).toEqual([])
    expect((await deleteRealEstate(alpha.id, [id], database)).done).toEqual([id])
  })

  it("goes with its property when the property is deleted", async () => {
    const { database, alpha } = world
    const id = await agentProperty()
    await pay(id, wholePage)
    expect((await deleteRealEstate(alpha.id, [id], database)).done).toEqual([id])
    expect(await database.select().from(directoryFeaturedEntitlements)).toEqual([])
  })
})
