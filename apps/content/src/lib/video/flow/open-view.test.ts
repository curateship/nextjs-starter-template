import { describe, expect, it } from "vitest"

import type { AutomationGraph } from "@/lib/automations/graph"

import { READABLE_ZOOM, readableOnOpen } from "./open-view"

const node = (id: string, x: number, y: number) => ({ id, kind: "ai_text", x, y, settings: {} })
const graph = (zoom: number, nodes = [node("b", 400, 100), node("a", 100, 100), node("c", 700, 100)]): AutomationGraph => ({
  nodes,
  edges: [],
  viewport: { x: 10, y: 20, zoom },
})

describe("the view a flow opens with", () => {
  it("keeps a saved view a step can be read at", () => {
    const readable = graph(0.8)
    expect(readableOnOpen(readable)).toBe(readable)
  })

  it("opens one fitted too small on its left-most step at the readable zoom", () => {
    const opened = readableOnOpen(graph(0.34))
    expect(opened.viewport.zoom).toBe(READABLE_ZOOM)
    // Step "a" at x 100 lands 60px in from the canvas's left, at 160px down.
    expect(opened.viewport.x + 100 * READABLE_ZOOM).toBe(60)
    expect(opened.viewport.y + 100 * READABLE_ZOOM).toBe(160)
    expect(opened.nodes).toHaveLength(3)
  })

  it("leaves an empty flow as it was", () => {
    const empty = graph(0.3, [])
    expect(readableOnOpen(empty)).toBe(empty)
  })
})
