import { describe, expect, it } from "vitest"

import { CARD_COLUMNS, shapeRatio } from "./card-shape"

describe("a Content card's shape", () => {
  it("is a square when the shape is missing or unreadable, and held between 9:16 and 16:9", () => {
    expect(shapeRatio("4:5")).toBe(0.8)
    expect(shapeRatio("")).toBe(1)
    expect(shapeRatio(null)).toBe(1)
    expect(shapeRatio("wide")).toBe(1)
    expect(shapeRatio("0:9")).toBe(1)
    expect(shapeRatio("1:4")).toBe(9 / 16)
    expect(shapeRatio("32:9")).toBe(16 / 9)
    expect(shapeRatio("1920x1080")).toBe(16 / 9)
  })
})

describe("the grid's columns", () => {
  it("keeps five cards in their row at every width of a wide panel, and never flips back and forth on the way down", () => {
    // Tyler, 20 Dec 2026: "when I resize the middle panel. All the items started flashing".
    const REM = 16
    const [, least, taken, most] = /max\(([\d.]+)rem, \(100% - ([\d.]+)rem\) \/ (\d+)\)/.exec(CARD_COLUMNS) ?? []
    const across = (row: number) => {
      // The browser may round a card up to its next 1/64 of a pixel.
      const card = Math.ceil(Math.max(Number(least) * REM, (row - Number(taken) * REM) / Number(most)) * 64) / 64
      return Math.floor((row + 0.75 * REM) / (card + 0.75 * REM))
    }
    for (let row = 1100; row <= 2400; row++) expect(across(row)).toBe(5)
    for (let row = 300; row < 1100; row++) expect(across(row + 1)).toBeGreaterThanOrEqual(across(row))
  })
})
