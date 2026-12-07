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
 * The most room a card takes in its row. A wide card is at most a quarter of
 * the row, less the three gaps of `SHAPED_GRID`, so four fit across and it
 * comes out shorter, keeping 16:9 (Tyler, 7 Dec 2026: "The project content
 * grid shows the horizontal item too big. Reduce the width so that it shows
 * 4 col"; he picked only wide cards shrinking). It is never narrower than an
 * upright card, so on a phone it is not a sliver. Upright and square cards
 * keep their full height.
 */
export function cardMaxWidth(aspect: string | null | undefined): string {
  if (shapeRatio(aspect) <= 1) return "100%"
  const upright = +(CARD_PICTURE_REM * NARROWEST).toFixed(3)
  return `max(calc((100% - 2.25rem) / 4), min(100%, ${upright}rem + 0.75rem))`
}
