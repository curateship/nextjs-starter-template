import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { fieldFilterToken } from "@/lib/directory/field-filters"
import { renderListingShareImage } from "@/lib/directory/listing-share-image"
import type { enforceRateLimit } from "@/server/auth/rate-limit"
import { setPageVisibility } from "@/server/content/pages"
import { createCategory } from "@/server/directory/categories"
import { createCustomSection, updateCustomSection } from "@/server/directory/custom-sections"
import { readPropertiesRow } from "@/server/directory/front-page-row-readers"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import {
  saveDirectoryMapDisplayKey,
  saveDirectoryMapEnabled,
  saveDirectoryNeighbourhoodCategory,
} from "@/server/directory/settings"
import { createRealEstateKind } from "@/server/real-estate/kinds"
import { metresBetween } from "@/server/real-estate/neighbourhoods"
import { readOpenRealEstate, readPublicRealEstate } from "@/server/real-estate/public"
import {
  newestRealEstateCards,
  newestRealEstateForFeed,
  readRealEstateSuggestions,
  readSoldRealEstate,
  readTypicalPrices,
  realEstateNeighbourhoodSitemapEntries,
  realEstateSearchResults,
  realEstateSitemapFile,
  realEstateSitemapFiles,
} from "@/server/real-estate/public-lists"
import {
  createRealEstate,
  markRealEstateEnded,
  stopShowingAsEnded,
  updateRealEstate,
} from "@/server/real-estate/real-estate"
import { realEstateShareImageResponse } from "@/server/real-estate/share-image"
import {
  activeProperty,
  AT,
  DAY_MS,
  flat,
  house,
  propertyRow,
  realEstateWorld,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"
import { saveRealEstateUnits } from "@/server/real-estate/units"

/**
 * Finding a property (task real-estate/01, Parts 15 to 24): the filters, the
 * order, the map, neighbourhoods, a hidden address, and every other place a
 * property shows. Google is faked: `places` says where each address is and
 * which parts of town it names.
 */

let world: RealEstateWorld
let places: Record<string, { lat: number; lng: number; areas?: string[] }>

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
  places = {}
  vi.stubEnv("GOOGLE_MAPS_GEOCODING_API_KEY", "test-key")
  // The map's display key is stored encrypted.
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-encryption-key")
  vi.stubGlobal("fetch", async (url: string) => {
    const place = places[new URL(url).searchParams.get("address") ?? ""]
    const body = place
      ? {
          status: "OK",
          results: [
            {
              geometry: { location: { lat: place.lat, lng: place.lng } },
              address_components: (place.areas ?? []).map((name) => ({ long_name: name, types: ["neighborhood", "political"] })),
            },
          ],
        }
      : { status: "ZERO_RESULTS", results: [] }
    return new Response(JSON.stringify(body))
  })
})
afterEach(async () => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  await world.client.close()
})

const titles = (page: { properties: { title: string }[] }) => page.properties.map((each) => each.title)
const open = (search: Parameters<typeof readOpenRealEstate>[1], at = AT) => readOpenRealEstate(world.alpha, search, world.database, at)

/** The site's neighbourhoods: children of the category it names for them. */
async function neighbourhoods(...names: string[]) {
  const { database, alpha } = world
  const parent = await createCategory(alpha.id, { name: "Neighbourhoods" }, database)
  const made = []
  for (const name of names) made.push(await createCategory(alpha.id, { name, parentId: parent.id }, database))
  await saveDirectoryNeighbourhoodCategory(alpha.id, parent.id, database)
  return made
}

const unit = (name: string, rentCents: number, beds: number, rented = false, freeFrom: string | null = null) => ({
  name,
  rentCents,
  beds,
  baths: 1,
  sizeSqft: 600,
  freeFrom,
  rented,
})

describe("the Real estate page's filters", () => {
  it("narrows by price, rooms, kind and words, and a studio means a studio", async () => {
    const { database, alpha } = world
    const condo = await createRealEstateKind(alpha.id, { name: "Condo", color: "blue" }, database)
    await activeProperty(world)
    await activeProperty(world, house({ title: "Small place", priceCents: 45_000_000, beds: 0, baths: 1, kindId: condo.id }))
    await activeProperty(world, house({ title: "Big house", priceCents: 150_000_000, beds: 5, baths: 4 }))
    await activeProperty(world, flat())

    expect(titles(await open({ min: 400_000, max: 900_000 })).sort()).toEqual(["Brick house", "Small place"])
    expect(titles(await open({ beds: 0 }))).toEqual(["Small place"])
    expect(titles(await open({ beds: 3 })).sort()).toEqual(["Big house", "Brick house"])
    expect(titles(await open({ baths: 3 }))).toEqual(["Big house"])
    expect(titles(await open({ kind: condo.id }))).toEqual(["Small place"])
    // The words match a kind's name as well as a title or a street.
    expect(titles(await open({ q: "condo" }))).toEqual(["Small place"])
    expect(titles(await open({ q: "sample ave" }))).toHaveLength(3)

    // Each tab's pill counts under what both tabs share: the rooms, never the price.
    const narrowed = await open({ beds: 1, max: 500_000 })
    expect(narrowed.counts).toEqual({ sale: 0, rent: 1 })
    expect((await open({ beds: 3 })).counts).toEqual({ sale: 2, rent: 0 })
    expect((await open({})).choices.kinds).toEqual([{ id: condo.id, name: "Condo" }])
  })

  it("matches a building only when one free unit fits everything at once", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat({ title: "Quay Lofts" }))
    await saveRealEstateUnits(
      alpha.id,
      id,
      [unit("204", 210_000, 1), unit("310", 340_000, 2), unit("101", 190_000, 2, true)],
      database
    )
    // The only free two-bedroom costs $3,400, and the cheap one is rented.
    expect(titles(await open({ tab: "rent", beds: 2, max: 2_500 }))).toEqual([])
    expect(titles(await open({ tab: "rent", beds: 2, max: 3_500 }))).toEqual(["Quay Lofts"])
    expect(titles(await open({ tab: "rent", max: 2_200 }))).toEqual(["Quay Lofts"])
    expect(titles(await open({ tab: "rent", max: 2_000 }))).toEqual([])
  })

  it("leaves a rental with no day out of Free by, and asks furnished and pets for a yes", async () => {
    await activeProperty(world, flat({ title: "Dated flat", freeFrom: "2099-02-01", furnished: true }))
    await activeProperty(world, flat({ title: "Open flat", pets: true, furnished: false }))

    expect(titles(await open({ tab: "rent", free: "2099-02-15" }))).toEqual(["Dated flat"])
    expect(titles(await open({ tab: "rent", free: "2099-01-20" }))).toEqual([])
    expect(titles(await open({ tab: "rent", furnished: "yes" }))).toEqual(["Dated flat"])
    expect(titles(await open({ tab: "rent", pets: "yes" }))).toEqual(["Open flat"])
  })

  it("offers the site's own fields that are ticked Use as a filter, and narrows by them", async () => {
    const { database, alpha } = world
    const created = await createCustomSection(alpha.id, { name: "The building", kind: "property" }, database)
    const section = await updateCustomSection(
      alpha.id,
      created.id,
      {
        fields: [
          { label: "Parking", type: "toggle", filter: true },
          { label: "Heating", type: "text", filter: true },
        ],
      },
      database
    )
    const parking = section.fields[0]!
    await activeProperty(world, house({ title: "With parking", customValues: { [section.slug]: { [parking.key]: true } } }))
    await activeProperty(world)

    const token = fieldFilterToken(section.slug, parking.key)
    const all = await open({})
    // A typed answer cannot be a filter, so only the yes or no is offered.
    expect(all.choices.fields.map((field) => field.name)).toEqual(["Parking"])
    expect(titles(await open({ filter: token }))).toEqual(["With parking"])
    expect(titles(await open({ filter: "nothing.real" }))).toHaveLength(2)
  })
})

describe("the order and the New tag", () => {
  it("orders by the newest, or by price either way", async () => {
    await activeProperty(world, house({ title: "Middle", priceCents: 70_000_000 }), new Date(AT.getTime() - 2 * DAY_MS))
    await activeProperty(world, house({ title: "Dear", priceCents: 120_000_000 }), new Date(AT.getTime() - DAY_MS))
    await activeProperty(world, house({ title: "Cheap", priceCents: 50_000_000 }), AT)

    expect(titles(await open({}))).toEqual(["Cheap", "Dear", "Middle"])
    expect(titles(await open({ sort: "price_low" }))).toEqual(["Cheap", "Middle", "Dear"])
    expect(titles(await open({ sort: "price_high" }))).toEqual(["Dear", "Middle", "Cheap"])
  })

  it("says New for a property's first seven days and never again", async () => {
    const { database, alpha } = world
    await activeProperty(world)
    const day = (days: number) => new Date(AT.getTime() + days * DAY_MS)
    expect((await open({}, day(6))).properties[0]!.isNew).toBe(true)
    expect((await open({}, day(8))).properties[0]!.isNew).toBe(false)
    // A change saved later does not bring the tag back.
    const [card] = (await open({})).properties
    const page = await readPublicRealEstate(alpha, card!.slug, database, day(8))
    expect(page!.property.isNew).toBe(false)
  })
})

describe("neighbourhoods", () => {
  it("fill in from the address, and a poster's own pick stays", async () => {
    const { database, alpha, beta } = world
    const [trinity, leslieville] = await neighbourhoods("Trinity Bellwoods", "Leslieville")
    places["48 Sample Ave, Toronto, ON M6J 1G3"] = { lat: 43.65, lng: -79.42, areas: ["Trinity-Bellwoods", "Old Toronto"] }
    places["9 Other St, Toronto, ON"] = { lat: 43.66, lng: -79.34, areas: ["Trinity Bellwoods"] }

    const id = await activeProperty(world)
    expect((await open({})).properties[0]).toMatchObject({ neighbourhood: "Trinity Bellwoods" })

    await updateRealEstate(alpha.id, id, { neighbourhoodId: leslieville!.id }, database)
    await updateRealEstate(alpha.id, id, { address: "9 Other St, Toronto, ON" }, database)
    expect((await propertyRow(database, id))!.neighbourhoodId).toBe(leslieville!.id)

    // One site cannot file a property under another site's category.
    const foreign = await createCategory(beta.id, { name: "Elsewhere" }, database)
    await expect(updateRealEstate(alpha.id, id, { neighbourhoodId: foreign.id }, database)).rejects.toThrow(/not one of this site's/)
    expect(trinity!.slug).toBe("trinity-bellwoods")
  })

  it("have a page each, in the sitemap only while a property is in them", async () => {
    const { database, alpha } = world
    // The Annex holds nothing, so the panel does not offer it.
    const [trinity, leslieville] = await neighbourhoods("Trinity Bellwoods", "Leslieville", "Annex")
    const here = await activeProperty(world, house({ title: "In Trinity", neighbourhoodId: trinity!.id }))
    await activeProperty(world, house({ title: "In Leslieville", neighbourhoodId: leslieville!.id }))
    await activeProperty(world, flat({ title: "Rental in Trinity", neighbourhoodId: trinity!.id }))

    const page = await open({ area: "trinity-bellwoods" })
    expect(page.area).toEqual({ slug: "trinity-bellwoods", name: "Trinity Bellwoods" })
    expect(titles(page)).toEqual(["In Trinity"])
    expect(page.counts).toEqual({ sale: 1, rent: 1 })
    expect(page.choices.neighbourhoods.map((each) => each.name)).toEqual(["Leslieville", "Trinity Bellwoods"])
    // An address part that is no neighbourhood narrows nothing and names none, so its page is a 404.
    expect((await open({ area: "nowhere" })).area).toBeNull()

    const paths = async () =>
      (await realEstateNeighbourhoodSitemapEntries(alpha.id, database, AT)).map((entry) => entry.path).sort()
    expect(await paths()).toEqual(["/real-estate/neighbourhood/leslieville", "/real-estate/neighbourhood/trinity-bellwoods"])
    await markRealEstateEnded(alpha.id, here, { how: "down", by: "admin" }, database, AT)
    // The rental there is over after its 30 days, and then the page holds nothing.
    expect(await realEstateNeighbourhoodSitemapEntries(alpha.id, database, new Date(AT.getTime() + 31 * DAY_MS))).toEqual([
      expect.objectContaining({ path: "/real-estate/neighbourhood/leslieville" }),
    ])

    // A site that stops naming a neighbourhood category shows none of it.
    await saveDirectoryNeighbourhoodCategory(alpha.id, "", database)
    resetPublicDirectoryCacheForTests()
    const plain = await open({})
    expect(plain.choices.neighbourhoods).toEqual([])
    expect(plain.properties.map((each) => each.neighbourhood)).toEqual([""])
    expect(await realEstateNeighbourhoodSitemapEntries(alpha.id, database, AT)).toEqual([])
  })
})

describe("a hidden address", () => {
  const DOOR = { latitude: 43.654321, longitude: -79.412345 }
  const ADDRESS = "48 Sample Ave, Toronto, ON M6J 1G3"

  async function hidden() {
    const { database, alpha } = world
    places[ADDRESS] = { lat: DOOR.latitude, lng: DOOR.longitude }
    await saveDirectoryMapEnabled(alpha.id, true, database)
    await saveDirectoryMapDisplayKey(alpha.id, "map-key-for-tests", database)
    const id = await activeProperty(world, house({ unit: "3", hideAddress: true }))
    return id
  }

  /** Nothing in what a visitor's browser is sent says the number or where the door is. */
  function expectNoDoor(sent: unknown) {
    const text = JSON.stringify(sent)
    expect(text).not.toContain("48 Sample")
    expect(text).not.toContain("unit 3")
    expect(text).not.toContain(String(DOOR.latitude))
    expect(text).not.toContain(String(Math.abs(DOOR.longitude)))
  }

  it("sends a visitor's browser neither the street number nor the real pin", async () => {
    const { database, alpha } = world
    const id = await hidden()
    const row = (await propertyRow(database, id))!
    const spot = { latitude: Number(row.shownLatitude), longitude: Number(row.shownLongitude) }
    // The marker's spot is near the door and never on it.
    const metres = metresBetween(spot, DOOR)
    expect(metres).toBeGreaterThanOrEqual(149)
    expect(metres).toBeLessThanOrEqual(401)

    const cards = await open({})
    expect(cards.properties[0]).toMatchObject({ address: "Sample Ave, Toronto, ON M6J 1G3" })
    expectNoDoor(cards)

    const map = await open({ view: "map" })
    expect(map.map!.pins).toMatchObject([{ approximate: true, latitude: spot.latitude, longitude: spot.longitude, label: "$899K" }])
    expectNoDoor(map)

    const page = await readPublicRealEstate(alpha, cards.properties[0]!.slug, database, AT)
    expect(page!.property.address).toBe("Sample Ave, Toronto, ON M6J 1G3")
    expectNoDoor(page)

    // Measured from the spot, so standing at the door does not read as no distance at all.
    const near = await open({ near: `${DOOR.latitude},${DOOR.longitude}`, radius: 5, sort: "distance" })
    expect(near.properties[0]!.distance).toMatch(/^[1-4]00 m away$/)
    expectNoDoor(near)
  })

  it("is not found by its number, in the list, the search or the suggestions", async () => {
    const { database, alpha } = world
    await hidden()
    expect(titles(await open({ q: "48 Sample" }))).toEqual([])
    expect(titles(await open({ q: "Sample Ave" }))).toEqual(["Brick house"])
    expect(await realEstateSearchResults(alpha.id, "48 Sample", 5, database, AT)).toEqual([])
    expect(await readRealEstateSuggestions(alpha.id, "48 Sample", 3, database, AT)).toEqual([])
    expect(await realEstateSearchResults(alpha.id, "Sample Ave", 5, database, AT)).toMatchObject([
      { type: "Property", title: "Brick house, $899,000", path: "/real-estate/brick-house" },
    ])
  })

  it("hides a number that has a unit written before it, on the page and from the search", async () => {
    const { database, alpha } = world
    const id = await activeProperty(
      world,
      house({ title: "Corner flat", address: "Unit 3, 77 Other St, Toronto", hideAddress: true })
    )
    const row = (await propertyRow(database, id))!
    const page = await readPublicRealEstate(alpha, row.slug, database, AT)
    expect(page!.property.address).toBe("Other St, Toronto")
    expect(JSON.stringify(page)).not.toContain("77 Other")
    expect(titles(await open({ q: "77 Other" }))).toEqual([])
    expect(titles(await open({ q: "Unit 3" }))).toEqual([])
    expect(titles(await open({ q: "Other St" }))).toEqual(["Corner flat"])
    expect(await realEstateSearchResults(alpha.id, "77 Other", 5, database, AT)).toEqual([])
  })

  it("keeps the same spot however often it is read or saved, and shows the door again once unticked", async () => {
    const { database, alpha } = world
    const id = await hidden()
    const first = (await propertyRow(database, id))!
    await updateRealEstate(alpha.id, id, { title: "Brick house, renovated" }, database)
    await updateRealEstate(alpha.id, id, { hideAddress: true }, database)
    const second = (await propertyRow(database, id))!
    expect([second.shownLatitude, second.shownLongitude]).toEqual([first.shownLatitude, first.shownLongitude])

    await updateRealEstate(alpha.id, id, { hideAddress: false }, database)
    const map = await open({ view: "map" })
    expect(map.map!.pins).toMatchObject([{ approximate: false, latitude: DOOR.latitude, longitude: DOOR.longitude }])
    expect(map.map!.pins[0]!.card.address).toBe("48 Sample Ave, Toronto, ON M6J 1G3, unit 3")
  })

  it("draws a share picture with no number, and no price once it is sold", async () => {
    const { database, alpha } = world
    const [leslieville] = await neighbourhoods("Leslieville")
    const id = await hidden()
    await updateRealEstate(alpha.id, id, { neighbourhoodId: leslieville!.id }, database)
    const allow = async (..._args: Parameters<typeof enforceRateLimit>) => {}
    const picture = async () => {
      const page = (await readPublicRealEstate(alpha, "brick-house", database, AT))!
      const response = await realEstateShareImageResponse({
        request: new Request(`https://alpha.test/real-estate/share-image/brick-house?v=${page.shareImageVersion}`),
        site: alpha,
        slug: "brick-house",
        requestAddress: "203.0.113.7",
        database,
        limit: allow,
        draw: renderListingShareImage,
      })
      return { page, status: response.status, svg: await response.text() }
    }

    const up = await picture()
    expect(up.page.shareLine).toBe("$899,000 · 3 bd · 2.5 ba · 1,450 sq ft · Leslieville")
    expect(up.status).toBe(200)
    expect(up.svg).toContain("Leslieville")
    expect(up.svg).not.toContain("48 Sample")

    await markRealEstateEnded(alpha.id, id, { how: "done", showAsEnded: true, by: "admin" }, database, AT)
    const sold = await picture()
    expect(sold.page.shareLine).toBe("Sold · Leslieville")
    expect(sold.svg).not.toContain("899")
  })
})

describe("properties elsewhere on the site", () => {
  it("are in the search, the sitemap and the feed while active and public, and nowhere after", async () => {
    const { database, alpha, beta, admin } = world
    const id = await activeProperty(world)
    await activeProperty(world, house({ title: "Beta house" }), AT, beta.id)
    await createRealEstate(alpha.id, { title: "Brick draft", deal: "sale", listingId: null }, { userId: admin.id, email: admin.email }, database)

    expect((await realEstateSearchResults(alpha.id, "brick", 5, database, AT)).map((each) => each.title)).toEqual(["Brick house, $899,000"])
    expect(await readRealEstateSuggestions(alpha.id, "brick", 3, database, AT)).toEqual([
      { title: "Brick house, $899,000", slug: "brick-house" },
    ])
    expect(await realEstateSitemapFiles(alpha.id, database, AT)).toHaveLength(1)
    expect((await realEstateSitemapFile(alpha.id, 0, database, AT))!.map((entry) => entry.path)).toEqual(["/real-estate/brick-house"])
    expect(await newestRealEstateForFeed(alpha.id, 10, database, AT)).toMatchObject([
      { title: "Brick house, $899,000", slug: "brick-house", listedAt: AT },
    ])

    // Kept for members: nobody signed out is told a property exists.
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "members" }, database)
    expect(await realEstateSearchResults(alpha.id, "brick", 5, database, AT)).toEqual([])
    expect(await readRealEstateSuggestions(alpha.id, "brick", 3, database, AT)).toEqual([])
    expect(await newestRealEstateForFeed(alpha.id, 10, database, AT)).toEqual([])
    resetPublicDirectoryCacheForTests()
    expect(await realEstateSitemapFiles(alpha.id, database, AT)).toEqual([])
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "everyone" }, database)

    // An ended property leaves at once.
    await markRealEstateEnded(alpha.id, id, { how: "down", by: "admin" }, database, AT)
    resetPublicDirectoryCacheForTests()
    expect(await realEstateSearchResults(alpha.id, "brick", 5, database, AT)).toEqual([])
    expect(await realEstateSitemapFiles(alpha.id, database, AT)).toEqual([])
    expect(await newestRealEstateForFeed(alpha.id, 10, database, AT)).toEqual([])
  })

  it("fill a home page row, which is left off while nothing matches", async () => {
    const { database, alpha } = world
    const [leslieville] = await neighbourhoods("Leslieville")
    const condo = await createRealEstateKind(alpha.id, { name: "Condo", color: "blue" }, database)
    expect(await readPropertiesRow(alpha.id, { deal: "rent" }, database, AT)).toBeNull()

    await activeProperty(world)
    await activeProperty(world, house({ title: "Leslieville condo", kindId: condo.id, neighbourhoodId: leslieville!.id }))
    await activeProperty(world, flat())

    const rent = await readPropertiesRow(alpha.id, { deal: "rent", count: 6 }, database, AT)
    expect(rent).toMatchObject({ action: { label: "Browse properties", href: "/real-estate?tab=rent" }, properties: [{ title: "Lake flat" }] })
    const sale = await readPropertiesRow(alpha.id, {}, database, AT)
    expect(sale!.properties).toHaveLength(2)
    expect(sale!.action.href).toBe("/real-estate")

    const narrowed = await readPropertiesRow(alpha.id, { kindId: condo.id, neighbourhoodId: leslieville!.id }, database, AT)
    expect(narrowed!.properties.map((each) => each.title)).toEqual(["Leslieville condo"])
    expect(narrowed!.action.href).toBe(`/real-estate?kind=${condo.id}&area=leslieville`)

    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "off" }, database)
    expect(await readPropertiesRow(alpha.id, {}, database, AT)).toBeNull()
  })

  it("show on the listing they were posted through, newest three and how many in all", async () => {
    const { database, alpha, realty } = world
    for (const [index, title] of ["One", "Two", "Three", "Four"].entries()) {
      await activeProperty(world, house({ title }), new Date(AT.getTime() + index * 60_000), alpha.id, { listingId: realty.id })
    }
    await activeProperty(world, house({ title: "Somebody else's" }))

    const box = await newestRealEstateCards(alpha.id, { listingId: realty.id, limit: 3 }, database, new Date(AT.getTime() + DAY_MS))
    expect(box.cards.map((each) => each.title)).toEqual(["Four", "Three", "Two"])
    expect(box.total).toBe(4)
    // The link under the box opens the Real estate page narrowed to that listing.
    const all = await readOpenRealEstate(alpha, { by: realty.slug }, database, new Date(AT.getTime() + DAY_MS))
    expect(all.lister).toEqual({ slug: realty.slug, name: "Harbour Realty" })
    expect(all.total).toBe(4)
  })
})

describe("Recently sold", () => {
  it("lists what was marked sold or rented with the tick, with the day and never a price", async () => {
    const { database, alpha } = world
    const [leslieville] = await neighbourhoods("Leslieville")
    const shown = await activeProperty(world, house({ title: "Sold and shown", neighbourhoodId: leslieville!.id, featuredImage: "/media/front.jpg" }))
    const quiet = await activeProperty(world, house({ title: "Sold quietly" }))
    const down = await activeProperty(world, house({ title: "Taken down" }))
    const rented = await activeProperty(world, flat({ title: "Rented and shown" }))
    const later = new Date(AT.getTime() + DAY_MS)
    await markRealEstateEnded(alpha.id, shown, { how: "done", showAsEnded: true, by: "poster" }, database, AT)
    await markRealEstateEnded(alpha.id, quiet, { how: "done", showAsEnded: false, by: "poster" }, database, AT)
    await markRealEstateEnded(alpha.id, down, { how: "down", by: "admin" }, database, AT)
    await markRealEstateEnded(alpha.id, rented, { how: "done", showAsEnded: true, by: "admin" }, database, later)

    const page = await readSoldRealEstate(alpha, 1, database, later)
    expect(page.properties).toEqual([
      { slug: "rented-and-shown", title: "Rented and shown", line: "Rented Jan 6, 2099", neighbourhood: "", image: "", building: false },
      { slug: "sold-and-shown", title: "Sold and shown", line: "Sold Jan 5, 2099", neighbourhood: "Leslieville", image: "/media/front.jpg", building: false },
    ])
    expect(page.total).toBe(2)
    expect(JSON.stringify(page)).not.toMatch(/899|2,400|\$/)

    // It stays for 12 months: the one sold a day earlier has just gone.
    resetPublicDirectoryCacheForTests()
    const yearOn = await readSoldRealEstate(alpha, 1, database, new Date(AT.getTime() + 365.5 * DAY_MS))
    expect(yearOn.properties.map((each) => each.title)).toEqual(["Rented and shown"])
  })

  it("lets whoever marked it stop showing it sooner", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, house({ featuredImage: "/media/front.jpg" }))
    await markRealEstateEnded(alpha.id, id, { how: "done", showAsEnded: true, by: "poster" }, database, AT)
    expect((await readPublicRealEstate(alpha, "brick-house", database, AT))!.state).toBe("sold")

    expect(await stopShowingAsEnded(alpha.id, id, database)).toBe(true)
    // A second click has nothing left to stop.
    expect(await stopShowingAsEnded(alpha.id, id, database)).toBe(false)
    // Nothing waits for the page kept from a moment ago to run out: consent that ended shows at once.
    expect((await readSoldRealEstate(alpha, 1, database, AT)).total).toBe(0)
    const page = (await readPublicRealEstate(alpha, "brick-house", database, AT))!
    expect(page.state).toBe("gone")
    expect(page.property.featuredImage).toBe("")
  })
})

describe("Typical prices by area", () => {
  it("gives the middle asking price of five or more, never an average, and leaves thinner lines out", async () => {
    const { database, alpha } = world
    const [leslieville] = await neighbourhoods("Leslieville")
    const houseKind = await createRealEstateKind(alpha.id, { name: "House", color: "green" }, database)
    const condo = await createRealEstateKind(alpha.id, { name: "Condo", color: "blue" }, database)
    const inArea = { neighbourhoodId: leslieville!.id, kindId: houseKind.id }
    const ids: string[] = []
    // One mansion among five: the middle is $700,000, the average would be $1,520,000.
    for (const [index, dollars] of [500_000, 600_000, 700_000, 800_000, 5_000_000].entries()) {
      ids.push(await activeProperty(world, house({ title: `House ${index}`, priceCents: dollars * 100, ...inArea })))
    }
    for (const index of [0, 1, 2, 3]) {
      await activeProperty(world, house({ title: `Condo ${index}`, priceCents: 40_000_000, kindId: condo.id, neighbourhoodId: leslieville!.id }))
    }
    // Sold counts for 12 months. One an admin took down never does.
    await markRealEstateEnded(alpha.id, ids[0]!, { how: "done", by: "poster" }, database, AT)
    const pulled = await activeProperty(world, house({ title: "Pulled", priceCents: 100, ...inArea }))
    await markRealEstateEnded(alpha.id, pulled, { how: "down", by: "admin" }, database, AT)

    const page = await readTypicalPrices(alpha, database, AT)
    expect(page.lines).toEqual({
      sale: [{ neighbourhood: "Leslieville", neighbourhoodSlug: "leslieville", kind: "House", typical: "$700,000", count: 5 }],
      rent: [],
    })

    // After 12 months the sold one drops out, and four is too few to say.
    resetPublicDirectoryCacheForTests()
    const nextYear = await readTypicalPrices(alpha, database, new Date(AT.getTime() + 370 * DAY_MS))
    expect(nextYear.lines.sale).toEqual([])
  })

  it("counts each unit of a building once, rented or not, and never the building itself", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat({ title: "Quay Lofts" }))
    await saveRealEstateUnits(
      alpha.id,
      id,
      [unit("1", 100_000, 1), unit("2", 200_000, 1), unit("3", 300_000, 2, true), unit("4", 400_000, 2), unit("5", 500_000, 3)],
      database
    )
    const page = await readTypicalPrices(alpha, database, AT)
    expect(page.lines.rent).toEqual([
      { neighbourhood: "Other areas", neighbourhoodSlug: null, kind: "Other kinds", typical: "$3,000 a month", count: 5 },
    ])
  })
})
