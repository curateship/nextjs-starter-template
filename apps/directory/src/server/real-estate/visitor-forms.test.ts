import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ENQUIRIES_CLOSED, ENQUIRY_PERSON_BUSY } from "@/lib/real-estate/enquiry-fields"
import { VIEWING_ALREADY_YOURS, VIEWING_TAKEN } from "@/lib/real-estate/real-estate-times"
import { RENTAL_APPLY_CLOSED, type RentalApplicationInput } from "@/lib/real-estate/rental-application-fields"
import { setPageVisibility } from "@/server/content/pages"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { jobFilesToDelete } from "@/server/jobs/schema"
import {
  deleteEnquiries,
  forgetOldEnquiries,
  listEnquiries,
  myEnquiries,
  sendRealEstateEnquiry,
  setEnquiriesStage,
} from "@/server/real-estate/enquiries"
import { openHouseCalendarResponse, openHousesFeedResponse } from "@/server/real-estate/open-house-calendar"
import { mostViewedRealEstate, realEstateCountsFor } from "@/server/real-estate/property-counts"
import { readOpenRealEstate, readPublicRealEstate } from "@/server/real-estate/public"
import { listRealEstate, markRealEstateEnded } from "@/server/real-estate/real-estate"
import { realEstateCounts, realEstateOverview } from "@/server/real-estate/real-estate-dashboard"
import {
  applyToRent,
  deleteRentalApplications,
  forgetOldRentalApplications,
  listRentalApplications,
  markNotGoingAhead,
  rentalFileOf,
  rentalFilesTaken,
  setRentalApplicationsStage,
} from "@/server/real-estate/rental-applications"
import { realEstateViewingBookings } from "@/server/real-estate/schema"
import {
  activeProperty,
  AT,
  DAY_MS,
  flat,
  house,
  mailbox,
  propertyRow,
  realEstateWorld,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"
import { readRealEstateTimes, saveRealEstateTimes } from "@/server/real-estate/times"
import { saveRealEstateUnits } from "@/server/real-estate/units"
import {
  bookViewing,
  cancelMyViewing,
  cancelViewingBooking,
  listViewings,
  myViewings,
  readViewingCancelLink,
  viewingsForProperty,
} from "@/server/real-estate/viewings"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { insertUser } from "@/server/test-support"

/**
 * What visitors send about a property and what its poster sets for them
 * (task real-estate/01, Parts 32 to 38): enquiries, open houses, viewing
 * times and their bookings, rental applications, and the numbers kept of
 * each. `AT` is Monday 5 January 2099 at noon in Toronto, so that week's
 * Saturday is the 10th.
 */

let world: RealEstateWorld
let mail: ReturnType<typeof mailbox>

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
  mail = mailbox()
  // A viewing's cancel link is signed with the site's own key.
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-signing-key")
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await world.client.close()
})

const after = (days: number) => new Date(AT.getTime() + days * DAY_MS)
const from = (ip = "203.0.113.5", userId: string | null = null) => ({ ip, userId })
const options = (at: Date = AT) => ({ database: world.database, send: mail.send, at })
const ask = (propertyId: string, input: Partial<Parameters<typeof sendRealEstateEnquiry>[2]> = {}, who = from(), at = AT) =>
  sendRealEstateEnquiry(
    world.alpha,
    propertyId,
    { name: "Priya Nair", email: "Priya@Example.test", message: "Is the basement finished?", wantsViewing: false, ...input },
    who,
    options(at)
  )
const slugOf = async (id: string) => (await propertyRow(world.database, id))!.slug
const page = async (id: string, at: Date = AT) => (await readPublicRealEstate(world.alpha, await slugOf(id), world.database, at))!
const saveTimes = (propertyId: string, times: Parameters<typeof saveRealEstateTimes>[2], at: Date = AT) =>
  saveRealEstateTimes(world.alpha, propertyId, times, options(at))
const SATURDAY = "2099-01-10"
const openHouse = (day = SATURDAY) => ({ day, starts: "14:00", ends: "16:00" })
const viewing = (day = SATURDAY, starts = "18:00", places = 1) => ({ day, starts, minutes: 30, places })

describe("asking about a property", () => {
  it("saves the enquiry, emails the poster with the visitor as reply-to, and tells the visitor nothing they typed", async () => {
    const id = await activeProperty(world)
    expect(await ask(id, { wantsViewing: true })).toEqual({ sent: true })

    const { enquiries, total } = await listEnquiries(world.alpha.id, {}, world.database)
    expect(total).toBe(1)
    expect(enquiries[0]).toMatchObject({
      propertyId: id,
      name: "Priya Nair",
      email: "priya@example.test",
      message: "Is the basement finished?",
      wantsViewing: true,
      stage: "new",
      propertyEnded: false,
    })

    const [toPoster, toVisitor] = mail.sent
    expect(toPoster).toMatchObject({ to: "agent@harbour.test", replyTo: "priya@example.test" })
    expect(toPoster.lines.join(" ")).toContain("Is the basement finished?")
    expect(toPoster.lines.join(" ")).toContain("would like a viewing")
    // An admin's own property opens in the dashboard.
    expect(toPoster.action?.url).toContain("/admin/real-estate?section=enquiries&open=")
    expect(toVisitor.to).toBe("priya@example.test")
    // Anyone can type somebody else's address, so their email repeats none of it.
    expect(JSON.stringify(toVisitor)).not.toContain("basement")
    expect(JSON.stringify(toVisitor)).not.toContain("Priya")
  })

  it("lists them by person or property, the newest first until asked", async () => {
    const loft = await activeProperty(world, house({ title: "Attic loft" }))
    const barn = await activeProperty(world, house({ title: "Big barn" }))
    await ask(barn, { name: "Al", email: "al@example.test" })
    await ask(loft, { name: "Zoe", email: "zoe@example.test" })
    const names = async (order: Parameters<typeof listEnquiries>[1]) =>
      (await listEnquiries(world.alpha.id, order, world.database)).enquiries.map((row) => row.name)
    expect(await names({ sort: "person" })).toEqual(["Al", "Zoe"])
    expect(await names({ sort: "about" })).toEqual(["Zoe", "Al"])
    expect(await names({ sort: "about", direction: "desc" })).toEqual(["Al", "Zoe"])
  })

  it("says what is wrong with each box and saves nothing", async () => {
    const id = await activeProperty(world)
    const answer = await ask(id, { name: " ", email: "a@b.test, c@d.test", message: "" })
    expect(answer).toEqual({
      sent: false,
      problems: { name: "Add your name.", email: "Add an email they can reply to.", message: "Write your message." },
    })
    expect((await listEnquiries(world.alpha.id, {}, world.database)).total).toBe(0)
    expect(mail.sent).toHaveLength(0)
  })

  it("takes none for a property that is not up, or one on another site", async () => {
    const ended = await activeProperty(world)
    await markRealEstateEnded(world.alpha.id, ended, { how: "down", by: "admin" }, world.database, AT)
    const elsewhere = await activeProperty(world, house(), AT, world.beta.id)
    for (const id of [ended, elsewhere, "no-such-property"]) {
      expect(await ask(id)).toEqual({ sent: false, problem: ENQUIRIES_CLOSED })
    }
    // A property whose days have run out before the background ends it.
    const stale = await activeProperty(world)
    expect(await ask(stale, {}, from(), after(91))).toEqual({ sent: false, problem: ENQUIRIES_CLOSED })
  })

  it("stops one visitor after nine in an hour", async () => {
    const id = await activeProperty(world)
    for (let count = 0; count < 9; count += 1) {
      expect((await ask(id, { email: `visitor${count}@example.test` })).sent).toBe(true)
    }
    expect(await ask(id, { email: "visitor10@example.test" })).toEqual({ sent: false, problem: ENQUIRY_PERSON_BUSY })
    // Somebody else on another connection is not held up by them.
    expect((await ask(id, { email: "other@example.test" }, from("198.51.100.7"))).sent).toBe(true)
  })

  it("keeps the unit asked about only when the building has that unit free", async () => {
    const id = await activeProperty(world, flat())
    await saveRealEstateUnits(
      world.alpha.id,
      id,
      [
        { name: "204", rentCents: 210_000, beds: 1, baths: 1, sizeSqft: 500, freeFrom: null, rented: false },
        { name: "310", rentCents: 230_000, beds: 2, baths: 1, sizeSqft: 700, freeFrom: null, rented: true },
      ],
      world.database
    )
    await ask(id, { unitName: "204", email: "a@example.test" })
    await ask(id, { unitName: "310", email: "b@example.test" })
    await ask(id, { unitName: "The penthouse", email: "c@example.test" })
    const { enquiries } = await listEnquiries(world.alpha.id, {}, world.database)
    expect(Object.fromEntries(enquiries.map((enquiry) => [enquiry.email, enquiry.unitName]))).toEqual({
      "a@example.test": "204",
      "b@example.test": "",
      "c@example.test": "",
    })
    expect(mail.sent[0].lines[0]).toContain("unit 204")
  })

  it("moves stages, narrows them to one property for an agent, filters and deletes", async () => {
    const first = await activeProperty(world)
    const second = await activeProperty(world, house({ title: "Second house" }))
    await ask(first, { email: "a@example.test" })
    await ask(second, { email: "b@example.test" })
    const all = (await listEnquiries(world.alpha.id, {}, world.database)).enquiries
    const ofFirst = all.find((enquiry) => enquiry.propertyId === first)!
    const ofSecond = all.find((enquiry) => enquiry.propertyId === second)!

    // Sent as the first property's agent, the second property's enquiry is not theirs to move.
    await setEnquiriesStage(world.alpha.id, [ofFirst.id, ofSecond.id], "replied", world.database, first)
    expect((await listEnquiries(world.alpha.id, { stage: "replied" }, world.database)).enquiries.map((row) => row.id)).toEqual([
      ofFirst.id,
    ])
    expect((await listEnquiries(world.alpha.id, { propertyId: second }, world.database)).total).toBe(1)
    expect((await listEnquiries(world.alpha.id, { search: "second house" }, world.database)).total).toBe(1)
    // Another site's admin reaches neither.
    await setEnquiriesStage(world.beta.id, [ofSecond.id], "done", world.database)
    expect((await listEnquiries(world.alpha.id, { stage: "done" }, world.database)).total).toBe(0)

    await deleteEnquiries(world.alpha.id, [ofFirst.id], world.database)
    expect((await listEnquiries(world.alpha.id, {}, world.database)).enquiries.map((row) => row.id)).toEqual([ofSecond.id])
  })

  it("lists a signed-in visitor's own, and says only what the property's page says once it is down", async () => {
    const visitor = await insertUser(world.database, { email: "visitor@example.test" })
    const up = await activeProperty(world, house({ title: "Still here" }))
    const sold = await activeProperty(world, house({ title: "Shown as sold" }))
    const quiet = await activeProperty(world, house({ title: "Sold quietly" }))
    for (const id of [up, sold, quiet]) await ask(id, {}, from("203.0.113.5", visitor.id))
    await ask(up, { email: "someone@else.test" })
    await markRealEstateEnded(world.alpha.id, sold, { how: "done", showAsEnded: true, by: "admin" }, world.database, AT)
    await markRealEstateEnded(world.alpha.id, quiet, { how: "done", showAsEnded: false, by: "admin" }, world.database, AT)

    const mine = await myEnquiries(world.alpha.id, visitor.id, world.database, AT)
    expect(Object.fromEntries(mine.map((row) => [row.propertyTitle, row.up ? "up" : row.endedWords]))).toEqual({
      "Still here": "up",
      "Shown as sold": "Sold",
      "Sold quietly": "No longer available",
    })
    // The line never carries a stage.
    expect(Object.keys(mine[0])).not.toContain("stage")
  })

  it("deletes enquiries and bookings 90 days after the property ends, and keeps the numbers", async () => {
    const id = await activeProperty(world)
    await ask(id, { email: "a@example.test" })
    await ask(id, { email: "b@example.test" })
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing()] })
    await bookViewing(world.alpha, viewingTimes[0].id, { name: "Marco", email: "marco@example.test" }, from(), options())
    const live = await activeProperty(world, house({ title: "Still up" }))
    await ask(live, { email: "c@example.test" })
    await markRealEstateEnded(world.alpha.id, id, { how: "down", by: "admin" }, world.database, AT)

    expect(await forgetOldEnquiries(world.database, after(89))).toBe(0)
    expect(await forgetOldEnquiries(world.database, after(90))).toBe(3)
    expect((await listEnquiries(world.alpha.id, {}, world.database)).enquiries.map((row) => row.propertyId)).toEqual([live])
    expect(await world.database.select().from(realEstateViewingBookings)).toHaveLength(0)
    const row = (await propertyRow(world.database, id))!
    expect([row.enquiriesForgotten, row.viewingsForgotten]).toEqual([2, 1])
    // The property's numbers still say how many there were.
    const counts = await realEstateCountsFor(world.alpha.id, [{ id, slug: row.slug }], world.database)
    expect(counts[id]).toMatchObject({ enquiries: 2, viewings: 1 })
    // A second pass finds nothing left to count twice.
    expect(await forgetOldEnquiries(world.database, after(91))).toBe(0)
  })
})

describe("open houses", () => {
  it("shows the ones to come on the page and the card, and drops one that has passed", async () => {
    const id = await activeProperty(world)
    await saveTimes(id, { openHouses: [openHouse(), openHouse("2099-01-17")], viewingTimes: [] })

    expect((await page(id)).openHouses.map((time) => time.text)).toEqual(["Sat, Jan 10, 2 to 4 PM", "Sat, Jan 17, 2 to 4 PM"])
    const card = async (at: Date) => (await readOpenRealEstate(world.alpha, {}, world.database, at)).properties[0]
    expect((await card(AT)).openHouse).toBe("Open house Sat")
    // Saturday at 1 PM in Toronto it is today.
    expect((await card(new Date("2099-01-10T18:00:00Z"))).openHouse).toBe("Open house today")
    // That evening the next one is a week off. "Sat" alone would read as today, so the tag gives the date.
    const saturdayNight = new Date("2099-01-11T02:00:00Z")
    expect((await card(saturdayNight)).openHouse).toBe("Open house Jan 17")
    expect((await page(id, saturdayNight)).openHouses.map((time) => time.text)).toEqual(["Sat, Jan 17, 2 to 4 PM"])
  })

  it("keeps an open house's id when it is saved again unchanged", async () => {
    const id = await activeProperty(world)
    const first = await saveTimes(id, { openHouses: [openHouse()], viewingTimes: [] })
    const second = await saveTimes(id, { openHouses: [openHouse(), openHouse("2099-01-17")], viewingTimes: [] })
    expect(second.openHouses[0].id).toBe(first.openHouses[0].id)
    expect(second.openHouses).toHaveLength(2)
  })

  it("refuses an eleventh, one that ends before it starts, and one that has passed", async () => {
    const id = await activeProperty(world)
    const eleven = Array.from({ length: 11 }, (_, index) => openHouse(`2099-02-${String(index + 1).padStart(2, "0")}`))
    await expect(saveTimes(id, { openHouses: eleven, viewingTimes: [] })).rejects.toThrow("10 open houses to come")
    await expect(
      saveTimes(id, { openHouses: [{ day: SATURDAY, starts: "16:00", ends: "14:00" }], viewingTimes: [] })
    ).rejects.toThrow("has to end after it starts")
    await expect(saveTimes(id, { openHouses: [openHouse("2099-01-03")], viewingTimes: [] })).rejects.toThrow("already ended")
    expect((await readRealEstateTimes(world.alpha.id, id, world.database, AT)).openHouses).toHaveLength(0)
  })

  it("narrows both tabs to properties with an open house this weekend", async () => {
    const thisWeekend = await activeProperty(world, house({ title: "This weekend" }))
    const nextWeekend = await activeProperty(world, house({ title: "Next weekend" }))
    const renting = await activeProperty(world, flat({ title: "Flat this weekend" }))
    await activeProperty(world, house({ title: "No open house" }))
    await saveTimes(thisWeekend, { openHouses: [openHouse("2099-01-11")], viewingTimes: [] })
    await saveTimes(nextWeekend, { openHouses: [openHouse("2099-01-17")], viewingTimes: [] })
    await saveTimes(renting, { openHouses: [openHouse()], viewingTimes: [] })

    const sale = await readOpenRealEstate(world.alpha, { open: "weekend" }, world.database, AT)
    expect(sale.properties.map((card) => card.title)).toEqual(["This weekend"])
    // The other tab's count is narrowed too, so the tab says what a click on it shows.
    expect(sale.counts).toEqual({ sale: 1, rent: 1 })
    const rent = await readOpenRealEstate(world.alpha, { tab: "rent", open: "weekend" }, world.database, AT)
    expect(rent.properties.map((card) => card.title)).toEqual(["Flat this weekend"])
    // What offers the chip counts both tabs, whatever the list is narrowed to.
    expect((await readOpenRealEstate(world.alpha, {}, world.database, AT)).openHousesThisWeekend).toBe(2)
    // Once Sunday's has ended, nothing is left this weekend.
    const sundayEvening = new Date("2099-01-11T22:00:00Z")
    expect((await readOpenRealEstate(world.alpha, { open: "weekend" }, world.database, sundayEvening)).properties).toEqual([])
  })

  it("hands a calendar one open house, and the site's feed only while the page is open to everyone", async () => {
    const id = await activeProperty(world, house({ title: "Brick house", hideAddress: true }))
    const { openHouses } = await saveTimes(id, { openHouses: [openHouse()], viewingTimes: [] })
    const slug = await slugOf(id)
    const one = (openHouseId: string, signedIn = false) =>
      openHouseCalendarResponse({
        site: world.alpha,
        slug,
        openHouseId,
        isSignedIn: async () => signedIn,
        now: AT,
        database: world.database,
      })

    const file = await one(openHouses[0].id)
    expect(file.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8")
    const text = await file.text()
    expect(text).toContain("SUMMARY:Open house: Brick house")
    // 2 PM in Toronto in January is 19:00 UTC.
    expect(text).toContain("DTSTART:20990110T190000Z")
    // The street number is hidden on the page, so it is hidden here.
    expect(text).not.toContain("48 Sample")
    expect((await one("no-such-open-house")).status).toBe(404)

    const feed = () => openHousesFeedResponse({ site: world.alpha, now: AT, database: world.database })
    expect(await (await feed()).text()).toContain("X-WR-CALNAME:Alpha open houses")
    await setPageVisibility(world.alpha.id, { path: "/real-estate", visibility: "members" }, world.database)
    expect((await feed()).status).toBe(404)
    // A member who is signed in can still save the one file.
    expect((await one(openHouses[0].id)).status).toBe(404)
    expect((await one(openHouses[0].id, true)).status).toBe(200)
  })
})

describe("viewing times", () => {
  const book = (timeId: string, email: string, ip = "203.0.113.5", at = AT) =>
    bookViewing(world.alpha, timeId, { name: "Marco Silva", email }, from(ip), options(at))
  const cancelPartsOf = (url: string) => {
    const params = new URL(url).searchParams
    return { bookingId: params.get("b")!, token: params.get("t")! }
  }

  it("books a time, emails both sides, and marks a full time Taken", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing()] })
    expect((await page(id)).viewingTimes).toEqual([
      { id: viewingTimes[0].id, text: "Sat, Jan 10, 6 PM", day: "Sat, Jan 10", clock: "6 PM", minutes: 30, taken: false },
    ])

    expect(await book(viewingTimes[0].id, "Marco@Example.test")).toEqual({ booked: true, when: "Sat, Jan 10, 6 PM" })
    const [toPoster, toVisitor] = mail.sent
    expect(toPoster).toMatchObject({ to: "agent@harbour.test", replyTo: "marco@example.test" })
    expect(toVisitor.to).toBe("marco@example.test")
    expect(toVisitor.action?.url).toContain("https://alpha.test/real-estate/viewing?b=")

    expect((await page(id)).viewingTimes[0].taken).toBe(true)
    expect(await book(viewingTimes[0].id, "second@example.test", "198.51.100.7")).toEqual({ booked: false, problem: VIEWING_TAKEN })
    expect((await readRealEstateTimes(world.alpha.id, id, world.database, AT)).viewingTimes[0].booked).toBe(1)
  })

  it("gives the last place to one of two people who book it at once", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing(SATURDAY, "18:00", 2)] })
    await book(viewingTimes[0].id, "first@example.test")
    const answers = await Promise.all([
      book(viewingTimes[0].id, "second@example.test", "198.51.100.7"),
      book(viewingTimes[0].id, "third@example.test", "198.51.100.8"),
    ])
    expect(answers.map((answer) => answer.booked).sort()).toEqual([false, true])
    expect(await world.database.select().from(realEstateViewingBookings)).toHaveLength(2)
  })

  it("tells somebody who books the same time twice that it is theirs already", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing(SATURDAY, "18:00", 3)] })
    await book(viewingTimes[0].id, "marco@example.test")
    expect(await book(viewingTimes[0].id, "MARCO@example.test")).toEqual({ booked: false, problem: VIEWING_ALREADY_YOURS })
  })

  it("takes no booking for a time that has started, or for a property that is down", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing()] })
    const started = new Date("2099-01-10T23:05:00Z")
    expect((await book(viewingTimes[0].id, "late@example.test", "203.0.113.5", started)).booked).toBe(false)
    await markRealEstateEnded(world.alpha.id, id, { how: "down", by: "admin" }, world.database, AT)
    expect((await book(viewingTimes[0].id, "marco@example.test")).booked).toBe(false)
    expect(mail.sent).toHaveLength(0)
  })

  it("cancels only with the link's own signature, and only by the button", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing()] })
    await book(viewingTimes[0].id, "marco@example.test")
    const { bookingId, token } = cancelPartsOf(mail.sent[1].action!.url)

    // Reading the link changes nothing: an email scanner opens links too.
    expect(await readViewingCancelLink(world.alpha.id, bookingId, token, world.database, AT)).toMatchObject({
      state: "ready",
      when: "Sat, Jan 10, 6 PM",
    })
    expect(await world.database.select().from(realEstateViewingBookings)).toHaveLength(1)
    expect(await readViewingCancelLink(world.alpha.id, bookingId, "0".repeat(32), world.database, AT)).toEqual({ state: "gone" })
    expect(await readViewingCancelLink(world.beta.id, bookingId, token, world.database, AT)).toEqual({ state: "gone" })
    expect(await cancelViewingBooking(world.alpha, bookingId, "0".repeat(32), options())).toEqual({ state: "gone" })
    expect(await world.database.select().from(realEstateViewingBookings)).toHaveLength(1)

    mail.sent.length = 0
    expect((await cancelViewingBooking(world.alpha, bookingId, token, options())).state).toBe("cancelled")
    expect(await world.database.select().from(realEstateViewingBookings)).toHaveLength(0)
    // The poster is told, and the time takes a booking again.
    expect(mail.sent.map((email) => email.to)).toEqual(["agent@harbour.test"])
    expect((await page(id)).viewingTimes[0].taken).toBe(false)
    // A link used twice has nothing left to cancel.
    expect(await cancelViewingBooking(world.alpha, bookingId, token, options())).toEqual({ state: "gone" })
  })

  it("lets the member who booked cancel it from their dashboard, with the same email to the poster", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing()] })
    await book(viewingTimes[0].id, "marco@example.test")
    const [marco, other] = [
      { userId: "nobody", email: "marco@example.test" },
      { userId: "nobody", email: "priya@example.test" },
    ]
    const mine = (who: typeof marco, at: Date = AT) => myViewings(world.alpha.id, who.userId, who.email, world.database, at)
    const [booked] = await mine(marco)
    expect(booked).toMatchObject({ when: "Sat, Jan 10, 6 PM" })
    expect(await mine(other)).toEqual([])
    expect(await mine(marco, after(7))).toEqual([])
    // An account whose email was never confirmed matches nothing by email.
    expect(await myViewings(world.alpha.id, "nobody", null, world.database, AT)).toEqual([])

    mail.sent.length = 0
    expect(await cancelMyViewing(world.alpha, booked!.id, other, options())).toEqual({ state: "gone" })
    expect(await cancelMyViewing(world.beta, booked!.id, marco, options())).toEqual({ state: "gone" })
    expect(mail.sent).toEqual([])
    expect((await cancelMyViewing(world.alpha, booked!.id, marco, options())).state).toBe("cancelled")
    expect(mail.sent.map((email) => email.to)).toEqual(["agent@harbour.test"])
    expect((await page(id)).viewingTimes[0].taken).toBe(false)
  })

  it("leaves a booking alone once its time has passed", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing()] })
    await book(viewingTimes[0].id, "marco@example.test")
    const { bookingId, token } = cancelPartsOf(mail.sent[1].action!.url)
    const later = after(7)
    expect((await readViewingCancelLink(world.alpha.id, bookingId, token, world.database, later)).state).toBe("passed")
    expect((await cancelViewingBooking(world.alpha, bookingId, token, options(later))).state).toBe("passed")
    expect(await world.database.select().from(realEstateViewingBookings)).toHaveLength(1)
  })

  it("emails everybody who booked a time that moved or was taken off, and nobody else", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, {
      openHouses: [],
      viewingTimes: [viewing(SATURDAY, "17:00"), viewing(SATURDAY, "18:00"), viewing(SATURDAY, "19:00")],
    })
    const [stays, moves, goes] = viewingTimes
    await book(stays.id, "stays@example.test", "198.51.100.1")
    await book(moves.id, "moves@example.test", "198.51.100.2")
    await book(goes.id, "goes@example.test", "198.51.100.3")
    mail.sent.length = 0

    const saved = await saveTimes(id, {
      openHouses: [],
      // The first only runs longer, the second moves to Sunday, the third is left out.
      viewingTimes: [
        { ...stays, minutes: 45 },
        { ...moves, day: "2099-01-11" },
      ],
    })
    expect(saved.viewingTimes.map((time) => [time.day, time.starts, time.minutes, time.booked])).toEqual([
      [SATURDAY, "17:00", 45, 1],
      ["2099-01-11", "18:00", 30, 1],
    ])
    expect(mail.sent.map((email) => email.to).sort()).toEqual(["goes@example.test", "moves@example.test"])
    const moved = mail.sent.find((email) => email.to === "moves@example.test")!
    expect(moved.lines.join(" ")).toContain("Sun, Jan 11, 6 PM")
    // The booking is the same one, so its link still cancels it.
    const { bookingId, token } = cancelPartsOf(moved.action!.url)
    expect((await readViewingCancelLink(world.alpha.id, bookingId, token, world.database, AT)).state).toBe("ready")
    expect(await world.database.select().from(realEstateViewingBookings)).toHaveLength(2)
  })

  it("saves the times and answers whose email did not go", async () => {
    const id = await activeProperty(world)
    const { viewingTimes, notEmailed } = await saveTimes(id, {
      openHouses: [],
      viewingTimes: [viewing(SATURDAY, "17:00"), viewing(SATURDAY, "18:00")],
    })
    expect(notEmailed).toEqual([])
    const [moves, goes] = viewingTimes
    await book(moves.id, "moves@example.test", "198.51.100.1")
    await book(goes.id, "goes@example.test", "198.51.100.2")

    const saved = await saveRealEstateTimes(
      world.alpha,
      id,
      { openHouses: [], viewingTimes: [{ ...moves, starts: "12:00" }] },
      {
        ...options(),
        // One address the mail service turns down, and one that fails on the way.
        send: (async (email: { to: string }) => {
          if (email.to === "goes@example.test") throw new Error("The mail service is down.")
          return { delivered: false }
        }) as unknown as typeof mail.send,
      }
    )
    expect(saved.notEmailed.sort()).toEqual(["goes@example.test", "moves@example.test"])
    expect(saved.viewingTimes.map((time) => [time.starts, time.booked])).toEqual([["12:00", 1]])
  })

  it("will not take fewer bookings than a time already has", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing(SATURDAY, "18:00", 2)] })
    await book(viewingTimes[0].id, "a@example.test", "198.51.100.1")
    await book(viewingTimes[0].id, "b@example.test", "198.51.100.2")
    await expect(saveTimes(id, { openHouses: [], viewingTimes: [{ ...viewingTimes[0], places: 1 }] })).rejects.toThrow(
      "2 people have booked"
    )
  })

  it("lists bookings to come soonest first, and the passed ones apart", async () => {
    const id = await activeProperty(world)
    const { viewingTimes } = await saveTimes(id, {
      openHouses: [],
      viewingTimes: [viewing("2099-01-12", "18:00"), viewing(SATURDAY, "18:00")],
    })
    // Soonest first, whatever order they were typed in.
    expect(viewingTimes.map((time) => time.day)).toEqual([SATURDAY, "2099-01-12"])
    await book(viewingTimes[1].id, "monday@example.test", "198.51.100.1")
    await book(viewingTimes[0].id, "saturday@example.test", "198.51.100.2")

    const toCome = await listViewings(world.alpha.id, {}, world.database, AT)
    expect(toCome.viewings.map((row) => row.email)).toEqual(["saturday@example.test", "monday@example.test"])
    const sunday = new Date("2099-01-11T17:00:00Z")
    expect((await listViewings(world.alpha.id, {}, world.database, sunday)).viewings.map((row) => row.email)).toEqual([
      "monday@example.test",
    ])
    const passed = await listViewings(world.alpha.id, { passed: true }, world.database, sunday)
    expect(passed.viewings.map((row) => [row.email, row.passed])).toEqual([["saturday@example.test", true]])
    // The agent's own window holds both: the next one on top, the passed one under it.
    const window = await viewingsForProperty(world.alpha.id, id, world.database, sunday)
    expect(window.map((row) => [row.email, row.passed])).toEqual([
      ["monday@example.test", false],
      ["saturday@example.test", true],
    ])
    // The left panel's number is the ones to come by today's clock, and both are far off.
    expect((await realEstateCounts(world.alpha.id, world.database)).counts.viewings).toBe(2)
  })
})

describe("applying to rent", () => {
  const answers = (overrides: Partial<RentalApplicationInput> = {}): RentalApplicationInput => ({
    name: "Theo Grant",
    email: "Theo@Example.test",
    phone: "416 555 0134",
    moveIn: "2099-02-01",
    people: "2",
    rentedBefore: "Three years on Dundas West.",
    references: "My landlord, at 416 555 0199.",
    creditCheckOk: true,
    income: "",
    ...overrides,
  })
  /** A PDF by its first bytes, which is what the server goes by. */
  const pdf = (name = "reference.pdf") => {
    const bytes = new TextEncoder().encode("%PDF-1.7 a reference letter")
    return { name, size: bytes.byteLength, bytes: async () => bytes }
  }
  let stored: string[]
  const store = async () => {
    const path = `job-files/test-${stored.length + 1}`
    stored.push(path)
    return path
  }
  const apply = (propertyId: string, input = answers(), uploads: ReturnType<typeof pdf>[] = [], ip = "203.0.113.5") =>
    applyToRent(world.alpha, propertyId, input, from(ip), uploads, { ...options(), store, takesFiles: true })
  const rental = (title = "Lake flat") => activeProperty(world, flat({ title, applicationsOn: true }))

  beforeEach(() => {
    stored = []
  })

  it("is only for a rental whose poster switched applications on", async () => {
    const sale = await activeProperty(world)
    const quiet = await activeProperty(world, flat({ title: "No applications" }))
    for (const id of [sale, quiet]) expect(await apply(id)).toEqual({ sent: false, problem: RENTAL_APPLY_CLOSED })
    expect((await page(sale)).takesApplications).toBe(false)
    expect((await page(quiet)).takesApplications).toBe(false)
    expect((await page(await rental())).takesApplications).toBe(true)
  })

  it("asks for every box but income, and leaves the credit check as an answer", async () => {
    const id = await rental()
    const answer = await apply(id, answers({ phone: "12", moveIn: "", people: "0", rentedBefore: " ", references: "" }))
    expect(answer.sent).toBe(false)
    expect(Object.keys((answer as { problems: object }).problems).sort()).toEqual([
      "moveIn",
      "people",
      "phone",
      "references",
      "rentedBefore",
    ])
    // Not agreeing to a credit check is an answer, not a mistake.
    expect((await apply(id, answers({ creditCheckOk: false }))).sent).toBe(true)
    const [application] = (await listRentalApplications(world.alpha.id, {}, world.database)).applications
    expect(application).toMatchObject({ creditCheckOk: false, people: 2, moveIn: "2099-02-01", income: "" })
  })

  it("saves the application with its files locked away, and emails both sides without the files", async () => {
    const id = await rental()
    expect(await apply(id, answers(), [pdf(), pdf("pay stub.pdf")])).toEqual({ sent: true, mailed: true })

    const [application] = (await listRentalApplications(world.alpha.id, {}, world.database)).applications
    expect(application).toMatchObject({ propertyId: id, name: "Theo Grant", email: "theo@example.test", stage: "new" })
    expect(application.files.map((file) => file.name).sort()).toEqual(["pay stub.pdf", "reference.pdf"])
    expect(stored).toHaveLength(2)
    // The guarded route finds a file by its id, on its own site only.
    const fileId = application.files[0].id
    expect(await rentalFileOf({ id: fileId, workspaceId: world.alpha.id }, world.database)).toMatchObject({ propertyId: id })
    expect(await rentalFileOf({ id: fileId, workspaceId: world.beta.id }, world.database)).toBeNull()

    const [toPoster, toApplicant] = mail.sent
    expect(toPoster).toMatchObject({ to: "agent@harbour.test", replyTo: "theo@example.test" })
    expect(toPoster.lines.join(" ")).toContain("Three years on Dundas West.")
    expect(toApplicant.to).toBe("theo@example.test")
    expect(JSON.stringify(toApplicant)).not.toContain("Dundas")
  })

  it("answers a second application from the same person the same way, and saves nothing more", async () => {
    const id = await rental()
    await apply(id, answers(), [pdf()])
    mail.sent.length = 0
    expect(await apply(id, answers({ rentedBefore: "Somewhere else." }), [pdf()], "198.51.100.7")).toEqual({
      sent: true,
      mailed: true,
    })
    expect((await listRentalApplications(world.alpha.id, {}, world.database)).total).toBe(1)
    expect(mail.sent).toHaveLength(0)
    expect(stored).toHaveLength(1)
  })

  it("refuses a file that is not a PDF or a picture by its own bytes, a fourth file, and files where none are taken", async () => {
    const id = await rental()
    const fake = { name: "letter.pdf", size: 9, bytes: async () => new TextEncoder().encode("MZ a program") }
    const refused = await apply(id, answers(), [fake])
    expect(refused).toMatchObject({ sent: false })
    expect((refused as { problem: string }).problem).toContain("not a PDF or a picture")
    expect(await apply(id, answers(), [pdf("1.pdf"), pdf("2.pdf"), pdf("3.pdf"), pdf("4.pdf")])).toEqual({
      sent: false,
      problem: "Send 3 files at most.",
    })
    expect((await listRentalApplications(world.alpha.id, {}, world.database)).total).toBe(0)
    // Somebody who posted through the form has nowhere signed-in to open a file.
    expect(await rentalFilesTaken({ source: "form" }, world.database)).toBe(false)
  })

  it("moves stages, and emails Not going ahead once and only when asked", async () => {
    const id = await rental()
    await apply(id, answers({ email: "a@example.test" }), [], "198.51.100.1")
    await apply(id, answers({ email: "b@example.test" }), [], "198.51.100.2")
    const [first, second] = (await listRentalApplications(world.alpha.id, {}, world.database)).applications
    mail.sent.length = 0

    await setRentalApplicationsStage(world.alpha.id, [first.id], "contacted", world.database)
    expect((await listRentalApplications(world.alpha.id, { stage: "contacted" }, world.database)).total).toBe(1)
    expect(mail.sent).toHaveLength(0)

    const sendOptions = { database: world.database, send: mail.send }
    expect(await markNotGoingAhead(world.alpha, first.id, false, sendOptions)).toEqual({ emailed: false })
    expect(mail.sent).toHaveLength(0)
    expect(await markNotGoingAhead(world.alpha, second.id, true, sendOptions)).toEqual({ emailed: true })
    expect(mail.sent.map((email) => email.to)).toEqual([second.email])
    // Asked again, it is not sent a second time.
    await markNotGoingAhead(world.alpha, second.id, true, sendOptions)
    expect(mail.sent).toHaveLength(1)
    // An agent of another property cannot mark this one.
    const other = await rental("Other flat")
    await expect(markNotGoingAhead(world.alpha, first.id, false, { ...sendOptions, propertyId: other })).rejects.toThrow()
  })

  it("queues an application's files for deletion when it is deleted", async () => {
    const id = await rental()
    await apply(id, answers(), [pdf(), pdf("second.pdf")])
    const [application] = (await listRentalApplications(world.alpha.id, {}, world.database)).applications
    expect(await world.database.select().from(jobFilesToDelete)).toHaveLength(0)
    await deleteRentalApplications(world.alpha.id, [application.id], world.database)
    expect((await world.database.select().from(jobFilesToDelete)).map((row) => row.path).sort()).toEqual([...stored].sort())
  })

  it("deletes applications and queues their files 30 days after the property ends, and keeps the number", async () => {
    const id = await rental()
    await apply(id, answers(), [pdf()])
    await markRealEstateEnded(world.alpha.id, id, { how: "done", by: "admin" }, world.database, AT)
    expect(await forgetOldRentalApplications(world.database, after(29))).toBe(0)
    expect(await forgetOldRentalApplications(world.database, after(30))).toBe(1)
    expect((await listRentalApplications(world.alpha.id, {}, world.database)).total).toBe(0)
    expect(await world.database.select().from(jobFilesToDelete)).toHaveLength(1)
    const row = (await propertyRow(world.database, id))!
    expect(row.applicationsForgotten).toBe(1)
    expect((await realEstateCountsFor(world.alpha.id, [{ id, slug: row.slug }], world.database))[id].applications).toBe(1)
  })
})

describe("views and counts", () => {
  const viewed = (slug: string, day: string, views: number, siteId = world.alpha.id) =>
    world.database
      .insert(customShellTrafficDailyFacts)
      .values({ workspaceId: siteId, day, dimension: "path", key: `/real-estate/${slug}`, views })

  it("counts a property's views from the site's traffic, with everybody who asked, booked and applied", async () => {
    const id = await activeProperty(world, flat({ applicationsOn: true }))
    const other = await activeProperty(world, house({ title: "Other house" }))
    const [slug, otherSlug] = [await slugOf(id), await slugOf(other)]
    await viewed(slug, "2099-01-03", 40)
    await viewed(slug, "2099-01-04", 2)
    await viewed(otherSlug, "2099-01-04", 7)
    // Another site's page at the same address is not this property's.
    await viewed(slug, "2099-01-04", 500, world.beta.id)
    await ask(id)
    const { viewingTimes } = await saveTimes(id, { openHouses: [], viewingTimes: [viewing()] })
    await bookViewing(world.alpha, viewingTimes[0].id, { name: "Marco", email: "marco@example.test" }, from(), options())

    const counts = await realEstateCountsFor(
      world.alpha.id,
      [
        { id, slug },
        { id: other, slug: otherSlug },
      ],
      world.database
    )
    expect(counts[id]).toEqual({ views: 42, enquiries: 1, viewings: 1, applications: 0 })
    expect(counts[other]).toEqual({ views: 7, enquiries: 0, viewings: 0, applications: 0 })
  })

  it("puts the most viewed active properties and this week's enquiries on Overview", async () => {
    const busy = await activeProperty(world, house({ title: "Busy house" }))
    const quiet = await activeProperty(world, house({ title: "Quiet house" }))
    const gone = await activeProperty(world, house({ title: "Gone house" }))
    await viewed(await slugOf(busy), "2099-01-04", 90)
    await viewed(await slugOf(quiet), "2099-01-04", 3)
    await viewed(await slugOf(gone), "2099-01-04", 400)
    // More than 30 days back does not count.
    await viewed(await slugOf(quiet), "2098-11-20", 1000)
    await markRealEstateEnded(world.alpha.id, gone, { how: "down", by: "admin" }, world.database, AT)
    expect(await mostViewedRealEstate(world.alpha.id, 5, world.database, AT)).toEqual([
      { id: busy, title: "Busy house", views: 90 },
      { id: quiet, title: "Quiet house", views: 3 },
    ])

    await ask(busy, { email: "old@example.test" }, from(), new Date(AT.getTime() - 8 * DAY_MS))
    await ask(busy, { email: "new@example.test" }, from(), new Date(AT.getTime() - 2 * DAY_MS))
    const overview = await realEstateOverview(world.alpha.id, world.database, AT)
    expect(overview.enquiriesThisWeek).toBe(1)
    expect(overview.enquiriesWeekBefore).toBe(1)
    expect(overview.mostViewed.map((row) => row.title)).toEqual(["Busy house", "Quiet house"])
    expect((await realEstateCounts(world.alpha.id, world.database)).counts.enquiries).toBe(2)

    const byViews = await listRealEstate(world.alpha.id, { tab: "active", sort: "views", limit: 10, offset: 0 }, world.database)
    expect(byViews.properties.map((property) => property.title)).toEqual(["Quiet house", "Busy house"])
  })
})
