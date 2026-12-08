import { describe, expect, it } from "vitest"

import { movePreviewTimestamps } from "./preview-timestamps"

const WORDS = ["A walk up Yonge Street.", "", "Timestamps", "00:00 Union Station", "02:36 CAA Theatre", "58:10 Bloor", "", "Thanks for watching."].join("\n")

describe("Timestamps moving with the preview", () => {
  it("heads the list with Highlights once the preview is 10 seconds, and moves every other time", () => {
    expect(movePreviewTimestamps(WORDS, 0, 15_000).split("\n")).toEqual([
      "A walk up Yonge Street.",
      "",
      "Timestamps",
      "00:00 Highlights",
      "00:15 Union Station",
      "02:51 CAA Theatre",
      "58:25 Bloor",
      "",
      "Thanks for watching.",
    ])
  })

  it("keeps the first line at 00:00 while the preview is under 10 seconds", () => {
    expect(movePreviewTimestamps(WORDS, 0, 3_000).split("\n").slice(3, 6)).toEqual([
      "00:00 Union Station",
      "02:39 CAA Theatre",
      "58:13 Bloor",
    ])
  })

  it("comes back exactly, through a short preview and a long one", () => {
    const grown = movePreviewTimestamps(movePreviewTimestamps(WORDS, 0, 3_000), 3_000, 12_000)
    expect(grown).toBe(movePreviewTimestamps(WORDS, 0, 12_000))
    expect(movePreviewTimestamps(grown, 12_000, 0)).toBe(WORDS)
  })

  it("adds hours past an hour and keeps the line's own style", () => {
    expect(movePreviewTimestamps("0:00 Start\n59:55 End", 0, 15_000)).toBe("0:00 Highlights\n0:15 Start\n1:00:10 End")
  })

  it("leaves words with no Timestamps alone", () => {
    expect(movePreviewTimestamps("Just words.\nAt 5:00 we turn.", 0, 15_000)).toBe("Just words.\nAt 5:00 we turn.")
  })
})
