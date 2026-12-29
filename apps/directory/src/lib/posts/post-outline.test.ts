import { describe, expect, it } from "vitest"

import { sectionMove } from "@/lib/posts/post-outline"

// 0 words, 1 A, 2 card, 3 A1, 4 words, 5 B, 6 table, 7 C
const headings = [
  { index: 1, level: 2 },
  { index: 3, level: 3 },
  { index: 5, level: 2 },
  { index: 7, level: 2 },
]

describe("sectionMove", () => {
  it("takes the smaller headings and every block under the heading with it", () => {
    expect(sectionMove(headings, 0, 2, 8)).toEqual({ start: 1, end: 5, before: 7 })
    expect(sectionMove(headings, 0, 3, 8)).toEqual({ start: 1, end: 5, before: 8 })
  })

  it("goes in front of the heading it is dropped on when moving up", () => {
    expect(sectionMove(headings, 3, 0, 8)).toEqual({ start: 7, end: 8, before: 1 })
    expect(sectionMove(headings, 2, 1, 8)).toEqual({ start: 5, end: 7, before: 3 })
  })

  it("moves nothing on itself, inside itself, or past the list", () => {
    expect(sectionMove(headings, 0, 0, 8)).toBeNull()
    expect(sectionMove(headings, 0, 1, 8)).toBeNull()
    expect(sectionMove(headings, 0, 9, 8)).toBeNull()
  })
})
