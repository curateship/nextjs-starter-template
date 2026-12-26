import { PGlite } from "@electric-sql/pglite"
import { eq, inArray } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { EVENTS_PAGE_SIZE } from "@/lib/events/events-page"
import { createCategory } from "@/server/directory/categories"
import { setContentCategories } from "@/server/directory/content-categories"
import { createListing, updateListing } from "@/server/directory/listings"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createEvent, updateEvent } from "@/server/events/events"
import { addEventsToFestival, createFestival, updateFestival } from "@/server/events/festivals"
import {
  readEventDateCounts,
  readEventsBetween,
  readEventsPageList,
  readFestivalDays,
  readUpcomingEvents,
  type EventsPageLine,
} from "@/server/events/public"
import { EVENT_CONTENT_TYPE, siteEvents } from "@/server/events/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * One line on the Events page (task events/38, Part 4). The list, the numbers
 * on the date menu and the month are read by three queries, so they are
 * compared with each other, and with a plain written-out copy of the rules
 * Tyler approved in the mock on 26 Dec 2026.
 */

let client: PGlite
let db: TestDatabase
let site: VisitorSite
let other: VisitorSite

/** Saturday 4 July 2026, 3:00pm on the site's clock. */
const NOW = "2026-07-04T15:00"
const TODAY = "2026-07-04"

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  db = testDb.db
  const alpha = await insertWorkspace(db, { name: "Alpha" })
  const beta = await insertWorkspace(db, { name: "Beta" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.com" }
  other = { id: beta.id, name: beta.name, url: "https://beta.example.com" }
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

type Seed = {
  day: string
  start?: string
  end?: string
  till?: string
  summary?: string
  place?: string
  status?: "draft" | "published"
  visibility?: "public" | "private"
  featured?: boolean
}

async function event(on: VisitorSite, title: string, seed: Seed) {
  const made = await createEvent(
    on.id,
    {
      title,
      when: { startDate: seed.day, startTime: seed.start ?? "18:00", endDate: seed.end, endTime: seed.till ?? "21:00" },
    },
    db
  )
  await updateEvent(
    on.id,
    made.id,
    {
      status: seed.status ?? "published",
      visibility: seed.visibility ?? "public",
      featured: seed.featured ?? false,
      summary: seed.summary ?? "",
      placeName: seed.place ?? "The Quay",
    },
    db
  )
  return made.id
}

async function festival(on: VisitorSite, title: string, eventIds: string[], more: { featured?: boolean; summary?: string } = {}) {
  const made = await createFestival(on.id, { title }, db)
  await addEventsToFestival(on.id, made.id, eventIds, {}, db)
  await updateFestival(on.id, made.id, { ...more, status: "published" }, db)
  return made.id
}

const titles = (lines: EventsPageLine[]) =>
  lines.map((line) => (line.kind === "event" ? line.event.title : `${line.festival.title}: ${line.festival.count}`))

const list = (only: Omit<Parameters<typeof readEventsPageList>[4], "festivals"> = {}, festivals = true, page = 1) =>
  readEventsPageList(site, page, NOW, db, { ...only, festivals })

describe("eleven events and a festival of twelve", () => {
  beforeEach(async () => {
    for (let index = 0; index < 11; index += 1) {
      await event(site, `Single ${String(index).padStart(2, "0")}`, { day: `2026-08-${String(index + 1).padStart(2, "0")}` })
    }
    const inside: string[] = []
    for (let index = 0; index < 12; index += 1) {
      inside.push(await event(site, `Taste ${index}`, { day: `2026-07-${String(10 + (index % 3)).padStart(2, "0")}` }))
    }
    await festival(site, "Taste of Toronto", inside)
    // Another site's festival and events are never in any of it.
    await festival(other, "Beta fair", [await event(other, "Beta night", { day: "2026-07-11" })])
  })

  it("is twelve rows on one page while a visitor can open the festival", async () => {
    const page = await list()
    expect(page.total).toBe(12)
    expect(page.lines).toHaveLength(12)
    expect(titles(page.lines)[0]).toBe("Taste of Toronto: 12 events")
    expect((await list({}, true, 2)).lines).toEqual([])
    expect((await readEventDateCounts(site, NOW, [], db, { festivals: true })).anyTime).toBe(12)
  })

  it("is twenty-three events over two pages while the Festivals page is closed", async () => {
    const first = await list({}, false)
    const second = await list({}, false, 2)
    expect(first.total).toBe(23)
    expect([first.lines.length, second.lines.length]).toEqual([12, 11])
    expect([...first.lines, ...second.lines].every((line) => line.kind === "event")).toBe(true)
    expect((await readEventDateCounts(site, NOW, [], db)).anyTime).toBe(23)
  })

  it("leaves the reads every other page uses as they were", async () => {
    expect((await readUpcomingEvents(site, 1, NOW, db)).total).toBe(23)
  })
})

it("dates the row by its first event and stays on Upcoming until the last is over", async () => {
  await festival(
    site,
    "Harbour Lights",
    [
      await event(site, "Friday", { day: "2026-07-03" }),
      await event(site, "Saturday", { day: "2026-07-04" }),
      await event(site, "Sunday", { day: "2026-07-05" }),
    ],
    { summary: "Boats after dark" }
  )
  const [line] = (await list()).lines
  expect(line).toEqual({
    kind: "festival",
    festival: expect.objectContaining({
      title: "Harbour Lights",
      slug: "harbour-lights",
      summary: "Boats after dark",
      startDate: "2026-07-03",
      dates: "Jul 3 to 5",
      count: "3 events",
      ended: false,
    }),
  })
  // Friday is over, and it is on neither list: its festival is still on.
  expect((await list({ past: true })).lines).toEqual([])
  expect((await readEventDateCounts(site, NOW, [], db, { festivals: true })).past).toBe(0)

  const monday = await readEventsPageList(site, 1, "2026-07-06T09:00", db, { festivals: true })
  expect(monday.lines).toEqual([])
  const past = await readEventsPageList(site, 1, "2026-07-06T09:00", db, { festivals: true, past: true })
  expect(titles(past.lines)).toEqual(["Harbour Lights: 3 events"])
  expect(past.lines[0]).toMatchObject({ festival: { ended: true } })
})

it("puts a featured festival on top until it is over, and never for a featured event inside it", async () => {
  await event(site, "Tonight", { day: "2026-07-04", start: "20:00", till: "23:00" })
  const plain = await festival(site, "Plain fair", [
    await event(site, "Star turn", { day: "2026-08-02", featured: true }),
    await event(site, "Other act", { day: "2026-08-01" }),
  ])
  expect(titles((await list()).lines)).toEqual(["Star turn", "Tonight", "Plain fair: 2 events"])
  await updateFestival(site.id, plain, { featured: true }, db)
  // Both pinned: the festival is dated by its first event, the day before.
  expect(titles((await list()).lines)).toEqual(["Plain fair: 2 events", "Star turn", "Tonight"])
  const past = await readEventsPageList(site, 1, "2026-09-01T09:00", db, { festivals: true, past: true })
  expect(titles(past.lines)).toEqual(["Plain fair: 2 events", "Tonight"])
  expect(past.lines[0]).toMatchObject({ festival: { featured: false } })
})

it("gives only the next date of a featured repeat a line of its own", async () => {
  const main = await event(site, "Fire show", { day: "2026-07-10", featured: true })
  const source = (await db.select().from(siteEvents).where(eq(siteEvents.id, main)))[0]!
  await db.insert(siteEvents).values({
    ...source,
    id: "second-night",
    slug: "fire-show-2",
    startDate: "2026-07-11",
    endDate: "2026-07-11",
    seriesId: main,
    seriesDate: "2026-07-11",
    repeatRule: null,
    featured: false,
  })
  await festival(site, "Fire weekend", [main, "second-night"])
  expect(titles((await list()).lines)).toEqual(["Fire show", "Fire weekend: 2 events"])
})

it("goes back to single events with the festival in draft or with nothing to show", async () => {
  const inside = await event(site, "Jazz night", { day: "2026-07-10" })
  const id = await festival(site, "Taste", [inside])
  expect(titles((await list()).lines)).toEqual(["Taste: 1 event"])
  await updateFestival(site.id, id, { status: "draft" }, db)
  expect(titles((await list()).lines)).toEqual(["Jazz night"])
  await updateFestival(site.id, id, { status: "published" }, db)
  await updateEvent(site.id, inside, { visibility: "private" }, db)
  expect((await list()).lines).toEqual([])
})

it("never counts a private or draft event, in the dates or the number", async () => {
  await festival(site, "Taste", [
    await event(site, "Open", { day: "2026-07-10" }),
    await event(site, "Secret", { day: "2026-07-20", visibility: "private" }),
    await event(site, "Unfinished", { day: "2026-07-01", status: "draft" }),
  ])
  expect((await list()).lines[0]).toMatchObject({ festival: { dates: "Jul 10", count: "1 event" } })
})

it("finds a festival by its own name, and then counts every event", async () => {
  await festival(
    site,
    "Harbour Lights",
    [
      await event(site, "Lantern walk", { day: "2026-07-10", place: "Pier 1" }),
      await event(site, "Fire dancers", { day: "2026-07-11", place: "Pier 2", featured: true }),
    ],
    { summary: "By the water" }
  )
  // The name brings the festival in, and not its featured event's own line.
  expect(titles((await list({ q: "harbour" })).lines)).toEqual(["Harbour Lights: 2 events"])
  expect(titles((await list({ q: "water" })).lines)).toEqual(["Harbour Lights: 2 events"])
  expect(titles((await list({ q: "lantern" })).lines)).toEqual(["Harbour Lights: 1 of 2 events"])
  expect(titles((await list({ q: "fire" })).lines)).toEqual(["Fire dancers", "Harbour Lights: 1 of 2 events"])
  expect((await list({ q: "nothing" })).total).toBe(0)
  // Its name with a day: the other filters still narrow it.
  expect(titles((await list({ q: "harbour", from: "2026-07-11", to: "2026-07-11" })).lines)).toEqual([
    "Harbour Lights: 1 of 2 events",
  ])
})

it("measures the distance from each event in it", async () => {
  const near = await event(site, "Near", { day: "2026-07-10" })
  const far = await event(site, "Far", { day: "2026-07-11" })
  await db.update(siteEvents).set({ latitude: 43.65, longitude: -79.38 }).where(eq(siteEvents.id, near))
  await db.update(siteEvents).set({ latitude: 45.42, longitude: -75.69 }).where(eq(siteEvents.id, far))
  await festival(site, "Two towns", [near, far])
  const only = { near: { latitude: 43.65, longitude: -79.38 }, radius: 5 }
  expect(titles((await list(only)).lines)).toEqual(["Two towns: 1 of 2 events"])
  expect((await readEventDateCounts(site, NOW, [], db, { ...only, festivals: true })).anyTime).toBe(1)
})

/** The mock's own rules, written out plainly, over the same made-up summer. */
type Plain = Seed & { id: string; title: string; festivalId: string | null; category: string | null; at: string }
type PlainFestival = { id: string; title: string; summary: string; featured: boolean }

function mockEntries(
  events: Plain[],
  festivals: PlainFestival[],
  only: { q?: string; category?: string; from?: string; to?: string; past?: boolean }
) {
  const lastDay = (each: Plain) => each.end ?? each.day
  const over = (each: Plain) => `${lastDay(each)}T${each.till ?? "21:00"}` <= NOW
  const seen = events.filter((each) => (each.status ?? "published") === "published" && (each.visibility ?? "public") === "public")
  const says = (text: string) => text.toLowerCase().includes((only.q ?? "").toLowerCase())
  const hit = (each: Plain, skipWords = false) =>
    (!only.category || each.category === only.category) &&
    (!only.to || each.day <= only.to) &&
    (!only.from || lastDay(each) >= only.from) &&
    (!only.q || skipWords || says(each.title) || says(each.summary ?? "") || says(each.place ?? "The Quay"))
  const past = only.past ?? false
  const out: { key: string; pinned: boolean; words: string }[] = []
  for (const each of seen) {
    const spot = Boolean(each.featured) && !over(each)
    if (festivals.some((one) => one.id === each.festivalId) && !spot) continue
    if (over(each) !== past || !hit(each)) continue
    out.push({ key: `${each.day}${each.start ?? "18:00"}${each.id}`, pinned: spot, words: each.title })
  }
  for (const one of festivals) {
    const all = seen
      .filter((each) => each.festivalId === one.id)
      .sort((a, b) => `${a.day}${a.start ?? "18:00"}${a.id}`.localeCompare(`${b.day}${b.start ?? "18:00"}${b.id}`))
    if (!all.length || all.every(over) !== past) continue
    const named = Boolean(only.q) && (says(one.title) || says(one.summary))
    const strict = Boolean(only.category || only.from || only.to || (only.q && !named))
    const hits = strict ? all.filter((each) => (past || !over(each)) && hit(each, named)) : all
    if (!hits.length) continue
    const total = all.length === 1 ? "1 event" : `${all.length} events`
    out.push({
      key: `${all[0]!.day}${all[0]!.start ?? "18:00"}${one.id}`,
      pinned: one.featured && !past,
      words: `${one.title}: ${strict ? `${hits.length} of ${total}` : total}`,
    })
  }
  return out
    .sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : (a.key < b.key ? -1 : 1) * (past ? -1 : 1)))
    .map((each) => each.words)
}

describe("a mixed summer", () => {
  it("agrees with the mock's rules, its own numbers and its month, however it is narrowed", async () => {
    const live = await createCategory(site.id, { name: "Live music" }, db)
    const food = await createCategory(site.id, { name: "Food" }, db)
    const categories: Record<string, string> = { live: live.id, food: food.id }
    const listing = await createListing(site.id, { title: "Mill Lane Tavern" }, db)
    await updateListing(site.id, listing.id, { status: "published" }, db)

    const seeds: (Seed & { title: string; festival?: number; category?: "live" | "food" })[] = []
    const places = ["The Quay", "Pier 2", "Mill Lane"]
    for (let index = 0; index < 48; index += 1) {
      const day = 25 + ((index * 7) % 40)
      const date = new Date(Date.UTC(2026, 5, day)).toISOString().slice(0, 10)
      const long = index % 9 === 0
      seeds.push({
        title: `${["Jazz", "Oyster", "Lantern", "Market"][index % 4]} ${index}`,
        summary: index % 5 === 0 ? "Bring a lantern" : "",
        day: date,
        start: ["09:00", "12:00", "18:00"][index % 3],
        till: ["14:00", "16:00", "21:00"][index % 3],
        ...(long ? { end: new Date(Date.UTC(2026, 5, day + 2)).toISOString().slice(0, 10) } : {}),
        place: places[index % 3],
        featured: index % 11 === 0,
        status: index % 13 === 5 ? "draft" : "published",
        visibility: index % 13 === 7 ? "private" : "public",
        festival: index % 3 === 0 ? undefined : index % 5,
        category: index % 4 === 0 ? "live" : index % 4 === 1 ? "food" : undefined,
      })
    }
    const named = [
      { title: "Harbour Lights", summary: "Boats", featured: true },
      { title: "Taste week", summary: "Market food", featured: false },
      { title: "Lantern parade", summary: "", featured: false },
      { title: "Closed fair", summary: "", featured: false },
    ]
    const events: Plain[] = []
    for (const { title, festival: _festival, category, ...seed } of seeds) {
      const id = await event(site, title, seed)
      if (category) await setContentCategories(site.id, EVENT_CONTENT_TYPE, id, [categories[category]!], db)
      events.push({ ...seed, id, title, festivalId: null, category: category ?? null, at: "" })
    }
    const festivals: PlainFestival[] = []
    for (const [index, one] of named.entries()) {
      const ids = events.filter((_, at) => seeds[at]!.festival === index).map((each) => each.id)
      const id = await festival(site, one.title, ids, { summary: one.summary, featured: one.featured })
      for (const each of events) if (ids.includes(each.id)) each.festivalId = id
      festivals.push({ id, ...one })
    }
    // Every event of this one is over, and one festival goes back to draft.
    await db
      .update(siteEvents)
      .set({ startDate: "2026-06-20", endDate: "2026-06-20", endTime: "21:00", startTime: "18:00" })
      .where(inArray(siteEvents.id, events.filter((each) => each.festivalId === festivals[1]!.id).map((each) => each.id)))
    for (const each of events) {
      if (each.festivalId === festivals[1]!.id) Object.assign(each, { day: "2026-06-20", end: undefined, start: "18:00", till: "21:00" })
    }
    await updateFestival(site.id, festivals[3]!.id, { status: "draft" }, db)
    const open = festivals.slice(0, 3)
    resetPublicDirectoryCacheForTests()

    const windows = [
      { from: TODAY, to: TODAY },
      { from: TODAY, to: "2026-07-05" },
      { from: TODAY, to: "2026-07-10" },
      { from: "2026-07-20" },
    ]
    let compared = 0
    for (const category of [undefined, "live", "food"]) {
      for (const q of [undefined, "lantern", "jazz", "market", "harbour", "pier"]) {
        const narrowed = { ...(q ? { q } : {}), ...(category ? { categoryId: categories[category]! } : {}) }
        const counts = await readEventDateCounts(site, NOW, windows, db, { ...narrowed, festivals: true })
        const whole = async (more: { from?: string; to?: string; past?: boolean }) => {
          const first = await list({ ...narrowed, ...more })
          const lines = [...first.lines]
          for (let page = 2; lines.length < first.total; page += 1) {
            const next = (await list({ ...narrowed, ...more }, true, page)).lines
            expect(next.length).toBeGreaterThan(0)
            lines.push(...next)
          }
          expect(first.lines.length).toBe(Math.min(first.total, EVENTS_PAGE_SIZE))
          expect(lines).toHaveLength(first.total)
          expect(titles(lines)).toEqual(mockEntries(events, open, { q, category, ...more }))
          compared += lines.length
          return first.total
        }
        // Each number is the list it opens.
        expect(await whole({})).toBe(counts.anyTime)
        expect(await whole({ past: true })).toBe(counts.past)
        for (const [index, window] of windows.entries()) expect(await whole(window)).toBe(counts.windows[index])
      }

      // The month: each event is on its own or in its festival's number, once.
      const only = category ? { categoryId: categories[category]! } : {}
      const [from, to] = ["2026-06-28", "2026-08-08"]
      const alone = await readEventsBetween(site, from, to, db, { ...only, foldFestivalsAt: NOW })
      const days = await readFestivalDays(site, from, to, NOW, db, only)
      const every = await readEventsBetween(site, from, to, db, only)
      expect(days.every(({ festival: one }) => open.some((each) => each.id === one.id))).toBe(true)
      const inOpen = (id: string) => open.some((one) => one.id === events.find((each) => each.id === id)!.festivalId)
      expect(alone.filter((each) => !inOpen(each.id)).map((each) => each.id)).toEqual(
        every.filter((each) => !inOpen(each.id)).map((each) => each.id)
      )
      // What stays besides those holds a featured spot and is not over.
      for (const each of alone.filter((one) => inOpen(one.id))) expect(each.featured).toBe(true)
      for (const { festival: one, days: onDays } of days) {
        for (const { date, events: number } of onDays) {
          const there = every.filter((each) => events.find((seed) => seed.id === each.id)!.festivalId === one.id)
          expect(number).toBe(there.filter((each) => each.startDate <= date && (each.endDate ?? each.startDate) >= date).length)
          // One day's own list says the same number.
          const day = await readFestivalDays(site, date, date, NOW, db, only)
          expect(day.find((each) => each.festival.id === one.id)!.festival.count).toBe(number === 1 ? "1 event" : `${number} events`)
        }
      }
    }
    expect(compared).toBeGreaterThan(150)
  })
})
