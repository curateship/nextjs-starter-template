import { beforeAll, describe, expect, it } from "vitest"

/**
 * The list's words in Toronto. The time zone is set before the formatters are
 * made, so the module is loaded after it.
 */
let mediaDayWords: typeof import("@/lib/video/media-layout").mediaDayWords
beforeAll(async () => {
  process.env.TZ = "America/Toronto"
  ;({ mediaDayWords } = await import("@/lib/video/media-layout"))
})

const ADDED = "2026-12-05T17:33:00.000Z"

describe("mediaDayWords", () => {
  // DJI_20261204200000: 8pm on Dec 4 in Toronto, written by the drone as 1am Dec 5 UTC.
  it("reads a camera's UTC moment as the day it was where the viewer is", () => {
    expect(mediaDayWords({ recorded_on: null, recorded_at: "2026-12-05T01:00:00.000Z", created_at: ADDED })).toBe("Recorded Dec 4, 2026")
  })

  it("reads a day the camera wrote in local time as written", () => {
    expect(mediaDayWords({ recorded_on: "2026-12-04", recorded_at: null, created_at: ADDED })).toBe("Recorded Dec 4, 2026")
  })

  it("says Added and the upload day for a file that says nothing", () => {
    expect(mediaDayWords({ recorded_on: null, recorded_at: null, created_at: ADDED })).toBe("Added Dec 5, 2026")
  })
})
