import { describe, expect, it } from "vitest"

import { placeLine, readHiddenParts } from "@/lib/travel/card-parts"
import { findDays } from "@/lib/travel/find-day"
import { weekAway } from "@/lib/travel/trip-days"
import { weekMarks } from "@/lib/travel/week-marks"

/** Travel features 9, stage 6: finding a day, and moving by a week. */

const days = Array.from({ length: 60 }, (_, index) => index + 1)

describe("typing a date (part 97)", () => {
  // Day 1 is Mon 1 Feb 2027.
  const find = (typed: string) => findDays(typed, days, "2027-02-01")

  it("reads a date either way round, a weekday, and a number as the day first and then the date", () => {
    expect(find("14 Mar")).toEqual([42])
    expect(find("mar 14")).toEqual([42])
    expect(find("Wed 3 mar")).toEqual([31])
    expect(find("mon").slice(0, 3)).toEqual([1, 8, 15])
    // Day 14 is 14 Feb too.
    expect(find("14")).toEqual([14, 42])
    expect(find("30")).toEqual([30, 58])
    expect(find("6")).toEqual([6, 34, 60])
    expect(find("day 6")).toEqual([6, 60])
    expect(find("day")).toHaveLength(60)
    expect(find("30 feb")).toEqual([])
    expect(find("lunch")).toEqual([])
  })

  it("reads only the day's number on a trip with no dates", () => {
    expect(findDays("14", days, null)).toEqual([14])
    expect(findDays("jan", days, null)).toEqual([])
  })
})

describe("a week on and back (parts 94 and 95)", () => {
  it("goes to the nearest day there is past it, and stops at the ends", () => {
    expect(weekAway(days, 3, 1)).toBe(10)
    expect(weekAway(days, 57, 1)).toBe(60)
    expect(weekAway(days, 3, -1)).toBe(1)
    expect(weekAway([1, 5, 12, 20], 5, 1)).toBe(12)
    expect(weekAway([1, 5, 11, 20], 5, 1)).toBe(20)
    expect(weekAway([1, 5, 12, 20], 20, -1)).toBe(12)
  })

  it("marks each Monday with its week and month, and the week's first day that shows when Monday is hidden", () => {
    // Day 1 is a Saturday, so Day 3 is the first Monday.
    expect([...weekMarks([1, 2, 3, 4, 11, 12], "2026-12-26")]).toEqual([[3, "Week 2 · December"], [11, "Week 3 · January"]])
    expect([...weekMarks([1, 2], "2027-02-01")]).toEqual([[1, "Week 1 · February"]])
    expect(weekMarks([1, 8], null).size).toBe(0)
  })
})

describe("what cards show (parts 98 and 99)", () => {
  it("names the place, or gives its address when the card is called after it", () => {
    const place = { name: "Senso-ji", address: "2 Chome Asakusa", placeId: null, lat: null, lng: null, rating: null, ratingCount: null } as never
    expect(placeLine({ title: "Temple", place })).toBe("Senso-ji")
    expect(placeLine({ title: "senso-ji ", place })).toBe("2 Chome Asakusa")
    expect(placeLine({ title: "Temple", place: null })).toBeNull()
  })

  it("remembers what is left out, and nothing it doesn't know", () => {
    expect([...readHiddenParts("cost,picture,weather")]).toEqual(["picture", "cost"])
    expect(readHiddenParts(null).size).toBe(0)
  })
})
