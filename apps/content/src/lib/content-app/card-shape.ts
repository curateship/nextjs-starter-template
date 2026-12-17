/**
 * Content's cards are one height, and as wide as the item's own shape makes
 * them, so an upright video, a wide one and a square picture can be told
 * apart at a glance (Tyler, 28 Nov 2026: "The content tab should use fixed
 * height and relative width for the items so that we can identify vertical,
 * horizontal or square better").
 */

/**
 * The picture's height on every card, in rem: 18.48, the 11 it was made 40%
 * larger and then 20% larger again, so every card grows and keeps its shape
 * (Tyler, 2 Dec 2026: "increase the width 40%", then "20% more larger").
 */
export const CARD_PICTURE_REM = 18.48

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

/**
 * The card picture's size for a shape: the width from the shape, so the height
 * comes out the same on every card, and never wider than the row it is in. A
 * 16:9 card is about 526px wide at 18.48rem, wider than a phone, so there it
 * narrows and its shape keeps the height in step.
 */
export function cardPictureSize(aspect: string | null | undefined) {
  const ratio = shapeRatio(aspect)
  return { width: `${+(CARD_PICTURE_REM * ratio).toFixed(3)}rem`, maxWidth: "100%", aspectRatio: `${+ratio.toFixed(4)}` }
}

/**
 * The shortest a card's picture gets, in rem, so an upright card on a phone
 * is still wide enough for its name (about 81px wide at 9rem tall).
 */
const SHORTEST_REM = 9

/**
 * The most room a card takes in its row, so every card's picture is one
 * height: the height a wide card has at a quarter of the row (Tyler, 7 Dec
 * 2026: "Reduce the width so that it shows 4 col"), never taller than
 * `CARD_PICTURE_REM` and never shorter than `SHORTEST_REM`. Each shape's
 * width follows from that height, so an upright card is as tall as a wide
 * one (Tyler, 16 Dec 2026: "make vertical the same height as horizontal";
 * until then only wide cards shrank and upright ones stood taller). On a
 * phone a wide card at that height is wider than the row, so it narrows to
 * the row and comes out shorter.
 */
export function cardMaxWidth(aspect: string | null | undefined): string {
  const ratio = +shapeRatio(aspect).toFixed(4)
  // The picture's height: a quarter of the row, less the three gaps of SHAPED_GRID and the card's padding, at 16:9.
  const height = `clamp(${SHORTEST_REM}rem, ((100% - 2.25rem) / 4 - 0.75rem) * ${+(1 / WIDEST).toFixed(4)}, ${CARD_PICTURE_REM}rem)`
  return `min(100%, calc(${height} * ${ratio} + 0.75rem))`
}
