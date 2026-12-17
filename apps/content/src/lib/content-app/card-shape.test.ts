import { describe, expect, it } from "vitest"

import { cardMaxWidth, cardPictureSize, CARD_PICTURE_REM, shapeRatio } from "./card-shape"

// Tyler, 28 Nov 2026: "fixed height and relative width for the items so that we can identify vertical, horizontal or square better".
describe("a Content card's shape", () => {
  it("is one height, as wide as the item's shape", () => {
    expect(cardPictureSize("9:16")).toEqual({ width: "10.395rem", maxWidth: "100%", aspectRatio: "0.5625" })
    expect(cardPictureSize("1:1")).toEqual({ width: `${CARD_PICTURE_REM}rem`, maxWidth: "100%", aspectRatio: "1" })
    expect(cardPictureSize("16:9").width).toBe("32.853rem")
    expect(cardPictureSize("4:5").width).toBe("14.784rem")
  })

  it("is a square when the shape is missing or unreadable, and held between 9:16 and 16:9", () => {
    expect(shapeRatio("")).toBe(1)
    expect(shapeRatio(null)).toBe(1)
    expect(shapeRatio("wide")).toBe(1)
    expect(shapeRatio("0:9")).toBe(1)
    expect(shapeRatio("1:4")).toBe(9 / 16)
    expect(shapeRatio("32:9")).toBe(16 / 9)
    expect(shapeRatio("1920x1080")).toBe(16 / 9)
  })

  it("gives every shape one height, a wide card's at a quarter of the row", () => {
    // Tyler, 16 Dec 2026: "make vertical the same height as horizontal".
    const height = "clamp(9rem, ((100% - 2.25rem) / 4 - 0.75rem) * 0.5625, 18.48rem)"
    expect(cardMaxWidth("16:9")).toBe(`min(100%, calc(${height} * 1.7778 + 0.75rem))`)
    expect(cardMaxWidth("9:16")).toBe(`min(100%, calc(${height} * 0.5625 + 0.75rem))`)
    expect(cardMaxWidth("1:1")).toBe(`min(100%, calc(${height} * 1 + 0.75rem))`)
  })
})
