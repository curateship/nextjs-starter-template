import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { createCustomSection, customSectionUsage, listCustomSections, updateCustomSection } from "@/server/directory/custom-sections"
import { listDuplicatePairs, mergeListings } from "@/server/directory/duplicates"
import { createListing, updateListing } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { copyUserWorkspace } from "@/server/people/workspaces"
import { createRealEstateKind, listRealEstateKinds } from "@/server/real-estate/kinds"
import { findRealEstate, listRealEstate, updateRealEstate } from "@/server/real-estate/real-estate"
import {
  activeProperty,
  AT,
  house,
  realEstateWorld,
  waitingRow,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"

/** What a property shares with a listing: a site's own fields, a merged duplicate, and a copied site. */

let world: RealEstateWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
})
afterEach(() => world.client.close())

describe("a site's own fields for properties", () => {
  it("are a list of their own, and a property keeps only answers to them", async () => {
    const { database, alpha } = world
    const created = await createCustomSection(alpha.id, { name: "The building", kind: "property" }, database)
    const section = await updateCustomSection(
      alpha.id,
      created.id,
      {
        fields: [
          { label: "Year built", type: "number" },
          { label: "Heating", type: "text" },
        ],
      },
      database
    )
    await createCustomSection(alpha.id, { name: "The wine" }, database)
    expect((await listCustomSections(alpha.id, database, "property")).map((each) => each.name)).toEqual(["The building"])
    expect((await listCustomSections(alpha.id, database)).map((each) => each.name)).toEqual(["The wine"])

    const id = await activeProperty(world)
    const [year, heating] = section.fields
    const saved = await updateRealEstate(
      alpha.id,
      id,
      { customValues: { [section.slug]: { [year!.key]: 1924, [heating!.key]: "Radiators", invented: "x" }, the_wine: { grape: "Gamay" } } },
      database
    )
    expect(saved.customValues).toEqual({ [section.slug]: { [year!.key]: 1924, [heating!.key]: "Radiators" } })

    // A change that waits repeats its property's answers, so it is not counted twice.
    await waitingRow(world, { ...house(), customValues: saved.customValues }, { changes: id })
    expect(await customSectionUsage(alpha.id, section.slug, database, "property")).toBe(1)
    expect(await customSectionUsage(alpha.id, section.slug, database)).toBe(0)
  })
})

describe("two listings merged into one", () => {
  it("moves the merged listing's properties onto the one that is kept", async () => {
    const { database, alpha, admin } = world
    const place = async (title: string) => {
      const { id } = await createListing(alpha.id, { title }, database)
      const contactLinks = { address: "12 Main St, Toronto, ON", menuLinks: [], socialLinks: [] }
      return updateListing(alpha.id, id, { status: "published", contactLinks }, database)
    }
    const kept = await place("Joe's Realty")
    const gone = await place("Joes Realty")
    const id = await activeProperty(world, house(), AT, alpha.id, { listingId: gone.id })

    const { pairs } = await listDuplicatePairs(alpha.id, {}, database)
    expect(pairs).toHaveLength(1)
    expect([pairs[0]!.first, pairs[0]!.second].find((side) => side.id === gone.id)).toMatchObject({ properties: 1 })

    await mergeListings(alpha.id, { keepId: kept.id, mergeId: gone.id }, admin.id, database)
    expect((await findRealEstate(alpha.id, id, database))!.lister).toMatchObject({ listingId: kept.id, name: "Joe's Realty" })
  })
})

describe("a copied site", () => {
  it("takes the kinds of property and leaves the properties behind", async () => {
    const { database, alpha, admin } = world
    const kind = await createRealEstateKind(alpha.id, { name: "Condo", color: "amber" }, database)
    await activeProperty(world, house({ kindId: kind.id }))

    const copied = await copyUserWorkspace(admin.id, alpha.id, "Gamma", {}, database, undefined, {
      seesEveryWorkspace: true,
      choices: ["listings"],
    })
    const kinds = await listRealEstateKinds(copied.id, database)
    expect(kinds).toMatchObject([{ name: "Condo", color: "amber", propertyCount: 0 }])
    expect(kinds[0]!.id).not.toBe(kind.id)
    expect((await listRealEstate(copied.id, { tab: "active" }, database)).total).toBe(0)
    // The first site still has its own.
    expect((await listRealEstateKinds(alpha.id, database))[0]).toMatchObject({ id: kind.id, propertyCount: 1 })
  })
})
