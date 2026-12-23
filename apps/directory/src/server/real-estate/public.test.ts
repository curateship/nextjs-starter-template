import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createRealEstateKind } from "@/server/real-estate/kinds"
import {
  realEstateAccessFor,
  realEstatePageExists,
  readOpenRealEstate,
  readPublicRealEstate,
} from "@/server/real-estate/public"
import { createRealEstate, markRealEstateEnded, updateRealEstate } from "@/server/real-estate/real-estate"
import {
  activeProperty,
  AT,
  DAY_MS,
  flat,
  house,
  realEstateWorld,
  waitingRow,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"
import { saveRealEstateUnits } from "@/server/real-estate/units"

/** What a visitor can read: this site's active properties, and what an ended one's page still says. */

let world: RealEstateWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
})
afterEach(() => world.client.close())

const SALE_OVER = new Date(AT.getTime() + 91 * DAY_MS)
const PHOTOS = { featuredImage: "/media/front.jpg", gallery: ["/media/kitchen.jpg"], floorPlans: ["/media/plan.png"] }

describe("the Real estate page", () => {
  it("shows one site's active properties, a tab each, and none that are drafts or whose days are up", async () => {
    const { database, alpha, beta, admin } = world
    await activeProperty(world)
    await activeProperty(world, flat())
    await activeProperty(world, house({ title: "Beta house" }), AT, beta.id)
    await createRealEstate(alpha.id, { title: "Draft", deal: "sale", listingId: null }, { userId: admin.id, email: admin.email }, database)
    await waitingRow(world, house({ title: "Sent" }))

    const sale = await readOpenRealEstate(alpha, {}, database, AT)
    expect(sale).toMatchObject({
      deal: "sale",
      counts: { sale: 1, rent: 1 },
      total: 1,
      properties: [{ title: "Brick house", price: "$899,000", specs: "3 bd · 2.5 ba · 1,450 sq ft", building: false }],
    })
    const rent = await readOpenRealEstate(alpha, { tab: "rent" }, database, AT)
    expect(rent.properties).toMatchObject([{ title: "Lake flat", price: "$2,400 a month" }])
    // The rental's 30 days are over, the sale's 90 are not.
    const later = await readOpenRealEstate(alpha, {}, database, new Date(AT.getTime() + 31 * DAY_MS))
    expect(later.counts).toEqual({ sale: 1, rent: 0 })
    expect((await readOpenRealEstate(alpha, {}, database, SALE_OVER)).total).toBe(0)
  })

  it("reads a building as its cheapest free unit and how many are free", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat({ title: "Quay Lofts" }))
    const unit = (name: string, rentCents: number, rented = false) => ({
      name,
      rentCents,
      beds: 1,
      baths: 1,
      sizeSqft: 610,
      freeFrom: null,
      rented,
    })
    await saveRealEstateUnits(alpha.id, id, [unit("204", 210_000), unit("310", 275_000), unit("101", 150_000, true)], database)
    const page = await readOpenRealEstate(alpha, { tab: "rent" }, database, AT)
    expect(page.properties[0]).toMatchObject({ price: "From $2,100 a month", specs: "2 units free", building: true })

    const own = (await readPublicRealEstate(alpha, "quay-lofts", database, AT))!
    expect(own.property.unitsLine).toBe("2 units free")
    expect(own.property.units).toMatchObject([
      { name: "204", rent: "$2,100 a month", specs: "1 bd · 1 ba · 610 sq ft", rented: false },
      { name: "310", rented: false },
      { name: "101", rented: true, free: "" },
    ])
    await saveRealEstateUnits(alpha.id, id, [unit("204", 210_000, true)], database)
    expect((await readPublicRealEstate(alpha, "quay-lofts", database, AT))!.property.unitsLine).toBe("Fully rented")
  })

  it("follows the page's switch", async () => {
    const { database, alpha } = world
    const signedIn = async () => true
    const signedOut = async () => false
    expect(await realEstateAccessFor(alpha.id, signedOut, database)).toBe(true)
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "members" }, database)
    expect(await realEstateAccessFor(alpha.id, signedOut, database)).toBe(false)
    expect(await realEstateAccessFor(alpha.id, signedIn, database)).toBe(true)
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "off" }, database)
    expect(await realEstateAccessFor(alpha.id, signedIn, database)).toBe(false)
  })
})

describe("a property's page", () => {
  it("says what was filled in and nothing that was not", async () => {
    const { database, alpha, beta, realty } = world
    const kind = await createRealEstateKind(alpha.id, { name: "House", color: "amber" }, database)
    await activeProperty(world, house({ ...PHOTOS, kindId: kind.id, unit: "3", videoUrl: "https://youtu.be/dQw4w9WgXcQ" }), AT, alpha.id, {
      listingId: realty.id,
    })
    const page = (await readPublicRealEstate(alpha, "brick-house", database, AT))!
    expect(page.state).toBe("active")
    expect(page.dateLine).toBe("Listed Jan 5, 2099")
    expect(page.property).toMatchObject({
      title: "Brick house",
      price: "$899,000",
      address: "48 Sample Ave, Toronto, ON M6J 1G3, unit 3",
      kind: { name: "House" },
      facts: [
        { label: "Bedrooms", text: "3 bedrooms" },
        { label: "Bathrooms", text: "2.5 bathrooms" },
        { label: "Size", text: "1,450 sq ft" },
      ],
      rentalFacts: [],
      featuredImage: "/media/front.jpg",
      gallery: ["/media/kitchen.jpg"],
      floorPlans: ["/media/plan.png"],
      video: { site: "youtube" },
      listerName: "Harbour Realty",
      listerSlug: realty.slug,
    })
    // The address enquiries go to never leaves the server.
    expect(JSON.stringify(page)).not.toContain("agent@harbour.test")
    // Another site has no such page.
    expect(await readPublicRealEstate(beta, "brick-house", database, AT)).toBeNull()
  })

  it("shows a rental's answers only when somebody gave them", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat())
    expect((await readPublicRealEstate(alpha, "lake-flat", database, AT))!.property.rentalFacts).toEqual([])
    await updateRealEstate(
      alpha.id,
      id,
      { freeFrom: "2099-02-01", leaseMonthly: true, furnished: false, pets: true, includes: ["heat", "internet"] },
      database
    )
    resetPublicDirectoryCacheForTests()
    expect((await readPublicRealEstate(alpha, "lake-flat", database, AT))!.property.rentalFacts).toEqual([
      { label: "Free from", text: "Feb 1, 2099" },
      { label: "Lease", text: "Month to month" },
      { label: "Furnished", text: "No" },
      { label: "Pets", text: "Yes" },
      { label: "Rent includes", text: "Heat and internet" },
    ])
    // A day that has come reads "Now".
    const march = new Date("2099-02-03T17:00:00Z")
    expect((await readPublicRealEstate(alpha, "lake-flat", database, march))!.property.rentalFacts[0]).toEqual({
      label: "Free from",
      text: "Now",
    })
  })

  it("stays up saying Sold, photos and all, when its poster asked for that", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, house(PHOTOS))
    await markRealEstateEnded(alpha.id, id, { how: "done", showAsEnded: true, by: "admin" }, database, new Date("2099-01-20T17:00:00Z"))
    const page = (await readPublicRealEstate(alpha, "brick-house", database, new Date("2099-01-21T17:00:00Z")))!
    expect(page).toMatchObject({ state: "sold", dateLine: "Sold Jan 20, 2099" })
    expect(page.property).toMatchObject({ featuredImage: "/media/front.jpg", address: "48 Sample Ave, Toronto, ON M6J 1G3", price: "" })
    expect((await readOpenRealEstate(alpha, {}, database, AT)).total).toBe(0)
  })

  it("stops listing units, rents and what is free once a building says Rented", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat({ ...PHOTOS, title: "Quay Lofts", freeFrom: "2099-01-01" }))
    await saveRealEstateUnits(
      alpha.id,
      id,
      [{ name: "204", rentCents: 210_000, beds: 1, baths: 1, sizeSqft: 600, freeFrom: null, rented: false }],
      database
    )
    await markRealEstateEnded(alpha.id, id, { how: "done", showAsEnded: true, by: "admin" }, database, AT)
    const page = (await readPublicRealEstate(alpha, "quay-lofts", database, AT))!
    expect(page.state).toBe("rented")
    expect(page.property).toMatchObject({ price: "", units: [], unitsLine: "", featuredImage: "/media/front.jpg" })
    expect(page.property.rentalFacts.map((fact) => fact.label)).not.toContain("Free from")
    expect(JSON.stringify(page)).not.toContain("$2,100")
  })

  it('says "No longer available" and drops its photos, plans, video, units and street number otherwise', async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat({ ...PHOTOS, videoUrl: "https://youtu.be/dQw4w9WgXcQ" }))
    await saveRealEstateUnits(
      alpha.id,
      id,
      [{ name: "204", rentCents: 210_000, beds: 1, baths: 1, sizeSqft: 600, freeFrom: null, rented: false }],
      database
    )
    await markRealEstateEnded(alpha.id, id, { how: "down", by: "admin" }, database, AT)
    const page = (await readPublicRealEstate(alpha, "lake-flat", database, AT))!
    expect(page).toMatchObject({ state: "gone", dateLine: "" })
    expect(page.property).toMatchObject({
      address: "Sample Ave, Toronto, ON M6J 1G3",
      featuredImage: "",
      gallery: [],
      floorPlans: [],
      video: null,
      units: [],
      unitsLine: "",
    })
    expect(JSON.stringify(page)).not.toContain("/media/")
  })

  it("is over the moment its days end, before any background step runs", async () => {
    const { database, alpha } = world
    await activeProperty(world, house(PHOTOS))
    const page = (await readPublicRealEstate(alpha, "brick-house", database, SALE_OVER))!
    expect(page.state).toBe("gone")
    expect(page.property.featuredImage).toBe("")
  })

  it("does not exist for a draft, a property that waits, or a change", async () => {
    const { database, alpha, admin } = world
    const live = await activeProperty(world)
    await createRealEstate(alpha.id, { title: "Draft", deal: "sale", listingId: null }, { userId: admin.id, email: admin.email }, database)
    const sent = await waitingRow(world, house({ title: "Sent" }))
    const change = await waitingRow(world, house({ title: "Changed" }), { changes: live })
    expect(await readPublicRealEstate(alpha, "draft", database, AT)).toBeNull()
    expect(await readPublicRealEstate(alpha, `sent-${sent.slice(0, 8)}`, database, AT)).toBeNull()
    expect(await readPublicRealEstate(alpha, `change-${change}`, database, AT)).toBeNull()
    expect(await realEstatePageExists(alpha.id, "brick-house", database)).toBe(true)
    expect(await realEstatePageExists(alpha.id, "draft", database)).toBe(false)
  })
})
