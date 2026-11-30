import { describe, expect, it } from "vitest"

import { readTallyTime } from "./remembered-time"

describe("reading the kept time back", () => {
  it("reads All time, a preset and custom days", () => {
    expect(readTallyTime("all")).toEqual({ since: null })
    expect(readTallyTime("3m")).toEqual({ since: "3m" })
    expect(readTallyTime("2026-11-01..2026-11-15")).toEqual({ range: { from: "2026-11-01", to: "2026-11-15" } })
  })

  it("reads anything else, or nothing kept, as All time", () => {
    expect(readTallyTime(null)).toEqual({ since: null })
    expect(readTallyTime("2 weeks")).toEqual({ since: null })
    expect(readTallyTime("2026-02-30..2026-03-01")).toEqual({ since: null })
  })
})
