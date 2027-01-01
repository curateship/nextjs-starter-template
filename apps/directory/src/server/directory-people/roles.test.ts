import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { sectionsFor } from "@/lib/directory/custom-fields"
import { createCustomSection, listCustomSections, updateCustomSection } from "@/server/directory/custom-sections"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { saveSiteOrder } from "@/server/directory/site-order"
import { copyDirectoryWorkspace } from "@/server/directory/workspace-copy"
import { mergeListings } from "@/server/directory/duplicates"
import { changePeople, findPerson, listPeople } from "@/server/directory-people/people"
import {
  createPeopleRole,
  deletePeopleRoles,
  listPeopleRoles,
  peopleRoleDeleteImpact,
  updatePeopleRole,
} from "@/server/directory-people/roles"
import { directoryPeopleRoles, directoryPersonClaims, directoryPersonEdits, directoryPersonSuggestions } from "@/server/directory-people/schema"
import { addPerson, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import { insertWorkspace } from "@/server/test-support"

let world: PeopleWorld
beforeEach(async () => {
  world = await peopleWorld()
})
afterAll(closePeopleWorld)

describe("roles", () => {
  it("guesses the name for many and an address, and refuses a second of the same name", async () => {
    await createPeopleRole(world.alpha, { name: "Bakery owner", color: "amber" }, world.database)
    const roles = await listPeopleRoles(world.alpha, world.database)
    expect(roles.map((role) => [role.name, role.pluralName, role.slug])).toEqual([
      ["Dentist", "Dentists", "dentists"],
      ["Chef", "Chefs", "chefs"],
      ["Bakery owner", "Bakery owners", "bakery-owners"],
    ])
    await expect(createPeopleRole(world.alpha, { name: "dentist", color: "blue" }, world.database)).rejects.toThrow("already has a role")
  })

  it("forwards a changed address, and keeps to its own site", async () => {
    await updatePeopleRole(world.alpha, world.dentist, { slug: "family-dentists" }, world.database)
    expect(await currentAddressFor(world.alpha, "person-role", "dentists", world.database)).toBe("family-dentists")
    await expect(updatePeopleRole(world.beta, world.dentist, { name: "Mine" }, world.database)).rejects.toThrow("no longer exists")
    await saveSiteOrder(directoryPeopleRoles, world.alpha, [world.chef, world.betaDentist, world.dentist], world.database)
    expect((await listPeopleRoles(world.alpha, world.database)).map((role) => role.name)).toEqual(["Chef", "Dentist"])
  })

  it("counts who loses a role before it goes, and leaves them up with none", async () => {
    const both = await addPerson(world, "Both Roles", { roleIds: [world.dentist, world.chef] })
    const one = await addPerson(world, "One Role")
    expect(await peopleRoleDeleteImpact(world.alpha, [world.dentist], world.database)).toEqual({ people: 2, leftWithNone: 1 })
    await deletePeopleRoles(world.alpha, [world.dentist], world.database)
    expect(await findPerson(world.alpha, one.id, world.database)).toMatchObject({ status: "published", roles: [] })
    expect((await findPerson(world.alpha, both.id, world.database))?.roles.map((role) => role.name)).toEqual(["Chef"])
    const { people } = await listPeople(world.alpha, { tab: "published", gap: "role" }, world.database)
    expect(people.map((person) => person.name)).toEqual(["One Role"])
  })

  it("sets a main role on many without losing the others", async () => {
    const { id } = await addPerson(world, "Anna Lee")
    const done = await addPerson(world, "Sam Cho", { roleIds: [world.chef] })
    const result = await changePeople(world.alpha, [id, done.id], { kind: "role", roleId: world.chef }, world.database)
    expect(result).toMatchObject({ done: [id], same: [done.id], kept: [] })
    expect((await findPerson(world.alpha, id, world.database))?.roles.map((role) => role.name)).toEqual(["Chef", "Dentist"])
    await expect(
      changePeople(world.alpha, [id], { kind: "role", roleId: world.betaDentist }, world.database)
    ).rejects.toThrow("no longer exists")
  })
})

describe("fields for a role", () => {
  const field = { id: "f1", key: "", label: "Takes new patients", type: "toggle" }

  it("shows a field to the roles it is for, and keeps a deleted role's field for nobody", async () => {
    const section = await createCustomSection(world.alpha, { name: "Practice", kind: "person" }, world.database)
    await updateCustomSection(
      world.alpha,
      section.id,
      { fields: [{ ...field, roles: [world.dentist], card: true }, { id: "f2", key: "", label: "Languages", type: "text" }] },
      world.database
    )
    const sections = await listCustomSections(world.alpha, world.database, "person")
    const labels = (roles: string[]) => sectionsFor(sections, roles).flatMap((each) => each.fields.map((one) => one.label))
    expect(labels([world.dentist])).toEqual(["Takes new patients", "Languages"])
    expect(labels([world.chef])).toEqual(["Languages"])
    expect(labels([])).toEqual(["Languages"])
    expect(sections[0]?.fields[0]).toMatchObject({ card: true, roles: [world.dentist] })
  })

  it("never lets a listing's field be for a role", async () => {
    const section = await createCustomSection(world.alpha, { name: "Wine", kind: "listing" }, world.database)
    const saved = await updateCustomSection(world.alpha, section.id, { fields: [{ ...field, roles: [world.dentist], card: true }] }, world.database)
    expect(saved.fields[0]).not.toHaveProperty("roles")
    expect(saved.fields[0]).not.toHaveProperty("card")
  })
})

describe("a copied site and merged listings", () => {
  it("brings the roles and the fields, each for the copy's own role, and nobody", async () => {
    await addPerson(world, "Anna Lee")
    const section = await createCustomSection(world.alpha, { name: "Practice", kind: "person" }, world.database)
    await updateCustomSection(
      world.alpha,
      section.id,
      { fields: [{ id: "f1", key: "", label: "Takes new patients", type: "toggle", roles: [world.dentist] }] },
      world.database
    )
    const copy = await insertWorkspace(world.database, { name: "Copy" })
    await copyDirectoryWorkspace({
      sourceWorkspaceId: world.alpha,
      newWorkspaceId: copy.id,
      choices: [],
      database: world.database,
    })
    const roles = await listPeopleRoles(copy.id, world.database)
    expect(roles.map((role) => [role.name, role.peopleCount])).toEqual([
      ["Dentist", 0],
      ["Chef", 0],
    ])
    const [copied] = await listCustomSections(copy.id, world.database, "person")
    expect(copied?.fields[0]?.roles).toEqual([roles[0]?.id])
    expect((await listPeople(copy.id, { tab: "published" }, world.database)).total).toBe(0)
  })

  it("shows one answer on a role's card: the one saved last, whichever section it is in", async () => {
    const { alpha, database, dentist, chef } = world
    const field = (label: string, roles?: string[]) => ({ id: label, label, type: "text", card: true, ...(roles ? { roles } : {}) })
    const first = await createCustomSection(alpha, { name: "One", kind: "person" }, database)
    const second = await createCustomSection(alpha, { name: "Two", kind: "person" }, database)
    const ticked = async () =>
      (await listCustomSections(alpha, database, "person")).flatMap((section) =>
        section.fields.flatMap((each) => (each.type !== "repeater" && each.card ? [each.label] : []))
      )
    await updateCustomSection(alpha, first.id, { fields: [field("Years", [chef]), field("Kitchen", [chef]), field("School", [dentist])] }, database)
    expect(await ticked()).toEqual(["Years", "School"])
    await updateCustomSection(alpha, second.id, { fields: [field("Cuisine", [chef])] }, database)
    expect(await ticked()).toEqual(["School", "Cuisine"])
    await updateCustomSection(alpha, second.id, { fields: [field("Anybody")] }, database)
    expect(await ticked()).toEqual(["Anybody"])
  })

  it("moves the people to the listing that stays, each once", async () => {
    const both = await addPerson(world, "Both Places", { places: [{ listingId: world.smile.id }, { listingId: world.bistro.id }] })
    const one = await addPerson(world, "One Place", { places: [{ listingId: world.bistro.id }] })
    await mergeListings(world.alpha, { keepId: world.smile.id, mergeId: world.bistro.id }, world.admin.id, world.database)
    for (const { id } of [both, one]) {
      expect((await findPerson(world.alpha, id, world.database))?.places.map((place) => place.name)).toEqual(["Bright Smile Dental"])
    }
  })

  it("keeps what waits on somebody's page pointing at the listing that stays", async () => {
    const { alpha, database, admin, smile, bistro } = world
    const { id: personId } = await addPerson(world, "Ada Lovelace")
    const at = new Date()
    const both = { workspaceId: alpha, contactEmail: "ada@people.test", createdAt: at, updatedAt: at }
    const [claim] = await database
      .insert(directoryPersonClaims)
      .values({ ...both, id: "claim", personId, userId: admin.id, status: "approved", provedByListingId: bistro.id })
      .returning()
    await database.insert(directoryPersonSuggestions).values({ ...both, id: "sent", firstName: "Nia", listingId: bistro.id })
    await database.insert(directoryPersonEdits).values({
      id: "edit",
      workspaceId: alpha,
      personId,
      claimId: claim!.id,
      changes: { places: [{ listingId: bistro.id, name: "", address: "" }] },
      createdAt: at,
      updatedAt: at,
    })
    await mergeListings(alpha, { keepId: smile.id, mergeId: bistro.id }, admin.id, database)
    expect((await database.select().from(directoryPersonClaims))[0]?.provedByListingId).toBe(smile.id)
    expect((await database.select().from(directoryPersonSuggestions))[0]?.listingId).toBe(smile.id)
    expect((await database.select().from(directoryPersonEdits))[0]?.changes).toMatchObject({ places: [{ listingId: smile.id }] })
  })
})
