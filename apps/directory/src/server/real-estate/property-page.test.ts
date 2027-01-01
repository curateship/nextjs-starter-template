import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { updateListing } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { closeReport, createReport, listReports } from "@/server/directory/reports"
import { comparedRealEstate, recentRealEstateCards } from "@/server/real-estate/browser-lists"
import { createRealEstateKind } from "@/server/real-estate/kinds"
import { priceDropOf } from "@/server/real-estate/price-changes"
import { readOpenRealEstate, readPublicRealEstate } from "@/server/real-estate/public"
import {
  approveRealEstate,
  markRealEstateEnded,
  realEstateTabCounts,
  reportedProperties,
  updateRealEstate,
} from "@/server/real-estate/real-estate"
import { realEstateNeedingYou } from "@/server/real-estate/needs-you"
import { realEstateOverview } from "@/server/real-estate/real-estate-dashboard"
import { realEstatePriceChanges } from "@/server/real-estate/schema"
import { saveRealEstateSettings } from "@/server/real-estate/settings"
import {
  activeProperty,
  AT,
  DAY_MS,
  flat,
  house,
  propertyRow,
  realEstateWorld,
  waitingRow,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"
import { saveRealEstateUnits } from "@/server/real-estate/units"

/**
 * What sits on a property's own page (task real-estate/01, Parts 25 to 31):
 * the places nearby, similar properties, the two lists a browser keeps, the
 * payment estimate, price drops and reports. Google is faked: `places` says
 * where each address is. The clock is faked too, because an admin's edit is
 * dated by it.
 */

let world: RealEstateWorld
let places: Record<string, { lat: number; lng: number }>

const MINUTE_MS = 60 * 1000
const after = (days: number, minutes = 0) => new Date(AT.getTime() + days * DAY_MS + minutes * MINUTE_MS)
/** Moves the clock, and hands back the moment for the reads that take one. */
function clockTo(days: number, minutes = 0) {
  const at = after(days, minutes)
  vi.setSystemTime(at)
  return at
}

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
  places = {}
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(AT)
  vi.stubEnv("GOOGLE_MAPS_GEOCODING_API_KEY", "test-key")
  vi.stubGlobal("fetch", async (url: string) => {
    const place = places[new URL(url).searchParams.get("address") ?? ""]
    const body = place
      ? { status: "OK", results: [{ geometry: { location: { lat: place.lat, lng: place.lng } }, address_components: [] }] }
      : { status: "ZERO_RESULTS", results: [] }
    return new Response(JSON.stringify(body))
  })
})
afterEach(async () => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  await world.client.close()
})

const slugOf = async (id: string) => (await propertyRow(world.database, id))!.slug
const page = async (id: string, at: Date = AT) => (await readPublicRealEstate(world.alpha, await slugOf(id), world.database, at))!
const cards = async (at: Date = AT, tab: "sale" | "rent" = "sale") =>
  (await readOpenRealEstate(world.alpha, tab === "rent" ? { tab } : {}, world.database, at)).properties
const setPrice = (id: string, priceCents: number) => updateRealEstate(world.alpha.id, id, { priceCents }, world.database)
const history = async (id: string) =>
  (
    await world.database
      .select({ priceCents: realEstatePriceChanges.priceCents })
      .from(realEstatePriceChanges)
      .where(eq(realEstatePriceChanges.propertyId, id))
      .orderBy(realEstatePriceChanges.changedAt)
  ).map((row) => row.priceCents)

/** An address Google knows, a little north of the last one. A step is about 111 metres. */
function placed(name: string, steps: number) {
  const address = `${name}, Toronto, ON`
  places[address] = { lat: 43.65 + steps * 0.001, lng: -79.4 }
  return address
}

describe("price drops", () => {
  it("marks a lowered price as a drop, with the old price, for 14 days", async () => {
    const id = await activeProperty(world)
    // Going up is where the history starts, not a change.
    expect(await history(id)).toEqual([89_900_000])
    expect((await page(id)).property.priceWas).toBe("")

    const dropped = clockTo(3)
    await setPrice(id, 84_900_000)
    const row = (await propertyRow(world.database, id))!
    expect([row.priceWasCents, row.priceDroppedAt]).toEqual([89_900_000, dropped])
    const shown = (await page(id, dropped)).property
    expect([shown.price, shown.priceWas]).toEqual(["$849,000", "$899,000"])
    expect((await cards(dropped))[0].priceReduced).toBe(true)

    // The tag and the crossed-out price go after 14 days. The price stays.
    expect((await page(id, after(16, 23 * 60))).property.priceWas).toBe("$899,000")
    expect((await page(id, after(17, 1))).property.priceWas).toBe("")
    expect((await cards(after(17, 1)))[0].priceReduced).toBe(false)
  })

  it("does not call a price raised and put back a drop", async () => {
    const id = await activeProperty(world)
    clockTo(2)
    await setPrice(id, 95_000_000)
    clockTo(4)
    await setPrice(id, 89_900_000)
    // $899,000 is a price it had four days ago, so it is not below every price of the 30 days.
    expect((await propertyRow(world.database, id))!.priceWasCents).toBeNull()

    clockTo(6)
    await setPrice(id, 88_000_000)
    expect((await propertyRow(world.database, id))!.priceWasCents).toBe(89_900_000)
    expect(await history(id)).toEqual([89_900_000, 95_000_000, 89_900_000, 88_000_000])
  })

  it("looks back 30 days and no further", async () => {
    const id = await activeProperty(world)
    clockTo(1)
    await setPrice(id, 95_000_000)
    // Forty days on, the only price of the last 30 days is $950,000. The $899,000 of day one no longer counts.
    clockTo(40)
    await setPrice(id, 92_000_000)
    expect((await propertyRow(world.database, id))!.priceWasCents).toBe(95_000_000)
  })

  it("treats changes minutes apart as one change", async () => {
    const id = await activeProperty(world)
    // A fix a minute after going up is not a drop.
    clockTo(0, 1)
    await setPrice(id, 87_900_000)
    expect(await history(id)).toEqual([87_900_000])
    expect((await propertyRow(world.database, id))!.priceWasCents).toBeNull()

    // A record saves itself while it is typed in, so a half-typed number reaches the server.
    clockTo(5)
    await setPrice(id, 849_00)
    clockTo(5, 2)
    await setPrice(id, 84_900_000)
    expect(await history(id)).toEqual([87_900_000, 84_900_000])
    expect((await propertyRow(world.database, id))!.priceWasCents).toBe(87_900_000)

    // Typed back to what it was, the change never happened.
    clockTo(5, 4)
    await setPrice(id, 87_900_000)
    expect(await history(id)).toEqual([87_900_000])
    expect((await propertyRow(world.database, id))!.priceWasCents).toBeNull()
  })

  it("counts an approved change, and never marks a building", async () => {
    const { database, alpha, admin } = world
    const id = await activeProperty(world)
    const change = await waitingRow(world, house({ priceCents: 85_000_000 }), { changes: id })
    const approved = clockTo(3)
    await approveRealEstate(alpha.id, change, admin.id, database, approved)
    expect((await page(id, approved)).property.priceWas).toBe("$899,000")

    const lofts = await activeProperty(world, flat({ title: "Quay Lofts" }))
    clockTo(4)
    await setPrice(lofts, 220_000)
    expect((await page(lofts, after(4))).property.priceWas).toBe("$2,400 a month")
    // A building's price is its cheapest free unit's, which moves when a unit is rented.
    await saveRealEstateUnits(
      alpha.id,
      lofts,
      [{ name: "204", rentCents: 210_000, beds: 1, baths: 1, sizeSqft: 600, freeFrom: null, rented: false }],
      database
    )
    resetPublicDirectoryCacheForTests()
    expect((await page(lofts, after(4))).property.priceWas).toBe("")
    expect((await cards(after(4), "rent"))[0].priceReduced).toBe(false)
  })

  it("works a drop out from the history alone", () => {
    const change = (priceCents: number, day: number) => ({ priceCents, changedAt: after(day) })
    expect(priceDropOf([])).toBeNull()
    expect(priceDropOf([change(900, 0)])).toBeNull()
    expect(priceDropOf([change(850, 3), change(900, 0)])).toEqual({ priceWasCents: 900, priceDroppedAt: after(3) })
    // The same price is not below it.
    expect(priceDropOf([change(900, 4), change(950, 2), change(900, 0)])).toBeNull()
  })
})

describe("similar properties", () => {
  it("offers the same tab and kind, nearest first, and never a rental beside a sale", async () => {
    const { database, alpha } = world
    const condo = await createRealEstateKind(alpha.id, { name: "Condo", color: "blue" }, database)
    const loft = await createRealEstateKind(alpha.id, { name: "Loft", color: "green" }, database)
    const here = await activeProperty(world, house({ title: "Here", kindId: condo.id, address: placed("1 Here St", 0) }))
    await activeProperty(world, house({ title: "Far condo", kindId: condo.id, address: placed("2 Far St", 20) }))
    await activeProperty(world, house({ title: "Near condo", kindId: condo.id, address: placed("3 Near St", 2) }))
    await activeProperty(world, house({ title: "Unplaced condo", kindId: condo.id, address: "nowhere Google knows" }))
    await activeProperty(world, house({ title: "Next door loft", kindId: loft.id, address: placed("4 Loft St", 1) }))
    await activeProperty(world, flat({ title: "Condo to rent", kindId: condo.id, address: placed("5 Rent St", 1) }))

    const similar = (await page(here)).similar
    expect(similar.map((card) => card.title)).toEqual(["Near condo", "Far condo", "Unplaced condo"])
    expect(similar.every((card) => card.deal === "sale")).toBe(true)
  })

  it("falls back to the newest of the same tab, and shows on an ended page", async () => {
    const { database, alpha } = world
    const loft = await createRealEstateKind(alpha.id, { name: "Loft", color: "green" }, database)
    const only = await activeProperty(world, house({ title: "Only loft", kindId: loft.id }))
    await activeProperty(world, house({ title: "Older house" }), after(1))
    await activeProperty(world, house({ title: "Newer house" }), after(2))
    await activeProperty(world, flat({ title: "A flat" }), after(3))

    const at = after(4)
    expect((await page(only, at)).similar.map((card) => card.title)).toEqual(["Newer house", "Older house"])

    await markRealEstateEnded(alpha.id, only, { how: "done", showAsEnded: true, by: "admin" }, database, at)
    const ended = await page(only, at)
    expect(ended.state).toBe("sold")
    expect(ended.similar.map((card) => card.title)).toEqual(["Newer house", "Older house"])

    // The only rental has nothing like it, so its page has no row.
    const [rental] = await cards(at, "rent")
    expect((await readPublicRealEstate(world.alpha, rental.slug, database, at))!.similar).toEqual([])
  })
})

describe("what's nearby", () => {
  const DOOR = { latitude: 43.65, longitude: -79.4 }

  async function cafeAt(latitude: number, title = "Corner Cafe") {
    const { database, alpha, realty } = world
    // The world's listing, moved onto the map under another name.
    return updateListing(alpha.id, realty.id, { title, latitude, longitude: DOOR.longitude }, database)
  }

  it("lists the site's own places within a kilometre, with how far each is", async () => {
    const id = await activeProperty(world, house({ address: placed("1 Here St", 0) }))
    await cafeAt(DOOR.latitude + 0.003)
    resetPublicDirectoryCacheForTests()
    const nearby = (await page(id)).nearby
    expect(nearby.map((listing) => listing.title)).toEqual(["Corner Cafe"])
    // Three steps north is about a third of a kilometre.
    expect(nearby[0].distanceKm).toBeGreaterThan(0.3)
    expect(nearby[0].distanceKm).toBeLessThan(0.36)

    // A place across town is not nearby, and a property with no pin has no row.
    await cafeAt(DOOR.latitude + 0.05)
    resetPublicDirectoryCacheForTests()
    expect((await page(id)).nearby).toEqual([])
    const unplaced = await activeProperty(world, house({ title: "Unplaced", address: "nowhere Google knows" }))
    expect((await page(unplaced)).nearby).toEqual([])
  })

  it("measures a hidden address from the spot a visitor is shown, never from the door", async () => {
    const id = await activeProperty(world, house({ unit: "3", hideAddress: true, address: placed("1 Here St", 0) }))
    // A cafe at the very door. From the door it would be 0 km away, which would give the door away.
    await cafeAt(DOOR.latitude)
    resetPublicDirectoryCacheForTests()
    const nearby = (await page(id)).nearby
    expect(nearby).toHaveLength(1)
    expect(nearby[0].distanceKm).toBeGreaterThanOrEqual(0.149)
    expect(nearby[0].distanceKm).toBeLessThanOrEqual(0.401)
  })

  it("shows no places once the property is no longer available, or while the directory is kept from visitors", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, house({ address: placed("1 Here St", 0) }))
    await cafeAt(DOOR.latitude + 0.002)
    await setPageVisibility(alpha.id, { path: "/directory", visibility: "members" }, database)
    resetPublicDirectoryCacheForTests()
    expect((await page(id)).nearby).toEqual([])

    await setPageVisibility(alpha.id, { path: "/directory", visibility: "everyone" }, database)
    resetPublicDirectoryCacheForTests()
    expect((await page(id)).nearby).toHaveLength(1)

    await markRealEstateEnded(alpha.id, id, { how: "down", by: "admin" }, database, after(1))
    const gone = await page(id, after(1))
    expect(gone.state).toBe("gone")
    expect(gone.nearby).toEqual([])
  })
})

describe("the lists a browser keeps", () => {
  it("answers Recently viewed with the ones still up on this site, in the order asked", async () => {
    const { database, alpha, beta } = world
    const first = await activeProperty(world, house({ title: "First" }))
    const second = await activeProperty(world, house({ title: "Second" }))
    const ended = await activeProperty(world, house({ title: "Ended" }))
    const elsewhere = await activeProperty(world, house({ title: "Elsewhere" }), AT, beta.id)
    await markRealEstateEnded(alpha.id, ended, { how: "done", showAsEnded: true, by: "admin" }, database, AT)

    const recent = await recentRealEstateCards(alpha.id, [second, "not-an-id", ended, elsewhere, first, second], database, AT)
    expect(recent.map((card) => card.title)).toEqual(["Second", "First"])
    expect(await recentRealEstateCards(alpha.id, [], database, AT)).toEqual([])
  })

  it("compares up to four, keeps an ended one with no price, and leaves out another site's", async () => {
    const { database, alpha, beta } = world
    const condo = await createRealEstateKind(alpha.id, { name: "Condo", color: "blue" }, database)
    const kept = await activeProperty(world, house({ title: "Kept", kindId: condo.id, featuredImage: "https://img.test/kept.jpg" }))
    const sold = await activeProperty(world, house({ title: "Sold one", featuredImage: "https://img.test/sold.jpg" }))
    const down = await activeProperty(world, house({ title: "Taken down", featuredImage: "https://img.test/down.jpg" }))
    const rental = await activeProperty(
      world,
      flat({ title: "Rental", furnished: true, pets: false, leaseMonths: 12, includes: ["heat", "water"], freeFrom: "2099-02-01" })
    )
    const fifth = await activeProperty(world, house({ title: "Fifth" }))
    const elsewhere = await activeProperty(world, house({ title: "Elsewhere" }), AT, beta.id)
    await markRealEstateEnded(alpha.id, sold, { how: "done", showAsEnded: true, by: "admin" }, database, AT)
    await markRealEstateEnded(alpha.id, down, { how: "down", by: "admin" }, database, AT)

    const compared = await comparedRealEstate(alpha.id, [kept, elsewhere, sold, down, rental, fifth], database, AT)
    // Four at most, counted before another site's is dropped.
    expect(compared.map((each) => each.title)).toEqual(["Kept", "Sold one", "Taken down"])
    expect(compared[0]).toMatchObject({
      ended: "",
      price: "$899,000",
      beds: "3 bedrooms",
      kind: "Condo",
      image: "https://img.test/kept.jpg",
      furnished: "",
    })
    // Sold keeps its photo and loses its price. Taken down loses both.
    expect(compared[1]).toMatchObject({ ended: "Sold", price: "", image: "https://img.test/sold.jpg" })
    expect(compared[2]).toMatchObject({ ended: "No longer available", price: "", image: "" })

    const [rented] = await comparedRealEstate(alpha.id, [rental], database, AT)
    expect(rented).toMatchObject({
      price: "$2,400 a month",
      furnished: "Yes",
      pets: "No",
      includes: "Heat and water",
      freeFrom: "Feb 1, 2099",
    })
    expect(rented.lease).not.toBe("")

    // A building's rooms are each unit's own, so its column says so and counts what is free.
    await saveRealEstateUnits(
      alpha.id,
      rental,
      [
        { name: "204", rentCents: 210_000, beds: 1, baths: 1, sizeSqft: 600, freeFrom: null, rented: false },
        { name: "310", rentCents: 340_000, beds: 2, baths: 1, sizeSqft: 800, freeFrom: null, rented: true },
      ],
      database
    )
    const [building] = await comparedRealEstate(alpha.id, [rental], database, AT)
    expect(building).toMatchObject({
      building: true,
      price: "From $2,100 a month",
      beds: "Varies by unit",
      size: "Varies by unit",
      units: "1 unit free",
      freeFrom: "",
    })
  })
})

describe("the monthly payment estimate", () => {
  it("is offered on a property for sale only once the site has saved a rate", async () => {
    const { database, alpha } = world
    const sale = await activeProperty(world)
    const rental = await activeProperty(world, flat())
    expect((await page(sale)).estimate).toBeNull()

    await saveRealEstateSettings(alpha.id, { mortgageRateBps: 479 }, database)
    resetPublicDirectoryCacheForTests()
    expect((await page(sale)).estimate).toEqual({ priceCents: 89_900_000, rateBps: 479 })
    expect((await page(rental)).estimate).toBeNull()

    await markRealEstateEnded(alpha.id, sale, { how: "done", showAsEnded: true, by: "admin" }, database, AT)
    expect((await page(sale)).estimate).toBeNull()

    // An emptied box takes the estimate off every page again.
    await saveRealEstateSettings(alpha.id, { mortgageRateBps: null }, database)
    const again = await activeProperty(world, house({ title: "Another" }))
    expect((await page(again)).estimate).toBeNull()
  })
})

describe("reporting a property", () => {
  const report = (subjectId: string, reason: string, siteId = world.alpha.id) =>
    createReport(siteId, { kind: "property", subjectId, reason, note: reason === "other" ? "The photos are of another house." : "" }, world.database)

  it("takes a property that is up, with its own reasons, and files it with the other reports", async () => {
    const { database, alpha, beta } = world
    const id = await activeProperty(world)
    const draft = await waitingRow(world, house({ title: "Not up yet" }))

    const { report: filed, subjectTitle } = await report(id, "gone")
    expect([filed.kind, filed.subjectId, filed.reason, subjectTitle]).toEqual(["property", id, "gone", "Brick house"])
    await report(id, "other")
    // A listing's reason, a property that is not up, and another site's are all refused.
    await expect(report(id, "closed")).rejects.toThrow("Pick what is wrong with this property.")
    await expect(report(draft, "fake")).rejects.toThrow("That property is no longer on this site.")
    await expect(report(id, "fake", beta.id)).rejects.toThrow("That property is no longer on this site.")

    const listed = await listReports(alpha.id, { kind: "property" }, database)
    expect(listed.total).toBe(2)
    expect(listed.reports[0]).toMatchObject({ kind: "property", subjectTitle: "Brick house", subjectSlug: await slugOf(id) })
    expect((await listReports(alpha.id, { kind: "listing" }, database)).total).toBe(0)
    expect((await listReports(alpha.id, { search: "another house" }, database)).total).toBe(1)
  })

  it("counts Looks fake and Unfair wording in Needs you at once, on the tab and on Overview alike", async () => {
    const { database, alpha, admin } = world
    const id = await activeProperty(world)
    await waitingRow(world, house({ title: "Sent yesterday" }), { sentAt: after(-1) })
    await report(id, "gone")
    await report(id, "wrong_details")
    const { report: fake } = await report(id, "fake")
    clockTo(0, 5)
    const { report: unfair } = await report(id, "unfair_wording")

    const needs = await realEstateNeedingYou(alpha.id, {}, database)
    expect(needs).toEqual({ total: 3, since: after(-1) })
    expect((await realEstateTabCounts(alpha.id, {}, database)).waiting).toBe(3)
    expect(await realEstateOverview(alpha.id, database, after(0, 5))).toMatchObject({ waiting: 3, oldestWaiting: after(-1) })
    // Each is a row under the report's own id, on this site only, and Filter and the search narrow them too.
    const reported = async (query = {}, site = alpha.id) =>
      (await reportedProperties(site, query, database)).map((row) => [row.id, row.report.reason, row.title])
    expect(await reported()).toEqual([
      [fake.id, "fake", "Brick house"],
      [unfair.id, "unfair_wording", "Brick house"],
    ])
    expect(await reported({ search: "nowhere" })).toEqual([])
    expect(await reported({ deal: "rent" })).toEqual([])
    expect(await reported({}, world.beta.id)).toEqual([])

    // Closed on the Reports row, it leaves Needs you.
    await closeReport(alpha.id, fake.id, { decision: "fixed", reviewerId: admin.id }, database)
    expect((await reported()).map(([id]) => id)).toEqual([unfair.id])
    expect((await realEstateNeedingYou(alpha.id, {}, database)).total).toBe(2)
  })
})
