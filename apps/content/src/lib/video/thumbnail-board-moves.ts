/**
 * The Thumbnail board's hand moves as plain maths (thumbnails.md, "The board"): a
 * drag that snaps, a resize of a tilted layer, an arrow's end pulled
 * anywhere, the arrow keys and a paste. Positions are shares of the board,
 * as the layers store them.
 */

import { boundingBox, snapMove, snapResize, snapThreshold, type SnapGap, type SnapLine } from "@/lib/video/carousel-snap"
import { layerId, THUMBNAIL_LAYER_MAX, topZ, type ThumbnailLayer, type ThumbnailShapeLayer } from "@/lib/video/thumbnails"

export type Box = { x: number; y: number; width: number; height: number }
export type Frame = { width: number; height: number }

/** The smallest an arrow's box gets, so its two ends stay apart. */
export const ARROW_MIN_BOX = 0.02

/** A layer's box may hang off the board, but a sliver of it stays on (thumbnailLayerSchema). */
export function keepOnBoard(box: Box): Box {
  return {
    ...box,
    x: Math.min(0.98, Math.max(0.02 - box.width, box.x)),
    y: Math.min(0.98, Math.max(0.02 - box.height, box.y)),
  }
}

/**
 * Where a moved group of layers lands, and the lines it snapped to: the
 * board's edges and middle, and the edges and middles of the layers left
 * still (Snap lines). An axis with nothing near keeps the hand's place, so a
 * layer may still be pushed half off the board. `free` (Alt held) skips it.
 */
export function snapGroupMove({
  starts,
  dx,
  dy,
  others,
  boardPx,
  free,
}: {
  starts: Box[]
  dx: number
  dy: number
  others: Box[]
  boardPx: Frame
  free: boolean
}): { shiftX: number; shiftY: number; lines: SnapLine[]; gaps: SnapGap[] } {
  const start = boundingBox(starts)
  const moved = { ...start, x: start.x + dx, y: start.y + dy }
  if (free) return { shiftX: dx, shiftY: dy, lines: [], gaps: [] }
  const result = snapMove({
    box: moved,
    others,
    thresholdX: snapThreshold(boardPx.width),
    thresholdY: snapThreshold(boardPx.height),
    // Kept on the board, a layer hanging off it jumped back inside at every line it passed.
    mayHangOff: true,
  })
  const onX = result.lines.some((line) => line.axis === "x") || result.gaps.some((gap) => gap.axis === "x")
  const onY = result.lines.some((line) => line.axis === "y") || result.gaps.some((gap) => gap.axis === "y")
  return {
    shiftX: onX ? result.box.x - start.x : dx,
    shiftY: onY ? result.box.y - start.y : dy,
    lines: result.lines,
    gaps: result.gaps,
  }
}

/**
 * A straight layer resized from its corner dot, its right and bottom sides
 * snapped as a move's are. A side past the board's edge is let be, since a
 * layer may hang off it.
 */
export function snapCornerResize({
  start,
  dx,
  dy,
  others,
  boardPx,
  free,
}: {
  start: Box
  dx: number
  dy: number
  others: Box[]
  boardPx: Frame
  free: boolean
}): { box: Box; lines: SnapLine[] } {
  const plain = {
    ...start,
    width: Math.min(3, Math.max(0.03, start.width + dx)),
    height: Math.min(3, Math.max(0.03, start.height + dy)),
  }
  const right = start.x + plain.width
  const bottom = start.y + plain.height
  // carousel-snap keeps a side on the slide, so a side already past an edge, or a box partly off, is not snapped.
  if (free || right > 1 || bottom > 1 || start.x < 0 || start.y < 0) return { box: plain, lines: [] }
  const result = snapResize({
    box: start,
    handle: "se",
    dx,
    dy,
    others,
    thresholdX: snapThreshold(boardPx.width),
    thresholdY: snapThreshold(boardPx.height),
    minSize: 0.03,
  })
  return { box: result.box, lines: result.lines }
}

/**
 * A layer resized from its corner dot by the hand's `dx`, `dy` (shares of
 * the board). A tilted layer grows along its own turned sides, and its far
 * corner stays where it is on screen (Tilt a layer).
 */
export function resizeFromCorner(start: Box, rotation: number | undefined, dx: number, dy: number, frame: Frame): Box {
  const angle = ((rotation ?? 0) * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  // The hand's move in the layer's own directions, in board pixels.
  const across = dx * frame.width * cos + dy * frame.height * sin
  const down = -dx * frame.width * sin + dy * frame.height * cos
  const width = clamp(start.width + across / frame.width, 0.03, 3)
  const height = clamp(start.height + down / frame.height, 0.03, 3)
  const grewX = (width - start.width) * frame.width
  const grewY = (height - start.height) * frame.height
  // The middle moves half the growth along the turned sides, which keeps the top-left corner still.
  const middleX = (start.x + start.width / 2) * frame.width + (grewX / 2) * cos - (grewY / 2) * sin
  const middleY = (start.y + start.height / 2) * frame.height + (grewX / 2) * sin + (grewY / 2) * cos
  return keepOnBoard({ x: middleX / frame.width - width / 2, y: middleY / frame.height - height / 2, width, height })
}

/** The turn, in whole degrees from -180 to 180, that points from a layer's middle at the hand; Shift keeps to 15s. */
export function tiltToward(box: Box, pointX: number, pointY: number, frame: Frame, steps: boolean) {
  const middleX = (box.x + box.width / 2) * frame.width
  const middleY = (box.y + box.height / 2) * frame.height
  // The handle sits above the middle, so straight up is no turn.
  let degrees = (Math.atan2(pointX * frame.width - middleX, -(pointY * frame.height - middleY)) * 180) / Math.PI
  if (steps) degrees = Math.round(degrees / 15) * 15
  degrees = Math.round(degrees)
  // Within 3 degrees of straight it settles on straight.
  if (Math.abs(degrees) <= 3) degrees = 0
  return degrees > 180 ? degrees - 360 : degrees <= -180 ? degrees + 360 : degrees
}

/** An arrow's two ends on the board. */
export function arrowEnds(layer: ThumbnailShapeLayer) {
  return {
    tail: { x: layer.x + layer.fromX * layer.width, y: layer.y + layer.fromY * layer.height },
    tip: { x: layer.x + layer.toX * layer.width, y: layer.y + layer.toY * layer.height },
  }
}

/**
 * An arrow with one end pulled to a point on the board (Point an arrow
 * anywhere). Its box becomes the box round its two ends, at least
 * `ARROW_MIN_BOX` each way, and its ends are placed inside it again.
 */
export function withArrowEnd(layer: ThumbnailShapeLayer, end: "tail" | "tip", x: number, y: number): ThumbnailShapeLayer {
  const ends = arrowEnds(layer)
  const point = { x: clamp(x, -0.5, 1.5), y: clamp(y, -0.5, 1.5) }
  const tail = end === "tail" ? point : ends.tail
  const tip = end === "tip" ? point : ends.tip
  const width = Math.max(ARROW_MIN_BOX, Math.abs(tip.x - tail.x))
  const height = Math.max(ARROW_MIN_BOX, Math.abs(tip.y - tail.y))
  const box = keepOnBoard({
    x: (tail.x + tip.x) / 2 - width / 2,
    y: (tail.y + tip.y) / 2 - height / 2,
    width,
    height,
  })
  const share = (value: number, from: number, size: number) => clamp((value - from) / size, 0, 1)
  return {
    ...layer,
    ...box,
    fromX: share(tail.x, box.x, box.width),
    fromY: share(tail.y, box.y, box.height),
    toX: share(tip.x, box.x, box.width),
    toY: share(tip.y, box.y, box.height),
  }
}

/** The picked layers moved by the arrow keys: one full-size pixel, or ten with Shift. Locked ones stay. */
export function nudgeLayers(layers: ThumbnailLayer[], ids: readonly string[], key: string, big: boolean, frame: Frame) {
  const step = big ? 10 : 1
  const dx = key === "ArrowLeft" ? -step / frame.width : key === "ArrowRight" ? step / frame.width : 0
  const dy = key === "ArrowUp" ? -step / frame.height : key === "ArrowDown" ? step / frame.height : 0
  if (!dx && !dy) return layers
  return layers.map((layer) =>
    ids.includes(layer.id) && !layer.locked ? ({ ...layer, ...keepOnBoard({ ...layer, x: layer.x + dx, y: layer.y + dy }) } as ThumbnailLayer) : layer
  )
}

/** How far a pasted or duplicated layer sits from the one it came from, down and to the right. */
export const PASTE_OFFSET = 0.03

/**
 * Copies of layers put on top of a design (Paste, and Cmd+D), each a new
 * layer a little down and to the right, unlocked, in the order given. Stops
 * at the board's layer limit; `added` is how many fitted.
 */
export function pasteLayers(layers: ThumbnailLayer[], copies: readonly ThumbnailLayer[], offset = PASTE_OFFSET) {
  const room = Math.max(0, THUMBNAIL_LAYER_MAX - layers.length)
  const fitting = copies.slice(0, room)
  let z = topZ(layers)
  const added = fitting.map((layer) => {
    const { locked: _locked, ...rest } = layer
    const box = keepOnBoard({ x: layer.x + offset, y: layer.y + offset, width: layer.width, height: layer.height })
    return { ...rest, ...box, id: layerId(), zIndex: Math.min(999, z++) } as ThumbnailLayer
  })
  return { layers: [...layers, ...added], addedIds: added.map((layer) => layer.id), skipped: copies.length - fitting.length }
}

/** The picked layers taken off, locked ones kept, by the Delete key and the panel's Delete alike. */
export function deletePicked(layers: ThumbnailLayer[], ids: readonly string[]) {
  const kept = layers.filter((layer) => ids.includes(layer.id) && layer.locked).length
  return { layers: layers.filter((layer) => !ids.includes(layer.id) || layer.locked), kept }
}

/** Said when Delete kept a locked layer. */
export const LOCKED_KEPT_MESSAGE = "Locked. Unlock it in Layers to delete it."

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value))
}
