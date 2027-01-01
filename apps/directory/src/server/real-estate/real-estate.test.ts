import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { PRICE_MISSING, PRICE_STAYS } from "@/lib/real-estate/real-estate-fields"
import { deleteListings, saveListingAsAdmin } from "@/server/directory/listings"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createRealEstateKind, deleteRealEstateKind, listRealEstateKinds } from "@/server/real-estate/kinds"
import {
  approveRealEstate,
  changesDroppedByEnding,
  copyRealEstate,
  createRealEstate,
  deleteRealEstate,
  endRealEstate,
  findRealEstate,
  getRealEstateRecord,
  listRealEstate,
  markRealEstateEnded,
  matchingRealEstateIds,
  publishRealEstate,
  REAL_ESTATE_ERRORS,
  realEstateAtListings,
  realEstateDeleteImpact,
  realEstateFilterCounts,
  realEstateTabCounts,
  rejectRealEstate,
  setRealEstateKind,
  updateRealEstate,
} from "@/server/real-estate/real-estate"
import { realEstateCounts, realEstateOverview } from "@/server/real-estate/real-estate-dashboard"
import { siteRealEstate } from "@/server/real-estate/schema"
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
import { endDueRealEstate } from "@/server/real-estate/upkeep"

/** The properties themselves: one site's never touch another's, and none is public without a price. */

let world: RealEstateWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
})
afterEach(() => world.client.close())

const by = () => ({ userId: world.admin.id, email: "Admin@Alpha.test" })
const draft = (title = "Brick house", deal: "sale" | "rent" = "sale") =>
  createRealEstate(world.alpha.id, { title, deal, listingId: null, listerName: "Corner Agency" }, by(), world.database)

describe("a property from the dashboard", () => {
  it("starts as a draft with an address of its own, and goes up for 90 days for sale", async () => {
    const { database, alpha, admin, realty } = world
    const { id } = await createRealEstate(alpha.id, { title: "Brick house", deal: "sale", listingId: realty.id }, by(), database)
    expect(await findRealEstate(alpha.id, id, database)).toMatchObject({
      status: "draft",
      slug: "brick-house",
      enquiryEmail: "admin@alpha.test",
      lister: { name: "Harbour Realty", listingId: realty.id },
    })
    await expect(publishRealEstate(alpha.id, id, admin.id, database, AT)).rejects.toThrow(PRICE_MISSING)
    await updateRealEstate(alpha.id, id, { priceCents: 89_900_000 }, database)
    await expect(publishRealEstate(alpha.id, id, admin.id, database, AT)).rejects.toThrow("street address")
    await updateRealEstate(alpha.id, id, { address: "48 Sample Ave, Toronto" }, database)
    await publishRealEstate(alpha.id, id, admin.id, database, AT)
    const up = (await propertyRow(database, id))!
    expect(up.status).toBe("active")
    expect(up.listedAt!.getTime()).toBe(AT.getTime())
    expect(up.endsAt!.getTime()).toBe(AT.getTime() + 90 * DAY_MS)

    const second = await draft()
    expect((await findRealEstate(alpha.id, second.id, database))!.slug).toBe("brick-house-2")
  })

  it("stays up 30 days for rent", async () => {
    const id = await activeProperty(world, flat())
    expect((await propertyRow(world.database, id))!.endsAt!.getTime()).toBe(AT.getTime() + 30 * DAY_MS)
  })

  it("never loses its price while it is active", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world)
    await expect(updateRealEstate(alpha.id, id, { priceCents: null }, database)).rejects.toThrow(PRICE_STAYS)
    expect((await findRealEstate(alpha.id, id, database))!.priceCents).toBe(89_900_000)
    // A draft may lose it again.
    const { id: other } = await draft("Shop")
    await updateRealEstate(alpha.id, other, { priceCents: 100 }, database)
    await updateRealEstate(alpha.id, other, { priceCents: null }, database)
  })

  it("keeps the Real estate pages' own address parts free, and forwards an old address", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world)
    for (const slug of ["sold", "neighbourhood", "prices", "compare", "open-houses.ics", "keep"]) {
      await expect(updateRealEstate(alpha.id, id, { slug }, database)).rejects.toThrow(REAL_ESTATE_ERRORS.reservedSlug)
    }
    await updateRealEstate(alpha.id, id, { slug: "red-brick-house" }, database)
    expect(await currentAddressFor(alpha.id, "property", "brick-house", database)).toBe("red-brick-house")
  })

  it("drops a rental's answers when it becomes a sale", async () => {
    const { database, alpha } = world
    const { id } = await draft("Lake flat", "rent")
    await updateRealEstate(
      alpha.id,
      id,
      { freeFrom: "2099-02-01", leaseMonths: 12, furnished: true, pets: false, includes: ["heat", "water"] },
      database
    )
    expect(await findRealEstate(alpha.id, id, database)).toMatchObject({ leaseMonths: 12, furnished: true, includes: ["heat", "water"] })
    // Month to month and a number of months never both.
    expect(await updateRealEstate(alpha.id, id, { leaseMonthly: true }, database)).toMatchObject({ leaseMonthly: true, leaseMonths: null })
    expect(await updateRealEstate(alpha.id, id, { deal: "sale" }, database)).toMatchObject({
      freeFrom: null,
      leaseMonths: null,
      leaseMonthly: false,
      furnished: null,
      pets: null,
      includes: [],
    })
  })

  it("takes a video tour from YouTube, TikTok and Instagram only", async () => {
    const { database, alpha } = world
    const { id } = await draft()
    const saved = await updateRealEstate(alpha.id, id, { videoUrl: "https://youtu.be/dQw4w9WgXcQ" }, database)
    expect(saved.videoUrl).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    await expect(updateRealEstate(alpha.id, id, { videoUrl: "https://vimeo.com/123456" }, database)).rejects.toThrow()
  })

  it("holds 30 photos and 6 floor plans at most", async () => {
    const { database, alpha } = world
    const { id } = await draft()
    const pictures = (count: number) => Array.from({ length: count }, (_, index) => `/media/p${index}.jpg`)
    const saved = await updateRealEstate(alpha.id, id, { gallery: pictures(30), floorPlans: pictures(6) }, database)
    expect([saved.gallery.length, saved.floorPlans.length]).toEqual([30, 6])
  })
})

describe("one site's properties", () => {
  it("are never read, changed or deleted from another site", async () => {
    const { database, alpha, beta } = world
    const id = await activeProperty(world)
    expect(await findRealEstate(beta.id, id, database)).toBeNull()
    expect(await getRealEstateRecord(beta.id, id, database)).toBeNull()
    await expect(updateRealEstate(beta.id, id, { title: "Mine now" }, database)).rejects.toThrow(REAL_ESTATE_ERRORS.gone)
    await expect(markRealEstateEnded(beta.id, id, { how: "down", by: "admin" }, database)).rejects.toThrow(REAL_ESTATE_ERRORS.gone)
    expect(await deleteRealEstate(beta.id, [id], database)).toEqual({ done: [], kept: [id] })
    expect((await endRealEstate(beta.id, [id], database)).done).toEqual([])
    expect((await listRealEstate(beta.id, { tab: "active" }, database)).total).toBe(0)
    expect((await findRealEstate(alpha.id, id, database))!.status).toBe("active")
  })

  it("cannot be listed by another site's listing", async () => {
    const { database, alpha, elsewhere } = world
    await expect(
      createRealEstate(alpha.id, { title: "House", deal: "sale", listingId: elsewhere.id }, by(), database)
    ).rejects.toThrow("not on this site")
    const { id } = await draft()
    await expect(updateRealEstate(alpha.id, id, { listingId: elsewhere.id }, database)).rejects.toThrow("not on this site")
  })
})

describe("the Properties list", () => {
  it("counts each tab, and narrows by words, deal and kind", async () => {
    const { database, alpha, realty } = world
    const kind = await createRealEstateKind(alpha.id, { name: "Condo", color: "amber" }, database)
    const sale = await activeProperty(world, house(), AT, alpha.id, { listingId: realty.id })
    const rent = await activeProperty(world, flat({ address: "9 Quay Rd, Toronto" }))
    await draft("Draft one")
    await setRealEstateKind(alpha.id, [rent], kind.id, database)

    expect(await realEstateTabCounts(alpha.id, {}, database)).toEqual({ active: 2, waiting: 0, ended: 0, draft: 1 })
    const titles = async (query: Parameters<typeof listRealEstate>[1]) =>
      (await listRealEstate(alpha.id, query, database)).properties.map((property) => property.title)
    expect(await titles({ tab: "active", deal: "rent" })).toEqual(["Lake flat"])
    expect(await titles({ tab: "active", kindId: kind.id })).toEqual(["Lake flat"])
    expect(await titles({ tab: "active", search: "quay" })).toEqual(["Lake flat"])
    expect(await titles({ tab: "active", search: "harbour" })).toEqual(["Brick house"])
    expect(await titles({ tab: "active", search: "100%" })).toEqual([])
    // Every tab's count follows them.
    expect(await realEstateTabCounts(alpha.id, { search: "draft" }, database)).toMatchObject({ active: 0, draft: 1 })
    expect(await realEstateTabCounts(alpha.id, { deal: "rent", kindId: kind.id }, database)).toMatchObject({ active: 1, draft: 0 })
    // Active sorts by what ends soonest, so the rental's 30 days come before the sale's 90.
    expect(await titles({ tab: "active" })).toEqual(["Lake flat", "Brick house"])
    expect(await titles({ tab: "active", sort: "price", direction: "desc" })).toEqual(["Brick house", "Lake flat"])
    expect(sale).not.toBe(rent)
  })

  it("lists what waits for the owner under what waits for an admin, and counts only the second", async () => {
    const { database, alpha } = world
    const unpaid = await waitingRow(world, house({ title: "Waits for payment" }))
    await database.update(siteRealEstate).set({ status: "unpaid", feeCents: 4000, feeCurrency: "cad" }).where(eq(siteRealEstate.id, unpaid))
    await waitingRow(world, flat({ title: "Waits for you" }))
    const { properties, total } = await listRealEstate(alpha.id, { tab: "waiting" }, database)
    expect(properties.map((property) => property.title)).toEqual(["Waits for you", "Waits for payment"])
    expect(total).toBe(2)
    expect((await realEstateTabCounts(alpha.id, {}, database)).waiting).toBe(1)
    expect((await realEstateTabCounts(alpha.id, { search: "payment" }, database)).waiting).toBe(0)
  })

  it("puts a deleted kind's properties back to None", async () => {
    const { database, alpha, beta } = world
    const kind = await createRealEstateKind(alpha.id, { name: "Condo", color: "amber" }, database)
    await expect(createRealEstateKind(alpha.id, { name: "condo", color: "blue" }, database)).rejects.toThrow()
    // The same name on another site is that site's own.
    await createRealEstateKind(beta.id, { name: "Condo", color: "amber" }, database)
    const id = await activeProperty(world, house({ kindId: kind.id }))
    expect((await listRealEstateKinds(alpha.id, database))[0]).toMatchObject({ name: "Condo", propertyCount: 1 })
    await deleteRealEstateKind(alpha.id, kind.id, database)
    expect((await findRealEstate(alpha.id, id, database))!.kind).toBeNull()
    // Another site's kind is never put on a property here.
    const [theirs] = await listRealEstateKinds(beta.id, database)
    await expect(updateRealEstate(alpha.id, id, { kindId: theirs!.id }, database)).rejects.toThrow()
  })

  it("counts the waiting changes that ending drops, on active properties of this site only", async () => {
    const { database, alpha, beta } = world
    const one = await activeProperty(world, flat())
    const two = await activeProperty(world, house())
    await waitingRow(world, flat({ title: "Lake flat, renovated" }), { changes: one })
    expect(await changesDroppedByEnding(alpha.id, [one, two], database)).toBe(1)
    expect(await changesDroppedByEnding(alpha.id, [two], database)).toBe(0)
    expect(await changesDroppedByEnding(beta.id, [one], database)).toBe(0)
    expect(await changesDroppedByEnding(alpha.id, [], database)).toBe(0)
    await endRealEstate(alpha.id, [one], database)
    expect(await changesDroppedByEnding(alpha.id, [one], database)).toBe(0)
  })

  it("says what a delete takes, and takes a property's change and units with it", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat())
    await saveRealEstateUnits(alpha.id, id, [unit("204", 210_000)], database)
    const change = await waitingRow(world, flat({ title: "Lake flat, renovated" }), { changes: id })
    expect(await realEstateDeleteImpact(alpha.id, [id, change], database)).toMatchObject({ properties: 1, changes: 1 })
    // The change goes with its property, ticked or not.
    expect(await realEstateDeleteImpact(alpha.id, [id], database)).toMatchObject({ properties: 1, changes: 1, enquiries: 0 })
    expect((await deleteRealEstate(alpha.id, [id], database)).done).toEqual([id])
    expect(await propertyRow(database, change)).toBeUndefined()
  })
})

const unit = (name: string, rentCents: number, rented = false) => ({
  name,
  rentCents,
  beds: 1,
  baths: 1,
  sizeSqft: 600,
  freeFrom: null,
  rented,
})

describe("a building's units", () => {
  it("set the building's rent to its cheapest free unit", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat())
    const saved = await saveRealEstateUnits(alpha.id, id, [unit("204", 275_000), unit("310", 210_000), unit("101", 190_000, true)], database)
    expect(saved.priceCents).toBe(210_000)
    expect(saved.units.map((each) => each.name)).toEqual(["204", "310", "101"])

    // One changed, one left out, one new: the list is saved whole.
    const [first] = saved.units
    const next = await saveRealEstateUnits(alpha.id, id, [{ ...first!, rented: true }, unit("PH", 400_000)], database)
    expect(next.units.map((each) => [each.name, each.rented])).toEqual([
      ["204", true],
      ["PH", false],
    ])
    expect(next.units[0]!.id).toBe(first!.id)
    expect(next.priceCents).toBe(400_000)

    // With every unit rented the building keeps a price: its cheapest unit.
    const full = await saveRealEstateUnits(alpha.id, id, [unit("204", 275_000, true), unit("PH", 400_000, true)], database)
    expect(full.priceCents).toBe(275_000)
  })

  it("are for a rental only, each with its own name", async () => {
    const { database, alpha, beta } = world
    const sale = await activeProperty(world)
    await expect(saveRealEstateUnits(alpha.id, sale, [unit("1", 100_000)], database)).rejects.toThrow("for rent")
    const rent = await activeProperty(world, flat())
    await expect(saveRealEstateUnits(alpha.id, rent, [unit("204", 1), unit(" 204 ", 2)], database)).rejects.toThrow("both called 204")
    await expect(saveRealEstateUnits(beta.id, rent, [unit("1", 100_000)], database)).rejects.toThrow(REAL_ESTATE_ERRORS.gone)

    await saveRealEstateUnits(alpha.id, rent, [unit("204", 210_000)], database)
    await expect(updateRealEstate(alpha.id, rent, { deal: "sale" }, database)).rejects.toThrow(REAL_ESTATE_ERRORS.buildingIsRental)
    await expect(updateRealEstate(alpha.id, rent, { priceCents: 5 }, database)).rejects.toThrow(REAL_ESTATE_ERRORS.buildingPrice)
    // Taking every unit away makes it a single property again, at the price it had.
    expect(await saveRealEstateUnits(alpha.id, rent, [], database)).toMatchObject({ units: [], priceCents: 210_000 })
  })
})

describe("ending a property", () => {
  it("marks it sold or rented, shown on the site only when asked", async () => {
    const { database, alpha } = world
    const sale = await activeProperty(world)
    const rent = await activeProperty(world, flat())
    expect(await markRealEstateEnded(alpha.id, sale, { how: "done", showAsEnded: true, by: "admin" }, database, AT)).toBe("sold")
    expect(await markRealEstateEnded(alpha.id, rent, { how: "done", by: "admin" }, database, AT)).toBe("rented")
    expect(await propertyRow(database, sale)).toMatchObject({ status: "ended", endReason: "sold", showAsEnded: true })
    expect(await propertyRow(database, rent)).toMatchObject({ status: "ended", endReason: "rented", showAsEnded: false })
    await expect(markRealEstateEnded(alpha.id, sale, { how: "down", by: "admin" }, database)).rejects.toThrow(
      REAL_ESTATE_ERRORS.notActive
    )
  })

  it("takes it down without ever showing it as sold", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world)
    expect(await markRealEstateEnded(alpha.id, id, { how: "down", showAsEnded: true, by: "admin" }, database, AT)).toBe("admin")
    expect(await propertyRow(database, id)).toMatchObject({ endReason: "admin", showAsEnded: false })
  })

  it("ends by itself when its days are up, and closes a change that was waiting", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, flat())
    const change = await waitingRow(world, flat({ title: "Lake flat, renovated" }), { changes: id })
    await endDueRealEstate(database, new Date(AT.getTime() + 29 * DAY_MS))
    expect((await propertyRow(database, id))!.status).toBe("active")
    await endDueRealEstate(database, new Date(AT.getTime() + 31 * DAY_MS))
    const ended = (await propertyRow(database, id))!
    expect(ended).toMatchObject({ status: "ended", endReason: "expired" })
    // It ended when its days did, not when the background step got to it.
    expect(ended.endedAt!.getTime()).toBe(AT.getTime() + 30 * DAY_MS)
    expect(await propertyRow(database, change)).toMatchObject({
      status: "refused",
      reviewNote: "The property's days ended before this change was read.",
    })
    expect(await realEstateTabCounts(alpha.id, {}, database)).toEqual({ active: 0, waiting: 0, ended: 1, draft: 0 })
  })

  it("ends many at once, and says which were already ended", async () => {
    const { database, alpha } = world
    const one = await activeProperty(world)
    const two = await activeProperty(world, flat())
    await markRealEstateEnded(alpha.id, two, { how: "done", by: "admin" }, database)
    const result = await endRealEstate(alpha.id, [one, two], database)
    expect(result.done).toEqual([one])
    expect(result.same).toEqual([two])
    expect((await propertyRow(database, one))!.endReason).toBe("admin")
  })

  it("posts an ended one again as a new draft, units and all", async () => {
    const { database, alpha, admin } = world
    const id = await activeProperty(world, flat())
    await saveRealEstateUnits(alpha.id, id, [unit("204", 210_000)], database)
    await expect(copyRealEstate(alpha.id, id, { userId: admin.id }, { again: true }, database)).rejects.toThrow("has not ended")
    await markRealEstateEnded(alpha.id, id, { how: "done", by: "admin" }, database)
    const again = await copyRealEstate(alpha.id, id, { userId: admin.id }, { again: true }, database)
    expect(await findRealEstate(alpha.id, again.id, database)).toMatchObject({
      status: "draft",
      title: "Lake flat",
      slug: "lake-flat-2",
      priceCents: 210_000,
      endReason: null,
      units: [{ name: "204", rentCents: 210_000 }],
    })
    const copy = await copyRealEstate(alpha.id, id, { userId: admin.id }, {}, database)
    expect((await findRealEstate(alpha.id, copy.id, database))!.title).toBe("Lake flat (copy)")
  })
})

describe("a property somebody sent", () => {
  it("goes up for its days when approved, and never without a price", async () => {
    const { database, alpha, admin } = world
    const sent = await waitingRow(world, house())
    const bare = await waitingRow(world, house({ title: "No price", priceCents: null }))
    // What waits is answered as it was sent, never edited.
    await expect(updateRealEstate(alpha.id, sent, { title: "Edited" }, database)).rejects.toThrow(REAL_ESTATE_ERRORS.notEditable)
    await expect(approveRealEstate(alpha.id, bare, admin.id, database, AT)).rejects.toThrow(PRICE_MISSING)
    expect(await approveRealEstate(alpha.id, sent, admin.id, database, AT)).toEqual({ propertyId: sent, change: false, approved: true, unpaid: false })
    expect((await propertyRow(database, sent))!.endsAt!.getTime()).toBe(AT.getTime() + 90 * DAY_MS)
    await expect(approveRealEstate(alpha.id, sent, admin.id, database, AT)).rejects.toThrow(REAL_ESTATE_ERRORS.dealtWith)
  })

  it("is turned down with a note, once", async () => {
    const { database, alpha, beta, admin } = world
    const sent = await waitingRow(world, house())
    await expect(rejectRealEstate(beta.id, sent, "No", admin.id, database)).rejects.toThrow(REAL_ESTATE_ERRORS.dealtWith)
    await rejectRealEstate(alpha.id, sent, "  The photos are missing. ", admin.id, database, AT)
    expect(await propertyRow(database, sent)).toMatchObject({ status: "refused", reviewNote: "The photos are missing." })
    await expect(rejectRealEstate(alpha.id, sent, "Again", admin.id, database)).rejects.toThrow(REAL_ESTATE_ERRORS.dealtWith)
  })

  it("as a change goes onto the live property and adds no days", async () => {
    const { database, alpha, admin } = world
    const id = await activeProperty(world)
    const change = await waitingRow(world, house({ title: "Brick house, new roof", priceCents: 91_000_000 }), { changes: id })
    expect((await getRealEstateRecord(alpha.id, id, database))!.waitingChangeId).toBe(change)
    expect((await getRealEstateRecord(alpha.id, change, database))!.live!.id).toBe(id)
    const later = new Date(AT.getTime() + 10 * DAY_MS)
    expect(await approveRealEstate(alpha.id, change, admin.id, database, later)).toEqual({ propertyId: id, change: true, approved: true, unpaid: false })
    const live = (await propertyRow(database, id))!
    expect(live).toMatchObject({ title: "Brick house, new roof", priceCents: 91_000_000, slug: "brick-house", listerName: "Corner Agency" })
    expect(live.endsAt!.getTime()).toBe(AT.getTime() + 90 * DAY_MS)
    expect(await propertyRow(database, change)).toBeUndefined()
  })
})

describe("a listing that closes or goes", () => {
  it("ends its properties when it closes for good", async () => {
    const { database, alpha, realty } = world
    const id = await activeProperty(world, house(), AT, alpha.id, { listingId: realty.id })
    await saveListingAsAdmin(alpha.id, realty.id, { status: "closed" }, world.admin.id, database)
    expect(await propertyRow(database, id)).toMatchObject({ status: "ended", endReason: "admin" })
    const { id: next } = await draft("Another")
    await updateRealEstate(alpha.id, next, { ...house({ title: "Another" }), listingId: realty.id }, database)
    await expect(publishRealEstate(alpha.id, next, world.admin.id, database, AT)).rejects.toThrow(REAL_ESTATE_ERRORS.listingClosed)
  })

  it("takes its properties with it when it is deleted, and says how many first", async () => {
    const { database, alpha, realty } = world
    const id = await activeProperty(world, house(), AT, alpha.id, { listingId: realty.id })
    await activeProperty(world, flat())
    expect(await realEstateAtListings(alpha.id, [realty.id], database)).toBe(1)
    await deleteListings(alpha.id, [realty.id], database)
    expect(await propertyRow(database, id)).toBeUndefined()
    expect((await listRealEstate(alpha.id, { tab: "active" }, database)).total).toBe(1)
  })
})

describe("the dashboard's left page", () => {
  it("counts what waits, oldest first, and what is on the site", async () => {
    const { database, alpha, beta } = world
    const live = await activeProperty(world)
    await activeProperty(world, flat())
    await activeProperty(world, house(), AT, beta.id)
    const old = await waitingRow(world, house({ title: "Sent first" }), { sentAt: new Date(AT.getTime() - 4 * DAY_MS) })
    await waitingRow(world, house({ title: "A change" }), { changes: live })
    const { counts, tabs } = await realEstateCounts(alpha.id, database)
    expect(counts).toEqual({ properties: 4, enquiries: 0, viewings: 0, applications: 0, kinds: 0, fields: 0 })
    expect(tabs).toEqual({ active: 2, waiting: 2, ended: 0, draft: 0, featured: 0 })
    const { properties } = await listRealEstate(alpha.id, { tab: "waiting" }, database)
    expect(properties.map((row) => [row.title, row.changesPropertyId])).toEqual([
      ["Sent first", null],
      ["A change", live],
    ])
    expect(properties[0]!.id).toBe(old)

    const overview = await realEstateOverview(alpha.id, database, new Date(AT.getTime() + 25 * DAY_MS))
    expect(overview).toMatchObject({ waiting: 2, active: 2, forSale: 1, forRent: 1 })
    // The rental ends in five days; the sale has 65 left.
    expect(overview.ending.map((property) => property.title)).toEqual(["Lake flat"])
  })
})

describe("Select and Filter over every page", () => {
  it("ticks this tab's properties, and counts for sale and for rent", async () => {
    const { database, alpha, beta } = world
    const [sale, rent] = [await activeProperty(world, house()), await activeProperty(world, flat())]
    await activeProperty(world, house(), AT, beta.id)
    await draft()
    const tab = "active" as const
    expect((await matchingRealEstateIds(alpha.id, { tab }, database)).sort()).toEqual([sale, rent].sort())
    expect(await matchingRealEstateIds(alpha.id, { tab, deal: "rent" }, database)).toEqual([rent])
    // Its own filter is off while it is counted.
    expect((await realEstateFilterCounts(alpha.id, { tab, deal: "rent" }, database)).deal).toEqual({ sale: 1, rent: 1 })
  })
})
