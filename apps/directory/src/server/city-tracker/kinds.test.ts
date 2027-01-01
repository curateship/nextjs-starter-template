import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { TRACKER_SETTING_DEFAULTS } from "@/lib/city-tracker/tracker-settings"
import { sectionsFor } from "@/lib/directory/custom-fields"
import {
  createTrackerKind,
  deleteTrackerKinds,
  listTrackerKinds,
  updateTrackerKind,
} from "@/server/city-tracker/kinds"
import { cityTrackerKinds } from "@/server/city-tracker/schema"
import { findTrackerPlace, updateTrackerPlace } from "@/server/city-tracker/places"
import { readTrackerSettings, saveTrackerSettings } from "@/server/city-tracker/settings"
import { addPlace, AT, closeTrackerWorld, trackerWorld, type TrackerWorld } from "@/server/city-tracker/test-tracker"
import { createCustomSection, listCustomSections, updateCustomSection } from "@/server/directory/custom-sections"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { saveSiteOrder } from "@/server/directory/site-order"
import { copyDirectoryWorkspace } from "@/server/directory/workspace-copy"
import { insertWorkspace } from "@/server/test-support"

let world: TrackerWorld
beforeEach(async () => {
  world = await trackerWorld()
})
afterAll(closeTrackerWorld)

const names = async (site = world.alpha) => (await listTrackerKinds(site, world.database)).map((kind) => kind.name)

describe("kinds", () => {
  it("guesses the name for many and an address, and refuses a second of the same name", async () => {
    await createTrackerKind(world.alpha, { name: "Condo", icon: "building", color: "amber" }, world.database)
    const condo = (await listTrackerKinds(world.alpha, world.database)).at(-1)
    expect(condo).toMatchObject({ name: "Condo", pluralName: "Condos", slug: "condos", icon: "building", cardStyle: "photo", placeCount: 0 })
    await expect(createTrackerKind(world.alpha, { name: "condo", icon: "house", color: "blue" }, world.database)).rejects.toThrow("already has a type")
  })

  it("forwards a changed address, and keeps to its own site", async () => {
    await updateTrackerKind(world.alpha, world.restaurant, { slug: "places-to-eat" }, world.database)
    expect(await currentAddressFor(world.alpha, "tracker-kind", "restaurants", world.database)).toBe("places-to-eat")
    await expect(updateTrackerKind(world.beta, world.restaurant, { name: "Mine" }, world.database)).rejects.toThrow("no longer exists")
    await saveSiteOrder(cityTrackerKinds, world.alpha, [world.shop, world.betaRestaurant, world.restaurant], world.database)
    expect(await names()).toEqual(["Shop", "Restaurant"])
  })

  it("counts its places before it goes, and leaves them up with no kind", async () => {
    const { id } = await addPlace(world, "Bar Nori")
    await addPlace(world, "Draft Bar", { published: false })
    expect((await listTrackerKinds(world.alpha, world.database)).find((kind) => kind.id === world.restaurant)?.placeCount).toBe(2)
    await deleteTrackerKinds(world.alpha, [world.restaurant], world.database)
    expect(await findTrackerPlace(world.alpha, id, world.database, AT)).toMatchObject({ state: "published", kind: null })
  })
})

describe("fields for a kind", () => {
  const storeys = { id: "f1", key: "", label: "Storeys", type: "number" }

  it("keeps a place's hidden answers, so changing its kind back brings them back", async () => {
    const section = await createCustomSection(world.alpha, { name: "The building", kind: "tracker" }, world.database)
    const saved = await updateCustomSection(world.alpha, section.id, { fields: [{ ...storeys, kinds: [world.shop], card: true }] }, world.database)
    const key = saved.fields[0]!.key
    const customValues = { [section.slug]: { [key]: "42" } }
    const { id } = await addPlace(world, "Harbour Tower", { kindId: world.shop, customValues })
    const answers = async () => (await findTrackerPlace(world.alpha, id, world.database, AT))!.customValues
    const before = await answers()
    expect(JSON.stringify(before)).toContain("42")
    await updateTrackerPlace(world.alpha, id, { kindId: world.restaurant }, world.database)
    // The dashboard sends every answer back with each save, hidden ones included.
    await updateTrackerPlace(world.alpha, id, { customValues: before }, world.database)
    expect(await answers()).toEqual(before)
    const sections = await listCustomSections(world.alpha, world.database, "tracker")
    expect(sectionsFor(sections, [world.restaurant]).flatMap((each) => each.fields)).toEqual([])
    expect(sectionsFor(sections, [world.shop]).flatMap((each) => each.fields).map((field) => field.label)).toEqual(["Storeys"])
  })

  it("lets one field a kind onto the card, across sections, and leaves people's fields alone", async () => {
    const make = async (name: string, kind: "tracker" | "person", fields: unknown[]) => {
      const { id } = await createCustomSection(world.alpha, { name, kind }, world.database)
      await updateCustomSection(world.alpha, id, { fields }, world.database)
    }
    await make("One", "tracker", [{ ...storeys, card: true }])
    await make("Person", "person", [{ ...storeys, card: true }])
    await make("Two", "tracker", [{ ...storeys, id: "f2", label: "Units", kinds: [world.shop], card: true }])
    const shown = async (kind: "tracker" | "person") =>
      (await listCustomSections(world.alpha, world.database, kind)).flatMap((each) =>
        each.fields.filter((field) => field.type !== "repeater" && field.card).map((field) => field.label)
      )
    expect(await shown("tracker")).toEqual(["Units"])
    expect(await shown("person")).toEqual(["Storeys"])
  })
})

it("a copied site gets the kinds, the fields and the settings, and none of the places", async () => {
  const section = await createCustomSection(world.alpha, { name: "The building", kind: "tracker" }, world.database)
  await updateCustomSection(
    world.alpha,
    section.id,
    { fields: [{ id: "f1", key: "", label: "Storeys", type: "number", kinds: [world.shop] }] },
    world.database
  )
  await saveTrackerSettings(world.alpha, { cityName: "Toronto" }, world.database)
  await addPlace(world, "Bar Nori")
  const copy = await insertWorkspace(world.database, { name: "Copy" })
  await copyDirectoryWorkspace({
    sourceWorkspaceId: world.alpha,
    newWorkspaceId: copy.id,
    choices: [],
    database: world.database,
  })
  const kinds = await listTrackerKinds(copy.id, world.database)
  expect(kinds.map((kind) => [kind.name, kind.placeCount])).toEqual([
    ["Restaurant", 0],
    ["Shop", 0],
  ])
  const [copied] = await listCustomSections(copy.id, world.database, "tracker")
  expect(copied!.fields[0]!.kinds).toEqual([kinds[1]!.id])
  expect((await readTrackerSettings(copy.id, world.database)).cityName).toBe("Toronto")
})

it("two introductions saved at the same moment are both kept", async () => {
  await Promise.all([
    saveTrackerSettings(world.alpha, { intros: { soon: "On the way." } }, world.database),
    saveTrackerSettings(world.alpha, { intros: { closed: "Gone." } }, world.database),
  ])
  const { cityName, intros } = await readTrackerSettings(world.alpha, world.database)
  expect(intros).toEqual({ ...TRACKER_SETTING_DEFAULTS.intros, soon: "On the way.", closed: "Gone." })
  expect(cityName).toBe("")
  // Emptied, the starting words come back.
  expect((await saveTrackerSettings(world.alpha, { intros: { soon: " " } }, world.database)).intros.soon).toBe(TRACKER_SETTING_DEFAULTS.intros.soon)
})
