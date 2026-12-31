import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { placesIn, readNumbersContent, readSendUsContent, type PlaceBlock } from "@/lib/newsletters/block-types"
import { issueDates } from "@/lib/newsletters/windows"
import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { setPageVisibility } from "@/server/content/pages"
import { siteContext } from "@/server/newsletters/context"
import { fillBlocks, picksWithoutBlock, type Choose } from "@/server/newsletters/fill"
import { readPicks, setPicks } from "@/server/newsletters/picks"
import { AT, closeNewsletterWorld, daysLater, newsletterBlock, newsletterWorld, type NewsletterWorld } from "@/server/newsletters/test-newsletters"

/** What a newsletter shows (task newsletters/01, Parts 12, 15, 20 to 22 and 31 to 33). */

let world: NewsletterWorld
beforeEach(async () => {
  world = await newsletterWorld()
})
afterAll(closeNewsletterWorld)

type Options = { neverRepeat?: number; lastWritten?: Date | null; chosen?: { from: string; to: string }; choose?: Choose }

async function fill(blocks: BroadcastBlock[], { neverRepeat = 2, lastWritten = null, chosen, choose }: Options = {}) {
  const context = await siteContext(world.alpha, world.database, AT)
  return fillBlocks(blocks, issueDates(AT, context.timeZone, lastWritten, chosen ?? null), neverRepeat, context, choose)
}

const names = (blocks: BroadcastBlock[], block?: PlaceBlock) =>
  placesIn(blocks).filter((each) => !block || each.block === block).map((each) => each.place.name)

describe("what never gets into an email", () => {
  it("leaves out drafts, private and cancelled events, members' deals and closed jobs", async () => {
    await world.listing("New Diner")
    await world.listing("Hidden Diner", { status: "draft" })
    await world.listing("Closed Diner", { status: "closed" })
    await world.listing("Beta Diner", {}, world.beta)
    await world.event("Jazz Night", "2026-12-31")
    await world.event("Draft Night", "2026-12-31", { status: "draft" })
    await world.event("Private Night", "2026-12-31", { visibility: "private" })
    await world.event("Cancelled Night", "2026-12-31", { scheduleStatus: "cancelled" })
    await world.event("Postponed Night", "2026-12-31", { scheduleStatus: "postponed" })
    await world.deal("Lunch Deal")
    await world.deal("Members Deal", { membersOnly: true })
    await world.deal("Ended Deal", { endedAt: daysLater(-1) })
    await world.job("Line Cook")
    await world.job("Old Job", { closesAt: daysLater(-1) })
    await world.post("Best Patios")
    await world.post("Draft Post", { status: "draft", publishedAt: null })
    const kinds = ["listings", "events", "deals", "jobs", "posts"] as const
    const { blocks } = await fill(kinds.map((kind) => newsletterBlock(kind, { count: 20 })))
    expect(names(blocks)).toEqual(["New Diner", "Jazz Night", "Lunch Deal", "Line Cook", "Best Patios"])
  })

  it("empties a block whose page is switched off or kept for members", async () => {
    await world.event("Jazz Night", "2026-12-31")
    for (const visibility of ["off", "members"] as const) {
      await setPageVisibility(world.alpha, { path: "/events", visibility }, world.database)
      const { blocks, leftOut } = await fill([newsletterBlock("events", { heading: "What's on" })])
      expect(names(blocks)).toEqual([])
      expect(leftOut).toEqual(["What's on"])
    }
  })

  it("makes every address whole", async () => {
    await world.event("Jazz Night", "2026-12-31", { coverImage: "/media/jazz.jpg" })
    const { blocks } = await fill([newsletterBlock("events")])
    const [{ place }] = placesIn(blocks)
    expect(place.href).toMatch(/^https?:\/\/.+\/events\/jazz-night$/)
    expect(place.photo).toMatch(/^https?:\/\/.+\/media\/jazz\.jpg$/)
    expect(place.calendar).toMatch(/^https?:\/\/.+\/events\/jazz-night\/calendar\.ics$/)
  })
})

describe("which days", () => {
  it("counts a listing from the day it first went up, and the block from the last issue", async () => {
    await world.listing("Went Up Late", { createdAt: daysLater(-80), firstPublishedAt: daysLater(-1) })
    await world.listing("Went Up Before", { firstPublishedAt: daysLater(-5) })
    expect(names((await fill([newsletterBlock("listings")], { lastWritten: daysLater(-3) })).blocks)).toEqual(["Went Up Late"])
    expect(names((await fill([newsletterBlock("listings")])).blocks)).toEqual(["Went Up Late", "Went Up Before"])
  })

  it("holds only a long weekend's events when its days are picked", async () => {
    await world.event("This Week", "2026-12-31")
    await world.event("Family Day", "2027-02-15")
    await world.event("After", "2027-02-16")
    const { blocks } = await fill([newsletterBlock("events")], { chosen: { from: "2027-02-13", to: "2027-02-15" } })
    expect(names(blocks)).toEqual(["Family Day"])
  })

  it("puts an event of several days on its first day in the block, after the ones that start then", async () => {
    await world.event("Long Show", "2026-12-01", { endDate: "2027-01-24" })
    await world.event("One Night", "2026-12-30", { startTime: "20:00" })
    const places = placesIn((await fill([newsletterBlock("events")])).blocks).map((each) => each.place)
    expect(places.map((place) => [place.name, place.day, place.underDay])).toEqual([
      ["One Night", "2026-12-30", "8:00 PM"],
      ["Long Show", "2026-12-30", "until Jan 24"],
    ])
  })
})

describe("which places", () => {
  it("shows a place once, in the block higher up, and gives the lower one its next", async () => {
    const diner = await world.listing("New Diner")
    await world.listing("New Bakery", { firstPublishedAt: daysLater(-2) })
    await world.place("New Diner", { listingId: diner })
    const tracker = newsletterBlock("tracker", { count: 1 })
    const listings = newsletterBlock("listings", { count: 1 })
    const { blocks } = await fill([tracker, listings])
    expect(names(blocks, "tracker")).toEqual(["New Diner"])
    expect(names(blocks, "listings")).toEqual(["New Bakery"])
  })

  it("never repeats what the last newsletters had, and forgets after the number in Settings", async () => {
    await world.event("Jazz Night", "2026-12-31")
    const { blocks } = await fill([newsletterBlock("events")])
    await world.issue(blocks, daysLater(-8))
    await world.issue([], daysLater(-1))
    expect(names((await fill([newsletterBlock("events")], { neverRepeat: 2 })).blocks)).toEqual([])
    expect(names((await fill([newsletterBlock("events")], { neverRepeat: 1 })).blocks)).toEqual(["Jazz Night"])
    expect(names((await fill([newsletterBlock("events")], { neverRepeat: 0 })).blocks)).toEqual(["Jazz Night"])
  })

  it("does not count a draft nobody sent", async () => {
    await world.event("Jazz Night", "2026-12-31")
    const { blocks } = await fill([newsletterBlock("events")])
    await world.issue(blocks, daysLater(-1), { status: "draft", sentAt: null })
    expect(names((await fill([newsletterBlock("events")])).blocks)).toEqual(["Jazz Night"])
  })

  it("puts a picked place first even when it is old or was just used, until it has gone out", async () => {
    const old = await world.listing("Old Favourite", { firstPublishedAt: daysLater(-400) })
    await world.listing("New Diner")
    await setPicks(world.alpha, "listings", [old], "in", world.database)
    const { blocks } = await fill([newsletterBlock("listings", { count: 2 })])
    expect(names(blocks)).toEqual(["Old Favourite", "New Diner"])
    expect(placesIn(blocks)[0].place.why).toBe("You picked it")

    await world.issue(blocks, daysLater(1), { status: "draft", sentAt: null })
    expect(await readPicks(world.alpha, world.database)).toHaveLength(1)
    await world.issue(blocks, daysLater(400))
    expect(await readPicks(world.alpha, world.database)).toHaveLength(0)
  })

  it("keeps a place out until it is allowed again", async () => {
    const id = await world.listing("New Diner")
    await setPicks(world.alpha, "listings", [id], "out", world.database)
    expect(names((await fill([newsletterBlock("listings")])).blocks)).toEqual([])
    await setPicks(world.alpha, "listings", [id], null, world.database)
    expect(names((await fill([newsletterBlock("listings")])).blocks)).toEqual(["New Diner"])
  })

  it("says which picks no block can show", async () => {
    const id = await world.deal("Lunch Deal")
    await setPicks(world.alpha, "deals", [id], "in", world.database)
    const picks = await readPicks(world.alpha, world.database)
    expect(picksWithoutBlock(picks, [newsletterBlock("events")])).toHaveLength(1)
    expect(picksWithoutBlock(picks, [newsletterBlock("deals")])).toHaveLength(0)
  })

  it("is narrowed to a status, and shows everything once what it was narrowed to is deleted", async () => {
    await world.place("Open Place")
    expect(names((await fill([newsletterBlock("tracker", { narrow: { status: "closed" } })])).blocks)).toEqual([])
    expect(names((await fill([newsletterBlock("tracker", { narrow: { kind: "deleted-kind" } })])).blocks)).toEqual(["Open Place"])
  })

  it("lets the AI choose from the candidates, and only from them", async () => {
    await world.post("First")
    await world.post("Second", { publishedAt: daysLater(-2) })
    await world.post("Third", { publishedAt: daysLater(-3) })
    const seen: string[][] = []
    const choose: Choose = async (_block, _content, candidates) => {
      seen.push(candidates.map((each) => each.name))
      return [{ key: "posts:made-up", why: "" }, { key: candidates[2].key, why: "It is the best read." }]
    }
    const { blocks } = await fill([newsletterBlock("posts", { count: 2, aiPicks: true })], { choose })
    expect(seen).toEqual([["First", "Second", "Third"]])
    expect(placesIn(blocks).map(({ place }) => [place.name, place.why])).toEqual([["Third", "The AI picked it: It is the best read."]])
  })
})

describe("numbers and forms", () => {
  it("counts what the site shows, and leaves out what is switched off", async () => {
    await world.listing("New Diner")
    await world.job("Line Cook")
    await world.event("Jazz Night", "2026-12-31")
    await setPageVisibility(world.alpha, { path: "/jobs", visibility: "off" }, world.database)
    const { blocks } = await fill([newsletterBlock("numbers")])
    const [block] = blocks
    expect(readNumbersContent(block.kind === "app" ? block.content : null).counts).toEqual({ listings: 1, events: 1 })
  })

  it("links only the forms that are open to everyone", async () => {
    const shown = async () => {
      const [block] = (await fill([newsletterBlock("send-us")])).blocks
      return readSendUsContent(block.kind === "app" ? block.content : null).links.map((link) => link.key)
    }
    const before = await shown()
    await setPageVisibility(world.alpha, { path: "/add-event", visibility: "everyone" }, world.database)
    await setPageVisibility(world.alpha, { path: "/events", visibility: "everyone" }, world.database)
    expect(await shown()).toContain("event")
    await setPageVisibility(world.alpha, { path: "/add-event", visibility: "off" }, world.database)
    expect(await shown()).toEqual(before.filter((key) => key !== "event"))
  })
})
