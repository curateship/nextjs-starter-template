import { describe, expect, it } from "vitest"

import { trackerDate, type TrackerDate } from "@/lib/city-tracker/tracker-date"
import type { TrackerStanding } from "@/lib/city-tracker/tracker-fields"
import {
  cardLabel,
  countdownText,
  firstLine,
  inTimeOrder,
  isPastItsDate,
  pushedBackText,
  standingDateText,
  stepText,
  type TrackerStep,
} from "@/lib/city-tracker/tracker-timeline"

const TODAY = "2026-12-30"
const NOTHING: TrackerStanding = { status: null, stage: null, cancelled: false, date: null, lastDay: null }
const standing = (over: Partial<TrackerStanding>): TrackerStanding => ({ ...NOTHING, ...over })
const month = (start: string) => trackerDate(`${start}-01`, "month")
const day = (start: string) => trackerDate(start, "day")

let saved = 0
const step = (over: Partial<TrackerStep>): TrackerStep => ({
  id: `step-${++saved}`,
  what: "status",
  status: "soon",
  stage: null,
  cancelled: false,
  happened: day(TODAY),
  expected: null,
  before: null,
  byHand: false,
  wasPublic: true,
  savedAt: new Date(2026, 0, 1, 0, saved),
  ...over,
})
const move = (from: TrackerDate, to: TrackerDate, over: Partial<TrackerStep> = {}) =>
  step({ what: "date", expected: to, before: { status: "soon", stage: null, cancelled: false, date: from }, ...over })

describe("the date beside a status", () => {
  it.each([
    [standing({ status: "soon", date: month("2027-06") }), "Opening June 2027"],
    [standing({ status: "soon" }), "No date yet"],
    [standing({ status: "building", stage: "planned", date: month("2026-06") }), "Was due June 2026"],
    [standing({ status: "open", date: month("2026-12") }), "Opened December 2026"],
    [standing({ status: "open" }), "Opening date not known"],
    [standing({ status: "open", lastDay: "2027-01-31" }), "Last day January 31"],
    [standing({ status: "closed", date: trackerDate("2026-10-01", "season") }), "Closed fall 2026"],
    [standing({ status: "closed", cancelled: true, date: day("2026-12-02") }), "Cancelled December 2, 2026"],
  ])("reads right for %o", (place, words) => expect(standingDateText(place, TODAY)).toBe(words))

  it("is past the day after the last day it covers, and never without a date", () => {
    const due = standing({ status: "soon", date: trackerDate("2027-04-01", "season") })
    expect([isPastItsDate(due, "2027-06-30"), isPastItsDate(due, "2027-07-01")]).toEqual([false, true])
    expect(isPastItsDate(standing({ status: "soon" }), "2099-01-01")).toBe(false)
    expect(isPastItsDate(standing({ status: "open", date: month("2020-01") }), TODAY)).toBe(false)
  })
})

describe("the countdown", () => {
  const opens = (start: string) => countdownText(standing({ status: "soon", date: day(start) }), TODAY)
  it("counts an exact day from 60 days out", () => {
    expect([opens("2026-12-30"), opens("2026-12-31"), opens("2027-01-11"), opens("2027-02-28"), opens("2027-03-01"), opens("2026-12-29")]).toEqual([
      "Opens today",
      "Opens tomorrow",
      "Opens in 12 days",
      "Opens in 60 days",
      "",
      "",
    ])
  })
  it("never counts a rough date", () => {
    expect(countdownText(standing({ status: "soon", date: month("2027-01") }), TODAY)).toBe("")
  })
})

describe("the one label on a card", () => {
  it("goes last day, countdown, was due, updated", () => {
    const changedDay = "2026-12-29"
    expect(cardLabel({ ...standing({ status: "open", lastDay: "2027-01-31" }), changedDay }, TODAY)).toBe("Last day January 31")
    expect(cardLabel({ ...standing({ status: "soon", date: day("2027-01-11") }), changedDay }, TODAY)).toBe("Opens in 12 days")
    expect(cardLabel({ ...standing({ status: "soon", date: month("2026-06") }), changedDay }, TODAY)).toBe("Was due June 2026")
    expect(cardLabel({ ...standing({ status: "open", date: month("2026-12") }), changedDay }, TODAY)).toBe("Updated")
  })
  it("says Updated for seven days", () => {
    const open = standing({ status: "open", date: month("2026-12") })
    expect(cardLabel({ ...open, changedDay: "2026-12-24" }, TODAY)).toBe("Updated")
    expect(cardLabel({ ...open, changedDay: "2026-12-23" }, TODAY)).toBe("")
    expect(cardLabel({ ...open, changedDay: null }, TODAY)).toBe("")
  })
})

describe("pushed back", () => {
  const now = standing({ status: "soon", date: month("2027-03") })
  it("says where it started, where it is now and how often it moved", () => {
    const first = move(month("2026-06"), trackerDate("2026-10-01", "season"))
    const second = move(trackerDate("2026-10-01", "season"), month("2027-03"))
    expect(pushedBackText(now, [first])).toBe("Was June 2026, now March 2027")
    expect(pushedBackText(now, [second, first])).toBe("Was June 2026, now March 2027. Moved twice")
  })
  it("counts nothing that is less exact, on a draft, or brought forward", () => {
    const spring = trackerDate("2027-04-01", "season")
    const may = standing({ status: "soon", date: month("2027-05") })
    expect(pushedBackText(may, [move(spring, month("2027-05"))])).toBe("")
    expect(pushedBackText(standing({ status: "soon", date: spring }), [move(month("2027-05"), spring)])).toBe("")
    expect(pushedBackText(now, [move(month("2026-06"), month("2027-03"), { wasPublic: false })])).toBe("")
    expect(pushedBackText(standing({ status: "soon", date: month("2026-05") }), [move(month("2026-06"), month("2027-03"))])).toBe("")
  })
  it("says nothing once it has opened", () => {
    expect(pushedBackText(standing({ status: "open", date: month("2027-03") }), [move(month("2026-06"), month("2027-03"))])).toBe("")
  })
})

describe("the timeline", () => {
  it("is in the order things happened, whichever way they were typed", () => {
    const opened = step({ status: "open", happened: month("2026-12") })
    const closed = step({ status: "closed", happened: day("2026-12-30") })
    const started = step({ status: "building", stage: "building", happened: month("2024-02"), byHand: true })
    expect(inTimeOrder([closed, started, opened])).toEqual([started, opened, closed])
  })
  it("says what each step was", () => {
    expect(
      [
        step({}),
        step({ status: "building", stage: "building" }),
        step({ what: "stage", status: "building", stage: "approved" }),
        step({ status: "open" }),
        step({ status: "closed" }),
        step({ status: "closed", cancelled: true }),
        move(month("2026-06"), trackerDate("2027-04-01", "season")),
      ].map(stepText)
    ).toEqual(["Opening soon", "Under construction", "Approved", "Opened", "Closed", "Cancelled", "Opening moved from June 2026 to spring 2027"])
  })
})

describe("the line that writes itself", () => {
  const all = { kind: "Condo", neighbourhood: "Leslieville", fact: "Storeys: 42" }
  const spring = trackerDate("2027-04-01", "season")
  const line = (place: Partial<TrackerStanding>, over: Partial<typeof all> = {}) => firstLine({ ...standing(place), ...all, ...over }, TODAY)

  it("reads the way Tyler saw it", () => {
    expect(line({ status: "building", stage: "building", date: spring })).toBe("A condo in Leslieville, opening spring 2027. Storeys: 42.")
  })
  it("still reads as a sentence with any part missing", () => {
    const places: Partial<TrackerStanding>[] = [
      {},
      { status: "soon", date: spring },
      { status: "soon" },
      { status: "building", stage: "planned" },
      { status: "building", stage: "approved" },
      { status: "building", stage: "building" },
      { status: "building", stage: "finishing" },
      { status: "open", date: month("2026-12") },
      { status: "open" },
      { status: "open", lastDay: "2027-01-31" },
      { status: "closed", date: month("2026-12") },
      { status: "closed", cancelled: true, date: month("2026-12") },
    ]
    for (const place of places) {
      for (const over of [{}, { kind: "" }, { neighbourhood: "" }, { fact: "" }, { kind: "", neighbourhood: "", fact: "" }]) {
        const words = line(place, over)
        expect(words).toMatch(/^An? \S.*\.$/)
        expect(words).not.toMatch(/ {2}|, ,|,\.|\.\.|undefined|null/)
      }
    }
    expect(line({}, { kind: "", neighbourhood: "", fact: "" })).toBe("A place.")
    expect(line({ status: "building", stage: "planned" }, { kind: "Office tower", fact: "" })).toBe("An office tower in Leslieville, planned.")
    expect(line({ status: "open" }, { kind: "University", fact: "" })).toBe("A university in Leslieville, open now.")
    expect(line({ status: "open" }, { kind: "LRT stop", fact: "" })).toBe("An LRT stop in Leslieville, open now.")
  })
})
