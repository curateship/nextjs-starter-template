import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { MAX_FESTIVAL_EVENTS } from "@/lib/events/festivals"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createEvent, deleteEvents, duplicateEvent, updateEvent } from "@/server/events/events"
import {
  addEventsToFestival,
  createFestival,
  deleteFestivals,
  duplicateFestival,
  festivalsForEvent,
  findFestivalForEdit,
  listFestivals,
  searchEventsForFestival,
  setFestivalsStatus,
  takeEventOutOfFestival,
  updateFestival,
} from "@/server/events/festivals"
import { saveEventAndDates } from "@/server/events/repeats"
import { siteEvents } from "@/server/events/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * Festivals as the admin works on them (task events/38, Parts 1 and 2), on two
 * sites, so nothing crosses from one to the other.
 */

let client: PGlite
let db: TestDatabase
let alpha: string
let beta: string

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  db = testDb.db
  alpha = (await insertWorkspace(db, { name: "Alpha" })).id
  beta = (await insertWorkspace(db, { name: "Beta" })).id
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

const year = new Date().getUTCFullYear() + 1

async function event(
  site: string,
  title: string,
  day = `${year}-07-03`,
  state: { status?: "draft" | "published"; visibility?: "public" | "private" } = {}
) {
  const made = await createEvent(site, { title, when: { startDate: day, startTime: "18:00" } }, db)
  await updateEvent(site, made.id, { status: state.status ?? "published", visibility: state.visibility ?? "public" }, db)
  return made.id
}

/** A weekly event on Fridays, with its later dates made. */
async function weekly(site: string, title: string) {
  // The first Friday of July next year.
  const first = new Date(Date.UTC(year, 6, 1))
  while (first.getUTCDay() !== 5) first.setUTCDate(first.getUTCDate() + 1)
  const id = await event(site, title, first.toISOString().slice(0, 10))
  await saveEventAndDates(site, id, { repeat: { freq: "weekly", weekdays: [5], until: null } }, db, new Date(Date.UTC(year, 5, 28, 12)))
  const dates = await db
    .select({ id: siteEvents.id, startDate: siteEvents.startDate })
    .from(siteEvents)
    .where(eq(siteEvents.seriesId, id))
    .orderBy(siteEvents.startDate)
  expect(dates.length).toBeGreaterThan(2)
  return { id, dates }
}

const rowOf = async (id: string) => (await db.select().from(siteEvents).where(eq(siteEvents.id, id)))[0]!
const titlesIn = async (site: string, id: string) =>
  (await findFestivalForEdit(site, id, db))!.events.map((row) => row.title)

describe("a festival", () => {
  it("is kept as it was typed, on its own site only", async () => {
    const made = await createFestival(alpha, { title: "Taste of Toronto" }, db)
    await updateFestival(
      alpha,
      made.id,
      { summary: "Three days of food", body: "First.\n\nSecond.", coverImage: "/media/a.jpg", featured: true },
      db
    )
    expect((await findFestivalForEdit(alpha, made.id, db))!.festival).toMatchObject({
      title: "Taste of Toronto",
      slug: "taste-of-toronto",
      summary: "Three days of food",
      body: "First.\n\nSecond.",
      coverImage: "/media/a.jpg",
      featured: true,
      status: "draft",
    })
    expect(await findFestivalForEdit(beta, made.id, db)).toBeNull()
    expect((await listFestivals(beta, {}, db)).total).toBe(0)
    await expect(updateFestival(beta, made.id, { title: "Mine" }, db)).rejects.toThrow("no longer exists")
    expect(await deleteFestivals(beta, [made.id], db)).toEqual({ done: [], kept: [made.id] })
  })

  it("numbers a clash of addresses on one site, and not across two", async () => {
    const first = await createFestival(alpha, { title: "Taste" }, db)
    const second = await createFestival(alpha, { title: "Taste" }, db)
    const other = await createFestival(beta, { title: "Taste" }, db)
    expect([first.slug, second.slug, other.slug]).toEqual(["taste", "taste-2", "taste"])
    await expect(updateFestival(alpha, second.id, { slug: "taste" }, db)).rejects.toThrow(
      "Another festival already uses the address taste."
    )
    await expect(createFestival(alpha, { title: "   " }, db)).rejects.toThrow("needs a title")
  })

  it("publishes many at once, and names the one with nothing to show", async () => {
    const ready = await createFestival(alpha, { title: "Ready" }, db)
    await addEventsToFestival(alpha, ready.id, [await event(alpha, "Opening")], {}, db)
    const empty = await createFestival(alpha, { title: "Empty" }, db)
    const theirs = await createFestival(beta, { title: "Theirs" }, db)
    const answer = await setFestivalsStatus(alpha, [ready.id, empty.id, theirs.id], "published", db)
    expect(answer.done).toEqual([ready.id])
    expect(answer.kept.map((each) => each.id).sort()).toEqual([empty.id, theirs.id].sort())
    expect(answer.kept.find((each) => each.id === empty.id)!.reason).toContain("no event")
    expect((await findFestivalForEdit(beta, theirs.id, db))!.festival.status).toBe("draft")
    expect(await setFestivalsStatus(alpha, [ready.id], "published", db)).toMatchObject({ done: [], same: [ready.id], kept: [] })
  })

  it("can be published only with an event a visitor would see, and then keeps its date", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const publish = () => updateFestival(alpha, festival.id, { status: "published" }, db)
    await expect(publish()).rejects.toThrow("Add an event that is published and public first.")
    const draft = await event(alpha, "Draft", undefined, { status: "draft" })
    const hidden = await event(alpha, "Private", undefined, { visibility: "private" })
    await addEventsToFestival(alpha, festival.id, [draft, hidden], {}, db)
    await expect(publish()).rejects.toThrow("published and public")

    const shown = await event(alpha, "Open")
    await addEventsToFestival(alpha, festival.id, [shown], {}, db)
    const live = await publish()
    expect(live.publishedAt).not.toBeNull()
    // The last event leaving does not take the page down, and nor does a save after it.
    await takeEventOutOfFestival(alpha, shown, db)
    const saved = await updateFestival(alpha, festival.id, { status: "published", summary: "Still on" }, db)
    expect(saved.status).toBe("published")
    expect(saved.publishedAt).toEqual(live.publishedAt)
  })

  it("is listed with its dates and numbers from the events a visitor sees", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const empty = await createFestival(alpha, { title: "Winter lights" }, db)
    await addEventsToFestival(
      alpha,
      festival.id,
      [
        await event(alpha, "One", `${year}-07-03`),
        await event(alpha, "Two", `${year}-07-05`),
        await event(alpha, "Private", `${year}-07-09`, { visibility: "private" }),
      ],
      {},
      db
    )
    const { festivals } = await listFestivals(alpha, { sort: "dates", direction: "asc" }, db)
    expect(festivals.map(({ id, dates, events, shown }) => ({ id, dates, events, shown }))).toEqual([
      { id: festival.id, dates: `Jul 3 to 5, ${year}`, events: 3, shown: 2 },
      { id: empty.id, dates: null, events: 0, shown: 0 },
    ])
    expect((await listFestivals(alpha, { sort: "dates", direction: "desc" }, db)).festivals.at(-1)?.id).toBe(empty.id)
    expect((await listFestivals(alpha, { search: "wint" }, db)).festivals.map((row) => row.id)).toEqual([empty.id])
    expect((await listFestivals(alpha, { status: "published" }, db)).total).toBe(0)
  })

  it("is copied as words and a cover, with no events and not featured", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    await updateFestival(alpha, festival.id, { summary: "Food", body: "Come", coverImage: "/a.jpg", featured: true }, db)
    await addEventsToFestival(alpha, festival.id, [await event(alpha, "One")], {}, db)
    await updateFestival(alpha, festival.id, { status: "published" }, db)
    const copy = await duplicateFestival(alpha, festival.id, db)
    expect(copy).toMatchObject({
      title: "Taste (copy)",
      slug: "taste-copy",
      summary: "Food",
      body: "Come",
      coverImage: "/a.jpg",
      status: "draft",
      featured: false,
      publishedAt: null,
    })
    expect(await titlesIn(alpha, copy.id)).toEqual([])
    await expect(duplicateFestival(beta, festival.id, db)).rejects.toThrow("no longer exists")
  })

  it("leaves its events behind when it is deleted", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const one = await event(alpha, "One")
    await addEventsToFestival(alpha, festival.id, [one], {}, db)
    expect(await deleteFestivals(alpha, [festival.id, "gone"], db)).toEqual({ done: [festival.id], kept: ["gone"] })
    expect(await rowOf(one)).toMatchObject({ festivalId: null, status: "published" })
  })

  it("forwards from the address it used to have, only while its page opens", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    await updateFestival(alpha, festival.id, { slug: "taste-2027" }, db)
    expect(await currentAddressFor(alpha, "festival", "taste", db)).toBeNull()
    await addEventsToFestival(alpha, festival.id, [await event(alpha, "One")], {}, db)
    await updateFestival(alpha, festival.id, { status: "published" }, db)
    expect(await currentAddressFor(alpha, "festival", "taste", db)).toBe("taste-2027")
    expect(await currentAddressFor(beta, "festival", "taste", db)).toBeNull()
  })
})

describe("putting events in", () => {
  it("adds twelve at once, takes one out, and leaves it published", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const ids: string[] = []
    for (let index = 0; index < 12; index += 1) ids.push(await event(alpha, `Event ${String(index).padStart(2, "0")}`))
    expect(await addEventsToFestival(alpha, festival.id, ids, { fromSelect: true }, db)).toEqual({ kind: "added", ids })
    expect((await titlesIn(alpha, festival.id)).length).toBe(12)
    await takeEventOutOfFestival(alpha, ids[0]!, db)
    expect((await titlesIn(alpha, festival.id)).length).toBe(11)
    expect(await rowOf(ids[0]!)).toMatchObject({ status: "published", festivalId: null })
    // Already in, so nothing is written and nothing is asked.
    expect(await addEventsToFestival(alpha, festival.id, [ids[1]!], {}, db)).toEqual({ kind: "added", ids: [] })
  })

  it("asks before moving one out of another festival, and writes nothing until agreed", async () => {
    const first = await createFestival(alpha, { title: "Ice and Fire" }, db)
    const second = await createFestival(alpha, { title: "Harbour Lights" }, db)
    const dancers = await event(alpha, "Fire dancers")
    const free = await event(alpha, "Lantern walk")
    await addEventsToFestival(alpha, first.id, [dancers], {}, db)
    expect(await addEventsToFestival(alpha, second.id, [dancers, free], {}, db)).toEqual({
      kind: "asks",
      festival: { id: second.id, title: "Harbour Lights" },
      joining: [
        { id: dancers, title: "Fire dancers" },
        { id: free, title: "Lantern walk" },
      ],
      moving: [{ title: "Fire dancers", from: "Ice and Fire" }],
      repeats: [],
    })
    expect(await titlesIn(alpha, second.id)).toEqual([])
    await addEventsToFestival(alpha, second.id, [dancers, free], { agreed: true }, db)
    expect((await titlesIn(alpha, second.id)).sort()).toEqual(["Fire dancers", "Lantern walk"])
    expect(await titlesIn(alpha, first.id)).toEqual([])
  })

  it("refuses an event or a festival from another site", async () => {
    const mine = await createFestival(alpha, { title: "Mine" }, db)
    const theirs = await createFestival(beta, { title: "Theirs" }, db)
    const theirEvent = await event(beta, "Their event")
    const myEvent = await event(alpha, "My event")
    await expect(addEventsToFestival(alpha, mine.id, [theirEvent], {}, db)).rejects.toThrow("not on this site")
    await expect(addEventsToFestival(alpha, theirs.id, [myEvent], {}, db)).rejects.toThrow("no longer exists")
    // One of each: mine joins and theirs is left alone.
    await addEventsToFestival(alpha, mine.id, [myEvent, theirEvent], {}, db)
    expect(await titlesIn(alpha, mine.id)).toEqual(["My event"])
    expect((await rowOf(theirEvent)).festivalId).toBeNull()
    await expect(takeEventOutOfFestival(beta, myEvent, db)).rejects.toThrow("not on this site")
    expect(await searchEventsForFestival(alpha, mine.id, "event", db)).toHaveLength(1)
  })

  it("holds two hundred and refuses the next in words", async () => {
    const festival = await createFestival(alpha, { title: "Big" }, db)
    const source = await rowOf(await event(alpha, "Seed"))
    await db.insert(siteEvents).values(
      Array.from({ length: MAX_FESTIVAL_EVENTS }, (_, index) => ({
        ...source,
        id: `bulk-${index}`,
        slug: `bulk-${index}`,
        festivalId: festival.id,
      }))
    )
    await expect(addEventsToFestival(alpha, festival.id, [source.id], {}, db)).rejects.toThrow(
      "A festival holds up to 200 events. Big has 200 already."
    )
  })
})

describe("a repeating event", () => {
  it("joins one date at a time, the first one too, and stays following its repeat", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const trivia = await weekly(alpha, "Trivia")
    await addEventsToFestival(alpha, festival.id, [trivia.id], {}, db)
    await addEventsToFestival(alpha, festival.id, [trivia.dates[1]!.id], {}, db)
    const linked = await db.select().from(siteEvents).where(eq(siteEvents.festivalId, festival.id))
    expect(linked.map((row) => row.id).sort()).toEqual([trivia.id, trivia.dates[1]!.id].sort())
    expect(linked.every((row) => !row.editedAlone)).toBe(true)

    // Saving the main event copies its words to the dates, and no festival.
    await saveEventAndDates(alpha, trivia.id, { title: "Pub trivia" }, db, new Date(Date.UTC(year, 5, 28, 12)))
    expect(await rowOf(trivia.dates[1]!.id)).toMatchObject({ title: "Pub trivia", festivalId: festival.id })
    expect((await rowOf(trivia.dates[0]!.id)).festivalId).toBeNull()

    expect(await festivalsForEvent(alpha, trivia.id, db)).toMatchObject({
      festivalId: festival.id,
      dates: { [trivia.dates[1]!.id]: festival.id, [trivia.dates[0]!.id]: null },
    })
    expect(await festivalsForEvent(beta, trivia.id, db)).toEqual({ choices: [], festivalId: null, dates: {} })
  })

  it("is left out of Select, by name", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const trivia = await weekly(alpha, "Trivia")
    const jazz = await event(alpha, "Jazz")
    const asked = await addEventsToFestival(alpha, festival.id, [trivia.id, jazz], { fromSelect: true }, db)
    expect(asked).toMatchObject({ kind: "asks", joining: [{ id: jazz }], moving: [], repeats: [{ title: "Trivia" }] })
    await addEventsToFestival(alpha, festival.id, [trivia.id, jazz], { fromSelect: true, agreed: true }, db)
    expect(await titlesIn(alpha, festival.id)).toEqual(["Jazz"])
  })

  it("offers every date to Add an event, with the festival each is in", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const trivia = await weekly(alpha, "Trivia")
    await addEventsToFestival(alpha, festival.id, [trivia.id], {}, db)
    const found = await searchEventsForFestival(alpha, festival.id, "trivia", db)
    expect(found).toHaveLength(trivia.dates.length + 1)
    expect(found[0]).toMatchObject({ id: trivia.id, festival: { id: festival.id, title: "Taste" } })
    // With nothing typed, what is already in is left out.
    expect((await searchEventsForFestival(alpha, festival.id, "", db)).map((row) => row.id)).not.toContain(trivia.id)
  })

  it("keeps a date in a festival when the repeat changes, and names its day", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const trivia = await weekly(alpha, "Trivia")
    const kept = trivia.dates[1]!
    await addEventsToFestival(alpha, festival.id, [kept.id], {}, db)
    const saved = await saveEventAndDates(alpha, trivia.id, { repeat: null }, db, new Date(Date.UTC(year, 5, 28, 12)))
    expect(saved.keptForFestivals).toEqual([kept.startDate])
    expect(saved.keptForSignUps).toEqual([])
    const left = await db.select().from(siteEvents).where(eq(siteEvents.seriesId, trivia.id))
    expect(left.map((row) => row.id)).toEqual([kept.id])
    expect(left[0]!.festivalId).toBe(festival.id)
  })
})

describe("an event's own actions", () => {
  it("copies an event without its festival", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const one = await event(alpha, "One")
    await addEventsToFestival(alpha, festival.id, [one], {}, db)
    const copy = await duplicateEvent(alpha, one, db)
    expect((await rowOf(copy.id)).festivalId).toBeNull()
  })

  it("leaves the festival when it is deleted", async () => {
    const festival = await createFestival(alpha, { title: "Taste" }, db)
    const one = await event(alpha, "One")
    await addEventsToFestival(alpha, festival.id, [one], {}, db)
    await deleteEvents(alpha, [one], db)
    expect(await titlesIn(alpha, festival.id)).toEqual([])
  })
})
