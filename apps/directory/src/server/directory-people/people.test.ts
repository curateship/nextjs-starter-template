import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { deleteListings } from "@/server/directory/listings"
import { currentAddressFor } from "@/server/directory/old-addresses"
import {
  changePeople,
  createPerson,
  deletePeople,
  duplicatePerson,
  findPerson,
  gapsOf,
  listPeople,
  matchingPersonIds,
  peopleFilterCounts,
  peopleStatusCounts,
  publishPerson,
  putPersonBack,
  takePersonOffLists,
  updatePerson,
} from "@/server/directory-people/people"
import { directoryPersonPlaces } from "@/server/directory-people/schema"
import { personFeaturedState } from "@/server/directory-people/featured-people"
import { peopleImpactForListings } from "@/server/directory-people/listing-people"
import { addPerson, AT, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import { customShellTrafficDailyFacts } from "@/server/schema"

let world: PeopleWorld
beforeEach(async () => {
  world = await peopleWorld()
})
afterAll(closePeopleWorld)

const names = async (query: Partial<Parameters<typeof listPeople>[1]> = {}, site = world.alpha) =>
  (await listPeople(site, { tab: "published", ...query }, world.database)).people.map((person) => person.name)

describe("a new person", () => {
  it("needs only a name, and starts as a draft", async () => {
    const { id } = await createPerson(world.alpha, { firstName: "Anna", lastName: "Lee" }, { userId: world.admin.id }, world.database)
    const person = await findPerson(world.alpha, id, world.database)
    expect(person).toMatchObject({ status: "draft", slug: "anna-lee", roles: [], places: [] })
    await expect(
      createPerson(world.alpha, { firstName: " ", lastName: "" }, { userId: world.admin.id }, world.database)
    ).rejects.toThrow("Add a first or last name.")
  })

  it("takes a listing or a typed place, and never another site's listing or role", async () => {
    const by = { userId: world.admin.id }
    const listed = await createPerson(
      world.alpha,
      { firstName: "Sam", lastName: "Cho", roleId: world.chef, place: { listingId: world.bistro.id } },
      by,
      world.database
    )
    expect(await findPerson(world.alpha, listed.id, world.database)).toMatchObject({
      roles: [{ name: "Chef" }],
      places: [{ name: "Harbour Bistro", listingId: world.bistro.id }],
    })
    const typed = await createPerson(
      world.alpha,
      { firstName: "Mo", lastName: "", place: { listingId: null, name: "Pop-up on King", address: "1 King St" } },
      by,
      world.database
    )
    expect(await findPerson(world.alpha, typed.id, world.database)).toMatchObject({
      slug: "mo",
      places: [{ name: "Pop-up on King", address: "1 King St", listingId: null }],
    })
    const cross = { firstName: "No", lastName: "Way" }
    await expect(createPerson(world.alpha, { ...cross, place: { listingId: world.betaPlace.id } }, by, world.database)).rejects.toThrow(
      "not on this site"
    )
    await expect(createPerson(world.alpha, { ...cross, roleId: world.betaDentist }, by, world.database)).rejects.toThrow(
      "That role no longer exists"
    )
  })

  it("never takes an address the site keeps for itself", async () => {
    const { slug } = await addPerson(world, "Role", { status: "draft" })
    expect(slug).toBe("role-2")
    const { id } = await addPerson(world, "Anna Lee")
    await expect(updatePerson(world.alpha, id, { slug: "share-image" }, world.database)).rejects.toThrow("keeps that address")
  })
})

describe("saving", () => {
  it("writes only what was sent, and keeps the search words in step with the names", async () => {
    const { id } = await addPerson(world, "Anna Lee", { nameBefore: "Dr.", nameAfter: "DDS", tagline: "Gentle" })
    await updatePerson(world.alpha, id, { otherNames: [{ name: "Annie Park", shown: false }] }, world.database)
    expect(await findPerson(world.alpha, id, world.database)).toMatchObject({ tagline: "Gentle", nameBefore: "Dr." })
    expect(await names({ search: "annie" })).toEqual(["Anna Lee"])
    // "Dr." and "DDS" are never searched.
    expect(await names({ search: "dds" })).toEqual([])
    await updatePerson(world.alpha, id, { firstName: "Hannah" }, world.database)
    expect(await names({ search: "hannah lee" })).toEqual(["Hannah Lee"])
  })

  it("starts a new photo with its own focus, and drops an unsafe link", async () => {
    const { id } = await addPerson(world, "Anna Lee", { photo: "/a.jpg", photoFocus: { x: 10, y: 20 } })
    await updatePerson(world.alpha, id, { photo: "/b.jpg", photoFocus: null, website: "javascript:alert(1)" }, world.database)
    expect(await findPerson(world.alpha, id, world.database)).toMatchObject({ photo: "/b.jpg", photoFocus: null, website: "" })
  })

  it("forwards an address that changed, and never lets a published person lose their last role here", async () => {
    const { id } = await addPerson(world, "Anna Lee")
    await updatePerson(world.alpha, id, { slug: "dr-anna-lee" }, world.database)
    expect(await currentAddressFor(world.alpha, "person", "anna-lee", world.database)).toBe("dr-anna-lee")
    expect(await currentAddressFor(world.beta, "person", "anna-lee", world.database)).toBeNull()
    await expect(updatePerson(world.alpha, id, { roleIds: [] }, world.database)).rejects.toThrow("needs a role")
    await expect(updatePerson(world.beta, id, { tagline: "Not yours" }, world.database)).rejects.toThrow("no longer exists")
  })

  it("keeps a place's row when the list is saved again, so a dragged order on the listing holds", async () => {
    const { id } = await addPerson(world, "Anna Lee", { places: [{ listingId: world.smile.id }, { listingId: world.bistro.id }] })
    await world.database
      .update(directoryPersonPlaces)
      .set({ listingPosition: 3 })
      .where(eq(directoryPersonPlaces.listingId, world.smile.id))
    const saved = await updatePerson(
      world.alpha,
      id,
      { places: [{ listingId: world.bistro.id }, { listingId: world.smile.id }, { listingId: world.smile.id }] },
      world.database
    )
    expect(saved.places.map((place) => place.name)).toEqual(["Harbour Bistro", "Bright Smile Dental"])
    const [row] = await world.database
      .select()
      .from(directoryPersonPlaces)
      .where(eq(directoryPersonPlaces.listingId, world.smile.id))
    expect(row).toMatchObject({ listingPosition: 3, position: 1 })
  })
})

describe("publishing and leaving the lists", () => {
  it("needs a role, and keeps the first day it was published", async () => {
    const { id } = await addPerson(world, "Anna Lee", { roleIds: [], status: "draft" })
    await expect(publishPerson(world.alpha, id, {}, world.database)).rejects.toThrow("Add a role first.")
    await updatePerson(world.alpha, id, { roleIds: [world.dentist] }, world.database)
    await publishPerson(world.alpha, id, {}, world.database, AT)
    await changePeople(world.alpha, [id], { kind: "status", status: "draft" }, world.database)
    await publishPerson(world.alpha, id, {}, world.database, new Date("2027-02-01T00:00:00Z"))
    expect((await findPerson(world.alpha, id, world.database))?.firstPublishedAt).toEqual(AT)
  })

  it("takes somebody off with a reason, changes the reason, and puts them back whole", async () => {
    const { id } = await addPerson(world, "Anna Lee", { phone: "416 555 0100" })
    await takePersonOffLists(world.alpha, id, "retired", world.admin.id, world.database, AT)
    await takePersonOffLists(world.alpha, id, "moved", world.admin.id, world.database)
    expect(await findPerson(world.alpha, id, world.database)).toMatchObject({
      status: "left",
      leftReason: "moved",
      leftAt: AT,
      phone: "416 555 0100",
    })
    expect(await names()).toEqual([])
    await expect(putPersonBack(world.beta, id, world.database)).rejects.toThrow()
    await putPersonBack(world.alpha, id, world.database)
    expect(await findPerson(world.alpha, id, world.database)).toMatchObject({ status: "published", leftReason: null, leftAt: null })
  })

  it("only takes published people off", async () => {
    const { id } = await addPerson(world, "Anna Lee", { status: "draft" })
    await expect(takePersonOffLists(world.alpha, id, "none", world.admin.id, world.database)).rejects.toThrow("Only somebody on the site")
  })

  it("says why some of many could not change", async () => {
    const ready = await addPerson(world, "Ready One", { status: "draft" })
    const bare = await addPerson(world, "No Role", { status: "draft", roleIds: [] })
    const up = await addPerson(world, "Already Up")
    const result = await changePeople(
      world.alpha,
      [ready.id, bare.id, up.id, "missing"],
      { kind: "status", status: "published" },
      world.database
    )
    expect(result).toEqual({
      done: [ready.id],
      same: [up.id],
      kept: [
        { id: bare.id, reason: "it has no role yet" },
        { id: "missing", reason: "it no longer exists" },
      ],
    })
  })
})

describe("the list", () => {
  it("sorts by last name, roles, places and views, and stays on its own site", async () => {
    const zoe = await addPerson(world, "Zoe Adams", { nameBefore: "Dr.", roleIds: [world.dentist], places: [{ listingId: world.bistro.id }] })
    await addPerson(world, "Adam Zed", { roleIds: [world.chef, world.dentist], places: [{ listingId: world.smile.id }] })
    await addPerson(world, "Beta Person", { site: world.beta })
    await world.database.insert(customShellTrafficDailyFacts).values([
      { workspaceId: world.alpha, day: "2026-12-29", dimension: "path", key: `/people/${zoe.slug}`, views: 9 },
      { workspaceId: world.beta, day: "2026-12-29", dimension: "path", key: "/people/adam-zed", views: 99 },
    ])
    expect(await names()).toEqual(["Zoe Adams", "Adam Zed"])
    expect(await names({ sort: "role" })).toEqual(["Adam Zed", "Zoe Adams"])
    expect(await names({ sort: "place" })).toEqual(["Adam Zed", "Zoe Adams"])
    expect(await names({ sort: "views" })).toEqual(["Zoe Adams", "Adam Zed"])
    expect(await names({ sort: "name", direction: "desc" })).toEqual(["Adam Zed", "Zoe Adams"])
    expect(await names({ roleId: world.dentist })).toEqual(["Zoe Adams", "Adam Zed"])
    expect(await names({ listingId: world.smile.id })).toEqual(["Adam Zed"])
    expect(await names({}, world.beta)).toEqual(["Beta Person"])
  })

  it("features several with one answer each, and nobody off the lists", async () => {
    const up = await addPerson(world, "Up There")
    const draft = await addPerson(world, "Draft Person", { status: "draft" })
    const theirs = await addPerson(world, "Beta Person", { site: world.beta, roleIds: [world.betaDentist] })
    const feature = (featured: boolean) =>
      changePeople(world.alpha, [up.id, draft.id, theirs.id], { kind: "featured", featured }, world.database)
    const on = await feature(true)
    expect(on).toMatchObject({ done: [up.id], same: [] })
    expect(on.kept.map((each) => each.id)).toEqual([draft.id, theirs.id])
    expect(await feature(false)).toMatchObject({ done: [up.id], same: [draft.id] })
    expect((await personFeaturedState(world.beta, theirs.id, world.database)).on).toBe(false)
  })

  it("finds who needs work, the same four gaps in SQL as on the open person", async () => {
    const words: WrittenPageNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] }
    const whole = await addPerson(world, "Whole Person", { photo: "/a.jpg", body: words })
    const bare = await addPerson(world, "Bare Person")
    const draft = await addPerson(world, "Draft Person", { status: "draft" })
    expect(await names({ gap: "any" })).toEqual(["Bare Person"])
    expect(await names({ gap: "photo" })).toEqual(["Bare Person"])
    expect(await names({ gap: "closed" })).toEqual([])
    expect(gapsOf((await findPerson(world.alpha, bare.id, world.database))!)).toEqual(["photo", "writeUp"])
    expect(gapsOf((await findPerson(world.alpha, whole.id, world.database))!)).toEqual([])
    expect((await listPeople(world.alpha, { tab: "draft", gap: "any" }, world.database)).total).toBe(0)
    expect(draft.id).toBeTruthy()
  })

  it("counts every tab by what the search and Filter leave", async () => {
    await addPerson(world, "Anna Lee")
    await addPerson(world, "Anna Kim", { status: "draft" })
    await addPerson(world, "Marco Diaz")
    await addPerson(world, "Anna Beta", { site: world.beta })
    expect(await peopleStatusCounts(world.alpha, {}, world.database)).toEqual({ published: 2, draft: 1, left: 0 })
    expect(await peopleStatusCounts(world.alpha, { search: "anna" }, world.database)).toEqual({ published: 1, draft: 1, left: 0 })
    expect(await peopleStatusCounts(world.alpha, { search: "anna", gap: "any" }, world.database)).toEqual({ published: 1, draft: 0, left: 0 })
  })
})

describe("copying and deleting", () => {
  it("copies everything but the photo, the views and the private email", async () => {
    const { id } = await addPerson(world, "Anna Lee", {
      photo: "/a.jpg",
      phone: "416 555 0100",
      privateEmail: "anna@private.test",
      places: [{ listingId: world.smile.id }],
    })
    const copy = await duplicatePerson(world.alpha, id, { userId: world.admin.id }, world.database)
    expect(await findPerson(world.alpha, copy.id, world.database)).toMatchObject({
      lastName: "Lee (copy)",
      status: "draft",
      photo: "",
      privateEmail: "",
      phone: "416 555 0100",
      roles: [{ name: "Dentist" }],
      places: [{ name: "Bright Smile Dental" }],
    })
  })

  it("keeps the person when their listing goes, and counts them first", async () => {
    const { id } = await addPerson(world, "Anna Lee", { places: [{ listingId: world.smile.id }] })
    expect(await peopleImpactForListings(world.alpha, [world.smile.id], world.database)).toEqual({ people: 1 })
    expect(await peopleImpactForListings(world.beta, [world.smile.id], world.database)).toEqual({ people: 0 })
    await deleteListings(world.alpha, [world.smile.id], world.database)
    expect(await findPerson(world.alpha, id, world.database)).toMatchObject({ places: [], status: "published" })
  })

  it("deletes only its own site's people", async () => {
    const { id } = await addPerson(world, "Anna Lee")
    expect(await deletePeople(world.beta, [id], world.database)).toEqual({ done: [], kept: [id] })
    expect(await deletePeople(world.alpha, [id], world.database)).toEqual({ done: [id], kept: [] })
    expect(await findPerson(world.alpha, id, world.database)).toBeNull()
  })
})

describe("Select and Filter over every page", () => {
  it("ticks this tab's people, and counts each role", async () => {
    const places = [{ listingId: world.bistro.id }]
    await addPerson(world, "Anna Lee", { roleIds: [world.chef], places })
    await addPerson(world, "Ben Cho", { roleIds: [world.chef], places })
    await addPerson(world, "Away Person", { site: world.beta })
    await addPerson(world, "Draft Person", { status: "draft" })
    const query = { tab: "published" as const }
    const shown = (await listPeople(world.alpha, query, world.database)).people
    expect((await matchingPersonIds(world.alpha, query, world.database)).sort()).toEqual(shown.map((person) => person.id).sort())
    const counts = await peopleFilterCounts(world.alpha, query, world.database)
    expect(counts.role[world.chef]).toBe((await listPeople(world.alpha, { ...query, roleId: world.chef }, world.database)).total)
  })
})
