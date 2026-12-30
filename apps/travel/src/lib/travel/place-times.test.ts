import { describe, expect, it } from "vitest"

import type { DayHours } from "@/lib/travel/day-times"
import { placeTime, placeTimes } from "@/lib/travel/place-times"

/** Travel features 11, shared rule 5 and part 9. */

const at = (hour: number) => hour * 60
const day: DayHours = { start: at(8), end: at(22), step: 30, gap: 0 }
const span = (from: number, to: number) => ({ start: at(from), end: at(to) })

describe("the time a restaurant gets", () => {
  it("is lunch on a free day, and dinner once lunch is taken", () => {
    expect(placeTime("food", [], day)).toBe(at(12))
    expect(placeTime("food", [span(11.5, 12.5)], day)).toBe(at(18))
  })

  it("is the next free time after 6:00 PM with both taken, then any free time", () => {
    const meals = [span(12, 13), span(18, 19)]
    expect(placeTime("food", meals, day)).toBe(at(19))
    expect(placeTime("food", [...meals, span(19, 22)], day)).toBe(at(8))
    expect(placeTime("food", [span(8, 22)], day)).toBeNull()
  })

  it("is inside a day that ends at 5:00 PM", () => {
    const short = { ...day, end: at(17) }
    expect(placeTime("food", [], short)).toBe(at(12))
    expect(placeTime("food", [span(12, 13)], short)).toBe(at(8))
  })

  it("is 6:00 PM today at 3:00 PM, and never a time that has gone", () => {
    expect(placeTime("food", [], day, at(15))).toBe(at(18))
    expect(placeTime("food", [span(18, 22)], day, at(15))).toBe(at(15))
  })

  it("keeps the free minutes the trip asks for around a card", () => {
    expect(placeTime("food", [span(11, 12)], { ...day, gap: 15 })).toBe(at(18))
  })
})

it("gives a hotel no time and anything else the next free one", () => {
  expect(placeTime("hotel", [], day)).toBeNull()
  expect(placeTime("cafe", [span(8, 9)], day)).toBe(at(9))
  expect(placeTime(null, [], day, at(15))).toBe(at(15))
})

it("times several one after another", () => {
  expect(placeTimes(["food", "food", "cafe", "hotel", "cafe"], [], day)).toEqual([at(12), at(18), at(8), null, at(9)])
})
