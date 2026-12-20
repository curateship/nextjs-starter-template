import { describe, expect, it } from "vitest"

import { fitWordsBox, refitWords, resizedWordsBox, type WordsRuler } from "@/lib/video/thumbnail-words-box"
import { newTextLayer, tallFromWide, thumbnailLayersSchema, THUMBNAIL_SIZES, type ThumbnailText } from "@/lib/video/thumbnails"

const WIDE = THUMBNAIL_SIZES.wide
// Every letter half the size wide, wrapped anywhere: enough to see what the box does with a measurement.
const ruler: WordsRuler = (layer, limit) => {
  const lines = layer.text.split("\n").map((line) => line.length * layer.fontSize * 0.5)
  return { width: Math.min(limit, Math.max(...lines)), lines: lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line / limit)), 0) }
}
const fresh = (extra: Partial<ThumbnailText> = {}): ThumbnailText => ({ ...newTextLayer("wide", []), id: "w", ...extra })
const old = (extra: Partial<ThumbnailText> = {}) => {
  const { sizing: _sizing, ...layer } = fresh(extra)
  return layer as ThumbnailText
}
/** Where a point of the box is on the board, in pixels, after its turn. */
function corner(layer: ThumbnailText, across: number, down: number) {
  const angle = ((layer.rotation ?? 0) * Math.PI) / 180
  const x = (across - 0.5) * layer.width * WIDE.width
  const y = (down - 0.5) * layer.height * WIDE.height
  return {
    x: (layer.x + layer.width / 2) * WIDE.width + x * Math.cos(angle) - y * Math.sin(angle),
    y: (layer.y + layer.height / 2) * WIDE.height + x * Math.sin(angle) + y * Math.cos(angle),
  }
}

describe("a words layer's box", () => {
  it("hugs its words and saves", () => {
    const layer = fitWordsBox(fresh(), WIDE, ruler)
    // Nine letters at 60 pixels are 540 across, with a few spare, and one line is 139 tall.
    expect(layer.width * WIDE.width).toBeGreaterThan(540)
    expect(layer.width * WIDE.width).toBeLessThan(555)
    expect(layer.height * WIDE.height).toBeCloseTo(139.2, 3)
    expect(layer).toMatchObject({ x: expect.closeTo(0.05, 9), y: expect.closeTo(0.55, 9) })
    expect(thumbnailLayersSchema.parse([layer])).toEqual([layer])
  })

  it("grows to nine tenths of the board, then gets taller", () => {
    const layer = fitWordsBox(fresh({ text: "A".repeat(40) }), WIDE, ruler)
    expect(layer.width).toBe(0.9)
    expect(layer.height * WIDE.height).toBeCloseTo(139.2 * 3, 3)
  })

  it.each([
    ["left", 0, 0],
    ["center", 0.5, 0],
    ["right", 1, 0],
    ["left", 0, 20],
    ["center", 0.5, -35],
    ["right", 1, 70],
  ] as const)("holds the words still when lined up %s, tilt and all", (align, share, rotation) => {
    const before = fresh({ align, rotation, x: 0.2, y: 0.3 })
    const after = fitWordsBox(before, WIDE, ruler)
    expect(after.width).toBeLessThan(before.width)
    expect(corner(after, share, 0).x).toBeCloseTo(corner(before, share, 0).x, 6)
    expect(corner(after, share, 0).y).toBeCloseTo(corner(before, share, 0).y, 6)
  })

  it("keeps a width set by hand and fits the height to it", () => {
    const start = fitWordsBox(fresh({ text: "A".repeat(20) }), WIDE, ruler)
    const dragged = { ...start, ...resizedWordsBox(start, { width: 0.5, height: start.height }, WIDE), sizing: "own" as const }
    const [fitted] = refitWords([start], [dragged], WIDE, ruler) as ThumbnailText[]
    expect(fitted.width).toBe(0.5)
    expect(fitted.height * WIDE.height).toBeCloseTo(139.2 * 2, 3)
    const [typed] = refitWords([fitted], [{ ...fitted, text: "A" }], WIDE, ruler) as ThumbnailText[]
    expect(typed.width).toBe(0.5)
    expect(typed.height * WIDE.height).toBeCloseTo(139.2, 3)
  })

  it("leaves an older layer alone until its words change, then keeps the width of one that wraps", () => {
    const loose = old()
    const moved = [{ ...loose, x: 0.2, color: "#ff0000" }]
    expect(refitWords([loose], moved, WIDE, ruler)).toBe(moved)
    expect(refitWords([loose], [{ ...loose, text: "HI" }], WIDE, ruler)[0]).toMatchObject({ sizing: "words" })
    const wrapping = old({ text: "A".repeat(20), width: 0.5 })
    expect(refitWords([wrapping], [{ ...wrapping, fontSize: 130 }], WIDE, ruler)[0]).toMatchObject({ sizing: "own", width: 0.5 })
  })

  it("fits long words again on a tall cover, so the next layer sits under them", () => {
    const tall = THUMBNAIL_SIZES.tall
    const long = fitWordsBox(fresh({ id: "a", text: "A".repeat(18), y: 0.1 }), WIDE, ruler)
    const below = fitWordsBox(fresh({ id: "b", y: 0.6 }), WIDE, ruler)
    const [a, b] = tallFromWide([long, below], (layer) => fitWordsBox(layer, tall, ruler))
    expect(a.height * tall.height).toBeCloseTo(139.2 * 2, 3)
    expect(a.y + a.height).toBeLessThan(b.y)
  })
})
