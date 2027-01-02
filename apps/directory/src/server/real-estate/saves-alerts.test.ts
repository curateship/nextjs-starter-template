import { and, eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { REAL_ESTATE_ALERTS_MOST } from "@/lib/real-estate/real-estate-alerts"
import { setPageVisibility } from "@/server/content/pages"
import { createCategory } from "@/server/directory/categories"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import {
  publicSavedProfile,
  removeSavedItemAsAdmin,
  savedAmong,
  savedCollectionForWorkspace,
  savedCollectionPageForWorkspace,
  savedCollectionsForUser,
  setListingSaved,
  setSaveCollectionPublic,
} from "@/server/directory/saves"
import { directorySaveItems } from "@/server/directory/schema"
import { saveDirectoryNeighbourhoodCategory } from "@/server/directory/settings"
import {
  buildRealEstateMailStopUrl,
  handleRealEstateMailStop,
  realEstateEmail,
  runRealEstateMailPass,
} from "@/server/real-estate/alert-mail"
import {
  changeRealEstateAlert,
  createRealEstateAlert,
  deleteRealEstateAlert,
  realEstateMailChoices,
  realEstateMailForUser,
  setSavedChangesMail,
} from "@/server/real-estate/alerts"
import { createRealEstateKind } from "@/server/real-estate/kinds"
import { markRealEstateEnded, updateRealEstate } from "@/server/real-estate/real-estate"
import { createPropertySaveCollection, propertySaveState, setPropertySaved } from "@/server/real-estate/saves"
import { realEstateAlerts, realEstateMailReaders } from "@/server/real-estate/schema"
import {
  activeProperty,
  AT,
  DAY_MS,
  flat,
  house,
  mailbox,
  realEstateWorld,
  type RealEstateWorld,
} from "@/server/real-estate/test-real-estate"
import { saveRealEstateTimes } from "@/server/real-estate/times"
import { insertUser } from "@/server/test-support"

/**
 * Saving a property, alerts for new ones, and the one real estate email a
 * day (task real-estate/01, Parts 39 to 41). `AT` is Monday 5 January 2099 at
 * noon in Toronto, and the clock is moved by hand, so "an hour of quiet" and
 * "once a day" are exact.
 */

let world: RealEstateWorld
let mail: ReturnType<typeof mailbox>
let visitor: { id: string; email: string }

const HOUR_MS = 60 * 60 * 1000
const after = (hours: number) => new Date(AT.getTime() + hours * HOUR_MS)
/** Moves the clock, and hands back the moment for the calls that take one. */
function clockTo(hours: number) {
  const at = after(hours)
  vi.setSystemTime(at)
  return at
}
const pass = async (hours: number) => (await runRealEstateMailPass(world.database, clockTo(hours), mail.send)).sent

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
  mail = mailbox()
  visitor = await insertUser(world.database, { email: "priya@example.test" })
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(AT)
  // The stop link is signed with the site's own key.
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "test-signing-key")
})
afterEach(async () => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  await world.client.close()
})

/** The visitor's first list on Alpha, which the first look at a save menu makes. */
async function firstList(propertyId: string, siteId = world.alpha.id) {
  const state = await propertySaveState(siteId, visitor.id, propertyId, world.database)
  return state.lists[0]!
}

async function save(propertyId: string) {
  const list = await firstList(propertyId)
  return setPropertySaved(world.alpha.id, visitor.id, { collectionId: list.id, propertyId, saved: true }, world.database)
}

const reader = async (userId = visitor.id, siteId = world.alpha.id) =>
  (
    await world.database
      .select()
      .from(realEstateMailReaders)
      .where(and(eq(realEstateMailReaders.userId, userId), eq(realEstateMailReaders.workspaceId, siteId)))
  )[0]

describe("saving a property", () => {
  it("puts it in the visitor's own lists beside their listings, and says emails are on", async () => {
    const { database, alpha, realty } = world
    const id = await activeProperty(world)
    const list = await firstList(id)
    expect(list).toMatchObject({ name: "Saved", saved: false })

    const saved = await save(id)
    expect(saved).toMatchObject({ emails: true, lists: [{ saved: true, itemCount: 1 }] })
    await setListingSaved(alpha.id, visitor.id, { collectionId: list.id, listingId: realty.id, saved: true }, database)

    // A page's bookmarks ask about both kinds in one go.
    expect((await savedAmong(alpha.id, visitor.id, [id, realty.id, "nothing"], database)).sort()).toEqual([id, realty.id].sort())

    const [mine] = await savedCollectionsForUser(visitor.id, database)
    expect(mine!.items.map((item) => item.title)).toEqual(["Harbour Realty"])
    expect(mine!.properties).toEqual([
      expect.objectContaining({
        id,
        title: "Brick house",
        price: "$899,000",
        ended: "",
        address: "48 Sample Ave, Toronto, ON M6J 1G3",
        url: expect.stringMatching(/\/real-estate\/brick-house$/),
      }),
    ])

    // A second, named list takes it too, and taking it out of one leaves the other.
    const named = await createPropertySaveCollection(alpha.id, visitor.id, { propertyId: id, name: "Shortlist" }, database)
    expect(named.lists.map((each) => [each.name, each.saved])).toEqual([
      ["Saved", true],
      ["Shortlist", true],
    ])
    const out = await setPropertySaved(alpha.id, visitor.id, { collectionId: list.id, propertyId: id, saved: false }, database)
    expect(out.lists.map((each) => [each.name, each.saved])).toEqual([
      ["Saved", false],
      ["Shortlist", true],
    ])
  })

  it("takes only a property that is up on the site visited", async () => {
    const { database, alpha, beta } = world
    const here = await activeProperty(world)
    const there = await activeProperty(world, house({ title: "Beta house" }), AT, beta.id)
    const list = await firstList(here)

    // Another site's property, through this site's door.
    await expect(propertySaveState(alpha.id, visitor.id, there, database)).rejects.toThrow("not available to save")
    await expect(
      setPropertySaved(alpha.id, visitor.id, { collectionId: list.id, propertyId: there, saved: true }, database)
    ).rejects.toThrow("not available to save")
    // Another account's list.
    const other = await insertUser(database, { email: "other@example.test" })
    await expect(
      setPropertySaved(alpha.id, other.id, { collectionId: list.id, propertyId: here, saved: true }, database)
    ).rejects.toThrow("no longer exists")

    await markRealEstateEnded(alpha.id, here, { how: "down", by: "admin" }, database)
    await expect(save(here)).rejects.toThrow("not available to save")
  })

  it("keeps one that ended in the list, saying so with no price, and lets it be taken out", async () => {
    const { database, alpha } = world
    const sold = await activeProperty(world, house({ title: "Sold one", featuredImage: "https://media.test/a.jpg" }))
    const gone = await activeProperty(world, house({ title: "Taken down", featuredImage: "https://media.test/b.jpg" }))
    const rented = await activeProperty(world, flat({ title: "Rented flat" }))
    for (const id of [sold, gone, rented]) await save(id)

    await markRealEstateEnded(alpha.id, sold, { how: "done", showAsEnded: true, by: "admin" }, database)
    await markRealEstateEnded(alpha.id, gone, { how: "down", by: "admin" }, database)
    await markRealEstateEnded(alpha.id, rented, { how: "done", by: "admin" }, database)

    const [mine] = await savedCollectionsForUser(visitor.id, database)
    const byTitle = Object.fromEntries(mine!.properties.map((each) => [each.title, each]))
    // Only one shown as Sold keeps its photo. None keeps a price.
    expect(byTitle["Sold one"]).toMatchObject({ ended: "Sold", price: "", image: "https://media.test/a.jpg" })
    expect(byTitle["Taken down"]).toMatchObject({ ended: "No longer available", price: "", image: "" })
    expect(byTitle["Rented flat"]).toMatchObject({ ended: "No longer available", price: "" })

    const list = mine!
    await setPropertySaved(alpha.id, visitor.id, { collectionId: list.id, propertyId: gone, saved: false }, database)
    const [left] = await savedCollectionsForUser(visitor.id, database)
    expect(left!.properties.map((each) => each.title).sort()).toEqual(["Rented flat", "Sold one"])
  })

  it("shows the admin a list's properties, counts them, and takes one out", async () => {
    const { database, alpha, beta, realty } = world
    const id = await activeProperty(world)
    const list = await firstList(id)
    await save(id)
    await setListingSaved(alpha.id, visitor.id, { collectionId: list.id, listingId: realty.id, saved: true }, database)

    const page = await savedCollectionPageForWorkspace(alpha.id, {}, database)
    expect(page.collections).toEqual([expect.objectContaining({ id: list.id, itemCount: 2 })])
    const open = await savedCollectionForWorkspace(alpha.id, list.id, database)
    expect(open!.properties.map((each) => each.title)).toEqual(["Brick house"])
    // Another site's admin sees none of it and changes none of it.
    expect((await savedCollectionPageForWorkspace(beta.id, {}, database)).collections).toEqual([])
    await expect(removeSavedItemAsAdmin(beta.id, list.id, { propertyId: id }, database)).rejects.toThrow()

    await removeSavedItemAsAdmin(alpha.id, list.id, { propertyId: id }, database)
    const after = await savedCollectionForWorkspace(alpha.id, list.id, database)
    expect([after!.properties.length, after!.items.length]).toEqual([0, 1])
  })

  it("never shows a property on a public profile, even in a public list", async () => {
    const { database, alpha, realty } = world
    const id = await activeProperty(world)
    const list = await firstList(id)
    await save(id)
    await setListingSaved(alpha.id, visitor.id, { collectionId: list.id, listingId: realty.id, saved: true }, database)
    await setSaveCollectionPublic(alpha.id, visitor.id, list.id, true, database)

    const profile = await publicSavedProfile(alpha, visitor.id, database)
    expect(profile!.collections).toHaveLength(1)
    expect(profile!.collections[0]!.listings.map((each) => each.title)).toEqual(["Harbour Realty"])
    expect(JSON.stringify(profile)).not.toContain("Brick house")
  })

  it("goes with its property when the property is deleted", async () => {
    const { database } = world
    const id = await activeProperty(world)
    await save(id)
    const { deleteRealEstate } = await import("@/server/real-estate/real-estate")
    await deleteRealEstate(world.alpha.id, [id], database)
    expect(await database.select().from(directorySaveItems)).toEqual([])
  })
})

describe("alerts", () => {
  it("keeps the tab and filters once, in words, and drops what the site does not have", async () => {
    const { database, alpha, beta } = world
    const condo = await createRealEstateKind(alpha.id, { name: "Condo", color: "blue" }, database)
    const parent = await createCategory(alpha.id, { name: "Neighbourhoods" }, database)
    const leslieville = await createCategory(alpha.id, { name: "Leslieville", parentId: parent.id }, database)
    await saveDirectoryNeighbourhoodCategory(alpha.id, parent.id, database)

    const search = { tab: "rent" as const, kind: condo.id, area: leslieville.slug, max: 2500, beds: 2 }
    const first = await createRealEstateAlert(alpha.id, visitor.id, search, database)
    expect(first.alerts).toEqual([
      expect.objectContaining({ words: "For rent, Condo, Leslieville, up to $2,500 a month, 2+ beds", search }),
    ])
    // The same tab and filters twice is one alert.
    expect((await createRealEstateAlert(alpha.id, visitor.id, search, database)).alerts).toHaveLength(1)

    // A kind and a neighbourhood of nowhere narrow nothing, as on the page itself.
    clockTo(1)
    const loose = await createRealEstateAlert(alpha.id, visitor.id, { kind: "no-such-kind", area: "nowhere" }, database)
    expect(loose.alerts.map((each) => each.words)).toEqual(["For rent, Condo, Leslieville, up to $2,500 a month, 2+ beds", "For sale"])

    // Another site, and another account, have none of them.
    expect((await realEstateMailChoices(beta.id, visitor.id, database)).alerts).toEqual([])
    const other = await insertUser(database, { email: "other@example.test" })
    expect((await realEstateMailChoices(alpha.id, other.id, database)).alerts).toEqual([])
    // Nor can they delete one.
    const mine = first.alerts[0]!.id
    await deleteRealEstateAlert(alpha.id, other.id, mine, database)
    await deleteRealEstateAlert(beta.id, visitor.id, mine, database)
    expect((await realEstateMailChoices(alpha.id, visitor.id, database)).alerts).toHaveLength(2)
    expect((await deleteRealEstateAlert(alpha.id, visitor.id, mine, database)).alerts.map((each) => each.words)).toEqual(["For sale"])

    expect(await realEstateMailForUser(visitor.id, database)).toEqual([
      expect.objectContaining({ siteId: alpha.id, siteName: "Alpha", savedChanges: true }),
    ])
  })

  it(`stops at ${REAL_ESTATE_ALERTS_MOST} on one site`, async () => {
    const { database, alpha } = world
    for (let max = 1; max <= REAL_ESTATE_ALERTS_MOST; max += 1) {
      await createRealEstateAlert(alpha.id, visitor.id, { max: max * 100_000 }, database)
    }
    await expect(createRealEstateAlert(alpha.id, visitor.id, {}, database)).rejects.toThrow("20 alerts here already")
  })
})

describe("changing an alert", () => {
  it("takes a new price and bedrooms, and never emails a property that was already up", async () => {
    const { alpha, beta, database } = world
    const { alerts } = await createRealEstateAlert(alpha.id, visitor.id, { max: 100 }, database)
    await activeProperty(world)

    const at = clockTo(1)
    const change = (input: Parameters<typeof changeRealEstateAlert>[3], userId = visitor.id, siteId = alpha.id) =>
      changeRealEstateAlert(siteId, userId, alerts[0]!.id, input, database, at)
    const other = await insertUser(database)
    await expect(change({}, other.id)).rejects.toThrow("not here any more")
    await expect(change({}, visitor.id, beta.id)).rejects.toThrow("not here any more")
    await expect(change({ area: "nowhere" })).rejects.toThrow("not on this site any more")
    await expect(change({ min: 500, max: 400 })).rejects.toThrow("above the highest")
    expect((await change({})).alerts).toMatchObject([{ id: alerts[0]!.id, search: { max: undefined, beds: undefined } }])

    expect(await pass(3)).toBe(0)
    await activeProperty(world, house({ title: "New since" }), clockTo(4))
    expect(await pass(6)).toBe(1)
  })

  it("says so when it would be the same as another one", async () => {
    const { alpha, database } = world
    await createRealEstateAlert(alpha.id, visitor.id, { beds: 2 }, database)
    const { alerts } = await createRealEstateAlert(alpha.id, visitor.id, { beds: 3 }, database)
    const three = alerts.find((alert) => alert.search.beds === 3)!
    await expect(changeRealEstateAlert(alpha.id, visitor.id, three.id, { beds: 2 }, database)).rejects.toThrow("already have an alert")
  })
})

describe("the one email a day", () => {
  it("names every new match once, after an hour of quiet, and once a day", async () => {
    const { database, alpha } = world
    await activeProperty(world, house({ title: "Here before" }), after(-24))
    await createRealEstateAlert(alpha.id, visitor.id, {}, database)
    await createRealEstateAlert(alpha.id, visitor.id, { beds: 3 }, database)

    // Nothing is new yet: what was up before the alert is never emailed.
    expect(await pass(0.5)).toBe(0)

    await activeProperty(world, house({ title: "Brick house" }), after(1))
    await activeProperty(world, flat({ title: "A rental" }), after(1))
    // Half an hour old: it waits.
    expect(await pass(1.5)).toBe(0)
    expect(await pass(2.1)).toBe(1)
    const [first] = mail.sent
    expect(first).toMatchObject({
      to: "priya@example.test",
      workspaceId: alpha.id,
      subject: "New on Alpha: Brick house, $899,000",
      action: { label: "See the property", url: expect.stringMatching(/\/real-estate\/brick-house$/) },
      unsubscribeLabel: "Stop real estate emails from Alpha",
    })
    // In both alerts, named once. The rental and the older house are in neither.
    expect(first!.lines.filter((line) => line.includes("Brick house"))).toHaveLength(1)
    expect(first!.lines.join("\n")).not.toMatch(/A rental|Here before/)
    expect(first!.unsubscribeUrl).toMatch(/\/api\/real-estate-mail-stop\?r=[0-9a-f-]{36}&t=[0-9a-f]{32}$/)

    // A second pass at once sends nothing, and neither does a new one later the same day.
    expect(await pass(2.2)).toBe(0)
    await activeProperty(world, house({ title: "Second house", priceCents: 75_000_000 }), after(3))
    expect(await pass(5)).toBe(0)
    // Tomorrow's email names only the new one.
    expect(await pass(26)).toBe(1)
    expect(mail.sent[1]!.subject).toBe("New on Alpha: Second house, $750,000")
    expect(mail.sent[1]!.lines.join("\n")).not.toContain("Brick house")
  })

  it("leaves out a property that ended, and keeps a hidden address hidden", async () => {
    const { database, alpha } = world
    await createRealEstateAlert(alpha.id, visitor.id, {}, database)
    const gone = await activeProperty(world, house({ title: "Gone again" }), after(1))
    await activeProperty(world, house({ title: "Quiet street", hideAddress: true }), after(1))
    await markRealEstateEnded(alpha.id, gone, { how: "down", by: "admin" }, database, after(1.5))

    expect(await pass(3)).toBe(1)
    const text = mail.sent[0]!.lines.join("\n")
    expect(text).toContain("Quiet street, $899,000")
    expect(text).toContain("Sample Ave")
    expect(text).not.toContain("48 Sample Ave")
    expect(text).not.toContain("Gone again")
  })

  it("tells somebody who saved a property about a price drop, an open house and a sale", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, house(), after(-48))
    await save(id)

    clockTo(1)
    await updateRealEstate(alpha.id, id, { priceCents: 84_900_000 }, database)
    await saveRealEstateTimes(
      alpha,
      id,
      { openHouses: [{ day: "2099-01-10", starts: "14:00", ends: "16:00" }], viewingTimes: [] },
      { database, send: mail.send, at: after(1) }
    )
    expect(await pass(1.5)).toBe(0)
    expect(await pass(2.5)).toBe(1)
    expect(mail.sent[0]).toMatchObject({ subject: "2 updates on properties you saved" })
    const text = mail.sent[0]!.lines.join("\n")
    expect(text).toMatch(/Brick house: Price dropped from \$899,000 to \$849,000\. \S+\/real-estate\/brick-house/)
    expect(text).toContain("Brick house: Open house Sat, Jan 10, 2 to 4 PM.")

    // Sold the next day, and shown as Sold: one line, with its own subject.
    await markRealEstateEnded(alpha.id, id, { how: "done", showAsEnded: true, by: "admin" }, database, after(25))
    expect(await pass(27)).toBe(1)
    expect(mail.sent[1]).toMatchObject({ subject: "Brick house: Sold" })
    // Nothing more is ever said about it.
    expect(await pass(60)).toBe(0)
  })

  it("says nothing about a change made before the property was saved, or while the emails were off", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, house(), after(-48))
    clockTo(-24)
    await updateRealEstate(alpha.id, id, { priceCents: 87_900_000 }, database)
    clockTo(0)
    await save(id)
    expect(await pass(3)).toBe(0)

    await setSavedChangesMail(alpha.id, visitor.id, false, database, after(4))
    expect((await propertySaveState(alpha.id, visitor.id, id, database)).emails).toBe(false)
    clockTo(5)
    await updateRealEstate(alpha.id, id, { priceCents: 84_900_000 }, database)
    expect(await pass(7)).toBe(0)
    // Switched back on, the drop made while it was off stays unsaid.
    await setSavedChangesMail(alpha.id, visitor.id, true, database, after(8))
    expect(await pass(30)).toBe(0)
    clockTo(31)
    await updateRealEstate(alpha.id, id, { priceCents: 79_900_000 }, database)
    expect(await pass(33)).toBe(1)
    expect(mail.sent[0]!.lines.join("\n")).toContain("to $799,000")
  })

  it("waits while the Real estate page is switched off", async () => {
    const { database, alpha } = world
    await createRealEstateAlert(alpha.id, visitor.id, {}, database)
    await activeProperty(world, house(), after(1))
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "off" }, database)
    expect(await pass(3)).toBe(0)
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "everyone" }, database)
    expect(await pass(4)).toBe(1)
  })

  it("keeps a send that failed for the next pass", async () => {
    const { database, alpha } = world
    await createRealEstateAlert(alpha.id, visitor.id, {}, database)
    await activeProperty(world, house(), after(1))
    const failing = (async () => {
      throw new Error("The mail service is down")
    }) as unknown as typeof mail.send
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined)
    expect((await runRealEstateMailPass(database, clockTo(3), failing)).sent).toBe(0)
    quiet.mockRestore()
    // Still claimed for ten minutes, then tried again.
    expect(await pass(3.05)).toBe(0)
    expect(await pass(3.5)).toBe(1)
  })

  it("stops with the signed link, and only with it", async () => {
    const { database, alpha } = world
    const id = await activeProperty(world, house(), after(-48))
    await save(id)
    await createRealEstateAlert(alpha.id, visitor.id, {}, database)
    const row = (await reader())!
    const url = buildRealEstateMailStopUrl(alpha.url, row.id)

    const forged = await handleRealEstateMailStop(new Request(url.replace(/t=[0-9a-f]{4}/, "t=0000")), database)
    expect(forged.status).toBe(400)
    expect(await database.select().from(realEstateAlerts)).toHaveLength(1)

    // Opening the link changes nothing, as a mail scanner does to every link. It shows one button.
    const opened = await handleRealEstateMailStop(new Request(url), database)
    expect(opened.status).toBe(200)
    const shown = await opened.text()
    expect(shown).toContain("Stop these emails")
    expect(shown).toContain(`<form method="post" action="/api/real-estate-mail-stop?r=${row.id}&amp;t=`)
    expect(await database.select().from(realEstateAlerts)).toHaveLength(1)
    expect((await reader())!.savedChangesSince).not.toBeNull()

    // The button, and an inbox's own Unsubscribe button, post to the same address.
    const stopped = await handleRealEstateMailStop(new Request(url, { method: "POST" }), database)
    expect(stopped.status).toBe(200)
    expect(await stopped.text()).toContain("Real estate emails are stopped")
    expect(await database.select().from(realEstateAlerts)).toEqual([])
    expect((await reader())!.savedChangesSince).toBeNull()
    // The property stays saved.
    expect((await savedCollectionsForUser(visitor.id, database))[0]!.properties).toHaveLength(1)

    clockTo(1)
    await updateRealEstate(alpha.id, id, { priceCents: 84_900_000 }, database)
    await activeProperty(world, house({ title: "New one" }), after(1))
    expect(await pass(3)).toBe(0)
  })

  it("keeps one site's emails from another's", async () => {
    const { database, alpha, beta } = world
    const other = await insertUser(database, { email: "sam@example.test" })
    await createRealEstateAlert(alpha.id, visitor.id, {}, database)
    await createRealEstateAlert(beta.id, other.id, {}, database)
    await activeProperty(world, house({ title: "Alpha house" }), after(1))
    await activeProperty(world, house({ title: "Beta house" }), after(1), beta.id)

    expect(await pass(3)).toBe(2)
    const sent = Object.fromEntries(mail.sent.map((email) => [email.to, email]))
    expect(sent["priya@example.test"]).toMatchObject({ workspaceId: alpha.id, subject: "New on Alpha: Alpha house, $899,000" })
    expect(sent["sam@example.test"]).toMatchObject({ workspaceId: beta.id, subject: "New on Beta: Beta house, $899,000" })
    expect(sent["priya@example.test"]!.lines.join("\n")).not.toContain("Beta house")
  })
})

describe("the email's words", () => {
  const match = { title: "Brick house", price: "$899,000", specs: "3 bd · 2.5 ba", address: "Sample Ave", url: "https://alpha.test/real-estate/a" }
  const change = { title: "Lake flat", words: "Rented", url: "https://alpha.test/real-estate/b" }
  const base = { siteName: "Alpha", siteUrl: "https://alpha.test", moreMatches: false }

  it("counts both parts in the subject, and links to the page when there is more than one thing", () => {
    const email = realEstateEmail({ ...base, matches: [match, { ...match, title: "Other" }], changes: [change] })
    expect(email.subject).toBe("2 new properties and 1 update on Alpha")
    expect(email.action).toEqual({ label: "See the properties", url: "https://alpha.test/real-estate" })
    expect(email.lines).toContain("Brick house, $899,000. 3 bd · 2.5 ba. Sample Ave. https://alpha.test/real-estate/a")
    expect(email.lines).toContain("Lake flat: Rented. https://alpha.test/real-estate/b")
  })

  it("says when more matched than it names", () => {
    const email = realEstateEmail({ ...base, matches: [match], moreMatches: true, changes: [] })
    expect(email.lines.join("\n")).toContain("More matched than this email names.")
  })
})

const DAY_HOURS = DAY_MS / HOUR_MS
describe("the day", () => {
  it("is the site's own, so an email late one evening does not use up tomorrow's", async () => {
    const { database, alpha } = world
    await createRealEstateAlert(alpha.id, visitor.id, {}, database)
    // 11pm in Toronto on the 5th is 4am UTC on the 6th.
    await activeProperty(world, house({ title: "Evening one" }), after(9.5))
    expect(await pass(11)).toBe(1)
    // 9am in Toronto on the 6th: the same UTC day as last night's email, a new day on the site.
    await activeProperty(world, house({ title: "Morning one", priceCents: 70_000_000 }), after(DAY_HOURS - 5))
    expect(await pass(DAY_HOURS - 3)).toBe(1)
  })
})
