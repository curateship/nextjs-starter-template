import { describe, expect, it } from "vitest"

import {
  nextOpenHouse,
  nextViewingTime,
  openHouseProblem,
  openHousesProblem,
  touchedViewings,
  viewingsNotEmailedWords,
  viewingTimeProblem,
  viewingTimesProblem,
  type EditableViewingTime,
} from "@/lib/real-estate/real-estate-times"

/** The times window's rules (task polish/18, Parts 1, 8 and 32). */

const TODAY = "2099-01-05"
const SATURDAY = "2099-01-10"
const openHouse = { day: SATURDAY, starts: "14:00", ends: "16:00" }
const viewing = { day: SATURDAY, starts: "18:00", minutes: 30, places: 1 }

describe("what is wrong with a time", () => {
  it("names the box of an open house", () => {
    expect(openHouseProblem(openHouse, TODAY)).toBeNull()
    expect(openHouseProblem({ ...openHouse, day: "" }, TODAY)?.box).toBe("day")
    expect(openHouseProblem({ ...openHouse, day: "2999-01-10" }, TODAY)?.box).toBe("day")
    expect(openHouseProblem({ ...openHouse, starts: "" }, TODAY)?.box).toBe("starts")
    expect(openHouseProblem({ ...openHouse, ends: "" }, TODAY)?.box).toBe("ends")
    expect(openHouseProblem({ ...openHouse, ends: "14:00" }, TODAY)?.box).toBe("ends")
  })

  it("names the box of a viewing time", () => {
    expect(viewingTimeProblem(viewing, TODAY)).toBeNull()
    expect(viewingTimeProblem({ ...viewing, day: "" }, TODAY)?.box).toBe("day")
    expect(viewingTimeProblem({ ...viewing, starts: "" }, TODAY)?.box).toBe("starts")
    expect(viewingTimeProblem({ ...viewing, starts: "23:45" }, TODAY)?.box).toBe("starts")
    // One that ends as the day does is fine.
    expect(viewingTimeProblem({ ...viewing, starts: "23:30" }, TODAY)).toBeNull()
    expect(viewingTimeProblem({ ...viewing, places: 0 }, TODAY)?.box).toBe("places")
    expect(viewingTimeProblem({ ...viewing, places: 21 }, TODAY)?.box).toBe("places")
  })

  it("names the time in a list", () => {
    expect(openHousesProblem([openHouse, { ...openHouse, day: "" }], TODAY)).toBe("Open house 2: Pick a day.")
    expect(viewingTimesProblem([viewing, viewing, { ...viewing, starts: "" }], TODAY)).toBe(
      "Viewing time 3: Add when it starts."
    )
  })
})

describe("what a new time starts as", () => {
  it("takes the last open house's hours and no day", () => {
    expect(nextOpenHouse(undefined)).toEqual({ day: "", starts: "14:00", ends: "16:00" })
    expect(nextOpenHouse({ day: SATURDAY, starts: "11:00", ends: "13:00" })).toEqual({ day: "", starts: "11:00", ends: "13:00" })
  })

  it("starts a viewing when the last one ends, on the same day", () => {
    expect(nextViewingTime(undefined)).toEqual({ day: "", starts: "18:00", minutes: 30 })
    expect(nextViewingTime(viewing)).toEqual({ day: SATURDAY, starts: "18:30", minutes: 30 })
    expect(nextViewingTime({ ...viewing, starts: "09:45", minutes: 45 }).starts).toBe("10:30")
  })

  it("keeps the last start when the next one would run past midnight", () => {
    expect(nextViewingTime({ ...viewing, starts: "23:00" }).starts).toBe("23:30")
    expect(nextViewingTime({ ...viewing, starts: "23:15" }).starts).toBe("23:15")
    expect(nextViewingTime({ ...viewing, starts: "23:30" }).starts).toBe("23:30")
  })

  it("starts from the usual time after a row with no start", () => {
    expect(nextViewingTime({ ...viewing, starts: "" })).toEqual({ day: SATURDAY, starts: "18:00", minutes: 30 })
  })
})

describe("which booked times a save touches", () => {
  const booked = (id: string, count: number, starts = "18:00"): EditableViewingTime => ({ ...viewing, id, starts, booked: count })

  it("finds the ones moved or removed, and nothing else", () => {
    const before = [booked("moves", 3), booked("goes", 1, "19:00"), booked("longer", 2, "20:00"), booked("nobody", 0, "21:00")]
    const touched = touchedViewings(before, [
      { ...viewing, id: "moves", day: "2099-01-11" },
      { ...viewing, id: "longer", starts: "20:00", minutes: 60, places: 4 },
      { ...viewing, starts: "22:00" },
    ])
    expect(touched).toEqual([
      { id: "moves", was: "Sat, Jan 10, 6 PM", now: "Sun, Jan 11, 6 PM", booked: 3 },
      { id: "goes", was: "Sat, Jan 10, 7 PM", now: null, booked: 1 },
    ])
  })

  it("names who was not emailed, and counts the rest of a long list", () => {
    expect(viewingsNotEmailedWords(["a@x.test"])).toBe(
      "The times are saved, but the email did not go to a@x.test. Tell them yourself."
    )
    const seven = Array.from({ length: 7 }, (_, index) => `p${index}@x.test`)
    expect(viewingsNotEmailedWords(seven)).toContain("p4@x.test and 2 more")
    expect(viewingsNotEmailedWords(seven)).not.toContain("p5@x.test")
  })
})
