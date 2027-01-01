import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { trackerDate } from "@/lib/city-tracker/tracker-date"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import {
  changeTrackerPlaces,
  createTrackerPlace,
  deleteTrackerPlaces,
  duplicateTrackerPlace,
  findTrackerPlace,
  listTrackerPlaces,
  matchingPlaceIds,
  placeOfListing,
  publishTrackerPlace,
  TRACKER_ERRORS,
  trackerFilterCounts,
  trackerGapsOf,
  trackerStateCounts,
  updateTrackerPlace,
} from "@/server/city-tracker/places"
import { cityTrackerSteps } from "@/server/city-tracker/schema"
import { changeStanding } from "@/server/city-tracker/steps"
import { addPlace, AT, closeTrackerWorld, trackerWorld, type TrackerWorld } from "@/server/city-tracker/test-tracker"
import { categoryDeleteImpact, createCategory } from "@/server/directory/categories"
import { deleteListings } from "@/server/directory/listings"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { categoryRelationships } from "@/server/directory/schema"
import { saveDirectoryNeighbourhoodCategory } from "@/server/directory/settings"

let world: TrackerWorld
beforeEach(async () => {
  world = await trackerWorld()
})
afterAll(closeTrackerWorld)

const find = async (id: string, site = world.alpha) => findTrackerPlace(site, id, world.database, AT)
const names = async (query: Partial<Parameters<typeof listTrackerPlaces>[1]> = {}, site = world.alpha) =>
  (await listTrackerPlaces(site, { state: "published", ...query }, world.database, AT)).places.map((place) => place.name)

async function neighbourhoods() {
  const parent = await createCategory(world.alpha, { name: "Areas" }, world.database)
  const leslieville = await createCategory(world.alpha, { name: "Leslieville", parentId: parent.id }, world.database)
  const riverdale = await createCategory(world.alpha, { name: "Riverdale", parentId: parent.id }, world.database)
  const sushi = await createCategory(world.alpha, { name: "Sushi" }, world.database)
  await saveDirectoryNeighbourhoodCategory(world.alpha, parent.id, world.database)
  return { leslieville: leslieville.id, riverdale: riverdale.id, sushi: sushi.id }
}

describe("a new place", () => {
  it("needs only a name, and starts as a draft that can't be published yet", async () => {
    const { id } = await createTrackerPlace(world.alpha, { name: "Bar Nori" }, { userId: world.admin.id }, world.database, AT)
    expect(await find(id)).toMatchObject({ state: "draft", status: null, slug: "bar-nori", kind: null })
    await expect(publishTrackerPlace(world.alpha, id, world.database, AT)).rejects.toThrow("Add a status first.")
    await changeStanding(world.alpha, id, { status: "soon" }, world.database, AT)
    await expect(publishTrackerPlace(world.alpha, id, world.database, AT)).rejects.toThrow("Add an address first.")
    await updateTrackerPlace(world.alpha, id, { address: "Queen and Carlaw" }, world.database, AT)
    await publishTrackerPlace(world.alpha, id, world.database, AT)
    expect(await find(id)).toMatchObject({ state: "published", firstPublishedAt: AT })
    await expect(updateTrackerPlace(world.alpha, id, { address: " " }, world.database, AT)).rejects.toThrow(TRACKER_ERRORS.needsAddress)
  })

  it("takes its name and address from a listing, once, and never another site's", async () => {
    const by = { userId: world.admin.id }
    const make = (listingId: string) => createTrackerPlace(world.alpha, { name: "", listingId }, by, world.database, AT)
    const { id } = await make(world.bistro.id)
    expect(await find(id)).toMatchObject({ name: "Harbour Bistro", address: "Harbour Bistro, Toronto", listing: { id: world.bistro.id } })
    expect((await placeOfListing(world.alpha, world.bistro.id, world.database, AT))?.id).toBe(id)
    await expect(make(world.bistro.id)).rejects.toThrow("already, as Harbour Bistro")
    await expect(make(world.betaPlace.id)).rejects.toThrow(TRACKER_ERRORS.listingGone)
  })

  it("never takes an address the site keeps for itself", async () => {
    expect((await addPlace(world, "Month")).slug).toBe("month-2")
    const { id } = await addPlace(world, "Bar Nori")
    await expect(updateTrackerPlace(world.alpha, id, { slug: "year" }, world.database)).rejects.toThrow(TRACKER_ERRORS.reservedSlug)
  })
})

describe("saving", () => {
  it("writes only what was sent, and forwards an old address", async () => {
    const { id } = await addPlace(world, "Bar Nori", { summary: "Hand rolls" })
    await updateTrackerPlace(world.alpha, id, { website: "barnori.example", slug: "nori" }, world.database)
    expect(await find(id)).toMatchObject({ summary: "Hand rolls", website: "https://barnori.example", slug: "nori" })
    expect(await currentAddressFor(world.alpha, "tracker-place", "bar-nori", world.database)).toBe("nori")
    await expect(updateTrackerPlace(world.beta, id, { summary: "Mine" }, world.database)).rejects.toThrow(TRACKER_ERRORS.gone)
  })

  it("names a news link's source from its address, and drops one that isn't a link", async () => {
    const { id } = await addPlace(world, "Bar Nori")
    const link = { url: "https://www.paper.example/a", title: "", source: "", date: "2026-12-01" }
    await updateTrackerPlace(world.alpha, id, { news: [link, { ...link, url: "javascript:alert(1)" }] }, world.database)
    expect((await find(id))!.news).toEqual([{ ...link, source: "paper.example" }])
  })

  it("starts a new photo with no focus and no credit", async () => {
    const { id } = await addPlace(world, "Bar Nori", { photo: "https://img.example/a.jpg", photoFocus: { x: 10, y: 20 }, photoCredit: "Sam" })
    await updateTrackerPlace(world.alpha, id, { photo: "https://img.example/b.jpg" }, world.database)
    expect(await find(id)).toMatchObject({ photo: "https://img.example/b.jpg", photoFocus: null, photoCredit: "" })
  })

  it("never lets two places each be before the other", async () => {
    const a = await addPlace(world, "Old Diner")
    const b = await addPlace(world, "Bar Nori")
    const c = await addPlace(world, "Cafe Three")
    await updateTrackerPlace(world.alpha, b.id, { before: { placeId: a.id } }, world.database)
    await updateTrackerPlace(world.alpha, c.id, { before: { placeId: b.id } }, world.database)
    await expect(updateTrackerPlace(world.alpha, a.id, { before: { placeId: c.id } }, world.database)).rejects.toThrow("can't each be before")
    await expect(updateTrackerPlace(world.alpha, a.id, { before: { placeId: a.id } }, world.database)).rejects.toThrow("can't each be before")
    const other = await addPlace(world, "Beta Bar", { site: world.beta })
    await expect(updateTrackerPlace(world.alpha, a.id, { before: { placeId: other.id } }, world.database)).rejects.toThrow(TRACKER_ERRORS.gone)
  })
})

describe("neighbourhood and categories", () => {
  it("keeps the two apart, and counts the place when its category is deleted", async () => {
    const { leslieville, riverdale, sushi } = await neighbourhoods()
    const { id } = await addPlace(world, "Bar Nori")
    await updateTrackerPlace(world.alpha, id, { neighbourhoodId: leslieville, categoryIds: [sushi] }, world.database)
    expect(await find(id)).toMatchObject({ neighbourhood: { name: "Leslieville" }, categories: [{ name: "Sushi" }] })
    await updateTrackerPlace(world.alpha, id, { neighbourhoodId: riverdale }, world.database)
    expect(await find(id)).toMatchObject({ neighbourhood: { name: "Riverdale" }, categories: [{ name: "Sushi" }] })
    expect(await categoryDeleteImpact(world.alpha, sushi, world.database)).toMatchObject({ trackerPlaces: 1, listings: 0 })
    expect(await names({ neighbourhoodId: riverdale })).toEqual(["Bar Nori"])
    expect(await names({ neighbourhoodId: leslieville })).toEqual([])
  })
})

describe("the list", () => {
  it("filters and sorts by how each place stands today", async () => {
    await addPlace(world, "Soon Later", { standing: { status: "soon", date: trackerDate("2027-06-01", "month") } })
    await addPlace(world, "Soon First", { standing: { status: "soon", date: trackerDate("2027-02-01", "month") } })
    await addPlace(world, "Soon Undated")
    await addPlace(world, "A Tower", { standing: { status: "building", stage: "planned" }, kindId: world.shop })
    // Its last day was yesterday, and no job has run.
    const gone = await addPlace(world, "Overdue Cafe", { standing: { status: "open", date: null, lastDay: "2026-12-29" }, at: new Date("2026-12-20T17:00:00Z") })
    await addPlace(world, "Beta Bar", { site: world.beta })
    expect(await names({ sort: "status" })).toEqual(["Soon First", "Soon Later", "Soon Undated", "A Tower", "Overdue Cafe"])
    expect(await names({ status: "closed" })).toEqual(["Overdue Cafe"])
    expect(await names({ status: "open" })).toEqual([])
    expect(await names({ stage: "planned" })).toEqual(["A Tower"])
    expect(await names({ kindId: world.shop })).toEqual(["A Tower"])
    expect(await names({ search: "cafe, tor" })).toEqual(["Overdue Cafe"])
    expect(await find(gone.id)).toMatchObject({ status: "closed", date: { start: "2026-12-29" } })
    expect(await trackerStateCounts(world.alpha, {}, world.database)).toEqual({ draft: 0, published: 5 })
    // The counts on the tabs follow the search and Filter.
    expect(await trackerStateCounts(world.alpha, { search: "soon" }, world.database, AT)).toEqual({ draft: 0, published: 3 })
    expect(await trackerStateCounts(world.alpha, { status: "closed" }, world.database, AT)).toEqual({ draft: 0, published: 1 })
  })

  it("says what a published place still needs, the same in the list and in the record", async () => {
    const words: WrittenPageNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hand rolls." }] }] }
    const news = [{ url: "https://paper.example/a", title: "", source: "", date: "" }]
    await addPlace(world, "Whole", { photo: "https://img.example/a.jpg", body: words, news })
    await addPlace(world, "Bare")
    await addPlace(world, "Bare Draft", { published: false })
    await addPlace(world, "Has Listing", { photo: "https://img.example/a.jpg", body: words, listingId: world.bistro.id })
    // No neighbourhoods are picked in Settings, so nobody lacks one.
    expect(await names({ gap: "any" })).toEqual(["Bare"])
    for (const gap of ["photo", "writeUp", "news"] as const) expect(await names({ gap })).toEqual(["Bare"])
    await neighbourhoods()
    expect((await names({ gap: "neighbourhood", sort: "name" })).length).toBe(3)
    const { places } = await listTrackerPlaces(world.alpha, { state: "published" }, world.database, AT)
    for (const row of places) {
      const gaps = trackerGapsOf((await find(row.id))!, true)
      for (const gap of ["photo", "writeUp", "neighbourhood", "news"] as const) {
        expect((await names({ gap })).includes(row.name), `${row.name} ${gap}`).toBe(gaps.includes(gap))
      }
    }
  })
})

describe("changing many", () => {
  it("publishes the ready ones and says why the rest stayed", async () => {
    const ready = await addPlace(world, "Ready", { published: false })
    const bare = await addPlace(world, "Bare", { published: false, standing: {} })
    const up = await addPlace(world, "Up")
    const other = await addPlace(world, "Beta Bar", { site: world.beta, published: false })
    const result = await changeTrackerPlaces(world.alpha, [ready.id, bare.id, up.id, other.id], { kind: "state", state: "published" }, world.database, AT)
    expect(result.done).toEqual([ready.id])
    expect(result.same).toEqual([up.id])
    expect(result.kept).toContainEqual({ id: bare.id, reason: "it has no status yet" })
    expect(result.kept.map((row) => row.id)).toContain(other.id)
    expect((await find(other.id, world.beta))?.state).toBe("draft")
  })

  it("sets a kind and a neighbourhood", async () => {
    const { leslieville } = await neighbourhoods()
    const { id } = await addPlace(world, "Bar Nori")
    await changeTrackerPlaces(world.alpha, [id], { kind: "kind", kindId: world.shop }, world.database, AT)
    await changeTrackerPlaces(world.alpha, [id], { kind: "neighbourhood", neighbourhoodId: leslieville }, world.database, AT)
    expect(await find(id)).toMatchObject({ kind: { name: "Shop" }, neighbourhood: { name: "Leslieville" } })
    await expect(
      changeTrackerPlaces(world.alpha, [id], { kind: "kind", kindId: world.betaRestaurant }, world.database, AT)
    ).rejects.toThrow("no longer exists")
  })
})

describe("copying and deleting", () => {
  it("copies the words and never the photo, the listing or how it stands", async () => {
    const { id } = await addPlace(world, "Harbour Bistro", { photo: "https://img.example/a.jpg", summary: "By the water", listingId: world.bistro.id })
    const copy = await duplicateTrackerPlace(world.alpha, id, { userId: world.admin.id }, world.database)
    expect(await find(copy.id)).toMatchObject({
      name: "Harbour Bistro (copy)",
      summary: "By the water",
      photo: "",
      listing: null,
      state: "draft",
      status: null,
    })
  })

  it("takes its steps, categories and old address along, and nothing of another site", async () => {
    const { sushi } = await neighbourhoods()
    const { id } = await addPlace(world, "Bar Nori")
    const other = await addPlace(world, "Beta Bar", { site: world.beta })
    await updateTrackerPlace(world.alpha, id, { categoryIds: [sushi], slug: "nori" }, world.database)
    expect(await deleteTrackerPlaces(world.alpha, [id, other.id], world.database)).toEqual({ done: [id], kept: [other.id] })
    expect(await world.database.select().from(cityTrackerSteps).where(eq(cityTrackerSteps.placeId, id))).toEqual([])
    expect(await world.database.select().from(categoryRelationships).where(eq(categoryRelationships.contentId, id))).toEqual([])
    expect(await currentAddressFor(world.alpha, "tracker-place", "bar-nori", world.database)).toBeNull()
    expect(await find(other.id, world.beta)).not.toBeNull()
  })

  it("stays up when its listing is deleted", async () => {
    const { id } = await addPlace(world, "Harbour Bistro", { listingId: world.bistro.id })
    await deleteListings(world.alpha, [world.bistro.id], world.database)
    expect(await find(id)).toMatchObject({ state: "published", listing: null, name: "Harbour Bistro" })
  })
})

describe("Select and Filter over every page", () => {
  it("ticks this tab's places, and counts statuses and neighbourhoods", async () => {
    const areas = await neighbourhoods()
    const nori = await addPlace(world, "Bar Nori")
    await updateTrackerPlace(world.alpha, nori.id, { neighbourhoodId: areas.leslieville }, world.database)
    await addPlace(world, "Old Diner", { standing: { status: "closed" } })
    await addPlace(world, "Draft", { published: false })
    await addPlace(world, "Away", { site: world.beta })
    const query = { state: "published" as const }
    const ids = (await listTrackerPlaces(world.alpha, query, world.database, AT)).places.map((place) => place.id)
    expect((await matchingPlaceIds(world.alpha, query, world.database, AT)).sort()).toEqual(ids.sort())
    expect(ids).toHaveLength(2)
    const counts = await trackerFilterCounts(
      world.alpha,
      { ...query, neighbourhoodIds: [areas.leslieville, areas.riverdale] },
      world.database,
      AT
    )
    expect(counts.status).toMatchObject({ soon: 1, closed: 1 })
    expect(counts.neighbourhood[areas.leslieville]).toBe(1)
    expect(counts.neighbourhood[areas.riverdale] ?? 0).toBe(0)
  })
})
