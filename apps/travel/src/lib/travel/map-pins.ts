/**
 * The pins that say a time, on the Map tab with one day picked (Travel features
 * 9, part 140): a rounded label over the place with a point down to it. Where
 * two would cover each other the later one stands higher, so both can be read.
 */

type Placed = { lat: number; lng: number; label?: string; time?: boolean }

const PILL_HEIGHT = 20
/** From the place up to the label that stands lowest. */
const PILL_FOOT = 8
/** How much higher the next label stands, with the white line around both. */
const PILL_STEP = PILL_HEIGHT + 4
/** A numbered pin, a circle with its middle on the place. */
const CIRCLE = 13
/** Past this many at one place the rest share a height. */
const MOST_LIFTS = 12

const pillWidth = (label: string) => Math.round(label.length * 6.5) + 14

/** Where a label is on the map at a zoom, in pixels, as Google lays the world out. */
function pixels({ lat, lng }: Placed, zoom: number) {
  const world = 256 * 2 ** zoom
  const sin = Math.min(Math.max(Math.sin((lat * Math.PI) / 180), -0.9999), 0.9999)
  return { x: ((lng + 180) / 360) * world, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world }
}

type Box = { left: number; right: number; top: number; bottom: number }
const meet = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** How many steps up each pin's label stands at a zoom, 0 for one with nothing in its way and for every numbered one. */
export function pinLifts(pins: readonly Placed[], zoom: number): number[] {
  const taken: Box[] = pins.flatMap((pin) => {
    if (pin.time) return []
    const { x, y } = pixels(pin, zoom)
    return [{ left: x - CIRCLE, right: x + CIRCLE, top: y - CIRCLE, bottom: y + CIRCLE }]
  })
  return pins.map((pin) => {
    if (!pin.time) return 0
    const { x, y } = pixels(pin, zoom)
    const half = pillWidth(pin.label ?? "") / 2 + 2
    const boxAt = (lift: number): Box => {
      const bottom = y - PILL_FOOT - lift * PILL_STEP
      return { left: x - half, right: x + half, top: bottom - PILL_HEIGHT, bottom }
    }
    let lift = 0
    while (lift < MOST_LIFTS && taken.some((box) => meet(box, boxAt(lift)))) lift += 1
    taken.push(boxAt(lift))
    return lift
  })
}

/** The label's outline from its place at 0,0, and the middle its words go in. `big` is the open one's. */
export function timePin(label: string, lift: number, big = false) {
  const height = big ? PILL_HEIGHT + 8 : PILL_HEIGHT
  const width = pillWidth(label) + (big ? 12 : 0)
  const round = height / 2
  // How far a curve's handles reach to draw a quarter of a circle.
  const reach = round * 0.5523
  const foot = -(PILL_FOOT + lift * PILL_STEP)
  const middle = foot - round
  const top = foot - height
  const flat = width / 2 - round
  const end = (side: 1 | -1, from: number, to: number) => {
    const edge = side * (flat + round)
    const curve = side * (flat + reach)
    const away = Math.sign(to - from) * reach
    return `C${curve} ${from} ${edge} ${middle - away} ${edge} ${middle}C${edge} ${middle + away} ${curve} ${to} ${side * flat} ${to}`
  }
  return { path: `M0 0L-4 ${foot}H${-flat}${end(-1, foot, top)}H${flat}${end(1, top, foot)}H4Z`, middle }
}
