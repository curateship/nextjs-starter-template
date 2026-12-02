import type { AutomationGraph } from "@/lib/automations/graph"

/** The smallest zoom a flow opens at: a step's title can be read from here (polish batch 16). */
export const READABLE_ZOOM = 0.75

/** Where the first step sits from the canvas's top left when a flow opens at the readable zoom. */
const FIRST_STEP_AT = { x: 60, y: 160 }

/**
 * The view a flow opens with. A saved view a step can be read at is kept. One
 * smaller, such as six steps in a row fitted at 34%, opens at the readable
 * zoom on the left-most step instead, so the flow starts where it starts; Fit
 * still shows all of it.
 */
export function readableOnOpen(graph: AutomationGraph): AutomationGraph {
  if (!graph.nodes.length || graph.viewport.zoom >= READABLE_ZOOM) return graph
  const first = graph.nodes.reduce((left, node) => (node.x < left.x || (node.x === left.x && node.y < left.y) ? node : left))
  return {
    ...graph,
    viewport: {
      zoom: READABLE_ZOOM,
      x: FIRST_STEP_AT.x - first.x * READABLE_ZOOM,
      y: FIRST_STEP_AT.y - first.y * READABLE_ZOOM,
    },
  }
}
