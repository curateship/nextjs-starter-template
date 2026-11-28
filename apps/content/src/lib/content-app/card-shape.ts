/**
 * Content's cards are one height, and as wide as the item's own shape makes
 * them, so an upright video, a wide one and a square picture can be told
 * apart at a glance (Tyler, 28 Nov 2026: "The content tab should use fixed
 * height and relative width for the items so that we can identify vertical,
 * horizontal or square better").
 */

/** The picture's height on every card, in rem. */
export const CARD_PICTURE_REM = 11

/** The widest a card's shape is drawn, so a very wide picture never takes a whole row. */
const WIDEST = 16 / 9
/** The narrowest, so a very tall one still has room for its name. */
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

/** The card picture's size for a shape: always the same height, the width from the shape. */
export function cardPictureSize(aspect: string | null | undefined) {
  return { height: `${CARD_PICTURE_REM}rem`, width: `${+(CARD_PICTURE_REM * shapeRatio(aspect)).toFixed(3)}rem` }
}
