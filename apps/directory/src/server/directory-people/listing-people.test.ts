import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { categoryDeleteImpact, createCategory } from "@/server/directory/categories"
import { listingStatusCounts, listListings } from "@/server/directory/listings"
import { peopleAtEachListing } from "@/server/directory-people/cards"
import {
  linkPersonToListing,
  orderPeopleAtListing,
  peopleImpactForListings,
  peopleOfListing,
  unlinkPersonFromListing,
} from "@/server/directory-people/listing-people"
import { findPerson } from "@/server/directory-people/people"
import { peopleLike } from "@/server/directory-people/same-person"
import { saveDirectoryNeighbourhoodCategory } from "@/server/directory/settings"
import { addPerson, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"

let world: PeopleWorld
beforeEach(async () => {
  world = await peopleWorld()
})
afterAll(closePeopleWorld)

const at = (id: string) => ({ places: [{ listingId: id }] })
const here = async (site = world.alpha, listing = world.smile.id) => (await peopleOfListing(site, listing, world.database)).map((each) => each.name)

describe("the people at a listing", () => {
  it("go by the order of the Roles list and then by last name, until somebody drags them", async () => {
    const zoe = await addPerson(world, "Zoe Adams", { ...at(world.smile.id), roleIds: [world.chef] })
    const mo = await addPerson(world, "Mo Zed", at(world.smile.id))
    const ann = await addPerson(world, "Ann Baker", { ...at(world.smile.id), status: "draft" })
    expect(await here()).toEqual(["Ann Baker", "Mo Zed", "Zoe Adams"])
    await orderPeopleAtListing(world.alpha, world.smile.id, [zoe.id, mo.id, ann.id], world.database)
    expect(await here()).toEqual(["Zoe Adams", "Mo Zed", "Ann Baker"])
    // Visitors get the same order without the draft.
    const shown = await peopleAtEachListing(world.alpha, [world.smile.id], { limit: 8 }, world.database)
    expect(shown.get(world.smile.id)).toEqual({ ids: [zoe.id, mo.id], total: 2 })
    // Somebody added after that comes last.
    await addPerson(world, "Al Able", at(world.smile.id))
    expect(await here()).toEqual(["Zoe Adams", "Mo Zed", "Ann Baker", "Al Able"])
  })

  it("are linked once, at the end of their places, and taken off without being deleted", async () => {
    const { id } = await addPerson(world, "Mo Zed", at(world.bistro.id))
    await linkPersonToListing(world.alpha, world.smile.id, id, world.database)
    await linkPersonToListing(world.alpha, world.smile.id, id, world.database)
    expect((await findPerson(world.alpha, id, world.database))!.places.map((place) => place.name)).toEqual(["Harbour Bistro", "Bright Smile Dental"])
    await unlinkPersonFromListing(world.alpha, world.smile.id, id, world.database)
    expect((await findPerson(world.alpha, id, world.database))!.places.map((place) => place.name)).toEqual(["Harbour Bistro"])
  })

  it("never cross from one site to another", async () => {
    const { id } = await addPerson(world, "Mo Zed", at(world.smile.id))
    await expect(linkPersonToListing(world.alpha, world.betaPlace.id, id, world.database)).rejects.toThrow("That listing no longer exists.")
    await expect(linkPersonToListing(world.beta, world.betaPlace.id, id, world.database)).rejects.toThrow("That person no longer exists.")
    await unlinkPersonFromListing(world.beta, world.smile.id, id, world.database)
    expect(await here()).toEqual(["Mo Zed"])
    expect(await here(world.beta)).toEqual([])
  })
})

it("Nobody linked lists the places with no person, and a draft counts as somebody", async () => {
  await addPerson(world, "Ann Baker", { ...at(world.smile.id), status: "draft" })
  const { listings, total } = await listListings(world.alpha, { status: "published", nobodyLinked: true }, world.database)
  expect(listings.map((listing) => listing.title)).toEqual(["Harbour Bistro"])
  expect(total).toBe(1)
  expect((await listingStatusCounts(world.alpha, { nobodyLinked: true }, world.database)).published).toBe(1)
})

describe("what a delete warns about", () => {
  it("counts each person once, drafts included, and nobody on another site", async () => {
    const { alpha, beta, smile, bistro, database } = world
    await addPerson(world, "Both Places", { places: [{ listingId: smile.id }, { listingId: bistro.id }] })
    await addPerson(world, "Draft Person", { ...at(smile.id), status: "draft" })
    const counted = async (site: string, ids: string[]) => (await peopleImpactForListings(site, ids, database)).people
    expect(await counted(alpha, [smile.id, bistro.id])).toBe(2)
    expect(await counted(alpha, [bistro.id])).toBe(1)
    expect(await counted(beta, [smile.id])).toBe(0)
  })

  it("counts who serves a neighbourhood", async () => {
    const parent = await createCategory(world.alpha, { name: "Areas" }, world.database)
    const area = await createCategory(world.alpha, { name: "Riverdale", parentId: parent.id }, world.database)
    await saveDirectoryNeighbourhoodCategory(world.alpha, parent.id, world.database)
    await addPerson(world, "Private Chef", { areaIds: [area.id] })
    expect((await categoryDeleteImpact(world.alpha, area.id, world.database)).people).toBe(1)
    expect((await categoryDeleteImpact(world.alpha, parent.id, world.database)).people).toBe(0)
  })
})

describe("the same person warning", () => {
  it("matches the phone, the website or a very close name, other names included", async () => {
    await addPerson(world, "José Álvarez", { phone: "+1 (416) 555-0100", website: "https://www.jose.example/about", otherNames: [{ name: "Joe Alvarez", shown: false }] })
    const like = async (names: string[], rest = {}) => (await peopleLike(world.alpha, { names, ...rest }, null, world.database)).map((each) => each.matched)
    expect(await like(["Jose Alvarez"])).toEqual([["name"]])
    expect(await like(["Joe Alvarez"])).toEqual([["name"]])
    expect(await like(["Somebody Else"], { phone: "416 555 0100", website: "jose.example" })).toEqual([["phone", "website"]])
    expect(await like(["Jose"])).toEqual([])
    expect(await like(["Joan Alvarez"])).toEqual([])
    expect(await peopleLike(world.beta, { names: ["Jose Alvarez"] }, null, world.database)).toEqual([])
  })

  it("leaves the person being edited out", async () => {
    const { id } = await addPerson(world, "Mo Zed")
    expect(await peopleLike(world.alpha, { names: ["Mo Zed"] }, id, world.database)).toEqual([])
  })
})
