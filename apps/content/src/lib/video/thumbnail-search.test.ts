import { describe, expect, it } from "vitest"

import { readThumbnailSearch } from "@/lib/video/thumbnail-search"

describe("the Thumbnail editor's address", () => {
  it("keeps the player bar's frame and shape with their video", () => {
    expect(readThumbnailSearch({ video: "v1", frame: "37250", shape: "tall" })).toEqual({ video: "v1", frame: 37250, shape: "tall" })
  })

  it("drops a frame with no video, no shape, or a bad number", () => {
    expect(readThumbnailSearch({ frame: 100, shape: "wide" })).toEqual({})
    expect(readThumbnailSearch({ video: "v1", frame: 100 })).toEqual({ video: "v1" })
    expect(readThumbnailSearch({ video: "v1", frame: "-5", shape: "wide" })).toEqual({ video: "v1" })
    expect(readThumbnailSearch({ video: "v1", frame: "1.5", shape: "square" })).toEqual({ video: "v1" })
  })
})
