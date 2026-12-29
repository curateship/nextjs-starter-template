/** Where the name tags at the right end of chart lines go. */

export const CHART_TAG_HEIGHT = 18
/** An order's label is 22 pixels tall, centered on its price. */
const ORDER_HALF = 11
const GAP = 2
/** Farther than this from its line, a tag would point at the wrong price. */
const FARTHEST = 60

/**
 * How high each tag goes: on its line, or the nearest free spot above or
 * below when an order's label or another tag is there.
 */
export function placeTags(
  wanted: readonly number[],
  taken: readonly number[],
  height: number
): number[] {
  const apart = CHART_TAG_HEIGHT + GAP
  const blocked = taken.map((y) => ({ y, room: CHART_TAG_HEIGHT / 2 + ORDER_HALF + GAP }))
  const placed = new Array<number>(wanted.length)
  const order = wanted.map((_, index) => index)
  order.sort((one, two) => wanted[one] - wanted[two])
  for (const index of order) {
    const want = wanted[index]
    const free = [
      want,
      ...blocked.flatMap(({ y, room }) => [y - room, y + room]),
    ]
      .filter(
        (y) =>
          Math.abs(y - want) <= FARTHEST &&
          (y === want || (y >= CHART_TAG_HEIGHT / 2 && y <= height - CHART_TAG_HEIGHT / 2)) &&
          blocked.every((one) => Math.abs(one.y - y) >= one.room - 0.01)
      )
      .sort((one, two) => Math.abs(one - want) - Math.abs(two - want))[0]
    placed[index] = free ?? want
    blocked.push({ y: placed[index], room: apart })
  }
  return placed
}
