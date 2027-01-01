import type Stripe from "stripe"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { createPersonClaim, listPersonClaims, reviewPersonClaim, verifyPersonClaim } from "@/server/directory-people/claims"
import { countFeaturedPeople, featuredPeople, personFeaturedState, setPersonFeatured, stopFeaturingPerson } from "@/server/directory-people/featured-people"
import { deletePeople, takePersonOffLists } from "@/server/directory-people/people"
import { readPeoplePage } from "@/server/directory-people/public"
import { addPerson, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import {
  activateFeaturedSession,
  createPersonFeaturedCheckout,
  personFeaturedPurchaseState,
  personSpotEndsAt,
  saveFeaturedPlan,
} from "@/server/directory/featured"
import { siteById } from "@/server/directory/public"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { insertUser } from "@/server/test-support"

/** Featured people (task people/01, Part 55). It runs on the real clock, which a paid spot's start and end are read against. */

let world: PeopleWorld
let ada: Awaited<ReturnType<typeof insertUser>>
beforeEach(async () => {
  world = await peopleWorld()
  ada = await insertUser(world.database)
  await setPageVisibility(world.alpha, { path: "/people", visibility: "everyone" }, world.database)
})
afterAll(closePeopleWorld)

const plan = (site = world.alpha) =>
  saveFeaturedPlan(site, { kind: "person", name: "Top spot, 30 days", priceCents: 2000, currency: "cad", durationDays: 30, active: true }, world.database)

async function claimed(name: string) {
  const { database, alpha, admin } = world
  const person = await addPerson(world, name)
  await verifyPersonClaim((await createPersonClaim(alpha, person.id, ada.id, { contactEmail: ada.email }, database)).token, database)
  const [claim] = (await listPersonClaims(alpha, { status: "pending_review" }, database)).claims
  await reviewPersonClaim(alpha, claim!.id, { decision: "approve", reviewerId: admin.id }, database)
  return person
}

/** Stripe's checkout, kept in memory. `pay` finishes it as the webhook would. */
function checkout(personId: string, planId: string) {
  let metadata: Stripe.Metadata = {}
  const client = {
    async create(params: Stripe.Checkout.SessionCreateParams) {
      metadata = params.metadata as Stripe.Metadata
      return { id: `cs_test_${personId}`, url: "https://checkout.stripe.test/person", status: "open", payment_status: "unpaid", metadata } as unknown as Stripe.Checkout.Session
    },
    async retrieve() {
      return { id: `cs_test_${personId}`, status: "open", payment_status: "unpaid", metadata } as unknown as Stripe.Checkout.Session
    },
  }
  return {
    start: () => createPersonFeaturedCheckout({ id: ada.id, email: ada.email }, { personId, planId }, world.database, client),
    pay: () =>
      activateFeaturedSession(
        ada.id,
        {
          id: `cs_test_${personId}`,
          payment_status: "paid",
          payment_intent: `pi_${personId}`,
          amount_total: Number(metadata.priceCents),
          currency: "cad",
          metadata,
        },
        world.database
      ),
  }
}

/** The People page's plain list, as [name, featured]. */
async function order() {
  const { database, alpha } = world
  clearPublicDirectoryCache(alpha)
  const site = (await siteById(alpha, database))!
  const page = await readPeoplePage(site, { sort: "name" }, { directoryOpen: true }, null, database, new Date())
  return page!.people.map((each) => [each.name, each.featured])
}

describe("the admin's free switch", () => {
  it("puts somebody first with the tag, and only while they are on the site", async () => {
    const { database, alpha, beta, admin } = world
    await addPerson(world, "Amy Able")
    const zed = await addPerson(world, "Zed Zulu")
    const draft = await addPerson(world, "Dee Draft", { status: "draft" })
    expect((await order()).map(([name]) => name)).toEqual(["Amy Able", "Zed Zulu"])
    await setPersonFeatured(alpha, zed.id, true, database)
    expect(await order()).toEqual([
      ["Zed Zulu", true],
      ["Amy Able", false],
    ])
    await expect(setPersonFeatured(alpha, draft.id, true, database)).rejects.toThrow("Only somebody on the site")
    await expect(setPersonFeatured(beta, zed.id, true, database)).rejects.toThrow()
    expect(await countFeaturedPeople(alpha, database)).toBe(1)
    await stopFeaturingPerson(alpha, { kind: "admin", id: zed.id }, admin.id, database)
    expect(await countFeaturedPeople(alpha, database)).toBe(0)
  })
})

describe("a paid spot", () => {
  it("can be bought only by whoever looks after the page", async () => {
    const { database } = world
    const { id: planId } = await plan()
    const other = await addPerson(world, "Olu Other")
    await expect(personFeaturedPurchaseState(ada.id, other.id, database)).rejects.toThrow()
    await expect(checkout(other.id, planId).start()).rejects.toThrow()
    const mine = await claimed("Ada Lovelace")
    expect(await personFeaturedPurchaseState(ada.id, mine.id, database)).toMatchObject({ active: false, problem: null, plans: [{ id: planId }] })
  })

  it("runs its days, leads the list, and ends with no refund when they leave the lists", async () => {
    const { database, alpha, admin } = world
    const { id: planId } = await plan()
    await addPerson(world, "Amy Able")
    const mine = await claimed("Zoe Zed")
    const spot = checkout(mine.id, planId)
    await spot.start()
    expect(await order()).toContainEqual(["Zoe Zed", false])
    // Money may be on its way, so the page can't go yet.
    await expect(deletePeople(alpha, [mine.id], database)).rejects.toThrow()
    await spot.pay()
    expect(await order()).toEqual([
      ["Zoe Zed", true],
      ["Amy Able", false],
    ])
    const state = await personFeaturedState(alpha, mine.id, database)
    expect(state).toMatchObject({ on: false, paid: { plan: "Top spot, 30 days" } })
    expect(Math.round((state.paid!.endsAt.getTime() - Date.now()) / 86_400_000)).toBe(30)
    expect(await personSpotEndsAt(alpha, mine.id, database)).toEqual(state.paid!.endsAt)

    await takePersonOffLists(alpha, mine.id, "moved", admin.id, database)
    expect(await personSpotEndsAt(alpha, mine.id, database)).toBeNull()
    expect(await countFeaturedPeople(alpha, database)).toBe(0)
    const all = await featuredPeople(alpha, { spots: "all", limit: 10, offset: 0 }, database)
    expect(all.rows).toMatchObject([{ kind: "paid", running: false, title: "Zoe Zed" }])
    expect(all.rows[0]!.endedWords).not.toBe("")
  })
})
