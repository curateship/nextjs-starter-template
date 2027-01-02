import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { decideRealEstate } from "@/server/real-estate/decisions"
import {
  changeOwnerRealEstate,
  endOwnerRealEstate,
  ownerPropertiesFor,
  postOwnerRealEstateAgain,
  sendOwnerRealEstate,
  withdrawOwnerRealEstate,
  type OwnerRealEstateSend,
} from "@/server/real-estate/owner-real-estate"
import { postingTermsFor } from "@/server/real-estate/posting-fee"
import {
  findRealEstate,
  getRealEstateRecord,
  realEstateTabCounts,
  updateRealEstate,
} from "@/server/real-estate/real-estate"
import { realEstateUnits } from "@/server/real-estate/schema"
import { readRealEstateSettings, saveRealEstateSettings } from "@/server/real-estate/settings"
import {
  activeProperty,
  agentSend,
  agentWorld,
  mailbox,
  propertyRow,
  type AgentWorld,
} from "@/server/real-estate/test-real-estate"

/**
 * Properties an agent posts (Parts 10 and 11): only at a listing whose Type is
 * ticked, only their own, and only an admin puts them up.
 */

const keys = vi.hoisted(() => ({ on: false }))
vi.mock("@/server/real-estate/settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/real-estate/settings")>()),
  // Whether Stripe keys are saved, which a test cannot have.
  paymentsReady: async () => keys.on,
}))

let world: AgentWorld
beforeEach(async () => {
  keys.on = false
  resetPublicDirectoryCacheForTests()
  world = await agentWorld()
})
afterEach(() => world.client.close())

const idOf = (result: OwnerRealEstateSend) => {
  if (result.outcome !== "sent") throw new Error(result.problem)
  return result.id
}
const problemOf = (result: OwnerRealEstateSend) => (result.outcome === "refused" ? result.problem : "")
const send = (overrides = {}, units = agentSend().units) =>
  sendOwnerRealEstate(world.agent.id, world.claimId, agentSend(overrides, units), world.database)
const decide = (id: string, approve: boolean, note = "") => {
  const mail = mailbox()
  return decideRealEstate(
    world.alpha,
    id,
    { approve, note, adminId: world.admin.id },
    { database: world.database, send: mail.send }
  ).then((answer) => ({ ...answer, mail: mail.sent }))
}
const card = async () => (await ownerPropertiesFor(world.agent.id, world.database)).properties[world.realty.id] ?? []
const unit = (name: string, rentCents: number) => ({
  name,
  rentCents,
  beds: 1,
  baths: 1,
  sizeSqft: 500,
  freeFrom: null,
  rented: false,
})

describe("an agent's new property", () => {
  it("waits for an admin, and goes up for its days at the approval", async () => {
    const { database, alpha, agent } = world
    const id = idOf(await send())
    expect(await findRealEstate(alpha.id, id, database)).toMatchObject({
      status: "waiting",
      source: "listing",
      ownerUserId: agent.id,
      consented: true,
      pays: false,
      brokerageName: "Harbour Realty Inc., Brokerage",
      agentTitle: "broker",
    })
    expect((await realEstateTabCounts(alpha.id, {}, database)).waiting).toBe(1)
    // The listing is who listed it, and the agent is who posted it.
    expect(await getRealEstateRecord(alpha.id, id, database)).toMatchObject({
      property: { lister: { name: "Harbour Realty" } },
      postedBy: { email: "agent@harbour.test" },
    })

    const answer = await decide(id, true)
    expect(answer).toMatchObject({ approved: true, unpaid: false, emailed: true })
    expect(answer.mail[0]).toMatchObject({ to: "agent@harbour.test", subject: "Brick house was approved" })
    expect((await propertyRow(database, id))!).toMatchObject({ status: "active" })
    await expect(decide(id, true)).rejects.toThrow()
  })

  it("is refused from a listing whose Type is not ticked, from another account, and with the page off", async () => {
    const { database, alpha, stranger, claimId } = world
    expect(problemOf(await sendOwnerRealEstate(stranger.id, claimId, agentSend(), database))).toContain("do not look after")

    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "off" }, database)
    expect(problemOf(await send())).toContain("switched off")
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "everyone" }, database)

    await saveRealEstateSettings(alpha.id, { posterTypeIds: [] }, database)
    expect(problemOf(await send())).toContain("does not take properties")
    expect((await realEstateTabCounts(alpha.id, {}, database)).waiting).toBe(0)
  })

  it("needs the brokerage, the title and the owner's consent that Ontario asks for", async () => {
    expect(problemOf(await send({ brokerageName: " " }))).toContain("brokerage")
    expect(problemOf(await send({ agentTitle: null }))).toContain("title")
    const noConsent = await sendOwnerRealEstate(
      world.agent.id,
      world.claimId,
      { ...agentSend(), consent: false },
      world.database
    )
    expect(problemOf(noConsent)).toContain("agreed in writing")
    expect(problemOf(await send({ priceCents: null }))).toContain("price")
  })

  it("can be a building, whose rent is its cheapest free unit's", async () => {
    const { database, alpha } = world
    const id = idOf(
      await send({ deal: "rent", title: "Quay lofts", priceCents: null }, [unit("204", 210_000), unit("305", 189_000)])
    )
    expect(await findRealEstate(alpha.id, id, database)).toMatchObject({
      priceCents: 189_000,
      units: [{ name: "204" }, { name: "305" }],
    })
    // Units belong to a rental.
    expect(problemOf(await send({ title: "House with units" }, [unit("1", 100_000)]))).not.toBe("")
  })

  it("warns the admin when another property is at the same address and unit", async () => {
    const { database, alpha } = world
    await saveRealEstateSettings(alpha.id, { freeProperties: 5 }, database)
    const first = idOf(await send({ unit: "3" }))
    const twin = idOf(await send({ title: "Same house again", address: "  48 sample AVE,  Toronto, ON M6J 1G3 ", unit: "3" }))
    const other = idOf(await send({ title: "The flat upstairs", unit: "4" }))
    expect((await getRealEstateRecord(alpha.id, twin, database))!.same).toMatchObject({ id: first, status: "waiting" })
    expect((await getRealEstateRecord(alpha.id, other, database))!.same).toBeNull()
    // It warns and stops nothing.
    expect((await decide(twin, true)).approved).toBe(true)
  })
})

describe("what it costs", () => {
  it("is free for the first two, said before the third is sent, and stops there while there is no price", async () => {
    const { database, alpha, realty } = world
    const who = { listingId: realty.id }
    expect(await postingTermsFor(alpha.id, who, "sale", database)).toEqual({ kind: "free" })
    idOf(await send({ title: "One", address: "1 Sample Ave, Toronto" }))
    idOf(await send({ title: "Two", address: "2 Sample Ave, Toronto" }))
    // No price: the listing stops at its free properties.
    expect(problemOf(await send({ title: "Three", address: "3 Sample Ave, Toronto" }))).toContain("the most this site allows")

    // A price, and Stripe keys: the third costs, and it says so first.
    await saveRealEstateSettings(alpha.id, { saleFeeCents: 4000 }, database)
    keys.on = true
    expect(await postingTermsFor(alpha.id, who, "sale", database)).toEqual({
      kind: "pays",
      feeCents: 4000,
      currency: "cad",
      nth: 3,
    })
    // A rental has no price of its own yet.
    expect((await postingTermsFor(alpha.id, who, "rent", database)).kind).toBe("full")
    const third = await send({ title: "Three", address: "3 Sample Ave, Toronto" })
    expect(third).toMatchObject({ outcome: "sent", terms: { kind: "pays", nth: 3 } })

    // Approved, it waits for the payment at the price it was approved at.
    const answer = await decide(idOf(third), true)
    expect(answer).toMatchObject({ approved: true, unpaid: true })
    expect(answer.mail[0]!.lines.join(" ")).toContain("It costs $40")
    expect(answer.mail[0]!.action).toMatchObject({ label: "Pay and put it up" })
    await saveRealEstateSettings(alpha.id, { saleFeeCents: 9000 }, database)
    expect(await propertyRow(database, idOf(third))).toMatchObject({ status: "unpaid", feeCents: 4000, feeCurrency: "cad" })
  })

  it("keeps each site's Types and prices to itself", async () => {
    const { database, alpha, beta, typeId } = world
    // Beta cannot tick Alpha's Type.
    await saveRealEstateSettings(beta.id, { posterTypeIds: [typeId], freeProperties: 5 }, database)
    expect(await readRealEstateSettings(beta.id, database)).toMatchObject({ posterTypeIds: [], freeProperties: 5 })
    expect(await readRealEstateSettings(alpha.id, database)).toMatchObject({ posterTypeIds: [typeId], freeProperties: 2 })
  })
})

describe("a change to an active property", () => {
  it("waits beside it, changes nothing until it is approved, and adds no days", async () => {
    const { database, alpha, agent } = world
    const id = idOf(await send())
    await decide(id, true)
    const before = (await propertyRow(database, id))!

    const change = await changeOwnerRealEstate(agent.id, id, agentSend({ priceCents: 85_000_000 }), database)
    expect(change).toMatchObject({ outcome: "sent", kind: "change" })
    expect((await propertyRow(database, id))!.priceCents).toBe(89_900_000)
    expect((await card())[0]).toMatchObject({ id, status: "active", change: { status: "waiting" } })
    // One at a time.
    expect(problemOf(await changeOwnerRealEstate(agent.id, id, agentSend({ priceCents: 1 }), database))).toContain("still waiting")

    const answer = await decide(idOf(change), true)
    expect(answer).toMatchObject({ approved: true, change: true, propertyId: id })
    expect(answer.mail[0]!.subject).toBe("Your change to Brick house was approved")
    const after = (await propertyRow(database, id))!
    expect(after.priceCents).toBe(85_000_000)
    expect(after.endsAt!.getTime()).toBe(before.endsAt!.getTime())
    expect(await findRealEstate(alpha.id, idOf(change), database)).toBeNull()
  })

  it("says so when nothing is different, and a refused one leaves the property as it was", async () => {
    const { database, agent } = world
    const id = idOf(await send())
    await decide(id, true)
    expect(problemOf(await changeOwnerRealEstate(agent.id, id, agentSend(), database))).toContain("Nothing is different")

    const change = idOf(await changeOwnerRealEstate(agent.id, id, agentSend({ title: "Brick house, reduced" }), database))
    const answer = await decide(change, false, "Keep the title as it was.")
    expect(answer.mail[0]!.lines.join(" ")).toContain("Keep the title as it was.")
    // On the site their account is on, at the listing it was posted through.
    expect(answer.mail[0]!.action?.url).toBe(`${world.alpha.url}/my/business/properties?listing=${world.realty.id}`)
    expect((await propertyRow(database, id))!.title).toBe("Brick house")
    expect((await card())[0]).toMatchObject({ change: { status: "refused", note: "Keep the title as it was." } })
  })

  it("carries a building's whole list of units", async () => {
    const { database, alpha, agent } = world
    const rental = { deal: "rent" as const, title: "Quay lofts", priceCents: null }
    const id = idOf(await send(rental, [unit("204", 210_000), unit("305", 189_000)]))
    await decide(id, true)
    const next = agentSend(rental, [unit("204", 210_000), { ...unit("305", 189_000), rented: true }, unit("406", 250_000)])
    const change = idOf(await changeOwnerRealEstate(agent.id, id, next, database))
    await decide(change, true)
    expect(await findRealEstate(alpha.id, id, database)).toMatchObject({
      // The cheapest unit is rented now, so the rent is the next one's.
      priceCents: 210_000,
      units: [{ name: "204" }, { name: "305", rented: true }, { name: "406" }],
    })
  })
})

describe("withdrawing what waits", () => {
  const withdraw = (id: string, userId = world.agent.id) => withdrawOwnerRealEstate(userId, id, world.database)

  it("deletes a waiting property with its units, and only for the agent who sent it", async () => {
    const { database, stranger } = world
    const id = idOf(await send({ deal: "rent", title: "Quay lofts" }, [unit("204", 210_000)]))
    expect(await withdraw(id, stranger.id)).toMatchObject({ withdrawn: false })
    expect(await propertyRow(database, id)).toMatchObject({ status: "waiting" })

    expect(await withdraw(id)).toEqual({ withdrawn: true })
    expect(await propertyRow(database, id)).toBeUndefined()
    expect(await database.select().from(realEstateUnits)).toHaveLength(0)
    expect(await card()).toHaveLength(0)
    // Clicked twice, the second finds nothing.
    expect(await withdraw(id)).toMatchObject({ withdrawn: false })
  })

  it("drops a waiting change and leaves the active property exactly as it was", async () => {
    const { database, agent } = world
    const id = idOf(await send())
    await decide(id, true)
    const before = await propertyRow(database, id)
    // Active with nothing waiting: there is nothing to take back, and it stays up.
    expect(await withdraw(id)).toMatchObject({ withdrawn: false })

    idOf(await changeOwnerRealEstate(agent.id, id, agentSend({ sizeSqft: 1500 }), database))
    expect((await card())[0]).toMatchObject({ change: { status: "waiting" } })
    expect(await withdraw(id)).toEqual({ withdrawn: true })
    expect((await card())[0]).toMatchObject({ status: "active", change: null })
    expect(await propertyRow(database, id)).toEqual(before)
    // The way is clear for another one.
    idOf(await changeOwnerRealEstate(agent.id, id, agentSend({ sizeSqft: 1600 }), database))
  })

  it("takes back nothing an admin has answered, whether approved, turned down or waiting for its payment", async () => {
    const { database, alpha } = world
    const refused = idOf(await send())
    await decide(refused, false, "Add the lot size.")
    expect(await withdraw(refused)).toMatchObject({ withdrawn: false })

    await saveRealEstateSettings(alpha.id, { saleFeeCents: 4000, freeProperties: 0 }, database)
    keys.on = true
    const unpaid = idOf(await send({ title: "Paid house", address: "5 Other St, Toronto" }))
    await decide(unpaid, true)
    expect(await propertyRow(database, unpaid)).toMatchObject({ status: "unpaid" })
    expect(await withdraw(unpaid)).toMatchObject({ withdrawn: false })
    expect(await propertyRow(database, unpaid)).toMatchObject({ status: "unpaid" })
  })

  it("never both withdraws and approves when the two come at once", async () => {
    const { database, agent } = world
    for (const first of ["withdraw", "approve"]) {
      const id = idOf(await send({ title: `House ${first}`, address: `${first} St, Toronto` }))
      const both = [() => withdraw(id), () => decide(id, true).catch(() => null)]
      const answers = await Promise.all((first === "withdraw" ? both : both.reverse()).map((each) => each()))
      const [taken, decision] = first === "withdraw" ? answers : answers.reverse()
      const row = await propertyRow(database, id)
      expect((taken as { withdrawn: boolean }).withdrawn).toBe(decision === null)
      expect(row?.status).toBe(decision === null ? undefined : "active")
    }
    // The same for a change: it is on the property, or it is gone.
    const id = idOf(await send({ title: "Changing house", address: "9 Change St, Toronto" }))
    await decide(id, true)
    const change = idOf(await changeOwnerRealEstate(agent.id, id, agentSend({ title: "Changed house" }), database))
    const [taken, decision] = await Promise.all([withdraw(id), decide(change, true).catch(() => null)])
    expect(taken.withdrawn).toBe(decision === null)
    expect((await propertyRow(database, id))!.title).toBe(decision === null ? "Changing house" : "Changed house")
  })
})

describe("the agent's own card", () => {
  it("fixes one that was not approved, ends one at once, and posts an ended one again", async () => {
    const { database, agent } = world
    const id = idOf(await send())
    await decide(id, false, "Add the lot size.")
    expect((await card())[0]).toMatchObject({ status: "refused", reviewNote: "Add the lot size." })
    expect(await changeOwnerRealEstate(agent.id, id, agentSend({ sizeSqft: 1500 }), database)).toMatchObject({
      outcome: "sent",
      id,
      kind: "new",
    })
    await decide(id, true)

    expect(await endOwnerRealEstate(agent.id, id, { how: "done", showAsEnded: true }, database)).toEqual({
      ended: true,
      reason: "sold",
    })
    expect((await card())[0]).toMatchObject({ status: "ended", endReason: "sold", showAsEnded: true })

    const again = idOf(await postOwnerRealEstateAgain(agent.id, id, "2099-01-05", database))
    expect(again).not.toBe(id)
    expect(await propertyRow(database, again)).toMatchObject({ status: "waiting", title: "Brick house" })
  })

  it("leaves an old address's forward alone until an admin approves it", async () => {
    const { database, alpha } = world
    // A property that moved from /real-estate/brick-house, so that address forwards to it.
    const moved = await activeProperty(world)
    await updateRealEstate(alpha.id, moved, { slug: "red-brick-house" }, database)
    const id = idOf(await send({ address: "77 Other St, Toronto" }))
    expect((await propertyRow(database, id))!.slug).toBe("brick-house")
    expect(await currentAddressFor(alpha.id, "property", "brick-house", database)).toBe("red-brick-house")
    await decide(id, true)
    expect(await currentAddressFor(alpha.id, "property", "brick-house", database)).toBeNull()
  })

  it("posts an ended one again with a picture an admin added to it", async () => {
    const { database, alpha, agent } = world
    const id = idOf(await send())
    await decide(id, true)
    // The admin's own photo, which the agent never uploaded.
    await updateRealEstate(alpha.id, id, { featuredImage: "/media/admins-photo.jpg" }, database)
    await endOwnerRealEstate(agent.id, id, { how: "down", showAsEnded: false }, database)

    const again = idOf(await postOwnerRealEstateAgain(agent.id, id, "2099-01-05", database))
    expect(await propertyRow(database, again)).toMatchObject({ status: "waiting", featuredImage: "/media/admins-photo.jpg" })
    // A property that is new still takes only the agent's own uploads.
    expect(
      problemOf(await send({ title: "Other house", address: "5 Other St, Toronto", featuredImage: "/media/admins-photo.jpg" }))
    ).toContain("not yours")
  })

  it("is nobody else's, and stays for a listing whose Type was unticked", async () => {
    const { database, alpha, agent, stranger, realty } = world
    const id = idOf(await send())
    await decide(id, true)
    expect(await ownerPropertiesFor(stranger.id, database)).toEqual({ properties: {}, mayPost: [], sites: {} })
    expect(await endOwnerRealEstate(stranger.id, id, { how: "down", showAsEnded: false }, database)).toMatchObject({
      ended: false,
    })
    expect(problemOf(await changeOwnerRealEstate(stranger.id, id, agentSend({ title: "Mine now" }), database))).not.toBe("")

    await saveRealEstateSettings(alpha.id, { posterTypeIds: [] }, database)
    const mine = await ownerPropertiesFor(agent.id, database)
    expect(mine.mayPost).toEqual([])
    expect(mine.properties[realty.id]).toHaveLength(1)
    expect(mine.sites[alpha.id]).toEqual({ on: true })
  })
})
