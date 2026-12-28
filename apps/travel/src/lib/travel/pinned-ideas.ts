import type { CollisionDetection } from "@dnd-kit/core"

type Targets = Parameters<CollisionDetection>[0]

/** Marks the Ideas column's place on the Board while it is held at the edge (Travel polish 8, part 3). */
export const IDEAS_PINNED = "data-ideas-pinned"

/** What a column is called, "ideas" or "day-3", which a card's id never is. */
const COLUMN_ID = /^(ideas|day-\d+)$/

/** The narrowest board with room for Ideas and a day side by side: two columns and the gaps around them. */
export const PIN_MIN_WIDTH = 548

/** The pinned Ideas column on a board, or null when none is held in place. */
export function pinnedIdeas(board: ParentNode | null | undefined) {
  return board?.querySelector<HTMLElement>(`[${IDEAS_PINNED}]`) ?? null
}

/**
 * What a card can be let go on while Ideas is pinned: only Ideas with the
 * pointer over it, and otherwise only the days it doesn't cover. The drag's
 * own places move with the board as it scrolls, so Ideas, which stays still,
 * is put back where it is on screen.
 */
export function targetsBesidePin(targets: Targets, ideas: HTMLElement): Targets {
  const box = ideas.getBoundingClientRect()
  const inIdeas = (target: Targets["droppableContainers"][number]) => ideas.contains(target.node.current)
  if ((targets.pointerCoordinates?.x ?? targets.collisionRect.left) > box.right) {
    return {
      ...targets,
      droppableContainers: targets.droppableContainers.filter(
        (target) => !inIdeas(target) && (targets.droppableRects.get(target.id)?.right ?? 0) > box.right
      ),
    }
  }
  const droppableContainers = targets.droppableContainers.filter(inIdeas)
  const column = droppableContainers.find((target) => target.id === "ideas")
  const was = column && targets.droppableRects.get(column.id)
  const by = was && column.node.current ? column.node.current.getBoundingClientRect().left - was.left : 0
  const droppableRects = new Map(targets.droppableRects)
  for (const { id } of droppableContainers) {
    const rect = droppableRects.get(id)
    if (rect) {
      const { top, bottom, width, height } = rect
      droppableRects.set(id, { top, bottom, width, height, left: rect.left + by, right: rect.right + by })
    }
  }
  return { ...targets, droppableContainers, droppableRects }
}

/**
 * The column under the pointer, however far down the board it is, or the
 * nearest one from the gap between two. For days that list their times
 * (Travel features 9, part 1).
 */
export function columnAt({ pointerCoordinates, collisionRect, droppableContainers, droppableRects }: Targets): ReturnType<CollisionDetection> {
  const x = pointerCoordinates?.x ?? collisionRect.left + collisionRect.width / 2
  let nearest: { id: Targets["droppableContainers"][number]["id"]; away: number } | null = null
  for (const { id } of droppableContainers) {
    const rect = droppableRects.get(id)
    if (!rect || !COLUMN_ID.test(String(id))) continue
    const away = Math.max(rect.left - x, x - rect.right, 0)
    if (!nearest || away < nearest.away) nearest = { id, away }
  }
  return nearest ? [{ id: nearest.id }] : []
}

/** How near the board's left edge a card held over the pinned Ideas makes the board run back to earlier days. */
const RUN_BACK_FROM = 40

/**
 * Whether the board may scroll by itself with a card held at `x`. The board
 * runs back from its left fifth, which the pinned Ideas covers, so it would
 * leave the day in view as soon as an idea was picked up. Over Ideas it runs
 * only from the very edge, or when it is at its start already.
 */
export function boardMayRun(board: HTMLElement, x: number | null) {
  const ideas = pinnedIdeas(board)
  if (!ideas || x === null || board.scrollLeft <= 0) return true
  return x > ideas.getBoundingClientRect().right || x < board.getBoundingClientRect().left + RUN_BACK_FROM
}
