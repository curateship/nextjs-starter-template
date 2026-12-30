import { describe, expect, it } from "vitest"

import { bareNightsLine, hotelsByNight, mostNights, stayWords, takenNightLine } from "@/lib/travel/hotel-nights"

/** Travel features 11, parts 10 and 17. */

const types = new Map([["hotel", { builtin: "hotel" as const }], ["sight", { builtin: "sight" as const }]])
const stay = (title: string, day: number | null, nights: number | null, typeId = "hotel") => ({ title, day, nights, typeId })

describe("the hotel of each night", () => {
  it("covers a stay's nights, one when none is typed, and none on the last day or from Ideas", () => {
    expect(hotelsByNight(6, [stay("Nishi", 1, 3), stay("Inn", 5, null), stay("Idea", null, 2), stay("Shrine", 4, null, "sight")], types)).toEqual([
      "Nishi", "Nishi", "Nishi", null, "Inn",
    ])
    expect(hotelsByNight(1, [], types)).toEqual([])
  })

  it("names the first night a new stay would share", () => {
    const hotels = [null, null, null, null, "Hotel Nishi", null]
    expect(takenNightLine(hotels, 4, 3)).toBe("Day 5 already has Hotel Nishi")
    expect(takenNightLine(hotels, 3, 2)).toBeNull()
  })

  it("says which nights have none, joining three or more in a row", () => {
    expect(bareNightsLine(["A", "A", "A", null, null])).toBe("No hotel yet for the nights of Day 4 and Day 5.")
    expect(bareNightsLine([null, "A", null, null, null])).toBe("No hotel yet for the nights of Day 1 and Days 3 to 5.")
    expect(bareNightsLine(["A", null])).toBe("No hotel yet for the night of Day 2.")
    expect(bareNightsLine(["A", "B"])).toBeNull()
    expect(bareNightsLine([])).toBeNull()
  })

  it("goes up to the trip's last night, and reads as days and nights", () => {
    expect([mostNights(6, 1), mostNights(6, 5), mostNights(6, 6)]).toEqual([5, 1, 1])
    expect([stayWords(1, 3), stayWords(4, 1)]).toEqual(["Days 1 to 3 · 3 nights", "Day 4 · 1 night"])
  })
})
