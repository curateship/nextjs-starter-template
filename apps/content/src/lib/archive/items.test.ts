import { describe, expect, it } from "vitest"

import { BIN_DAYS, binGoneWords } from "@/lib/archive/items"

/** The Bin's rows say how long each thing has left (Polish/18 Part 6). */
describe("when a thing in the Bin goes for good", () => {
  const deleted = new Date(2099, 0, 1, 15, 0)
  const later = (days: number, hour = 9) => new Date(2099, 0, 1 + days, hour, 0)

  it("counts the days from the day it was deleted", () => {
    expect(binGoneWords(deleted.toISOString(), later(0, 16))).toBe(`Gone in ${BIN_DAYS} days`)
    expect(binGoneWords(deleted.toISOString(), later(BIN_DAYS - 12))).toBe("Gone in 12 days")
    expect(binGoneWords(deleted.toISOString(), later(BIN_DAYS - 2, 23))).toBe("Gone in 2 days")
  })

  it("says tomorrow the day before, whatever the hour, and today on its last day", () => {
    expect(binGoneWords(deleted.toISOString(), later(BIN_DAYS - 1, 1))).toBe("Gone tomorrow")
    expect(binGoneWords(deleted.toISOString(), later(BIN_DAYS - 1, 23))).toBe("Gone tomorrow")
    expect(binGoneWords(deleted.toISOString(), later(BIN_DAYS, 8))).toBe("Gone today")
  })

  it("still says today while the clean-up has not reached it, and nothing for a date it can't read", () => {
    expect(binGoneWords(deleted.toISOString(), later(BIN_DAYS + 3))).toBe("Gone today")
    expect(binGoneWords("")).toBeNull()
  })
})
