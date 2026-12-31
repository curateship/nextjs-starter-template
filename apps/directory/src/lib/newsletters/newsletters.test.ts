import { describe, expect, it } from "vitest"

import {
  blockIsEmpty,
  emptiedContent,
  readBlockContent,
  readIntroContent,
  readNumbersContent,
  readPlacesContent,
  withFilling,
  withWritten,
  type NewsletterPlace,
} from "@/lib/newsletters/block-types"
import { readNewsletterSearch } from "@/lib/newsletters/dashboard-search"
import { blockRows, newsletterBlockHtml } from "@/lib/newsletters/email-html"
import { cleanNewsletterSettings, NEWSLETTER_DEFAULTS, whoIsWriting, withNewsletterAnswers } from "@/lib/newsletters/settings"
import { blockWindow, coveredFrom, coversText, issueDates } from "@/lib/newsletters/windows"
import { bannedIn, withoutWords, wordPieces } from "@/lib/newsletters/word-pieces"

const place = (over: Partial<NewsletterPlace> = {}): NewsletterPlace => ({
  key: "events:1",
  id: "1",
  name: "Lantern Skate",
  href: "https://site.test/events/lantern-skate",
  photo: "https://site.test/skate.jpg",
  when: "Thu, Dec 31 · 6:00 PM",
  underDay: "6:00 PM",
  facts: ["Harbour Rink"],
  own: "Skate.",
  words: "Skate the year out at Harbour Rink.",
  names: [],
  why: "On Thursday",
  day: "2026-12-31",
  calendar: "https://site.test/events/lantern-skate/calendar.ics",
  more: [],
  same: ["events:1"],
  stamp: "",
  typed: false,
  ...over,
})

describe("a stored block", () => {
  it("corrects bad values and never refuses them", () => {
    const read = readPlacesContent("events", { count: 900, look: "huge", from: "30", background: "red", places: [null, { key: "x" }, place()] })
    expect(read).toMatchObject({ count: 20, look: "side", from: "next7", background: "#ffffff" })
    expect(read.places).toHaveLength(1)
    for (const junk of [null, "x", 4, []]) expect(() => readBlockContent("intro", junk)).not.toThrow()
  })

  it("keeps only what its own kind can be limited to", () => {
    expect(readPlacesContent("events", { narrow: { category: "music", role: "chef" } }).narrow).toEqual({ category: "music" })
  })

  it("is emptied for a template with its settings kept", () => {
    const kept = readPlacesContent("events", emptiedContent("events", { heading: "This week", places: [place()], changed: true }))
    expect(kept).toMatchObject({ heading: "This week", places: [], changed: false })
    expect(blockIsEmpty("events", kept)).toBe(true)
  })
})

describe("an answer that lands on a block somebody changed meanwhile", () => {
  it("brings the places in and keeps the heading typed since", () => {
    const filled = readPlacesContent("events", { heading: "Old", places: [place()], seeAllHref: "https://site.test/events", changed: false })
    const now = readPlacesContent("events", { heading: "Typed since", count: 3, places: [], changed: true })
    expect(withFilling("events", now, filled)).toMatchObject({ heading: "Typed since", count: 3, changed: false, places: [{ key: "events:1" }], seeAllHref: "https://site.test/events" })
    expect(readNumbersContent(withFilling("numbers", { heading: "Mine", show: { jobs: false } }, { heading: "Old", counts: { jobs: 4 } }))).toMatchObject({ heading: "Mine", show: { jobs: false }, counts: { jobs: 4 } })
  })

  it("brings the new words in, for the places that are still there", () => {
    const written = readPlacesContent("events", { heading: "Old", places: [place({ words: "New words." }), place({ key: "events:2", words: "Gone." })], before: { "events:1": { words: "Was." } } })
    const now = readPlacesContent("events", { heading: "Typed since", places: [place({ photo: "https://site.test/new.jpg" })] })
    const merged = readPlacesContent("events", withWritten("events", now, written))
    expect(merged).toMatchObject({ heading: "Typed since", before: { "events:1": { words: "Was." } } })
    expect(merged.places.map(({ key, words, photo }) => [key, words, photo])).toEqual([["events:1", "New words.", "https://site.test/new.jpg"]])
    expect(readIntroContent(withWritten("intro", { signOff: "Typed since", hello: "Old" }, { signOff: "", hello: "New" }))).toMatchObject({ signOff: "Typed since", hello: "New" })
  })
})

describe("a highlight", () => {
  const intro = (over: object) => ({ hello: "Hello,", lead: "Also:", points: [{ key: "events:1", text: "", href: "https://site.test/one" }], ...over })

  it("cleared to be typed again keeps its row and its link, and is not in the email", () => {
    expect(readIntroContent(intro({})).points).toEqual([{ key: "events:1", text: "", href: "https://site.test/one" }])
    expect(newsletterBlockHtml("intro", intro({}), "Lakeshore")).not.toMatch(/<li|Also:/)
    expect(blockIsEmpty("intro", intro({ hello: "" }))).toBe(true)
  })

  it("is one link, with what the editor marks inside it", () => {
    const points = [{ key: "events:1", text: "Skate at <Harbour>", href: "https://site.test/one" }]
    const names = [{ name: "Skate", href: "https://site.test/skate", ok: true }]
    const [, , row] = blockRows("intro", intro({ points, names }), "Lakeshore", (text, given) => `[${text}|${given.length}]`)
    expect(row.html).toMatch(/<a href="https:\/\/site\.test\/one"[^>]*>\[Skate at <Harbour>\|0\]<\/a>/)
    const html = newsletterBlockHtml("intro", intro({ points, names }), "Lakeshore")
    expect(html).toContain(">Skate at &lt;Harbour&gt;</a>")
    expect(html).not.toContain("site.test/skate")
  })
})

it("keeps the block a line of Needs you names in the address", () => {
  const at = "neighbourhood-5f0a2c1e-7b1d-4c53-9a3e-0b1c2d3e4f50"
  expect(readNewsletterSearch({ tab: "needs", open: "5f0a2c1e-7b1d-4c53-9a3e-0b1c2d3e4f50", at })).toMatchObject({ at })
  expect(readNewsletterSearch({ at: '"]<x>' }).at).toBeUndefined()
})

describe("the email", () => {
  it("links the name, the photo and the button, and never says why it was picked", () => {
    const html = newsletterBlockHtml("events", { places: [place()], button: true, calendar: true }, "Lakeshore")
    expect(html).toContain('href="https://site.test/events/lantern-skate"')
    expect(html).toContain("See event")
    expect(html).toContain("Add to calendar")
    expect(html).toContain("Thursday, December 31")
    expect(html).toContain(">6:00 PM, Harbour Rink<")
    expect(html).not.toContain("On Thursday")
  })

  it("is left out when it holds nothing", () => {
    expect(newsletterBlockHtml("events", {}, "Lakeshore")).toBe("")
    expect(newsletterBlockHtml("numbers", { counts: { opened: 0 } }, "Lakeshore")).toBe("")
    expect(newsletterBlockHtml("intro", { signOff: "Dana" }, "Lakeshore")).toBe("")
  })

  it("escapes what people typed and drops an address that is not a web page", () => {
    const html = newsletterBlockHtml("listings", { places: [place({ name: "<b>Rex</b>", href: "javascript:alert(1)", photo: "" })] }, "Lakeshore")
    expect(html).toContain("&lt;b&gt;Rex&lt;/b&gt;")
    expect(html).not.toContain("javascript:")
    expect(html).not.toContain("<img")
  })

  it("counts in words, one or many", () => {
    const html = newsletterBlockHtml("numbers", { counts: { opened: 1, jobs: 7 }, show: { events: false } }, "Lakeshore")
    expect(html).toContain("<b>1</b> opening, <b>7</b> new jobs")
  })
})

describe("names and banned words", () => {
  const names = [
    { name: "The Rex", href: "https://site.test/rex", ok: false },
    { name: "The Rex Hotel", href: "https://site.test/hotel", ok: false },
    { name: "Marlowe Farm", href: "", ok: false },
  ]
  it("links the longest name once and marks a name nobody knows", () => {
    const pieces = wordPieces("The Rex Hotel, The Rex, the Rex and Marlowe Farm", names)
    expect(pieces.filter((each) => each.href).map((each) => each.text)).toEqual(["The Rex Hotel", "The Rex"])
    expect(pieces.filter((each) => each.unknown).map((each) => each.text)).toEqual(["Marlowe Farm"])
  })
  it("finds a banned word whole, and lets it through in a real name", () => {
    expect(bannedIn("A Vibrant night. She delved in.", ["vibrant", "delve"], [])).toEqual(["vibrant"])
    expect(bannedIn("Vibrant Yoga opens.", ["vibrant"], ["Vibrant Yoga"])).toEqual([])
    expect(withoutWords("Vibrant stalls and a vibrant crowd.", "vibrant")).toBe("Stalls and a crowd.")
    expect(withoutWords("A vibrant evening, an iconic bar and a vibrant university.", "vibrant")).toBe("An evening, an iconic bar and a university.")
    expect(withoutWords("An iconic bar.", "iconic")).toBe("A bar.")
  })
})

describe("which days a block looks at", () => {
  // Wednesday, December 30, 2026, 9 AM in Toronto.
  const at = new Date("2026-12-30T14:00:00Z")
  const written = new Date("2026-12-26T14:00:00Z")
  const zone = "America/Toronto"

  it("counts from when the last sent newsletter was written, or 7 days before the first", () => {
    expect(blockWindow("since", issueDates(at, zone, written))).toEqual({ ahead: false, from: written, to: at, since: "Dec 26" })
    expect(coveredFrom(issueDates(at, zone, null)).toISOString()).toBe("2026-12-23T14:00:00.000Z")
  })
  it("reads the weekend and the week on the site's own calendar", () => {
    const dates = issueDates(at, zone, null)
    expect(blockWindow("weekend", dates)).toEqual({ ahead: true, from: "2027-01-02", to: "2027-01-03" })
    expect(blockWindow("next7", dates)).toEqual({ ahead: true, from: "2026-12-30", to: "2027-01-05" })
  })
  it("lets the days picked win ahead, and leaves look-back blocks alone until they have come", () => {
    const later = issueDates(at, zone, written, { from: "2027-02-12", to: "2027-02-15" })
    expect(blockWindow("next7", later)).toEqual({ ahead: true, from: "2027-02-12", to: "2027-02-15" })
    expect(blockWindow("since", later)).toMatchObject({ from: written })
    const past = issueDates(at, zone, written, { from: "2026-12-01", to: "2026-12-10" })
    expect(blockWindow("since", past)).toMatchObject({ ahead: false, from: new Date("2026-12-01T05:00:00Z"), to: new Date("2026-12-11T04:59:59.999Z") })
    expect(blockWindow("next7", past)).toMatchObject({ from: "2026-12-30" })
  })
  it("says the days in words", () => {
    expect(coversText(written, at, zone)).toBe("Dec 26 to Dec 30")
  })
})

describe("the settings", () => {
  it("start with $25, 2 newsletters and nobody named", () => {
    expect(cleanNewsletterSettings(null)).toEqual(NEWSLETTER_DEFAULTS)
    expect(NEWSLETTER_DEFAULTS).toMatchObject({ cap: 25, neverRepeat: 2 })
    expect(whoIsWriting(NEWSLETTER_DEFAULTS)).toBe(false)
  })
  it("keep an empty cap as no cap and change one answer at a time", () => {
    const next = cleanNewsletterSettings(withNewsletterAnswers(NEWSLETTER_DEFAULTS, { cap: null, boxes: { events: { on: true } }, prompts: { line: "Be short." } }))
    expect(next.cap).toBeNull()
    expect(next.boxes.events).toMatchObject({ on: true, heading: "Get what's on by email" })
    expect(next.prompts.main).toBe(NEWSLETTER_DEFAULTS.prompts.main)
  })
})
