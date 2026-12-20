import { describe, expect, it } from "vitest"

import { searchEmoji, withRecentEmoji } from "@/lib/video/emoji-list"
import {
  deletePicked,
  nudgeLayers,
  pasteLayers,
  resizeFromCorner,
  snapCornerResize,
  snapGroupMove,
  tiltToward,
  withArrowEnd,
} from "@/lib/video/thumbnail-board-moves"
import {
  carryMarks,
  newShapeLayer,
  newTextLayer,
  tallFromWide,
  textStyleOf,
  THUMBNAIL_LAYER_MAX,
  THUMBNAIL_SIZES,
  withTextLook,
  withTextStyle,
  type ThumbnailLayer,
} from "@/lib/video/thumbnails"

const WIDE = THUMBNAIL_SIZES.wide
const BOARD = { width: 960, height: 540 }

describe("snap lines", () => {
  it("lands a layer dragged near the middle exactly on it, and leaves it free with Cmd", () => {
    const box = { x: 0.1, y: 0.1, width: 0.2, height: 0.2 }
    // Its middle dragged to 0.503 across: within 6 screen pixels of the board's middle.
    const snapped = snapGroupMove({ starts: [box], dx: 0.303, dy: 0, others: [], boardPx: BOARD, free: false })
    expect(box.x + snapped.shiftX + box.width / 2).toBeCloseTo(0.5, 6)
    expect(snapped.lines).toContainEqual({ axis: "x", at: 0.5 })
    const free = snapGroupMove({ starts: [box], dx: 0.303, dy: 0, others: [], boardPx: BOARD, free: true })
    expect(free.shiftX).toBe(0.303)
    expect(free.lines).toEqual([])
  })

  it("lets a layer still be pushed half off the board", () => {
    const box = { x: 0.1, y: 0.1, width: 0.4, height: 0.2 }
    const moved = snapGroupMove({ starts: [box], dx: 0.75, dy: 0.17, others: [], boardPx: BOARD, free: false })
    expect(box.x + moved.shiftX).toBeCloseTo(0.85, 6)
  })

  it.each([
    ["right", 1, 0],
    ["left", -1, 0],
    ["down", 0, 1],
    ["up", 0, -1],
  ])("keeps a layer dragged %s off the board within the snap's pull of the hand", (_name, across, down) => {
    const box = { x: 0.05, y: 0.3, width: 0.9, height: 0.4 }
    const others = [{ x: 0.6, y: 0.7, width: 0.2, height: 0.1 }]
    for (let px = 0; px <= 900; px += 1) {
      const dx = (across * px) / BOARD.width
      const dy = (down * px) / BOARD.height
      const moved = snapGroupMove({ starts: [box], dx, dy, others, boardPx: BOARD, free: false })
      expect(Math.abs(moved.shiftX - dx) * BOARD.width).toBeLessThanOrEqual(6.001)
      expect(Math.abs(moved.shiftY - dy) * BOARD.height).toBeLessThanOrEqual(6.001)
    }
  })

  it("snaps a layer hanging off the right edge to another layer, where the line is drawn", () => {
    const box = { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }
    const other = { x: 0.6, y: 0.6, width: 0.2, height: 0.2 }
    const moved = snapGroupMove({ starts: [box], dx: 0.503, dy: 0, others: [other], boardPx: BOARD, free: false })
    expect(box.x + moved.shiftX).toBeCloseTo(0.6, 6)
    expect(moved.lines).toContainEqual({ axis: "x", at: 0.6 })
  })

  it("snaps a straight layer's corner to another layer's edge while resizing", () => {
    const other = { x: 0.6, y: 0.6, width: 0.2, height: 0.2 }
    const result = snapCornerResize({ start: { x: 0.1, y: 0.1, width: 0.3, height: 0.3 }, dx: 0.198, dy: 0, others: [other], boardPx: BOARD, free: false })
    expect(result.box.x + result.box.width).toBeCloseTo(0.6, 6)
  })
})

describe("tilt", () => {
  it("points from the middle at the hand, steps by 15 with Shift, and settles on 0 near straight", () => {
    const box = { x: 0.4, y: 0.4, width: 0.2, height: 0.2 }
    // Straight right of the middle is a quarter turn.
    expect(tiltToward(box, 0.9, 0.5, WIDE, false)).toBe(90)
    expect(tiltToward(box, 0.5, 0.1, WIDE, false)).toBe(0)
    expect(tiltToward(box, 0.505, 0.1, WIDE, false)).toBe(0)
    expect(tiltToward(box, 0.6, 0.1, WIDE, true) % 15).toBe(0)
  })

  it("grows a tilted layer along its own sides and keeps its far corner still", () => {
    const start = { x: 0.4, y: 0.4, width: 0.2, height: 0.2 }
    const straight = resizeFromCorner(start, 0, 0.1, 0, WIDE)
    expect(straight).toMatchObject({ x: 0.4, y: 0.4 })
    expect(straight.width).toBeCloseTo(0.3, 6)
    // Turned a quarter clockwise, its corner dot is bottom-left on screen, and a move left grows its height.
    const turned = resizeFromCorner(start, 90, -0.1, 0, WIDE)
    expect(turned.width).toBeCloseTo(0.2, 6)
    expect(turned.height).toBeCloseTo(0.2 + (0.1 * WIDE.width) / WIDE.height, 6)
  })
})

describe("an arrow's ends", () => {
  it("moves the pulled end anywhere and keeps the other where it was", () => {
    const arrow = { ...newShapeLayer("arrow", []), x: 0.2, y: 0.2, width: 0.2, height: 0.2, fromX: 0, fromY: 1, toX: 1, toY: 0 }
    const pulled = withArrowEnd(arrow, "tip", 0.1, 0.9)
    // The tail stayed at 0.2, 0.4.
    expect(pulled.x + pulled.fromX * pulled.width).toBeCloseTo(0.2, 6)
    expect(pulled.y + pulled.fromY * pulled.height).toBeCloseTo(0.4, 6)
    expect(pulled.x + pulled.toX * pulled.width).toBeCloseTo(0.1, 6)
    expect(pulled.y + pulled.toY * pulled.height).toBeCloseTo(0.9, 6)
  })

  it("keeps a flat arrow's box at least 0.02 tall", () => {
    const arrow = newShapeLayer("arrow", [])
    const flat = withArrowEnd(withArrowEnd(arrow, "tail", 0.2, 0.5), "tip", 0.8, 0.5)
    expect(flat.height).toBeGreaterThanOrEqual(0.02)
  })
})

describe("keys", () => {
  const words = { ...newTextLayer("wide", []), id: "w", x: 0.1, y: 0.1 }
  const locked = { ...newTextLayer("wide", []), id: "l", x: 0.5, y: 0.5, locked: true as const }

  it("moves picked layers a full-size pixel, ten with Shift, and leaves locked ones", () => {
    const moved = nudgeLayers([words, locked], ["w", "l"], "ArrowRight", false, WIDE)
    expect(moved[0].x).toBeCloseTo(0.1 + 1 / WIDE.width, 9)
    expect(moved[1].x).toBe(0.5)
    expect(nudgeLayers([words], ["w"], "ArrowDown", true, WIDE)[0].y).toBeCloseTo(0.1 + 10 / WIDE.height, 9)
  })

  it("pastes copies with new ids just down and right, unlocked, and stops at the layer limit", () => {
    const pasted = pasteLayers([words], [words, locked])
    expect(pasted.addedIds).toHaveLength(2)
    expect(new Set(pasted.addedIds).has("w")).toBe(false)
    const copy = pasted.layers.find((layer) => layer.id === pasted.addedIds[1])
    expect(copy).toMatchObject({ x: 0.53, y: 0.53 })
    expect(copy?.locked).toBeUndefined()
    const full = Array.from({ length: THUMBNAIL_LAYER_MAX - 1 }, (_, index) => ({ ...words, id: `f${index}` }))
    expect(pasteLayers(full, [words, words]).skipped).toBe(1)
  })

  it("deletes picked layers but keeps a locked one, the same by key or by button", () => {
    expect(deletePicked([words, locked], ["w", "l"])).toEqual({ layers: [locked], kept: 1 })
    expect(deletePicked([words, locked], ["w"])).toEqual({ layers: [locked], kept: 0 })
    expect(deletePicked([words, locked], ["l"])).toEqual({ layers: [words, locked], kept: 1 })
  })
})

describe("yellow words while typing", () => {
  it("keeps a mark on its word as words before it change, and drops it with its word", () => {
    const marks = [{ start: 5, end: 8, style: "accent" as const }]
    expect(carryMarks("THIS ONE TRICK", "IT'S ONE TRICK", marks)).toEqual(marks)
    expect(carryMarks("THIS ONE TRICK", "THE ONE TRICK", marks)).toEqual([{ start: 4, end: 7, style: "accent" }])
    expect(carryMarks("THIS ONE TRICK", "THIS TRICK", marks)).toBeUndefined()
    expect(carryMarks("THIS ONE TRICK", "THIS ONES TRICK", marks)).toEqual([{ start: 5, end: 9, style: "accent" }])
  })
})

describe("saved word styles", () => {
  it("put a look on other words, keeping those words and their place", () => {
    const styled = withTextLook({ ...newTextLayer("wide", []), text: "OLD LOOK", color: "#ff0000", fontSize: 150 }, "accent")
    const plain = { ...newTextLayer("wide", []), text: "NEW WORDS", x: 0.3 }
    const applied = withTextStyle(plain, textStyleOf(styled))
    expect(applied).toMatchObject({ text: "NEW WORDS", x: 0.3, color: "#ff0000", fontSize: 150 })
    expect(applied.marks).toEqual([{ start: 4, end: 9, style: "accent" }])
  })
})

describe("the tall cover", () => {
  it("fills the tall board with a full picture and stacks the words in the middle at their size", () => {
    const layers: ThumbnailLayer[] = [
      { id: "p", type: "image", mediaId: "m", url: "u", fit: "cover", x: 0, y: 0, width: 1, height: 1, zIndex: 0 },
      { ...newTextLayer("wide", []), id: "a", text: "TOP", y: 0.1, x: 0.05, width: 0.5, height: 0.2, fontSize: 120 },
      { ...newTextLayer("wide", []), id: "b", text: "BOTTOM", y: 0.6, x: 0.05, width: 0.5, height: 0.2, fontSize: 120 },
    ]
    const tall = tallFromWide(layers)
    expect(tall[0]).toMatchObject({ x: 0, y: 0, width: 1, height: 1 })
    const [a, b] = [tall[1], tall[2]]
    expect(a).toMatchObject({ fontSize: 120 })
    expect(a.y).toBeLessThan(b.y)
    expect(a.y + a.height).toBeLessThan(0.5 + 0.01)
    expect(b.y).toBeGreaterThan(0.5 - 0.01)
    expect(a.x + a.width / 2).toBeCloseTo(0.5, 6)
  })
})

describe("the emoji picker", () => {
  it("finds fire by its name and keeps the recent row short and without repeats", () => {
    expect(searchEmoji("fire").map((one) => one.emoji)).toContain("🔥")
    expect(searchEmoji("thumbs up").map((one) => one.emoji)).toEqual(["👍"])
    expect(withRecentEmoji(["🔥", "✨"], "✨")).toEqual(["✨", "🔥"])
    expect(withRecentEmoji(["1", "2", "3", "4", "5", "6", "7", "8"], "9")).toHaveLength(8)
  })
})
