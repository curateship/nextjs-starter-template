import { describe, expect, it } from "vitest"

import { clipsUsingWords, lengthAndSize } from "./media-layout"

describe("a Media row's length and size (Polish/14 Part 26)", () => {
  it("puts the length before the size when the worker has read it", () => {
    expect(lengthAndSize({ file_size: 1_420_000_000, duration_ms: 252_000 })).toMatch(/^4:12 · /)
    expect(lengthAndSize({ file_size: 1_420_000_000 })).not.toContain(":")
  })
})

describe("how many clips a delete window says use a file (Polish/14 Parts 22 and 24)", () => {
  it("counts them, and says nothing about clips when none use it", () => {
    expect(clipsUsingWords(3, "it")).toBe(" 3 clips in this video use it.")
    expect(clipsUsingWords(1, "them")).toBe(" 1 clip in this video uses them.")
    expect(clipsUsingWords(0, "it")).toBe("")
    expect(clipsUsingWords(undefined, "it")).toBe("")
  })
})
