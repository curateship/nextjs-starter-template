import sharp from "sharp"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { trackerDate } from "@/lib/city-tracker/tracker-date"
import { trackerViewFor } from "@/server/city-tracker/access"
import { readTrackerKindsRow, readTrackerNumbersRow, readTrackerRow } from "@/server/city-tracker/home-rows"
import { findTrackerPlace, publishTrackerPlace, updateTrackerPlace } from "@/server/city-tracker/places"
import { setPeopleBehind } from "@/server/city-tracker/place-people"
import { previewTrackerPlace, readPublicTrackerPlace, readTrackerPage } from "@/server/city-tracker/public"
import {
  changingInCategory,
  justOpenedListings,
  newestTrackerPlacesForFeed,
  openingNextFor,
  readTrackerSuggestions,
  trackerLineOfListing,
  trackerPageSitemapEntries,
  trackerSearchResults,
  trackerSitemapFile,
  withJustOpened,
} from "@/server/city-tracker/public-lists"
import { trackerShareImageResponse } from "@/server/city-tracker/share-image"
import { changeStanding } from "@/server/city-tracker/steps"
import { trackerOverview } from "@/server/city-tracker/tracker-dashboard"
import {
  addPlace,
  AT,
  closeTrackerWorld,
  daysLater,
  publishedListing,
  trackerWorld,
  type TrackerWorld,
} from "@/server/city-tracker/test-tracker"
import { readTrackerMonth, readTrackerNeighbourhoods, readTrackerYear } from "@/server/city-tracker/time-pages"
import { setPageVisibility } from "@/server/content/pages"
import { createCategory } from "@/server/directory/categories"
import { mergeListings } from "@/server/directory/duplicates"
import { readDirectoryFeed } from "@/server/directory/feed"
import { siteById, type VisitorSite } from "@/server/directory/public"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { saveDirectoryNeighbourhoodCategory } from "@/server/directory/settings"
import { emptyPersonDetails, insertPerson, publishPerson } from "@/server/directory-people/people"
import { createPeopleRole } from "@/server/directory-people/roles"
import { searchLinkTargets } from "@/server/posts/own-links"
import { customShellTrafficDailyFacts } from "@/server/schema"

let world: TrackerWorld
let alpha: VisitorSite
let beta: VisitorSite
const open = { directoryOpen: true, peopleOpen: true }
const nobody = async () => false
const somebody = async () => true

beforeEach(async () => {
  world = await trackerWorld()
  await setPage("/city-tracker", "everyone")
  alpha = (await siteById(world.alpha, world.database))!
  beta = (await siteById(world.beta, world.database))!
})
afterAll(closeTrackerWorld)

async function setPage(path: string, visibility: "everyone" | "members" | "off") {
  await setPageVisibility(world.alpha, { path, visibility }, world.database)
  clearPublicDirectoryCache(world.alpha)
}

async function neighbourhoods(...names: string[]) {
  const parent = await createCategory(world.alpha, { name: "Areas" }, world.database)
  const made = []
  for (const name of names) made.push((await createCategory(world.alpha, { name, parentId: parent.id }, world.database)).id)
  await saveDirectoryNeighbourhoodCategory(world.alpha, parent.id, world.database)
  return made
}

const change = (id: string, to: Parameters<typeof changeStanding>[2], at = AT) => changeStanding(world.alpha, id, to, world.database, at)
const edit = (id: string, patch: Parameters<typeof updateTrackerPlace>[2]) => updateTrackerPlace(world.alpha, id, patch, world.database, AT)
const page = async (search = {}, of = {}, site = alpha) => (await readTrackerPage(site, search, of, world.database, AT))!
const place = async (slug: string, view = open) => (await readPublicTrackerPlace(alpha, slug, view, world.database, AT))?.place

/** Everything somebody nobody can sign in could be sent about places, as one piece of text. */
async function everythingPublic(site: VisitorSite, words: string) {
  const { database } = world
  const view = await trackerViewFor(site.id, nobody, database)
  return JSON.stringify([
    view ? await readTrackerPage(site, {}, {}, database, AT) : null,
    view ? await readTrackerPage(site, { q: words }, {}, database, AT) : null,
    view ? await readTrackerSuggestions(site.id, words, 5, database) : null,
    await trackerSearchResults(site.id, words, 10, database),
    await newestTrackerPlacesForFeed(site.id, 10, database),
    await readDirectoryFeed(site.id, database),
    await trackerSitemapFile(site.id, 0, database),
    await trackerPageSitemapEntries(site.id, database),
    await searchLinkTargets(site.id, words, database),
    await readTrackerRow(site.id, {}, database, nobody, AT),
    await readTrackerKindsRow(site.id, database, nobody, AT),
    await readTrackerNumbersRow(site.id, database, nobody, AT),
  ])
}

describe("who can see a place", () => {
  it("shows a published one everywhere, on its own site only", async () => {
    await addPlace(world, "Bar Nori")
    expect((await everythingPublic(alpha, "nori")).match(/bar-nori/g)!.length).toBeGreaterThan(6)
    expect(await everythingPublic(beta, "nori")).not.toContain("bar-nori")
    await setPageVisibility(world.beta, { path: "/city-tracker", visibility: "everyone" }, world.database)
    expect(await everythingPublic(beta, "nori")).not.toContain("bar-nori")
    expect(await readPublicTrackerPlace(beta, "bar-nori", open, world.database, AT)).toBeNull()
  })

  it("never shows a draft, by any road", async () => {
    const draft = await addPlace(world, "Secret Diner", { published: false })
    expect(await everythingPublic(alpha, "secret")).not.toMatch(/secret/i)
    expect(await place("secret-diner")).toBeUndefined()
    // An admin's preview is the one way to see it.
    expect((await previewTrackerPlace(alpha, draft.id, world.database, AT))?.place.name).toBe("Secret Diner")
    expect(await previewTrackerPlace(beta, draft.id, world.database, AT)).toBeNull()
  })

  it("answers nothing while the page is off, and only members while it is theirs", async () => {
    await addPlace(world, "Bar Nori")
    for (const visibility of ["off", "members"] as const) {
      await setPage("/city-tracker", visibility)
      expect(await everythingPublic(alpha, "nori"), visibility).not.toMatch(/nori/i)
      expect(await trackerViewFor(world.alpha, nobody, world.database)).toBeNull()
      const signedIn = await trackerViewFor(world.alpha, somebody, world.database)
      expect(Boolean(signedIn), visibility).toBe(visibility === "members")
      const row = await readTrackerRow(world.alpha, {}, world.database, somebody, AT)
      expect(row?.places.length ?? 0).toBe(visibility === "members" ? 1 : 0)
    }
  })

  it("draws no share picture while the page is not open to everyone", async () => {
    await addPlace(world, "Bar Nori")
    const picture = () =>
      trackerShareImageResponse({
        request: new Request("http://alpha.test/city-tracker/share-image/bar-nori"),
        site: alpha,
        slug: "bar-nori",
        requestAddress: "127.0.0.1",
        database: world.database,
        limit: async () => undefined,
      })
    expect((await picture()).status).toBeLessThan(400)
    await setPage("/city-tracker", "members")
    expect((await picture()).status).toBe(404)
  })
})

describe("the share picture", () => {
  const drawn = async (slug: string, readPhoto: () => Promise<Uint8Array | null>) => {
    const ask = (address: string) =>
      trackerShareImageResponse({
        request: new Request(address),
        site: alpha,
        slug,
        requestAddress: "127.0.0.1",
        database: world.database,
        limit: async () => undefined,
        readPhoto,
      })
    const first = await ask(`http://alpha.test/city-tracker/share-image/${slug}`)
    const current = first.headers.get("location")
    return (current ? await ask(new URL(current, "http://alpha.test").href) : first).text()
  }

  it("shows the place's photo, or its kind's icon while that can't be read", async () => {
    await addPlace(world, "Bar Nori", { photo: "https://files.test/bar-nori.png" })
    await addPlace(world, "Pizza Uno", { photo: "https://files.test/pizza-uno.png" })
    const photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#aa3311" } }).png().toBuffer()
    const withPhoto = await drawn("bar-nori", async () => new Uint8Array(photo))
    expect(withPhoto).toContain("<image")
    expect(withPhoto).toContain("Bar Nori")
    const without = await drawn("pizza-uno", async () => null)
    expect(without).not.toContain("<image")
    expect(without).toContain("Pizza Uno")
  })
})

describe("the City tracker page", () => {
  it("groups by status, with a place in its last weeks under Closing and closed", async () => {
    await addPlace(world, "Bar Nori")
    await addPlace(world, "Tower", { standing: { status: "building" } })
    await addPlace(world, "Pizza Uno", { standing: { status: "open", date: trackerDate("2026-12-20", "day") } })
    await addPlace(world, "Last Call", { standing: { status: "open", date: trackerDate("2026-01-05", "day"), lastDay: "2027-01-10" } })
    await addPlace(world, "Old Diner", { standing: { status: "closed", date: trackerDate("2026-11-01", "month") } })
    const { groups, total, line } = await page()
    expect(groups?.map((group) => [group.status, group.places.map((each) => each.name)])).toEqual([
      ["soon", ["Bar Nori"]],
      ["open", ["Pizza Uno"]],
      ["building", ["Tower"]],
      ["closed", ["Last Call", "Old Diner"]],
    ])
    expect(total).toBe(5)
    expect(line).toMatchObject({ month: "2026-12", opened: 1, closed: 0, beingBuilt: 1 })
  })

  it("lets a place that opened or closed over 12 months ago go, and still finds it by name", async () => {
    await addPlace(world, "Long Gone", { standing: { status: "closed", date: trackerDate("2025-12-01", "day") } })
    await addPlace(world, "Old Hat", { standing: { status: "open", date: trackerDate("2025-12-29", "day") } })
    await addPlace(world, "Just In", { standing: { status: "open", date: trackerDate("2025-12-30", "day") } })
    expect((await page()).groups?.flatMap((group) => group.places.map((each) => each.name))).toEqual(["Just In"])
    expect((await page({ q: "long" })).places.map((each) => each.name)).toEqual(["Long Gone"])
    expect((await place("long-gone"))?.status).toBe("closed")
  })

  it("closes a place the day after its last day, by the site's own clock", async () => {
    await addPlace(world, "Last Call", { standing: { status: "open", date: trackerDate("2026-01-05", "day"), lastDay: "2026-12-31" } })
    const status = async (at: string) => (await readPublicTrackerPlace(alpha, "last-call", open, world.database, new Date(at)))!.place.status
    // Midnight in Toronto is five in the morning in Greenwich.
    expect(await status("2027-01-01T04:59:00Z")).toBe("open")
    expect(await status("2027-01-01T05:01:00Z")).toBe("closed")
  })

  it("narrows by status, kind, neighbourhood and being built, and each choice counts what it would show", async () => {
    const [leslieville] = await neighbourhoods("Leslieville")
    const nori = await addPlace(world, "Bar Nori")
    await edit(nori.id, { neighbourhoodId: leslieville })
    await addPlace(world, "Shoe Box", { kindId: world.shop })
    await addPlace(world, "Tower", { standing: { status: "building", stage: "planned" } })
    await addPlace(world, "Rink", { standing: { status: "building", stage: "finishing" } })
    const names = async (search: object) => (await page(search)).places.map((each) => each.name).sort()
    expect(await names({ status: "soon" })).toEqual(["Bar Nori", "Shoe Box"])
    expect(await names({ kind: "shops" })).toEqual(["Shoe Box"])
    expect(await names({ area: "leslieville" })).toEqual(["Bar Nori"])
    expect(await names({ built: true })).toEqual(["Rink"])
    const { choices } = await page({ status: "soon" })
    expect(choices.statuses).toEqual([
      { status: "soon", count: 2 },
      { status: "building", count: 2 },
    ])
    expect(choices.kinds).toMatchObject([
      { slug: "restaurants", count: 1 },
      { slug: "shops", count: 1 },
    ])
    expect(choices.areas).toEqual([{ slug: "leslieville", name: "Leslieville", count: 1 }])
  })

  it("puts what opens soonest first and leaves out what has opened", async () => {
    await addPlace(world, "Someday", { standing: { status: "soon" } })
    await addPlace(world, "Spring Hall", { standing: { status: "soon", date: trackerDate("2027-04-01", "season") } })
    await addPlace(world, "Next Week", { standing: { status: "building", date: trackerDate("2027-01-06", "day") } })
    await addPlace(world, "Pizza Uno", { standing: { status: "open", date: trackerDate("2026-12-20", "day") } })
    expect((await page({ sort: "soonest" })).places.map((each) => each.name)).toEqual(["Next Week", "Spring Hall", "Someday"])
  })

  it("gives a status and a kind a page of its own, listed from three places", async () => {
    await addPlace(world, "Bar Nori")
    await addPlace(world, "Bar Two")
    expect(await page({}, { status: "soon" })).toMatchObject({ total: 2, pageTotal: 2, groups: null, line: null })
    expect(await page({}, { kind: "restaurants" })).toMatchObject({ kind: { name: "Restaurant" }, total: 2 })
    expect(await readTrackerPage(alpha, {}, { kind: "castles" }, world.database, AT)).toBeNull()
    expect(await trackerPageSitemapEntries(world.alpha, world.database)).toEqual([])
    await addPlace(world, "Bar Three")
    expect(await trackerPageSitemapEntries(world.alpha, world.database)).toEqual([
      { path: "/city-tracker/status/opening-soon" },
      { path: "/city-tracker/kind/restaurants" },
    ])
  })
})

describe("a place's page", () => {
  it("says what was there before and what comes after, and names no draft", async () => {
    const old = await addPlace(world, "Old Diner", { standing: { status: "closed", date: trackerDate("2026-11-01", "month") } })
    const next = await addPlace(world, "Bar Nori", { standing: { status: "soon", date: trackerDate("2027-03-01", "month") }, published: false })
    await edit(next.id, { before: { placeId: old.id } })
    expect((await place("old-diner"))?.after).toBeNull()
    await publishTrackerPlace(world.alpha, next.id, world.database, AT)
    expect((await place("old-diner"))?.after).toMatchObject({ name: "Bar Nori", path: "/city-tracker/bar-nori", word: "Becoming" })
    expect((await place("old-diner"))?.after?.when).toMatch(/March 2027/)
    expect((await place("bar-nori"))?.before).toEqual({ name: "Old Diner", path: "/city-tracker/old-diner" })
  })

  it("names its listing and its people only while those pages are open", async () => {
    const { database, alpha: site } = world
    const nori = await addPlace(world, "Harbour Bistro", { listingId: world.bistro.id })
    const role = await createPeopleRole(site, { name: "Chef", color: "slate" }, database)
    const person = await insertPerson(
      site,
      { ...emptyPersonDetails(), firstName: "Kenji", lastName: "Mori" },
      { roleIds: [role.id], places: [], areaIds: [], userId: null },
      database
    )
    await setPeopleBehind(database, site, nori.id, [person.id])
    clearPublicDirectoryCache(site)
    const read = async (view: typeof open) => (await readPublicTrackerPlace(alpha, "harbour-bistro", view, database, AT))!
    // Somebody whose own page is a draft is named nowhere.
    expect((await read(open)).people).toEqual([])
    await publishPerson(site, person.id, {}, database)
    clearPublicDirectoryCache(site)
    expect(await read(open)).toMatchObject({ place: { listingPath: `/directory/${world.bistro.slug}` }, people: [{ name: "Kenji Mori" }] })
    const closed = await read({ directoryOpen: false, peopleOpen: false })
    expect(closed).toMatchObject({ place: { listingPath: null }, people: [] })
  })

  it("keeps the timeline newest first and says when an opening was pushed back", async () => {
    const { id } = await addPlace(world, "Bar Nori", { standing: { status: "soon", date: trackerDate("2026-12-01", "month") }, at: daysLater(-90) })
    await change(id, { status: "soon", date: trackerDate("2027-03-01", "month") }, daysLater(-20))
    const read = (await place("bar-nori"))!
    expect(read.pushedBack).toMatch(/December 2026.*March 2027/)
    expect(read.steps.length).toBe(2)
    expect(read.steps[1]!.text).toMatch(/opening soon/i)
  })
})

describe("the months, the years and the neighbourhoods", () => {
  it("counts by when it happened, never calls a cancelled place closed, and has no page for an empty month", async () => {
    const [leslieville, , riverdale] = await neighbourhoods("Leslieville", "Parkdale", "Riverdale")
    const uno = await addPlace(world, "Pizza Uno", { standing: { status: "open", date: trackerDate("2026-12-20", "day") } })
    const rink = await addPlace(world, "Rink", { standing: { status: "building" } })
    await addPlace(world, "Old Diner", { standing: { status: "closed", date: trackerDate("2026-10-01", "month") } })
    await addPlace(world, "Fall Cafe", { standing: { status: "open", date: trackerDate("2026-10-01", "season") } })
    await edit(uno.id, { neighbourhoodId: leslieville })
    await edit(rink.id, { neighbourhoodId: riverdale })
    const never = await addPlace(world, "Never Was", { at: daysLater(-40) })
    await change(never.id, { status: "closed", cancelled: true, date: trackerDate("2026-12-10", "day") })

    const { database } = world
    const december = (await readTrackerMonth(alpha, "2026-12", database, AT))!
    expect(december.counts).toEqual({ opened: 1, closed: 0, started: 1, cancelled: 1 })
    expect(december.groups.map((group) => [group.what, group.places.map((each) => each.name)])).toEqual([
      ["opened", ["Pizza Uno"]],
      ["started", ["Rink"]],
    ])
    expect(december.cancelled).toEqual([{ name: "Never Was", slug: "never-was" }])
    expect(december).toMatchObject({ before: "2026-10", after: null })
    expect(await readTrackerMonth(alpha, "2026-11", database, AT)).toBeNull()
    expect(await readTrackerMonth(alpha, "2027-01", database, AT)).toBeNull()
    expect(await readTrackerMonth(beta, "2026-12", database, AT)).toBeNull()

    const year = (await readTrackerYear(alpha, "2026", database, AT))!
    expect(year).toMatchObject({ cityName: "Alpha", soFar: true, counts: { opened: 2, closed: 1, started: 1, cancelled: 1 } })
    expect(year.months.map((month) => month.month)).toEqual(["2026-12", "2026-10"])
    // It names only a season, so it is in no month.
    expect(year.sometime.map((row) => row.name)).toEqual(["Fall Cafe"])

    expect((await readTrackerNeighbourhoods(alpha, database, AT))!.rows).toEqual([
      { name: "Leslieville", slug: "leslieville", opened: 1, closed: 0, beingBuilt: 0 },
      { name: "Riverdale", slug: "riverdale", opened: 0, closed: 0, beingBuilt: 1 },
    ])
    expect(await readTrackerNeighbourhoods(beta, database, AT)).toBeNull()
  })
})

describe("around the site", () => {
  it("says what happened on a listing's page, and tags its card for 30 days", async () => {
    const { database, alpha: site, bistro } = world
    expect(await trackerLineOfListing(site, bistro.id, database, AT)).toBeNull()
    const { id } = await addPlace(world, "Harbour Bistro", { listingId: bistro.id, standing: { status: "open", date: trackerDate("2026-12-15", "day") } })
    expect(await trackerLineOfListing(site, bistro.id, database, AT)).toMatchObject({ path: "/city-tracker/harbour-bistro" })
    const tagged = async (at: Date) => (await justOpenedListings(site, [bistro.id], database, at)).size
    expect(await tagged(AT)).toBe(1)
    expect(await tagged(daysLater(15))).toBe(1)
    expect(await tagged(daysLater(16))).toBe(0)
    expect(await withJustOpened(site, [{ id: bistro.id }], false, database)).toEqual([{ id: bistro.id }])
    await change(id, { status: "closed", date: trackerDate("2026-12-29", "day") })
    expect(await tagged(AT)).toBe(0)
  })

  it("counts a rough date from its last day or the day it was marked open, whichever is earlier", async () => {
    const { database, alpha: site, bistro } = world
    // "2026" ends tomorrow, and it was marked open today.
    await addPlace(world, "Harbour Bistro", { listingId: bistro.id, standing: { status: "open", date: trackerDate("2026-01-01", "year") } })
    const tagged = async (at: Date) => (await justOpenedListings(site, [bistro.id], database, at)).size
    expect(await tagged(daysLater(30))).toBe(1)
    expect(await tagged(daysLater(31))).toBe(0)
  })

  it("lists what is changing in a category, and what somebody has coming", async () => {
    const { database, alpha: site } = world
    const [leslieville] = await neighbourhoods("Leslieville")
    const sushi = await createCategory(site, { name: "Sushi" }, database)
    const nori = await addPlace(world, "Bar Nori", { standing: { status: "soon", date: trackerDate("2027-03-01", "month") } })
    const uno = await addPlace(world, "Pizza Uno", { standing: { status: "open", date: trackerDate("2026-12-20", "day") } })
    await edit(nori.id, { neighbourhoodId: leslieville, categoryIds: [sushi.id] })
    expect(await changingInCategory(site, leslieville!, database, AT)).toMatchObject({ total: 1, area: true, places: [{ name: "Bar Nori" }] })
    expect(await changingInCategory(site, sushi.id, database, AT)).toMatchObject({ total: 1, area: false })
    const person = await insertPerson(
      site,
      { ...emptyPersonDetails(), firstName: "Kenji" },
      { roleIds: [], places: [], areaIds: [], userId: null },
      database
    )
    for (const each of [nori, uno]) await setPeopleBehind(database, site, each.id, [person.id])
    expect((await openingNextFor(site, person.id, database, AT)).places.map((each) => each.name)).toEqual(["Bar Nori"])
  })

  it("moves a merged listing's place, and leaves it on its own when the kept one has its own", async () => {
    const { database, alpha: site, bistro, admin } = world
    const twin = await publishedListing(database, site, "Harbour Bistro Two")
    const { id } = await addPlace(world, "Twin Place", { listingId: twin.id })
    await mergeListings(site, { keepId: bistro.id, mergeId: twin.id }, admin.id, database)
    expect((await findTrackerPlace(site, id, database, AT))?.listing?.id).toBe(bistro.id)
    const third = await publishedListing(database, site, "Harbour Bistro Three")
    const other = await addPlace(world, "Third Place", { listingId: third.id })
    await mergeListings(site, { keepId: bistro.id, mergeId: third.id }, admin.id, database)
    expect((await findTrackerPlace(site, id, database, AT))?.listing?.id).toBe(bistro.id)
    expect(await findTrackerPlace(site, other.id, database, AT)).toMatchObject({ listing: null, state: "published" })
  })

  it("fills the home page's rows, and leaves each off when it is empty", async () => {
    const { database, alpha: site } = world
    expect(await readTrackerRow(site, {}, database, nobody, AT)).toBeNull()
    expect(await readTrackerKindsRow(site, database, nobody, AT)).toBeNull()
    await addPlace(world, "Tower", { standing: { status: "building" } })
    // Something is being built, but nothing opened or closed this month or last.
    expect(await readTrackerNumbersRow(site, database, nobody, AT)).toBeNull()
    await addPlace(world, "Shoe Box", { kindId: world.shop, photo: "/m/shoes.jpg", standing: { status: "open", date: trackerDate("2026-12-20", "day") } })
    clearPublicDirectoryCache(site)
    expect(await readTrackerNumbersRow(site, database, nobody, AT)).toMatchObject({ line: { opened: 1, closed: 0, beingBuilt: 1 } })
    expect((await readTrackerKindsRow(site, database, nobody, AT))!.kinds).toMatchObject([
      { pluralName: "Restaurants", places: 1, photo: "" },
      { pluralName: "Shops", places: 1, photo: "/m/shoes.jpg" },
    ])
    expect(await readTrackerRow(site, { status: "open", kindId: world.shop }, database, nobody, AT)).toMatchObject({
      action: { href: "/city-tracker?status=open&kind=shops" },
      places: [{ name: "Shoe Box" }],
    })
    expect(await readTrackerRow(site, { kindId: world.betaRestaurant }, database, nobody, AT)).toBeNull()
  })
})

describe("views", () => {
  it("counts the places' own pages, and puts the most viewed first", async () => {
    const quiet = await addPlace(world, "Ascari Enoteca")
    const busy = await addPlace(world, "Bar Nori")
    const fact = (workspaceId: string, day: string, key: string, views: number) => ({ workspaceId, day, dimension: "path", key, views })
    await world.database.insert(customShellTrafficDailyFacts).values([
      fact(world.alpha, "2026-12-28", `/city-tracker/${busy.slug}`, 5),
      fact(world.alpha, "2026-12-20", `/city-tracker/${busy.slug}`, 2),
      fact(world.alpha, "2026-12-28", `/city-tracker/${quiet.slug}`, 1),
      // None of these is a place on this site.
      fact(world.alpha, "2026-12-28", "/city-tracker/neighbourhoods", 40),
      fact(world.alpha, "2026-12-28", "/city-tracker/status/just-opened", 40),
      fact(world.beta, "2026-12-28", `/city-tracker/${busy.slug}`, 70),
    ])
    expect(await trackerOverview(world.alpha, world.database, AT)).toMatchObject({
      viewsThisWeek: 6,
      viewsWeekBefore: 2,
      mostViewed: [
        { name: "Bar Nori", views: 7 },
        { name: "Ascari Enoteca", views: 1 },
      ],
    })
    const order = async (sort: "views" | "name") => (await page({ sort })).places.map((each) => each.name)
    expect(await order("views")).toEqual(["Bar Nori", "Ascari Enoteca"])
    expect(await order("name")).toEqual(["Ascari Enoteca", "Bar Nori"])
  })
})
