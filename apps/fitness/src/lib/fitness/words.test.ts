import { describe, expect, it } from "vitest"

import { formatDay, formatShortDay, todayIn } from "@/lib/fitness/dates"
import { formatLength, lengthForBox, readLength } from "@/lib/fitness/lengths"
import { formatWeight, fromKg, weightForBox } from "@/lib/fitness/weights"
import { planWords, restWords, setWords } from "@/lib/fitness/words"

describe("how a set reads", () => {
  it("is the weight and the reps", () => {
    expect(setWords({ weightKg: 33, reps: 4 }, "kg")).toBe("33 kg × 4")
    expect(setWords({ weightKg: 60, reps: 8 }, "lb")).toBe("132.3 lb × 8")
  })

  it("says bodyweight, what was added, or a count with no weight", () => {
    expect(setWords({ weightKg: 0, reps: 12 }, "kg", true)).toBe("Bodyweight × 12")
    expect(setWords({ weightKg: 10, reps: 12 }, "kg", true)).toBe("+10 kg × 12")
    expect(setWords({ weightKg: 0, reps: 30 }, "kg", false, "seconds")).toBe("30 seconds")
  })
})

describe("how a rest and a plan read", () => {
  it("is minutes and seconds, or None", () => {
    expect([180, 90, 45, 0].map(restWords)).toEqual(["3:00", "1:30", "0:45", "None"])
  })

  it("gives the weight only when there is one", () => {
    const plan = { sets: 4, reps: 8, repsMin: null, repsMax: null }
    expect(planWords({ ...plan, weightKg: 60 }, "kg")).toBe("4 × 8 at 60 kg")
    expect(planWords({ ...plan, weightKg: 0 }, "kg")).toBe("4 × 8")
    expect(planWords({ ...plan, repsMin: 8, repsMax: 12 }, "kg", false, "reps")).toBe("4 × 8 to 12 reps")
    expect(planWords(plan, "kg", false, "seconds")).toBe("4 × 8 seconds")
  })
})

describe("dates and totals", () => {
  it("name the year only when it isn't this one", () => {
    const year = Number(todayIn().slice(0, 4))
    expect(formatDay(`${year}-10-19`)).not.toContain(String(year))
    expect(formatDay(`${year - 1}-10-19`)).toMatch(new RegExp(`, Oct 19, ${year - 1}$`))
    expect(formatShortDay(`${year + 1}-10-19`)).toBe(`Oct 19, ${year + 1}`)
  })

  it("have commas on screen and none in a box", () => {
    expect(formatWeight(12345, "kg")).toBe("12,345 kg")
    expect(weightForBox(12345)).toBe("12345")
  })

  it("keep a quarter plate whole in a box, and one decimal otherwise", () => {
    expect(weightForBox(61.25)).toBe("61.25")
    expect(weightForBox(fromKg(100, "lb"))).toBe("220.5")
  })
})

describe("heights and measurements", () => {
  it("read in the person's own unit", () => {
    expect(formatLength(172, "kg", "height")).toBe("172 cm")
    expect(formatLength(172.72, "lb", "height")).toBe("5′ 8″")
    expect(formatLength(81.5, "kg")).toBe("81.5 cm")
    expect(formatLength(81.5, "lb")).toBe("32.1 in")
  })

  it("never round a height to twelve inches", () => {
    expect(formatLength(182.5, "lb", "height")).toBe("6′ 0″")
  })

  it("take a height typed any usual way, and refuse nonsense", () => {
    for (const text of ["5′ 8″", "5'8", "5 8", "5 ft 8 in", "68"]) {
      expect(readLength(text, "lb", "height")).toBeCloseTo(172.72)
    }
    expect(readLength("5' 14", "lb", "height")).toBeNull()
    expect(readLength("tall", "lb", "height")).toBeNull()
    expect(readLength("172", "kg", "height")).toBe(172)
    expect(readLength(lengthForBox(81.28, "lb", "girth"), "lb", "girth")).toBeCloseTo(81.28)
  })
})
