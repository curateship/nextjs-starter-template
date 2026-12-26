import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { renderListingShareImage } from "@/lib/directory/listing-share-image"
import { wallClockAt } from "@/lib/events/event-time"
import { readDirectoryFeed } from "@/server/directory/feed"
import { readFestivalsRow } from "@/server/directory/front-page-row-readers"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { festivalCalendarFileResponse } from "@/server/events/calendar"
import { createEvent, updateEvent } from "@/server/events/events"
import { festivalShareImageResponse } from "@/server/events/festival-share-image"
import { addEventsToFestival, createFestival, updateFestival } from "@/server/events/festivals"
import { festivalsAccessFor, withFestivalNames } from "@/server/events/open-festivals"
import {
  festivalSearchResults,
  festivalSitemapEntries,
  readFestivalSuggestions,
  readPublicFestival,
  readPublicFestivals,
} from "@/server/events/public-festivals"
import { changeEventSchedule } from "@/server/events/schedule"
import { customShellWorkspaces } from "@/server/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * What a visitor may read of a site's festivals (task events/38): never a
 * draft, never another site's, never a private or draft event of one that is
 * public, and nothing at all while either page is closed to them.
 */

let client: PGlite
let db: TestDatabase
let site: VisitorSite
let other: VisitorSite

/** Saturday 4 July 2026, 3:00pm in Toronto, the site's clock. */
const AT = new Date("2026-07-04T19:00:00Z")
const NOW = wallClockAt("America/Toronto", AT)
const TODAY = "2026-07-04"
const signedOut = async () => false
const signedIn = async () => true

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const test = await createTestDatabase()
  client = test.client
  db = test.db
  const alpha = await insertWorkspace(db, { name: "Alpha" })
  const beta = await insertWorkspace(db, { name: "Beta" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.test" }
  other = { id: beta.id, name: beta.name, url: "https://beta.example.test" }
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

type Show = { title: string; day: string; till?: string; status?: "draft"; visibility?: "private"; cancelled?: true }

async function festival(
  on: VisitorSite,
  title: string,
  shows: Show[],
  more: { featured?: boolean; status?: "draft"; summary?: string } = {}
) {
  const made = await createFestival(on.id, { title }, db)
  const ids: string[] = []
  for (const show of shows) {
    const event = await createEvent(
      on.id,
      { title: show.title, when: { startDate: show.day, startTime: "18:00", endDate: show.till, endTime: "21:00" } },
      db
    )
    await updateEvent(on.id, event.id, { status: show.status ?? "published", visibility: show.visibility ?? "public" }, db)
    ids.push(event.id)
  }
  if (ids.length) await addEventsToFestival(on.id, made.id, ids, {}, db)
  await updateFestival(on.id, made.id, { ...more, status: more.status ?? "published" }, db)
  resetPublicDirectoryCacheForTests()
  return { ...made, eventIds: ids }
}

async function pages(on: VisitorSite, switches: Record<string, "off" | "members">) {
  await db
    .update(customShellWorkspaces)
    .set({
      settings: {
        pages: Object.fromEntries(Object.entries(switches).map(([path, visibility]) => [path, { visibility }])),
      },
    })
    .where(eq(customShellWorkspaces.id, on.id))
  resetPublicDirectoryCacheForTests()
}

const three: Show[] = [
  { title: "Opening", day: "2026-07-03" },
  { title: "Main night", day: "2026-07-04" },
  { title: "Closing", day: "2026-07-05" },
]
const hidden: Show[] = [
  { title: "Secret supper", day: "2026-07-09", visibility: "private" },
  { title: "Not written yet", day: "2026-07-01", status: "draft" },
]

/** Everywhere a festival is told to somebody who is not signed in. */
async function advertised(on: VisitorSite, words: string) {
  const [sitemap, search, suggestions, feed, card] = await Promise.all([
    festivalSitemapEntries(on.id, db, AT),
    festivalSearchResults(on.id, words, 10, db, AT),
    readFestivalSuggestions(on.id, words, AT, 5, db),
    readDirectoryFeed(on.id, db),
    festivalShareImageResponse({
      request: new Request(`${on.url}/festivals/share-image/harbour-lights`),
      site: on,
      slug: "harbour-lights",
      requestAddress: "203.0.113.4",
      database: db,
      limit: async () => {},
      draw: renderListingShareImage,
    }),
  ])
  return {
    sitemap: sitemap.map((row) => row.path),
    search: search.map((row) => row.title),
    suggestions: suggestions.map((row) => row.title),
    feed: feed.filter((row) => row.category === "Festival").map((row) => row.title),
    // The first ask is sent on to the card's versioned address.
    card: card.status < 400,
  }
}
const nowhere = { sitemap: [], search: [], suggestions: [], feed: [], card: false }

describe("a festival's own page", () => {
  it("shows its public events in order and nothing of a private or draft one", async () => {
    await festival(site, "Harbour Lights", [...hidden, ...[...three].reverse()])
    const page = await readPublicFestival(site, "harbour-lights", TODAY, db)
    expect(page!.events.map((event) => event.title)).toEqual(["Opening", "Main night", "Closing"])
    expect(page!.festival.dates).toBe("Jul 3 to 5")
    expect(JSON.stringify(page)).not.toMatch(/Secret|Not written|2026-07-09|2026-07-01/)
  })

  it("is not found for a draft, for another site, or at a made-up address", async () => {
    await festival(site, "Harbour Lights", three)
    await festival(site, "Hush", three, { status: "draft" })
    expect(await readPublicFestival(site, "hush", TODAY, db)).toBeNull()
    expect(await readPublicFestival(site, "nope", TODAY, db)).toBeNull()
    expect(await readPublicFestival(other, "harbour-lights", TODAY, db)).toBeNull()
  })

  it("counts the last day of an event over several days", async () => {
    await festival(site, "Long One", [{ title: "All week", day: "2026-07-30", till: "2026-08-02" }])
    expect((await readPublicFestival(site, "long-one", TODAY, db))!.festival.dates).toBe("Jul 30 to Aug 2")
  })
})

describe("the Festivals page and the home page row", () => {
  beforeEach(async () => {
    await festival(site, "Over", [{ title: "o", day: "2026-06-20" }])
    await festival(site, "Long over", [{ title: "lo", day: "2026-04-20" }], { featured: true })
    await festival(site, "Next month", [{ title: "nm", day: "2026-08-08" }])
    await festival(site, "Next week", [{ title: "nw", day: "2026-07-11" }])
    await festival(site, "Featured later", [{ title: "fl", day: "2026-09-01" }], { featured: true })
    await festival(site, "Now", [...three, ...hidden])
    await festival(site, "Nothing to show", [], { status: "draft" })
    await festival(other, "Next door", three)
  })

  it("puts them on now, coming up, then past, a featured one first in its group", async () => {
    const { festivals } = await readPublicFestivals(site, NOW, db)
    expect(festivals.map((card) => [card.group, card.title, card.events])).toEqual([
      ["on", "Now", 3],
      ["coming", "Featured later", 1],
      ["coming", "Next week", 1],
      ["coming", "Next month", 1],
      ["past", "Long over", 1],
      ["past", "Over", 1],
    ])
  })

  it("fills a home page row soonest first, featured or not, and leaves it out when there are none", async () => {
    const row = await readFestivalsRow(site.id, { count: 3 }, db, AT)
    expect(row!.festivals.map((card) => card.title)).toEqual(["Now", "Next week", "Next month"])
    expect(await readFestivalsRow(site.id, {}, db, new Date("2027-01-04T19:00:00Z"))).toBeNull()
    await pages(site, { "/festivals": "off" })
    expect(await readFestivalsRow(site.id, {}, db, AT)).toBeNull()
  })

  it("keeps a past one in the sitemap for thirty days and never suggests it", async () => {
    expect((await festivalSitemapEntries(site.id, db, AT)).map((row) => row.path)).toEqual([
      "/festivals/featured-later",
      "/festivals/next-month",
      "/festivals/next-week",
      "/festivals/now",
      "/festivals/over",
    ])
    expect((await readFestivalSuggestions(site.id, "over", AT, 5, db)).map((row) => row.title)).toEqual([])
    expect((await festivalSearchResults(site.id, "over", 5, db, AT)).map((row) => row.title)).toEqual(["Long over", "Over"])
  })
})

describe("who may open them", () => {
  it("asks both switches, and either one closes the festivals", async () => {
    const access = async (switches: Record<string, "off" | "members">) => {
      await pages(site, switches)
      return [await festivalsAccessFor(site.id, signedOut, db), await festivalsAccessFor(site.id, signedIn, db)]
    }
    expect(await access({})).toEqual(["everyone", "everyone"])
    expect(await access({ "/festivals": "off" })).toEqual([null, null])
    expect(await access({ "/events": "off" })).toEqual([null, null])
    expect(await access({ "/festivals": "members" })).toEqual([null, "members"])
    expect(await access({ "/events": "members" })).toEqual([null, "members"])
    expect(await access({ "/festivals": "members", "/events": "off" })).toEqual([null, null])
  })

  it("tells nobody outside about a festival unless both pages are open to everyone", async () => {
    await festival(site, "Harbour Lights", three)
    expect(await advertised(site, "harbour")).toEqual({
      sitemap: ["/festivals/harbour-lights"],
      search: ["Harbour Lights"],
      suggestions: ["Harbour Lights"],
      feed: ["Harbour Lights"],
      card: true,
    })
    expect(await advertised(other, "harbour")).toEqual(nowhere)
    for (const path of ["/festivals", "/events"]) {
      for (const visibility of ["off", "members"] as const) {
        await pages(site, { [path]: visibility })
        expect(await advertised(site, "harbour")).toEqual(nowhere)
      }
    }
  })

  it("tells nobody about a draft festival, or a published one with nothing to show", async () => {
    const made = await festival(site, "Harbour Lights", three)
    await updateFestival(site.id, made.id, { status: "draft" }, db)
    resetPublicDirectoryCacheForTests()
    expect(await advertised(site, "harbour")).toEqual(nowhere)
    await updateFestival(site.id, made.id, { status: "published" }, db)
    for (const id of made.eventIds) await updateEvent(site.id, id, { visibility: "private" }, db)
    resetPublicDirectoryCacheForTests()
    // Its page still opens, so a shared link to it still has its card.
    expect(await advertised(site, "harbour")).toEqual({ ...nowhere, card: true })
  })
})

describe("the festival's name on its events", () => {
  it("names an open festival only, on this site only, to somebody who may open it", async () => {
    const open = await festival(site, "Harbour Lights", three)
    const draft = await festival(site, "Hush", [{ title: "Quiet", day: "2026-07-04" }], { status: "draft" })
    const cards = [...open.eventIds, ...draft.eventIds].map((id) => ({ id }))
    const names = async (on: VisitorSite, who: () => Promise<boolean>) =>
      (await withFestivalNames(on.id, cards, who, db)).map((card) => card.partOf?.title ?? null)
    expect(await names(site, signedOut)).toEqual(["Harbour Lights", "Harbour Lights", "Harbour Lights", null])
    expect(await names(other, signedOut)).toEqual([null, null, null, null])
    await pages(site, { "/festivals": "members" })
    expect(await names(site, signedOut)).toEqual([null, null, null, null])
    expect(await names(site, signedIn)).toEqual(["Harbour Lights", "Harbour Lights", "Harbour Lights", null])
  })
})

describe("all of it in one calendar file", () => {
  const file = (on: VisitorSite, slug: string, who = signedOut) =>
    festivalCalendarFileResponse({ site: on, slug, isSignedIn: who, now: AT, database: db })

  it("holds every public event, a cancelled one marked, and no private or draft one", async () => {
    const made = await festival(site, "Harbour Lights", [...three, ...hidden])
    await changeEventSchedule(site.id, made.eventIds[1]!, { status: "cancelled" }, db)
    resetPublicDirectoryCacheForTests()
    const answer = await file(site, "harbour-lights")
    const text = await answer.text()
    expect(answer.headers.get("content-type")).toContain("text/calendar")
    expect(text.match(/^SUMMARY:.*$/gm)!.map((line) => line.trim())).toHaveLength(3)
    expect(text.match(/STATUS:CANCELLED/g)).toHaveLength(1)
    expect(text).not.toMatch(/Secret|Not written/)
  })

  it("is not found for a draft, another site, a closed page, or a stranger to a members' page", async () => {
    await festival(site, "Harbour Lights", three)
    await festival(site, "Hush", three, { status: "draft" })
    expect((await file(site, "hush")).status).toBe(404)
    expect((await file(other, "harbour-lights")).status).toBe(404)
    await pages(site, { "/festivals": "members" })
    expect((await file(site, "harbour-lights")).status).toBe(404)
    expect((await file(site, "harbour-lights", signedIn)).status).toBe(200)
    await pages(site, { "/events": "off" })
    expect((await file(site, "harbour-lights", signedIn)).status).toBe(404)
  })
})
