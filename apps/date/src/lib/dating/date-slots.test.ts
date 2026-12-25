import { describe, expect, it } from "vitest"

import { nextDayNamed, nextFreeSlots, offerWords, otherDayState, pickedTime, slotsInWords, weekOf, type DateSlot } from "./date-slots"
import { datingYouProblem, DEFAULT_DATING_YOU } from "./settings"

/** Task "features/14", Parts 1 to 4. 2099-01-01 is a Thursday. */
const TODAY = "2099-01-01"
const free = { freeEvenings: [4, 6], freeAfternoons: [] as number[], usualEveningTime: "", usualAfternoonTime: "" }
const [SAT, SUN, THU] = ["2099-01-03", "2099-01-04", "2099-01-08"]

describe("the times that are free", () => {
  it("offers two days, soonest first, never today, and seven days ahead at most", () => {
    expect(nextFreeSlots(free, TODAY, []).map((slot) => slot.day)).toEqual([SAT, THU])
    expect(nextFreeSlots({ ...free, freeEvenings: [4] }, TODAY, [])).toEqual([{ day: THU, part: "evening", time: "" }])
    expect(nextFreeSlots(free, TODAY, [{ day: SAT, part: "day" }, { day: THU, part: "evening" }])).toEqual([])
  })

  it("offers a day's afternoon first, its evening once that is taken, and never one day twice", () => {
    const both = { ...free, freeEvenings: [6], freeAfternoons: [6, 0], usualAfternoonTime: "15:00", usualEveningTime: "19:30" }
    expect(nextFreeSlots(both, TODAY, [])).toEqual([{ day: SAT, part: "afternoon", time: "15:00" }, { day: SUN, part: "afternoon", time: "15:00" }])
    expect(nextFreeSlots(both, TODAY, [{ day: SAT, part: "afternoon" }])[0]).toEqual({ day: SAT, part: "evening", time: "19:30" })
    expect(nextFreeSlots(both, TODAY, [{ day: SAT, part: "evening" }])[0]).toEqual({ day: SAT, part: "afternoon", time: "15:00" })
  })

  it("says them as before with evenings only, and with their part or time otherwise", () => {
    expect(offerWords([{ day: SAT, part: "evening", time: "" }, { day: THU, part: "evening", time: "" }])).toBe("these evenings: Saturday or Thursday")
    expect(offerWords([{ day: SAT, part: "afternoon", time: "15:00" }, { day: THU, part: "evening", time: "19:30" }])).toBe("these times: Saturday around 3 PM or Thursday around 7:30 PM")
    expect(offerWords([{ day: SAT, part: "afternoon", time: "" }, { day: THU, part: "evening", time: "" }])).toBe("these times: Saturday afternoon or Thursday evening")
  })

  it("takes a week from Monday to Sunday", () => {
    expect(weekOf(SUN)).toEqual(["2098-12-29", "2098-12-30", "2098-12-31", TODAY, "2099-01-02", SAT, SUN])
    expect(weekOf("2099-01-05")[0]).toBe("2099-01-05")
  })

  it("keeps a usual evening time in the evening and an afternoon one before it", () => {
    expect(datingYouProblem({ ...DEFAULT_DATING_YOU, usualEveningTime: "19:30", usualAfternoonTime: "15:00" })).toBeNull()
    expect(datingYouProblem({ ...DEFAULT_DATING_YOU, usualEveningTime: "15:00" })).toContain("4:00 PM or later")
    expect(datingYouProblem({ ...DEFAULT_DATING_YOU, usualAfternoonTime: "17:00" })).toContain("before 4:00 PM")
  })
})

describe("what a message that went offers", () => {
  const drafted: DateSlot[] = [{ day: SAT, part: "afternoon", time: "15:00" }, { day: THU, part: "evening", time: "19:30" }]

  it("keeps the draft's times that still stand, and drops the ones the member took out", () => {
    expect(slotsInWords("Saturday around 3 PM or Thursday around 7:30 PM?", TODAY, drafted, true)).toEqual(drafted)
    expect(slotsInWords("How about Thu around 7:30?", TODAY, drafted, false)).toEqual([drafted[1]])
  })

  it("follows a time the member changed, and forgets one that is not in their words", () => {
    expect(slotsInWords("Saturday around 5 or Thursday?", TODAY, drafted, false).map((slot) => slot.time)).toEqual(["17:00", ""])
    // The AI may write a time in letters. Its own draft still offers that time.
    expect(slotsInWords("Saturday around three?", TODAY, drafted, true)[0].time).toBe("15:00")
    expect(slotsInWords("Saturday around four?", TODAY, drafted, false)[0].time).toBe("")
  })

  it("reads another day the member named as the whole of it, and no number that is not a time", () => {
    expect(slotsInWords("Sunday at 8pm? 2 for 1 there", TODAY, drafted, false)).toEqual([{ day: SUN, part: "day", time: "20:00" }])
    expect(slotsInWords("Friday then, there are 2 of us", TODAY, [], false)).toEqual([{ day: "2099-01-02", part: "day", time: "" }])
    expect(slotsInWords("Sounds good", TODAY, drafted, false)).toEqual([])
  })

  it("reads a drafted day that passed before the message went as the next one of that name", () => {
    expect(slotsInWords("Saturday?", "2099-01-05", [drafted[0]], true)).toEqual([{ day: "2099-01-10", part: "day", time: "" }])
  })
})

describe("what they picked", () => {
  const slot: DateSlot = { day: THU, part: "evening", time: "19:30" }

  it("takes the hour in their line, then the offered one, then a usual start", () => {
    expect(pickedTime(slot, "Thursday works, 8?", "20:00")).toBe("20:00")
    expect(pickedTime(slot, "Thursday at half eight", "20:30")).toBe("20:30")
    expect(pickedTime(slot, "Thursday works", "20:00")).toBe("19:30")
    expect(pickedTime(slot, "Thursday, 8 works", "20:45")).toBe("19:30")
    expect(pickedTime({ ...slot, time: "" }, "Thursday works", "")).toBe("19:00")
    expect(pickedTime({ day: SAT, part: "afternoon", time: "" }, "Saturday works", "")).toBe("15:00")
  })

  it("finds the next day of a name, and none for what is no weekday", () => {
    expect(nextDayNamed("friday", TODAY)).toBe("2099-01-02")
    expect(nextDayNamed("Thursday", TODAY)).toBe(THU)
    expect(nextDayNamed("soon", TODAY)).toBeNull()
  })
})

it("says where another day stands, and never offers a third round", () => {
  const at = new Date("2099-01-01T12:00:00Z")
  expect(otherDayState({ otherDayAt: null, otherDayOfferedAt: null, otherDayRounds: 1 })).toBe("none")
  expect(otherDayState({ otherDayAt: at, otherDayOfferedAt: null, otherDayRounds: 1 })).toBe("asks")
  expect(otherDayState({ otherDayAt: at, otherDayOfferedAt: at, otherDayRounds: 2 })).toBe("offered")
  expect(otherDayState({ otherDayAt: at, otherDayOfferedAt: null, otherDayRounds: 2 })).toBe("waits")
})
