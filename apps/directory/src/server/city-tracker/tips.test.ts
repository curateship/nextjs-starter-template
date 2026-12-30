import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import { trackerDate } from "@/lib/city-tracker/tracker-date"
import { trackerNeeds } from "@/server/city-tracker/needs"
import { closePlaceReports, openPlaceReports } from "@/server/city-tracker/place-reports"
import { findTrackerPlace, listTrackerPlaces } from "@/server/city-tracker/places"
import { closeListing, closeQuestion, listingsLikePlace, makeListingFromPlace } from "@/server/city-tracker/listings-joined"
import { createPlaceSaveCollection, placeSaveState, setPlaceSaved } from "@/server/city-tracker/saves"
import { placesLike, suggestBefore } from "@/server/city-tracker/same-place"
import { cityTrackerPlaces, cityTrackerTips } from "@/server/city-tracker/schema"
import { stepsOfPlaces } from "@/server/city-tracker/steps"
import {
  addPlace,
  AT,
  closeTrackerWorld,
  DAY_MS,
  daysLater,
  publishedListing,
  trackerWorld,
  type TrackerWorld,
} from "@/server/city-tracker/test-tracker"
import { answerTip, createTip, findTip, sweepUnconfirmedTips, TIP_ERRORS, verifyTip, type TipInput } from "@/server/city-tracker/tips"
import { setPageVisibility } from "@/server/content/pages"
import { findListing, updateListing } from "@/server/directory/listings"
import { createReport, listReports } from "@/server/directory/reports"
import { savedCollectionsForUser } from "@/server/directory/saves"
import { insertUser } from "@/server/test-support"

let world: TrackerWorld
beforeEach(async () => {
  world = await trackerWorld()
})
afterAll(closeTrackerWorld)

const tip = (patch: Partial<TipInput> = {}): TipInput => ({
  what: "soon",
  name: "Bar Nori",
  address: "1 Queen St E, Toronto",
  date: null,
  link: "https://news.test/bar-nori",
  words: "Paper on the windows.",
  contactEmail: "Sam@Example.com",
  photo: null,
  ...patch,
})
const send = async (patch: Partial<TipInput> = {}, at = new Date()) => {
  const sent = await createTip(world.alpha, tip(patch), world.database, vi.fn(), at)
  if (sent.outcome !== "sent") throw new Error("merged")
  return sent
}
const confirmed = async (patch: Partial<TipInput> = {}) => {
  const sent = await send(patch)
  await verifyTip(sent.token, world.database)
  return sent
}
const find = async (id: string) => (await findTrackerPlace(world.alpha, id, world.database, AT))!

describe("a tip", () => {
  it("reaches no admin until the link in its email is clicked, and never another site", async () => {
    const sent = await send()
    expect(sent).toMatchObject({ contactEmail: "sam@example.com", name: "Bar Nori" })
    expect(await findTip(world.alpha, sent.id, world.database)).toBeNull()
    expect(await trackerNeeds(world.alpha, world.database, AT)).toEqual([])
    expect(await verifyTip("made-up", world.database)).toEqual({ outcome: "unknown" })
    expect(await verifyTip(sent.token, world.database)).toEqual({ outcome: "verified", siteId: world.alpha, name: "Bar Nori" })
    expect(await verifyTip(sent.token, world.database)).toEqual({ outcome: "already", waiting: true })
    expect(await trackerNeeds(world.alpha, world.database, AT)).toMatchObject([{ kind: "tip", id: sent.id, name: "Bar Nori" }])
    expect(await findTip(world.beta, sent.id, world.database)).toBeNull()
    expect(await trackerNeeds(world.beta, world.database, AT)).toEqual([])
  })

  it("refuses what it can't use, and a double click is one tip", async () => {
    await expect(send({ name: " " })).rejects.toThrow("Add the name of the place.")
    await expect(send({ address: "" })).rejects.toThrow("Say where it is.")
    await expect(send({ contactEmail: "sam" })).rejects.toThrow("email address")
    await expect(send({ what: "closed", date: trackerDate("2099-01-01", "day") })).rejects.toThrow("That day hasn't come yet.")
    await send()
    expect(await createTip(world.alpha, tip({ name: "bar  nori" }), world.database, vi.fn())).toEqual({
      outcome: "merged",
      contactEmail: "sam@example.com",
    })
  })

  it("runs out after three days, and is deleted when nobody confirms it", async () => {
    const old = await send({}, new Date(Date.now() - 4 * DAY_MS))
    expect(await verifyTip(old.token, world.database)).toEqual({ outcome: "expired" })
    expect(await sweepUnconfirmedTips(world.database)).toBe(0)
    expect(await sweepUnconfirmedTips(world.database, daysLater(5, new Date()))).toBe(1)
  })

  it("becomes a draft with its link as news, once", async () => {
    const { id } = await confirmed({ date: trackerDate("2027-03-01", "month") })
    const answer = await answerTip(world.alpha, id, { kind: "draft", usePhoto: false }, world.admin.id, world.database, AT)
    expect(answer).toMatchObject({ used: true, contactEmail: "sam@example.com" })
    const place = await find(answer.placeId!)
    expect(place).toMatchObject({ state: "draft", name: "Bar Nori", status: "soon", date: { start: "2027-03-01", exact: "month" } })
    expect(place.news).toMatchObject([{ url: "https://news.test/bar-nori" }])
    // The sender's address is nowhere on the place.
    expect(JSON.stringify(place)).not.toContain("sam@example.com")
    await expect(answerTip(world.alpha, id, { kind: "draft", usePhoto: false }, world.admin.id, world.database, AT)).rejects.toThrow(TIP_ERRORS.answered)
  })

  it("adds a step to a place the site has, and a tip turned down changes nothing", async () => {
    const place = await addPlace(world, "Bar Nori", { at: daysLater(-30) })
    const first = await confirmed({ what: "open", date: trackerDate("2026-12-28", "day") })
    await answerTip(world.alpha, first.id, { kind: "add", placeId: place.id, usePhoto: false }, world.admin.id, world.database, AT)
    expect(await find(place.id)).toMatchObject({ status: "open", date: { start: "2026-12-28" }, news: [{ source: "news.test" }] })
    const second = await confirmed({ what: "closed", name: "Bar Nori again" })
    const no = await answerTip(world.alpha, second.id, { kind: "reject", note: "It is open." }, world.admin.id, world.database, AT)
    expect(no).toMatchObject({ used: false, note: "It is open.", placeId: null })
    expect((await find(place.id)).status).toBe("open")
    // Another site's place can't be picked, and the tip stays to be answered.
    const third = await confirmed({ name: "Bar Beta" })
    const theirs = await addPlace(world, "Beta Bar", { site: world.beta })
    await expect(
      answerTip(world.alpha, third.id, { kind: "add", placeId: theirs.id, usePhoto: false }, world.admin.id, world.database, AT)
    ).rejects.toThrow()
    const [row] = await world.database.select().from(cityTrackerTips).where(eq(cityTrackerTips.id, third.id))
    expect(row?.status).toBe("pending_review")
  })
})

describe("a tip with no date", () => {
  const answered = async (what: TipInput["what"], add: boolean) => {
    const { id } = await confirmed({ what })
    const place = add ? await addPlace(world, "Bar Nori", { at: daysLater(-30) }) : null
    const answer = place ? ({ kind: "add", placeId: place.id, usePhoto: false } as const) : ({ kind: "draft", usePhoto: false } as const)
    const { placeId } = await answerTip(world.alpha, id, answer, world.admin.id, world.database, AT)
    const steps = (await stepsOfPlaces([placeId!], world.database)).get(placeId!)!
    return { place: await find(placeId!), steps: steps.map((step) => [step.status, step.happened.start]) }
  }

  it.each([true, false])("starts a closing at today (added to a place: %s)", async (add) => {
    const { place, steps } = await answered("closed", add)
    expect(place).toMatchObject({ status: "closed", date: { start: AT.toISOString().slice(0, 10), exact: "day" } })
    expect(steps.at(-1)).toEqual(["closed", AT.toISOString().slice(0, 10)])
  })

  it.each([true, false])("never makes up the day a place opened (added to a place: %s)", async (add) => {
    const { place, steps } = await answered("open", add)
    expect(place).toMatchObject({ status: "open", date: null })
    expect(steps.filter(([status]) => status === "open")).toEqual([])
  })

  it("keeps the expected opening a place already has", async () => {
    const place = await addPlace(world, "Bar Nori", { at: daysLater(-30), standing: { status: "soon", date: trackerDate("2027-05-01", "month") } })
    const { id } = await confirmed({ what: "building" })
    await answerTip(world.alpha, id, { kind: "add", placeId: place.id, usePhoto: false }, world.admin.id, world.database, AT)
    expect(await find(place.id)).toMatchObject({ status: "building", date: { start: "2027-05-01", exact: "month" } })
  })
})

describe("what waits for an admin", () => {
  it("puts a report that it hasn't closed first, then late places, then disagreements", async () => {
    const { database, alpha } = world
    const closed = await addPlace(world, "Old Diner", { standing: { status: "closed", date: trackerDate("2026-12-01", "day") } })
    await addPlace(world, "Late Cafe", { standing: { status: "soon", date: trackerDate("2026-11-01", "month") }, at: daysLater(-90) })
    await addPlace(world, "On Time", { standing: { status: "soon", date: trackerDate("2026-12-01", "month") }, at: daysLater(-90) })
    await addPlace(world, "Late Draft", { standing: { status: "soon", date: trackerDate("2026-11-01", "month") }, published: false, at: daysLater(-90) })
    await addPlace(world, "Harbour Bistro", { listingId: world.bistro.id, standing: { status: "closed", date: trackerDate("2026-12-05", "day") } })
    await createReport(alpha, { kind: "tracker", subjectId: closed.id, reason: "not_closed", reporterEmail: "sam@example.com" }, database)
    const needs = await trackerNeeds(alpha, database, AT)
    expect(needs.map((need) => [need.kind, need.name])).toEqual([
      ["report", "Old Diner"],
      ["late", "Late Cafe"],
      ["disagree", "Harbour Bistro"],
    ])
    expect(needs[1]!.why).toBe("Was due November 2026")
    expect(await openPlaceReports(alpha, closed.id, database)).toMatchObject([{ reporterEmail: "sam@example.com" }])
    expect(await openPlaceReports(world.beta, closed.id, database)).toEqual([])
    await closePlaceReports(alpha, closed.id, "dismissed", world.admin.id, database)
    expect((await trackerNeeds(alpha, database, AT)).map((need) => need.kind)).toEqual(["late", "disagree"])
  })

  it("takes a report about a published place of this site only", async () => {
    const draft = await addPlace(world, "Secret Diner", { published: false })
    const theirs = await addPlace(world, "Beta Bar", { site: world.beta })
    for (const { id } of [draft, theirs]) {
      await expect(createReport(world.alpha, { kind: "tracker", subjectId: id, reason: "other", note: "Hm." }, world.database)).rejects.toThrow()
    }
    expect((await listReports(world.alpha, {}, world.database)).total).toBe(0)
  })
})

describe("places that look alike", () => {
  it("warns about the same address with a close name, and the same website", async () => {
    const { database, alpha } = world
    const grill = await addPlace(world, "Harbour Grill", { address: "1 Queen St. E, Toronto", website: "https://www.harbourgrill.test/menu" })
    const like = async (name: string, address: string, website = "") =>
      (await placesLike(alpha, { name, address, website }, null, database)).map((each) => [each.name, each.matched])
    expect(await like("Harbour Grill Toronto", "1 Queen St E")).toEqual([["Harbour Grill", "address"]])
    expect(await like("Shoe Box", "1 Queen St E")).toEqual([])
    expect(await like("Another Name", "9 Elsewhere Rd", "http://harbourgrill.test/menu/")).toEqual([["Harbour Grill", "website"]])
    expect(await placesLike(alpha, { name: "Harbour Grill", address: "1 Queen St E" }, grill.id, database)).toEqual([])
    expect(await placesLike(world.beta, { name: "Harbour Grill", address: "1 Queen St E" }, null, database)).toEqual([])
    // The same address with another name is what may have been there before.
    expect(await suggestBefore(alpha, { id: "new", address: "1 Queen St E", listingId: null }, database)).toMatchObject([{ placeId: grill.id }])
  })
})

describe("a listing that closes", () => {
  it("joins City tracker as Closed on that day, and answers the reports that said so", async () => {
    const { database, alpha, bistro, admin } = world
    await setPageVisibility(alpha, { path: "/city-tracker", visibility: "everyone" }, database)
    expect((await closeQuestion(alpha, bistro.id, database, AT)).tracker).toMatchObject({ place: null, hasAddress: true, today: "2026-12-30" })
    await createReport(alpha, { kind: "listing", subjectId: bistro.id, reason: "closed" }, database)
    await closeListing(alpha, bistro.id, { closed: trackerDate("2026-12-01", "month"), fixReports: true }, admin.id, database, AT)
    expect((await findListing(alpha, bistro.id, database))?.status).toBe("closed")
    const { places } = await listTrackerPlaces(alpha, { state: "published" }, database, AT)
    expect(places).toMatchObject([{ name: "Harbour Bistro", status: "closed", date: { start: "2026-12-01", exact: "month" } }])
    expect((await listReports(alpha, { status: "open" }, database)).total).toBe(0)
    // Nothing is left to offer.
    expect((await closeQuestion(alpha, bistro.id, database, AT)).tracker).toBeNull()
  })

  it("adds a step to the place it has, and leaves City tracker alone when it isn't ticked", async () => {
    const { database, alpha, bistro, admin } = world
    const place = await addPlace(world, "Harbour Bistro", { listingId: bistro.id, standing: { status: "open", date: trackerDate("2026-02-01", "day") }, at: daysLater(-60) })
    await closeListing(alpha, bistro.id, { closed: trackerDate("2026-12-29", "day"), fixReports: false }, admin.id, database, AT)
    expect((await stepsOfPlaces([place.id], database)).get(place.id)!.map((step) => step.status)).toEqual(["open", "closed"])
    const other = await publishedListing(database, alpha, "Quiet Cafe")
    await closeListing(alpha, other.id, { closed: null, fixReports: false }, admin.id, database, AT)
    expect(await database.$count(cityTrackerPlaces, eq(cityTrackerPlaces.workspaceId, alpha))).toBe(1)
  })
})

describe("a place that opened", () => {
  it("becomes a draft listing, once, after the ones like it were offered", async () => {
    const { database, alpha } = world
    const place = await addPlace(world, "Bar Nori", { address: "1 Queen St E, Toronto", website: "https://barnori.test/", standing: { status: "open", date: null } })
    const there = await publishedListing(database, alpha, "Nori")
    await updateListing(
      alpha,
      there.id,
      { contactLinks: { address: "", menuLinks: [{ type: "website", label: "", value: "https://barnori.test" }], socialLinks: [] } },
      database
    )
    expect(await listingsLikePlace(alpha, place.id, database)).toMatchObject([{ title: "Nori" }])
    const { id } = await makeListingFromPlace(alpha, place.id, database)
    expect(await findListing(alpha, id, database)).toMatchObject({ status: "draft", title: "Bar Nori", contactLinks: { address: "1 Queen St E, Toronto" } })
    expect((await find(place.id)).listing?.id).toBe(id)
    await expect(makeListingFromPlace(alpha, place.id, database)).rejects.toThrow("It has a listing already")
  })
})

describe("saving a place", () => {
  it("goes in the visitor's own lists, and drops out while it is a draft", async () => {
    const { database, alpha, beta } = world
    const sam = await insertUser(database, { email: "sam@saves.test" })
    const pat = await insertUser(database, { email: "pat@saves.test" })
    const { id } = await addPlace(world, "Bar Nori")
    const [list] = await createPlaceSaveCollection(alpha, sam.id, { trackerPlaceId: id, name: "To try" }, database)
    const saved = async () => (await savedCollectionsForUser(sam.id, database)).find((each) => each.id === list!.id)!.places.map((each) => each.name)
    expect(await saved()).toEqual(["Bar Nori"])
    // Pat has the list every account starts with, and never sees Sam's.
    expect((await placeSaveState(alpha, pat.id, id, database)).map((each) => [each.name, each.saved])).toEqual([["Saved", false]])
    await expect(placeSaveState(beta, sam.id, id, database)).rejects.toThrow("not available")
    await expect(setPlaceSaved(alpha, pat.id, { collectionId: list!.id, trackerPlaceId: id, saved: false }, database)).rejects.toThrow()
    await database.update(cityTrackerPlaces).set({ state: "draft" }).where(eq(cityTrackerPlaces.id, id))
    expect(await saved()).toEqual([])
    await database.update(cityTrackerPlaces).set({ state: "published" }).where(eq(cityTrackerPlaces.id, id))
    expect(await saved()).toEqual(["Bar Nori"])
    await setPlaceSaved(alpha, sam.id, { collectionId: list!.id, trackerPlaceId: id, saved: false }, database)
    expect(await saved()).toEqual([])
  })
})
