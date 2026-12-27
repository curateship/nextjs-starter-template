// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { TripListRow } from "@/lib/api/travel/trips"
import { getTravelErrorMessage, nameMissingKeys, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { dropHeldNotes, heldNote, openHeldNotes, retryNote, saveNoteWords, takeOverNote } from "@/lib/travel/held-notes"
import { scrollBoxTo } from "@/lib/travel/landing"
import { boardMayRun, IDEAS_PINNED, pinnedIdeas, targetsBesidePin } from "@/lib/travel/pinned-ideas"
import { swipeStep } from "@/lib/travel/swipe"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { photoHeadingFor, type TripPhotoGroup } from "@/lib/travel/trip-photos"
import { upcomingTripsTo } from "@/lib/travel/trips-lists"
import { countriesByZone } from "@/lib/travel/zone-countries"

/** Travel polish 8 (Tyler's picks of 27 Dec 2026): the rules behind its screens. */

afterEach(() => {
  document.body.innerHTML = ""
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("a swipe (parts 6 and 12)", () => {
  const step = (x: number, y: number) => swipeStep({ x: 200, y: 300 }, { x: 200 + x, y: 300 + y })

  it("goes to the next one leftwards and the one before rightwards, from 60px", () => {
    expect([step(-60, 0), step(-59, 0), step(60, 0), step(59, 0)]).toEqual([1, 0, -1, 0])
  })

  it("is a scroll when it goes as far up or down as sideways", () => {
    expect([step(-80, 200), step(80, -200), step(-80, 80), step(-80, 79)]).toEqual([0, 0, 0, 1])
  })
})

describe("the pinned Ideas column (part 3)", () => {
  const rect = (left: number, width = 200) => ({ left, right: left + width, top: 0, bottom: 400, width, height: 400 })
  /** A board from 0 to 1000 with Ideas pinned over its first 280, and columns at these places. */
  function board() {
    document.body.innerHTML = `<div id="board"><div ${IDEAS_PINNED}><i id="ideas"></i><i id="idea-card"></i></div><i id="day-2"></i><i id="day-3"></i></div>`
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const at = this.id === "board" ? rect(0, 1000) : this.hasAttribute(IDEAS_PINNED) ? rect(0, 280) : rect(12, 256)
      return new DOMRect(at.left, at.top, at.width, at.height)
    })
    return document.getElementById("board")!
  }
  const targets = (x: number, places: Record<string, ReturnType<typeof rect>>) =>
    ({
      pointerCoordinates: { x, y: 50 },
      collisionRect: rect(x),
      droppableRects: new Map(Object.entries(places)),
      droppableContainers: Object.keys(places).map((id) => ({ id, node: { current: document.getElementById(id) } })),
    }) as unknown as Parameters<typeof targetsBesidePin>[0]
  // The board ran 600px along since the drag began, so Ideas is held to be 600px to the left of where it stays.
  const places = { ideas: rect(-588, 256), "idea-card": rect(-580, 240), "day-2": rect(-20, 256), "day-3": rect(256, 256) }

  it("takes a card let go over it, at the place it is on screen", () => {
    const ideas = pinnedIdeas(board())!
    const over = targetsBesidePin(targets(100, places), ideas)
    expect(over.droppableContainers.map((each) => each.id)).toEqual(["ideas", "idea-card"])
    expect(over.droppableRects.get("ideas")).toMatchObject({ left: 12, right: 268 })
    expect(over.droppableRects.get("idea-card")).toMatchObject({ left: 20, right: 260 })
  })

  it("lets a card go only on a day it doesn't cover, once the pointer is past it", () => {
    const ideas = pinnedIdeas(board())!
    const over = targetsBesidePin(targets(400, places), ideas)
    // Day 2 ends at 236, under Ideas.
    expect(over.droppableContainers.map((each) => each.id)).toEqual(["day-3"])
  })

  it("keeps the board still over it, except at the board's own edge", () => {
    const at = (x: number | null, scrolled = 600) => {
      const box = board()
      Object.defineProperty(box, "scrollLeft", { value: scrolled })
      return boardMayRun(box, x)
    }
    expect([at(10), at(100), at(279), at(500), at(null)]).toEqual([true, false, false, true, true])
    // At its start there is nothing to run back to.
    expect(at(100, 0)).toBe(true)
  })
})

it("reaches the right row of a list measured while its window still zooms in (parts 5 and 15)", () => {
  document.body.innerHTML = `<div id="box"><i id="row"></i></div>`
  const [box, row] = ["box", "row"].map((id) => document.getElementById(id)!)
  // Drawn at 95%: the box is 400px high and its row 2000px down.
  for (const [each, size] of [[box, 400], [row, 40]] as const) Object.defineProperty(each, "offsetHeight", { value: size })
  Object.defineProperty(box, "clientHeight", { value: 400 })
  vi.spyOn(box, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 285, 380))
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 2000, 285, 38))
  scrollBoxTo(box, row)
  expect(box.scrollTop).toBe(2000)
  box.scrollTop = 0
  tickedRowRef("#box")(row)
  expect(box.scrollTop).toBe(2000 - 180)
})

it("goes the whole way down a long list whose height isn't a whole pixel", () => {
  document.body.innerHTML = `<div id="box"><i id="row"></i></div>`
  const [box, row] = ["box", "row"].map((id) => document.getElementById(id)!)
  Object.defineProperty(box, "offsetHeight", { value: 842 })
  vi.spyOn(box, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 285, 841.5))
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 40_000, 285, 40))
  scrollBoxTo(box, row)
  expect(box.scrollTop).toBe(40_000)
})

describe("the heading Photos opens on (part 8)", () => {
  const groups = [3, 7, null, "notes"].map((day) => ({ key: day === null ? "ideas" : day === "notes" ? "notes" : `day-${day}`, day })) as unknown as TripPhotoGroup[]

  it("is the day, the next one with photos, or the last when none follows", () => {
    expect(["day-3", "day-4", "day-7", "day-9"].map((key) => photoHeadingFor(groups, key))).toEqual(["day-3", "day-7", "day-7", "day-7"])
  })

  it("is Ideas' only when an idea has photos, and none with no days at all", () => {
    expect(photoHeadingFor(groups, "ideas")).toBe("ideas")
    expect(photoHeadingFor(groups.slice(0, 2), "ideas")).toBeNull()
    expect(photoHeadingFor(groups.slice(2), "day-1")).toBeNull()
  })
})

it("lists the upcoming trips to a country, the soonest first and undated ones last (part 21)", () => {
  const trip = (name: string, startDate: string | null, countries: string[], patch: object = {}) =>
    ({ id: name, name, startDate, days: 3, timeZone: null, countries, archived: false, deletedAt: null, ...patch }) as unknown as TripListRow
  const trips = [
    trip("Someday", null, ["JP"]),
    trip("Later", "2099-06-01", ["KR", "JP"]),
    trip("Soon", "2099-02-01", ["JP"]),
    trip("Paris", "2099-01-01", ["FR"]),
    trip("Over", "2020-01-01", ["JP"]),
    trip("Put away", "2099-01-01", ["JP"], { archived: true }),
    trip("Deleted", "2099-01-01", ["JP"], { deletedAt: "2098-01-01T00:00:00.000Z" }),
  ]
  expect(upcomingTripsTo("JP", trips).map((each) => each.name)).toEqual(["Soon", "Later", "Someday"])
  expect(upcomingTripsTo("PE", trips)).toEqual([])
})

describe("the countries of a time zone (part 27)", () => {
  const zones = Intl.supportedValuesOf("timeZone")

  it("names Japan for Tokyo and Canada for each of its zones", () => {
    const names = countriesByZone(zones)
    expect(names.get("Asia/Tokyo")).toContain("Japan")
    expect(["America/Toronto", "America/Vancouver", "America/Halifax"].every((zone) => names.get(zone)?.includes("Canada"))).toBe(true)
  })

  it("names India for either of its zone's two names", () => {
    const own = zones.find((zone) => zone === "Asia/Calcutta" || zone === "Asia/Kolkata")!
    const other = own === "Asia/Calcutta" ? "Asia/Kolkata" : "Asia/Calcutta"
    // A trip saved under the other name lists both.
    const names = countriesByZone([other, ...zones])
    expect([names.get(own), names.get(other)].every((each) => each?.includes("India"))).toBe(true)
  })

  it("reads an older browser's list, and finds nothing in one with neither", () => {
    const asked = Object.getOwnPropertyDescriptor(Intl.Locale.prototype, "getTimeZones")
    const listed = Object.getOwnPropertyDescriptor(Intl.Locale.prototype, "timeZones")
    try {
      delete (Intl.Locale.prototype as { getTimeZones?: unknown }).getTimeZones
      Object.defineProperty(Intl.Locale.prototype, "timeZones", { configurable: true, get: () => ["Asia/Tokyo"] })
      expect(countriesByZone(zones).get("Asia/Tokyo")).toContain("Japan")
      Object.defineProperty(Intl.Locale.prototype, "timeZones", { configurable: true, get: () => undefined })
      expect(countriesByZone(zones).size).toBe(0)
    } finally {
      delete (Intl.Locale.prototype as { timeZones?: unknown }).timeZones
      if (asked) Object.defineProperty(Intl.Locale.prototype, "getTimeZones", asked)
      if (listed) Object.defineProperty(Intl.Locale.prototype, "timeZones", listed)
    }
  })
})

it("names a missing key to an admin alone (part 28)", () => {
  const shown = (message: string) => getTravelErrorMessage(new Error(message))
  expect(shown(TRAVEL_ERRORS.googleOff)).toBe("Google Maps isn't available yet.")
  expect(shown(TRAVEL_ERRORS.unsplashOff)).toBe("Unsplash isn't available yet.")
  nameMissingKeys(true)
  expect(shown(TRAVEL_ERRORS.googleOff)).toContain("GOOGLE_MAPS_API_KEY")
  expect(shown(TRAVEL_ERRORS.unsplashOff)).toContain("UNSPLASH_ACCESS_KEY")
  nameMissingKeys(false)
  expect(shown(TRAVEL_ERRORS.tripNotFound)).toBe(TRAVEL_ERRORS.tripNotFound)
})

describe("a note whose save was refused (part 14)", () => {
  const signal = (on: boolean) => vi.spyOn(navigator, "onLine", "get").mockReturnValue(on)
  const online = () => window.dispatchEvent(new Event("online"))
  const later = () => new Promise((resolve) => setTimeout(resolve))
  /** Saves that answer in turn; the last answer repeats. */
  function saver(...answers: unknown[]) {
    const sent: string[] = []
    return {
      sent,
      save: async (words: string) => {
        sent.push(words)
        return answers.length > 1 ? answers.shift() : answers[0]
      },
    }
  }

  beforeEach(() => void openHeldNotes("anna"))

  it("holds nothing once it is in, whatever the save answers but false", async () => {
    for (const answer of [true, undefined, 3]) {
      const { save, sent } = saver(answer)
      await saveNoteWords("trip note", "words", save)
      expect(heldNote("trip note")).toBeUndefined()
      online()
      retryNote("trip note")
      expect(sent).toEqual(["words"])
    }
  })

  it("holds the words, and sends them once when the signal returns", async () => {
    const { save, sent } = saver(false, false, true)
    await saveNoteWords("trip note", "words", save)
    expect(heldNote("trip note")).toBe("words")
    online()
    await later()
    // Refused twice, and still held.
    expect(heldNote("trip note")).toBe("words")
    expect(sent).toHaveLength(2)
    online()
    await later()
    expect(heldNote("trip note")).toBeUndefined()
    online()
    expect(sent).toHaveLength(3)
  })

  it("sends them when the note is left, but not with no signal", async () => {
    const { save, sent } = saver(false, true)
    await saveNoteWords("trip note", "words", save)
    signal(false)
    retryNote("trip note")
    expect(sent).toHaveLength(1)
    signal(true)
    retryNote("trip note")
    await later()
    expect(sent).toHaveLength(2)
    expect(heldNote("trip note")).toBeUndefined()
  })

  it("sends newer words in their place, one save at a time", async () => {
    const answers: ((answer: unknown) => void)[] = []
    const sent: string[] = []
    const save = (words: string) => {
      sent.push(words)
      return new Promise((resolve) => answers.push(resolve))
    }
    void saveNoteWords("trip note", "one", save)
    void saveNoteWords("trip note", "two", save)
    void saveNoteWords("trip note", "three", save)
    expect(sent).toEqual(["one"])
    expect(heldNote("trip note")).toBe("three")
    answers[0](false)
    await later()
    expect(sent).toEqual(["one", "three"])
    answers[1](true)
    await later()
    expect(heldNote("trip note")).toBeUndefined()
  })

  it("holds a save that threw, and drops it with its activity or its trip", async () => {
    const broken = async () => {
      throw new Error("down")
    }
    for (const gone of ["trip", "note"]) {
      await saveNoteWords("trip note", "words", broken)
      await saveNoteWords("other thing", "kept", broken)
      dropHeldNotes([gone])
      expect(heldNote("trip note")).toBeUndefined()
      expect(heldNote("other thing")).toBe("kept")
    }
    dropHeldNotes(["other"])
  })

  it("sends them once more as a page opens, and with none open sends nothing", async () => {
    const { save, sent } = saver(false, true)
    await saveNoteWords("trip note", "words", save)
    openHeldNotes("anna")()
    await later()
    expect(sent).toHaveLength(2)
    const late = saver(false, true)
    await saveNoteWords("trip note", "later words", late.save)
    online()
    await later()
    expect(late.sent).toHaveLength(1)
    expect(heldNote("trip note")).toBe("later words")
  })

  it("drops them when somebody else signs in, and never saves them for that person", async () => {
    const { save, sent } = saver(false)
    const close = openHeldNotes("anna")
    await saveNoteWords("trip note", "Anna's", save)
    // Anna's session ended and Ben signed in, with the site never loaded again.
    close()
    online()
    openHeldNotes("ben")
    expect(heldNote("trip note")).toBeUndefined()
    online()
    await later()
    expect(sent).toEqual(["Anna's"])
  })

  it("goes through the note that is open now, not the closed one it was typed in", async () => {
    const closed = saver(false)
    await saveNoteWords("trip note", "words", closed.save)
    const reopened = saver(true)
    takeOverNote("trip note", reopened.save)
    takeOverNote("no such note", reopened.save)
    online()
    await later()
    expect([closed.sent, reopened.sent]).toEqual([["words"], ["words"]])
    expect(heldNote("no such note")).toBeUndefined()
  })

  it("sends nothing after a delete while it was on its way", async () => {
    let answer: (value: unknown) => void = () => {}
    const save = vi.fn(() => new Promise((resolve) => void (answer = resolve)))
    void saveNoteWords("trip note", "words", save)
    dropHeldNotes(["note"])
    answer(false)
    await later()
    online()
    expect(save).toHaveBeenCalledTimes(1)
    expect(heldNote("trip note")).toBeUndefined()
  })
})
