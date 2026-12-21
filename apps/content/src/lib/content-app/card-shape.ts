/**
 * An item's shape on its card, so an upright video, a wide one and a square
 * picture can be told apart at a glance (Tyler, 28 Nov 2026: "so that we can
 * identify vertical, horizontal or square better"; `content-grid.tsx`).
 */

/** The widest a card's shape is drawn, so a very wide picture fills its card and no more. */
const WIDEST = 16 / 9
/** The narrowest, so a very tall one is still wide enough to see. */
const NARROWEST = 9 / 16

/**
 * Width over height for a shape written "9:16", "16:9", "1:1" or "4:5", held
 * between upright 9:16 and wide 16:9. A shape that is missing or can't be read
 * is a square.
 */
export function shapeRatio(aspect: string | null | undefined): number {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)\s*$/.exec(aspect ?? "")
  if (!match) return 1
  const ratio = Number(match[1]) / Number(match[2])
  if (!Number.isFinite(ratio) || ratio <= 0) return 1
  return Math.min(WIDEST, Math.max(NARROWEST, ratio))
}

/** Cards across at the most (Tyler, 20 Dec 2026: "revamp the grid", with a picture of five). */
const MOST_ACROSS = 5
/** The gap between two cards, the grid's `gap-x-3`. */
const GAP_REM = 0.75
/** Room left over in the row, so widths a browser rounds up never push the last card down. */
const SPARE_REM = 0.25

/**
 * The grid's equal columns: five across at the most, fewer once a card would
 * be under 13rem, one on a phone. Five cards that filled the row exactly came
 * to a hair more than it at some widths, so the last one jumped to the next
 * row and back while a panel was dragged, and every card flashed (Tyler, 20
 * Dec 2026: "when I resize the middle panel. All the items started flashing").
 */
export const CARD_COLUMNS = `repeat(auto-fill, minmax(min(100%, max(13rem, (100% - ${(MOST_ACROSS - 1) * GAP_REM + SPARE_REM}rem) / ${MOST_ACROSS})), 1fr))`
