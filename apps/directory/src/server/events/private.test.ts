import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { createCategory } from "@/server/directory/categories"
import { createListing } from "@/server/directory/listings"
import { setContentCategories } from "@/server/directory/content-categories"
import { directoryListings } from "@/server/directory/schema"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createEvent, updateEvent } from "@/server/events/events"
import { addEventsToFestival, createFestival, updateFestival } from "@/server/events/festivals"
import * as publicReads from "@/server/events/public"
import * as festivalReads from "@/server/events/public-festivals"
import { EVENT_CONTENT_TYPE, siteEvents } from "@/server/events/schema"
import {
  createTestDatabase,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/**
 * A private event opens from its link and is missing from every list. The old
 * Directory app let each list check for itself, and all but one forgot, so
 * these tests fail the moment a new public read of events is added without
 * being proven to leave private events out.
 */

let client: PGlite
let database: TestDatabase
let site: VisitorSite
let listed: string
let listedId: string
let unlisted: { id: string; slug: string }

// 3:00pm on Saturday 26 September 2026 in Toronto, the site's zone.
const at = new Date("2026-09-26T19:00:00Z")
const siteNow = "2026-09-26T15:00"

async function publishedEvent(title: string, visibility: "public" | "private") {
  const created = await createEvent(
    site.id,
    { title, when: { startDate: "2026-10-03", startTime: "18:00" } },
    database
  )
  const event = await updateEvent(
    site.id,
    created.id,
    { status: "published", visibility, placeName: "The Local" },
    database
  )
  return { id: event.id, slug: event.slug }
}

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  const alpha = await insertWorkspace(database, { name: "Alpha" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.com" }
  const open = await publishedEvent("Open market", "public")
  listed = open.slug
  listedId = open.id
  unlisted = await publishedEvent("Members market", "private")
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

type PublicRead = keyof typeof publicReads

/** One published festival holding the public event and the private one. */
async function festivalOfBoth() {
  const made = await createFestival(site.id, { title: "Market week" }, database)
  // Agreed to, because a test that builds two takes them out of the first.
  await addEventsToFestival(site.id, made.id, [listedId, unlisted.id], { agreed: true }, database)
  await updateFestival(site.id, made.id, { status: "published" }, database)
  resetPublicDirectoryCacheForTests()
  return made
}

/**
 * Every function `public.ts` exports. A list returns the addresses it shows a
 * visitor. Anything else says why it is not a list. A new export that is
 * missing here fails the type check and the first test below.
 */
const everyPublicRead: Record<
  PublicRead,
  (() => Promise<string[]>) | { notAList: string }
> = {
  readUpcomingEvents: async () =>
    (
      await publicReads.readUpcomingEvents(site, 1, siteNow, database)
    ).events.map((event) => event.slug),
  // Both events are put at one listing first, so only the filter can leave one out.
  eventsAtListings: async () => {
    const place = await createListing(site.id, { title: "The Local" }, database)
    await database.update(directoryListings).set({ status: "published" }).where(eq(directoryListings.id, place.id))
    await database.update(siteEvents).set({ listingId: place.id })
    const events = await publicReads.eventsAtListings(site.id, [place.id], siteNow, "2026-10-31", 20, database)
    // Back where they were, for the reads after this one.
    await database.update(siteEvents).set({ listingId: null })
    return events.map((event) => event.slug)
  },
  readEventsBetween: async () =>
    (
      await publicReads.readEventsBetween(
        site,
        "2026-09-27",
        "2026-11-07",
        database
      )
    ).map((event) => event.slug),
  eventSearchResults: async () =>
    (await publicReads.eventSearchResults(site.id, "market", 10, database)).map(
      (result) => result.path.replace("/events/", "")
    ),
  readEventSuggestions: async () =>
    (
      await publicReads.readEventSuggestions(site.id, "market", at, database)
    ).map((row) => row.slug),
  eventSitemapFile: async () =>
    ((await publicReads.eventSitemapFile(site.id, 0, database, at)) ?? []).map(
      (entry) => entry.path.replace("/events/", "")
    ),
  eventSitemapFiles: {
    notAList:
      "Counts the numbered files and never names an event. Proven by the sitemap tests, where a site of only private events has none.",
  },
  newestEventsForFeed: async () =>
    (await publicReads.newestEventsForFeed(site.id, 20, database)).map(
      (row) => row.slug
    ),
  readCalendarFeed: async () =>
    (await publicReads.readCalendarFeed(site.id, at, database))?.events.map(
      (event) => event.slug
    ) ?? [],
  readPublicEvent: {
    notAList: "One event by its address: the link a private event is for.",
  },
  eventPagesThatExist: {
    notAList:
      "Which addresses open an event's page, for an old link or a link in a post, the same rule as readPublicEvent.",
  },
  siteTakesSignUps: { notAList: "Says yes or no, through the same filter." },
  eventPathsById: {
    notAList: "Where events open by their ids, for the one person who sent each of them in.",
  },
  eventsArePublic: { notAList: "Reads the Events page's switch." },
  findEventPlace: { notAList: "Finds a listing by its address, not events." },
  findReportableEvent: {
    notAList:
      "One event by its id, for a visitor reporting a page they opened.",
  },
  readEventCategories: {
    notAList: "Lists categories, not events. Proven on its own below.",
  },
  eventsAccessFor: { notAList: "Reads the Events page's switch." },
  readEventDateCounts: {
    notAList: "Counts events rather than naming them. Proven on its own below.",
  },
  readEventPins: async () => {
    // Both events on the map, so the read has a private pin to leave out.
    for (const id of [listedId, unlisted.id]) {
      await database
        .update(siteEvents)
        .set({ latitude: 43.65, longitude: -79.38 })
        .where(eq(siteEvents.id, id))
    }
    resetPublicDirectoryCacheForTests()
    const shown = await publicReads.readEventPins(site, siteNow, database)
    return shown.pins.map((pin) => pin.slug)
  },
  readEventsPageList: async () =>
    (
      await publicReads.readEventsPageList(site, 1, siteNow, database, { festivals: true })
    ).lines.flatMap((line) => (line.kind === "event" ? [line.event.slug] : [])),
  readFestivalEvents: async () => {
    const festival = await festivalOfBoth()
    return (await publicReads.readFestivalEvents(site.id, festival.id, database)).map(
      (event) => event.slug
    )
  },
  readFestivalCalendarEvents: async () => {
    const festival = await festivalOfBoth()
    return (await publicReads.readFestivalCalendarEvents(site.id, festival.id, database)).map(
      (event) => event.slug
    )
  },
  readFestivalDays: {
    notAList: "Counts a festival's events on each day rather than naming them. Proven on its own below.",
  },
  readEventNeighbours: async () => {
    // Both events at one listing, read from a third that is not either.
    const listing = await createListing(site.id, { title: "The Rex" }, database)
    for (const slug of [listed, unlisted.slug]) {
      const id = slug === listed ? listedId : unlisted.id
      await updateEvent(site.id, id, { listingId: listing.id }, database)
    }
    const shown = await publicReads.readEventNeighbours(
      site,
      { id: "someone-else", seriesKey: "someone-else", listingId: listing.id },
      siteNow,
      database
    )
    return [...shown.dates, ...shown.atPlace].map((row) => row.slug)
  },
}

describe("private events", () => {
  it("names every function public.ts exports", () => {
    const exported = Object.entries(publicReads)
      .filter(([, value]) => typeof value === "function")
      .map(([name]) => name)
      .sort()
    expect(Object.keys(everyPublicRead).sort()).toEqual(exported)
  })

  for (const [name, read] of Object.entries(everyPublicRead)) {
    if (typeof read !== "function") continue
    it(`are left out of ${name}`, async () => {
      const shown = await read()
      // The public event proves the read found something to leave out from.
      expect(shown).toContain(listed)
      expect(shown).not.toContain(unlisted.slug)
    })
  }

  it("still open from their link, marked private", async () => {
    const page = await publicReads.readPublicEvent(
      site,
      unlisted.slug,
      database
    )
    expect(page?.event.isPrivate).toBe(true)
    const open = await publicReads.readPublicEvent(site, listed, database)
    expect(open?.event.isPrivate).toBe(false)
  })

  it("are never counted behind the Events page's date chips", async () => {
    const counts = await publicReads.readEventDateCounts(
      site,
      siteNow,
      [{ from: "2026-10-03", to: "2026-10-03" }],
      database
    )
    // One public event on that day, and the private one beside it uncounted.
    expect(counts).toEqual({ anyTime: 1, windows: [1], past: 0 })
  })

  it("never make a category a filter on the Events page", async () => {
    const members = await createCategory(site.id, { name: "Members" }, database)
    await setContentCategories(
      site.id,
      EVENT_CONTENT_TYPE,
      unlisted.id,
      [members.id],
      database
    )
    expect(await publicReads.readEventCategories(site.id, database)).toEqual([])

    await updateEvent(site.id, unlisted.id, { visibility: "public" }, database)
    resetPublicDirectoryCacheForTests()
    expect(
      (await publicReads.readEventCategories(site.id, database)).map(
        (row) => row.slug
      )
    ).toEqual([members.slug])
  })

  it("come back to every list when switched to public", async () => {
    await updateEvent(site.id, unlisted.id, { visibility: "public" }, database)
    resetPublicDirectoryCacheForTests()
    for (const [name, read] of Object.entries(everyPublicRead)) {
      if (typeof read === "function") {
        expect(await read(), name).toContain(unlisted.slug)
      }
    }
  })
})

/**
 * The same for `public-festivals.ts`: a festival is made of events, so every
 * read of one could give a private event away as a row, a day or a number.
 * Each says what a festival holding a public event on 3 October and a private
 * one on 20 October tells a visitor, or why it has nothing to tell.
 */
const everyFestivalRead: Record<
  keyof typeof festivalReads,
  ((slug: string) => Promise<void>) | { saysNothingOfEvents: string }
> = {
  readPublicFestival: async (slug) => {
    const page = await festivalReads.readPublicFestival(site, slug, siteNow.slice(0, 10), database)
    expect(page?.events.map((event) => event.slug)).toEqual([listed])
    expect(page?.festival.dates).toBe("Oct 3")
  },
  readPublicFestivals: async () => {
    const { festivals } = await festivalReads.readPublicFestivals(site, siteNow, database)
    expect(festivals).toMatchObject([{ dates: "Oct 3", events: 1, group: "coming" }])
  },
  readUpcomingFestivals: async () => {
    const festivals = await festivalReads.readUpcomingFestivals(site, siteNow, 4, database)
    expect(festivals).toMatchObject([{ dates: "Oct 3", events: 1 }])
  },
  festivalSearchResults: async () => {
    const [found] = await festivalReads.festivalSearchResults(site.id, "market", 5, database, at)
    expect(found?.snippet).toBe("Oct 3")
  },
  readFestivalSuggestions: async () => {
    const [found] = await festivalReads.readFestivalSuggestions(site.id, "market", at, 5, database)
    expect(found?.dates).toBe("Oct 3")
  },
  newestFestivalsForFeed: async () => {
    const [found] = await festivalReads.newestFestivalsForFeed(site.id, 5, database, at)
    expect(found?.dates).toBe("Oct 3")
  },
  festivalShareInputFor: async (slug) => {
    const input = await festivalReads.festivalShareInputFor(site, slug, database, at)
    expect(input?.kicker).toBe("Festival · Oct 3 · 1 event")
  },
  readFestivalCalendar: async (slug) => {
    const calendar = await festivalReads.readFestivalCalendar(site.id, slug, database)
    expect(calendar?.events.map((event) => event.slug)).toEqual([listed])
  },
  festivalSitemapEntries: async () => {
    // Thirty days after 3 October it is gone, though the private one is later.
    const on = (day: string) => festivalReads.festivalSitemapEntries(site.id, database, new Date(`${day}T16:00:00Z`))
    expect(await on("2026-11-02")).toHaveLength(1)
    expect(await on("2026-11-03")).toEqual([])
  },
  festivalPagesThatExist: { saysNothingOfEvents: "Which addresses open a festival's page." },
}

describe("private events in a festival", () => {
  it("names every function public-festivals.ts exports", () => {
    const exported = Object.entries(festivalReads)
      .filter(([, value]) => typeof value === "function")
      .map(([name]) => name)
      .sort()
    expect(Object.keys(everyFestivalRead).sort()).toEqual(exported)
  })

  beforeEach(async () => {
    // Later than the public one, so a leaked date would show.
    await updateEvent(
      site.id,
      unlisted.id,
      { when: { startDate: "2026-10-20", startTime: "18:00" } },
      database
    )
  })

  for (const [name, read] of Object.entries(everyFestivalRead)) {
    if (typeof read !== "function") continue
    it(`are neither a row, a day nor a number in ${name}`, async () => {
      await read((await festivalOfBoth()).slug)
    })
  }

  it("are not counted on the month's days", async () => {
    await festivalOfBoth()
    const days = await publicReads.readFestivalDays(site, "2026-10-01", "2026-10-31", siteNow, database)
    expect(days.map((each) => each.days)).toEqual([[{ date: "2026-10-03", events: 1 }]])
  })

  it("leave a festival of nothing else out of every list", async () => {
    const made = await festivalOfBoth()
    await updateEvent(site.id, listedId, { visibility: "private" }, database)
    resetPublicDirectoryCacheForTests()
    expect((await festivalReads.readPublicFestivals(site, siteNow, database)).festivals).toEqual([])
    expect(await festivalReads.festivalSearchResults(site.id, "market", 5, database, at)).toEqual([])
    expect(await festivalReads.festivalSitemapEntries(site.id, database, at)).toEqual([])
    expect((await festivalReads.readPublicFestival(site, made.slug, "2026-09-26", database))?.events).toEqual([])
  })
})

describe("the events table", () => {
  /**
   * Only these files may read the table. A list written anywhere else would
   * skip the private filter in `public.ts`, so it has to live there instead.
   */
  const allowed = [
    "server/directory-people/event-people.ts", // A person's events, through the one filter, and the admin's own ids of who is on an event.
    "server/directory-people/schema.ts", // The column an event's people point at.
    "server/directory/custom-sections.ts", // Admin: counts and clears events' answers to the site's own event fields, never lists events.
    "server/directory/featured.ts", // Featured spots: an owner's own events and the admin's placements.
    "server/directory/listings-dashboard.ts", // Admin: a listing's events and the reports queue on the Listings dashboard.
    "server/directory/reports.ts", // Admin: the reports queue names each event.
    "server/events/events-dashboard.ts", // Admin: the Events dashboard's rows, counts and Overview.
    "server/events/events.ts", // Admin → Events, which shows everything.
    "server/events/festivals.ts", // Admin: what is in a festival, and what could be.
    "server/events/listed-events.ts", // The one filter itself, which every public read goes through.
    "server/events/open-festivals.ts", // A festival's dates and numbers, through the one filter, and which festival an event a visitor already sees is part of.
    "server/events/place.ts", // Column rules for a listing as the place.
    "server/events/public.ts", // Every public read, through the one filter.
    "server/events/repeats.ts", // Admin: a repeating event's dates.
    "server/events/schedule.ts", // Admin: one event cancelled or postponed by id, and the pass emailing its own list.
    "server/events/schema.ts",
    "server/events/share-image.ts", // One event's card, found by its address.
    "server/events/sign-ups.ts", // One event's sign-up box, found by its id.
    "server/events/waiting-list.ts", // One event at a time, by id, for the queue behind it.
    "server/newsletters/sources/events.ts", // A newsletter's events, through the one filter.
    "server/newsletters/test-newsletters.ts", // The newsletter tests' sample site.
  ]

  it("is read only by the admin, the public reads and the share card", () => {
    const root = path.resolve(__dirname, "../..")
    const readers = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) =>
        /\bsiteEvents\b/.test(readFileSync(path.join(root, file), "utf8"))
      )
      .map((file) => file.split(path.sep).join("/"))
      .sort()
    expect(readers).toEqual(allowed)
  })
})
