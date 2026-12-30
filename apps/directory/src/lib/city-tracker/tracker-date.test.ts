import { describe, expect, it } from "vitest"

import {
  dayWithoutYear,
  daysBetween,
  hasPassed,
  isLaterThan,
  isStillToCome,
  lastDayOf,
  namesMonth,
  readTrackerDate,
  trackerDate,
  trackerDateInWords,
  trackerDateText,
  yearBefore,
} from "@/lib/city-tracker/tracker-date"
import { siteDay } from "@/lib/posts/site-day"

const day = trackerDate("2027-06-14", "day")
const month = trackerDate("2027-06-14", "month")
const season = trackerDate("2027-06-14", "season")
const year = trackerDate("2027-06-14", "year")

describe("a City tracker date", () => {
  it("says itself as exactly as it is known", () => {
    expect([day, month, season, year].map(trackerDateText)).toEqual(["June 14, 2027", "June 2027", "Spring 2027", "2027"])
    expect([month, season].map(trackerDateInWords)).toEqual(["June 2027", "spring 2027"])
  })

  it("covers up to the last day of its month, season or year", () => {
    expect([day, month, season, year].map(lastDayOf)).toEqual(["2027-06-14", "2027-06-30", "2027-06-30", "2027-12-31"])
    expect(lastDayOf(trackerDate("2028-02-10", "month"))).toBe("2028-02-29")
    expect(["2027-01-01", "2027-04-01", "2027-07-01", "2027-10-01"].map((start) => trackerDateText(trackerDate(start, "season")))).toEqual([
      "Winter 2027",
      "Spring 2027",
      "Summer 2027",
      "Fall 2027",
    ])
  })

  it.each([
    ["day", day, "2027-06-14"],
    ["month", month, "2027-06-30"],
    ["season", season, "2027-06-30"],
    ["year", year, "2027-12-31"],
  ])("a %s passes at midnight in Toronto, not before", (_, date, last) => {
    // Toronto is four hours behind in June and five in December.
    const hours = last.startsWith("2027-12") ? 5 : 4
    const midnight = Date.parse(`${last}T00:00:00Z`) + (24 + hours) * 60 * 60 * 1000
    const todayAt = (at: number) => siteDay("America/Toronto", new Date(at))
    expect(hasPassed(date, todayAt(midnight - 60_000))).toBe(false)
    expect(hasPassed(date, todayAt(midnight))).toBe(true)
  })

  it("has come once its first day has", () => {
    expect(isStillToCome(trackerDate("2026-12-01", "month"), "2026-12-30")).toBe(false)
    expect(isStillToCome(trackerDate("2026-12-31", "day"), "2026-12-30")).toBe(true)
  })

  it("is later only when the whole of the old one is over", () => {
    const spring = trackerDate("2027-04-01", "season")
    expect(isLaterThan(trackerDate("2027-05-01", "month"), spring)).toBe(false)
    expect(isLaterThan(spring, trackerDate("2027-05-01", "month"))).toBe(false)
    expect(isLaterThan(trackerDate("2027-10-01", "season"), spring)).toBe(true)
  })

  it("names a month only when it is that exact", () => {
    expect(namesMonth(day, "2027-06") && namesMonth(month, "2027-06")).toBe(true)
    expect(namesMonth(season, "2027-04") || namesMonth(year, "2027-01")).toBe(false)
  })

  it("reads anything that is not a date as none", () => {
    for (const wrong of [null, "2027", { start: "2027-02-30", exact: "day" }, { start: "2027-02-01", exact: "week" }, { start: "0001-01-01", exact: "year" }]) {
      expect(readTrackerDate(wrong)).toBeNull()
    }
    expect(readTrackerDate({ start: "2027-06-14", exact: "season" })).toEqual({ start: "2027-04-01", exact: "season" })
  })

  it("counts days and years", () => {
    expect(daysBetween("2026-12-30", "2027-01-11")).toBe(12)
    expect([yearBefore("2026-12-30"), yearBefore("2028-02-29")]).toEqual(["2025-12-30", "2027-02-28"])
    expect([dayWithoutYear("2026-12-31", "2026-12-30"), dayWithoutYear("2027-01-31", "2026-12-30"), dayWithoutYear("2027-12-29", "2026-12-30")]).toEqual([
      "December 31",
      "January 31",
      "December 29, 2027",
    ])
  })
})
