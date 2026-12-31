import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { asContent, newsletterBlocksOf, PLACE_ID_MAX, placesIn, readIntroContent, readPlacesContent } from "@/lib/newsletters/block-types"
import { introPutBack, placesPutBack } from "@/lib/newsletters/check"
import { issueDates } from "@/lib/newsletters/windows"
import { NewsletterAiError, type AiQuestion } from "@/server/newsletters/ai-ask"
import { placeChanges } from "@/server/newsletters/changes"
import { siteContext } from "@/server/newsletters/context"
import type { WriterDependencies } from "@/server/newsletters/drafts"
import { fillBlocks } from "@/server/newsletters/fill"
import { fillAgain, keptAiWords, placeToAdd, searchPages, searchPlaces, tryPrompt, writeAgain, writeDraftWithAi } from "@/server/newsletters/open-draft"
import { setPicks } from "@/server/newsletters/picks"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { setPageVisibility } from "@/server/content/pages"
import { directoryListings } from "@/server/directory/schema"
import { siteEvents } from "@/server/events/schema"
import { siteJobs } from "@/server/jobs/schema"
import { AT, closeNewsletterWorld, newsletterBlock, newsletterWorld, type NewsletterWorld } from "@/server/newsletters/test-newsletters"

/** The buttons on an open draft (task newsletters/01, Parts 44 and 47 to 51), with the AI made up. */

let world: NewsletterWorld
beforeEach(async () => {
  vi.setSystemTime(AT)
  world = await newsletterWorld()
})
afterAll(async () => {
  vi.useRealTimers()
  await closeNewsletterWorld()
})

function writer(broken = false) {
  const asked: AiQuestion[] = []
  const places = (prompt: string) =>
    prompt.split("\n\n").filter((part) => part.startsWith("{")).flatMap((part) => (JSON.parse(part) as { places: { key: string; name: string }[] }).places)
  const dependencies: WriterDependencies = {
    ai: () => async (question) => {
      asked.push(question)
      if (broken) throw new NewsletterAiError("cap", "The month's AI cap is reached.")
      if (question.what === "words") return { lines: places(question.prompt).map(({ key, name }) => ({ key, words: `New words on ${name}.`, names: [] })) }
      if (question.what === "intro") return { hello: "Hello again.", paragraphs: ["New."], lead: "", highlights: [], names: [] }
      return { subject: "A new subject", first_line: "And a line", names: [] }
    },
    weather: async () => [],
  }
  return { asked, dependencies }
}

/** A draft as the editor holds it, filled as it would be today. */
async function draft(blocks: BroadcastBlock[]) {
  const context = await siteContext(world.alpha, world.database, AT)
  const filled = await fillBlocks(blocks, issueDates(AT, context.timeZone, null), 2, context)
  const broadcastId = await world.issue(filled.blocks, AT, { status: "draft", sentAt: null }, { withoutAi: "failed" })
  return { workspaceId: world.alpha, userId: world.admin.id, broadcastId, blocks: filled.blocks }
}
const placeBlock = (block: BroadcastBlock) => (block.kind === "app" ? block.content : {})
const names = (block: string, content: unknown) => readPlacesContent(block as "events", content).places.map((place) => place.name)

describe("what changed since a draft was written", () => {
  it("names each one and leaves what is the same alone", async () => {
    const [cancelled, moved] = [await world.event("Swim", "2026-12-31"), await world.event("Jazz", "2027-01-01")]
    await world.event("Same", "2027-01-02")
    const job = await world.job("Line Cook")
    const listing = await world.listing("Old Name")
    const { blocks } = await draft([newsletterBlock("events"), newsletterBlock("jobs"), newsletterBlock("listings")])
    await world.database.update(siteEvents).set({ scheduleStatus: "cancelled" }).where(eq(siteEvents.id, cancelled))
    await world.database.update(siteEvents).set({ startDate: "2027-01-03" }).where(eq(siteEvents.id, moved))
    await world.database.update(siteJobs).set({ status: "closed", closeReason: "filled" }).where(eq(siteJobs.id, job))
    await world.database.update(directoryListings).set({ title: "New Name" }).where(eq(directoryListings.id, listing))
    const changes = await placeChanges(blocks, await siteContext(world.alpha, world.database, AT))
    expect(changes).toHaveLength(4)
    expect(changes).toEqual(
      expect.arrayContaining([
        { key: `events:${cancelled}`, what: "was cancelled", gone: true },
        { key: `events:${moved}`, what: expect.stringContaining("Jan 3"), gone: false },
        { key: `jobs:${job}`, what: expect.any(String), gone: true },
        { key: `listings:${listing}`, what: 'is called "New Name" now', gone: false },
      ])
    )
  })

  it("says when the page itself was closed to visitors", async () => {
    await world.event("Swim", "2026-12-31")
    const { blocks } = await draft([newsletterBlock("events")])
    await setPageVisibility(world.alpha, { path: "/events", visibility: "off" }, world.database)
    expect(await placeChanges(blocks, await siteContext(world.alpha, world.database, AT))).toMatchObject([{ gone: true, what: expect.stringContaining("not open to everyone") }])
  })
})

describe("Fill again", () => {
  it("brings in today's places, and none that show elsewhere in the draft", async () => {
    await world.event("Swim", "2026-12-31")
    const mine = await draft([newsletterBlock("events", { heading: "First", count: 1 }), newsletterBlock("events", { heading: "Second" })])
    await world.event("Early", "2026-12-30", { startTime: "20:00" })
    const { content, problem } = await fillAgain({ ...mine, blockId: mine.blocks[1].id }, world.database, writer().dependencies)
    expect(names("events", content)).toEqual(["Early"])
    expect(readPlacesContent("events", content)).toMatchObject({ heading: "Second", changed: false, places: [{ words: "New words on Early." }] })
    expect(problem).toBeNull()
  })

  it("keeps the site's own words when the AI can't answer, and says why", async () => {
    await world.event("Swim", "2026-12-31")
    const mine = await draft([newsletterBlock("events")])
    const { content, problem } = await fillAgain({ ...mine, blockId: mine.blocks[0].id }, world.database, writer(true).dependencies)
    expect(readPlacesContent("events", content).places[0].words).toBe("Swim in short.")
    expect(problem).toBe("The month's AI cap is reached.")
  })
})

describe("Write again", () => {
  it("changes one block's words, keeps its places and remembers the old words", async () => {
    await world.event("Swim", "2026-12-31")
    const mine = await draft([newsletterBlock("events", { wordsBy: "own" })])
    const { asked, dependencies } = writer()
    const content = readPlacesContent("events", await writeAgain({ ...mine, blockId: mine.blocks[0].id, note: "shorter" }, world.database, dependencies))
    expect(asked[0].prompt).toContain("What was asked for: shorter")
    expect(content.places).toMatchObject([{ name: "Swim", words: "New words on Swim." }])
    expect(content.wordsBy).toBe("own")
    expect(Object.values(content.before!)).toEqual([{ words: "Swim in short.", names: [], typed: false }])
    const back = { ...content, ...placesPutBack(content) }
    expect(back.places).toEqual(readPlacesContent("events", placeBlock(mine.blocks[0])).places)
    expect(back.before).toBeNull()
  })

  it("puts back an Intro that was rewritten, highlights and all", async () => {
    await world.event("Swim", "2026-12-31")
    const was = { hello: "Hello Alpha,", paragraphs: ["The words I liked."], lead: "Also:", points: [{ key: "events:1", text: "Swim", href: "https://alpha.test/swim" }], names: [] }
    const mine = await draft([newsletterBlock("intro"), newsletterBlock("events")])
    const blocks = mine.blocks.map((block, index) => (index === 0 && block.kind === "app" ? { ...block, content: asContent({ ...readIntroContent(block.content), ...was }) } : block))
    const again = readIntroContent(await writeAgain({ ...mine, blocks, blockId: blocks[0].id, note: "" }, world.database, writer().dependencies))
    expect(again).toMatchObject({ hello: "Hello again.", paragraphs: ["New."], before: was })
    expect({ ...again, ...introPutBack(again) }).toMatchObject({ ...was, before: null })
  })

  it("writes an empty Intro, with nothing to put back", async () => {
    await world.event("Swim", "2026-12-31")
    const mine = await draft([newsletterBlock("intro"), newsletterBlock("events")])
    const intro = readIntroContent(await writeAgain({ ...mine, blockId: mine.blocks[0].id, note: "" }, world.database, writer().dependencies))
    expect(intro).toMatchObject({ hello: "Hello again.", before: null })
  })

  it("fails out loud when the AI can't answer", async () => {
    await world.event("Swim", "2026-12-31")
    const mine = await draft([newsletterBlock("events")])
    await expect(writeAgain({ ...mine, blockId: mine.blocks[0].id, note: "" }, world.database, writer(true).dependencies)).rejects.toThrow("cap is reached")
  })
})

describe("Swap and Add a place", () => {
  it("searches one type, without what is kept out or in the draft", async () => {
    const [swim, jazz] = [await world.event("Swim Meet", "2026-12-31"), await world.event("Swim Lesson", "2027-01-20")]
    await world.event("Swim Gala", "2027-02-01")
    await setPicks(world.alpha, "events", [jazz], "out", world.database)
    const found = await searchPlaces({ workspaceId: world.alpha, block: "events", words: "swim", inDraft: [`events:${swim}`] }, world.database)
    expect(found.map((place) => place.name)).toEqual(["Swim Gala"])
  })

  it("asks the AI for one line, and never when the block skips it", async () => {
    await world.event("Swim", "2026-12-31")
    const far = await world.event("Gala", "2027-02-01")
    const mine = await draft([newsletterBlock("events"), newsletterBlock("events", { wordsBy: "own" })])
    const { asked, dependencies } = writer()
    const add = (blockId: string) => placeToAdd({ ...mine, blockId, recordId: far }, world.database, dependencies)
    expect((await add(mine.blocks[0].id)).place).toMatchObject({ name: "Gala", words: "New words on Gala.", why: "You picked it" })
    expect((await add(mine.blocks[1].id)).place.words).toBe("Gala in short.")
    expect(asked).toHaveLength(1)
  })

  it("offers a marked name every type that is open to everyone", async () => {
    await world.event("Lantern Swim", "2026-12-31")
    await world.listing("Lantern Room")
    await world.job("Lantern cook")
    await setPageVisibility(world.alpha, { path: "/jobs", visibility: "members" }, world.database)
    const found = await searchPages({ workspaceId: world.alpha, words: " lantern " }, world.database)
    expect(found.map((place) => place.name).sort()).toEqual(["Lantern Room", "Lantern Swim"])
  })

  it("searches votes, winners and festivals by their names, and adds a winner", async () => {
    const [oven, harbour] = [await world.listing("Oven Pizza"), await world.listing("Harbour Pizza")]
    await world.award("Best Pizza", { closesDate: "2026-12-20", resultsAt: AT }, [oven, harbour])
    await world.award("Best Coffee", { closesDate: "2027-01-20" })
    await world.award("Best Patio", { closesDate: "2027-01-20" })
    for (const title of ["Light Festival", "Film Festival"]) await world.festival(title)
    const search = async (block: "voting" | "winners" | "festival", words: string) =>
      searchPlaces({ workspaceId: world.alpha, block, words, inDraft: [] }, world.database)
    const found = async (...ask: Parameters<typeof search>) => (await search(...ask)).map((place) => place.name)
    expect(await found("voting", "")).toHaveLength(2)
    expect(await found("voting", "coffee")).toEqual(["Best Coffee"])
    expect(await found("winners", "")).toHaveLength(2)
    expect(await found("winners", "OVEN")).toEqual(["Oven Pizza"])
    expect(await found("festival", "")).toHaveLength(2)
    expect(await found("festival", "film")).toEqual(["Film Festival"])

    // Its id is the question's and the listing's together, which is longer than any other.
    const [{ id: recordId }] = await search("winners", "oven")
    expect(recordId.length).toBeLessThanOrEqual(PLACE_ID_MAX)
    const mine = await draft([newsletterBlock("winners")])
    const { place } = await placeToAdd({ ...mine, blockId: mine.blocks[0].id, recordId }, world.database, writer().dependencies)
    expect(place).toMatchObject({ id: recordId, name: "Oven Pizza" })
    expect(names("winners", { places: [place] })).toEqual(["Oven Pizza"])
  })

  it("refuses a record of another site", async () => {
    const other = await world.listing("Beta Cafe", {}, world.beta)
    const mine = await draft([newsletterBlock("listings")])
    await expect(placeToAdd({ ...mine, blockId: mine.blocks[0].id, recordId: other }, world.database, writer().dependencies)).rejects.toThrow("PLACE_NOT_FOUND")
  })
})

describe("Write it with the AI", () => {
  it("writes everything, and keeps a subject typed by hand", async () => {
    await world.event("Swim", "2026-12-31")
    const mine = await draft([newsletterBlock("intro"), newsletterBlock("events")])
    const write = (subject: string) => writeDraftWithAi({ ...mine, subject, preheader: "Mine" }, world.database, writer().dependencies)
    const written = await write("This week in Alpha: Swim")
    expect(written).toMatchObject({ subject: "A new subject", preheader: "And a line" })
    expect(newsletterBlocksOf(written.blocks)[0].content).toMatchObject({ hello: "Hello again." })
    expect(placesIn(written.blocks)[0].place.words).toBe("New words on Swim.")
    expect(await write("My own subject")).toMatchObject({ subject: "My own subject", preheader: "Mine" })
    const offered = async () => (await world.database.select().from(newsletterDrafts).where(eq(newsletterDrafts.broadcastId, mine.broadcastId)))[0].withoutAi
    // The words are only in the editor so far, so a draft closed now still offers them.
    expect(await offered()).toBe("failed")
    await keptAiWords(world.beta, mine.broadcastId, world.database)
    expect(await offered()).toBe("failed")
    await keptAiWords(world.alpha, mine.broadcastId, world.database)
    expect(await offered()).toBeNull()
  })
})

it("tries a prompt as it is typed, and makes no draft", async () => {
  await world.event("Swim", "2026-12-31")
  const { asked, dependencies } = writer()
  const blocks = [newsletterBlock("intro"), newsletterBlock("events")]
  const ask = { workspaceId: world.alpha, userId: world.admin.id, blocks }
  const before = await world.database.select().from(newsletterDrafts)
  expect(await tryPrompt({ ...ask, prompt: "line", text: "Rhyme." }, world.database, dependencies)).toEqual(["Swim: New words on Swim."])
  expect(asked[0].system).toContain("Rhyme.")
  expect(await tryPrompt({ ...ask, prompt: "subject", text: "Short." }, world.database, dependencies)).toEqual(["A new subject", "And a line"])
  expect(await tryPrompt({ ...ask, blockId: blocks[0].id }, world.database, dependencies)).toEqual(["Hello again.", "New."])
  expect(await world.database.select().from(newsletterDrafts)).toHaveLength(before.length)
})
