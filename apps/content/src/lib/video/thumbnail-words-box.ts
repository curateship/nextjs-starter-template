/**
 * How big a words layer's box is on the Thumbnail board (thumbnails.md, "The
 * words' frame"): it hugs the words, and a width set by hand with the corner
 * dot is kept while the height follows the words. The browser and the server
 * each bring their own way of measuring words.
 */

import { lineHeightOf } from "@/lib/video/carousel-text"
import { keepOnBoard, type Box, type Frame } from "@/lib/video/thumbnail-board-moves"
import type { ThumbnailLayer, ThumbnailText } from "@/lib/video/thumbnails"

/** Words grow this share of the board wide before they start a new line. */
export const WORDS_MAX_WIDTH = 0.9

/** The widest line, in full-size pixels, and how many lines there are when none may pass `limit`. */
export type WordsRuler = (layer: ThumbnailText, limit: number) => { width: number; lines: number }

/**
 * A box given a new size with its words left where they are on screen: the
 * top stays, and so does the left edge, the middle or the right edge,
 * whichever the words line up on. A tilted box turns about its middle, so
 * the held point is worked out through the turn.
 */
export function resizedWordsBox(box: Box, size: { width: number; height: number }, frame: Frame, rotation = 0, align: ThumbnailText["align"] = "left"): Box {
  const share = align === "left" ? 0 : align === "right" ? 1 : 0.5
  const angle = (rotation * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  // From the box's middle to the held point on its top edge, in board pixels, before the turn.
  const held = (one: { width: number; height: number }) => {
    const across = (share - 0.5) * one.width * frame.width
    const down = -0.5 * one.height * frame.height
    return { x: across * cos - down * sin, y: across * sin + down * cos }
  }
  const before = held(box)
  const after = held(size)
  const middleX = (box.x + box.width / 2) * frame.width + before.x - after.x
  const middleY = (box.y + box.height / 2) * frame.height + before.y - after.y
  return keepOnBoard({ x: middleX / frame.width - size.width / 2, y: middleY / frame.height - size.height / 2, ...size })
}

/**
 * A words layer with its box fitted to its words. One made before boxes were
 * fitted says nothing about how it is sized, and is left as it is.
 */
export function fitWordsBox(layer: ThumbnailText, frame: Frame, ruler: WordsRuler): ThumbnailText {
  if (!layer.sizing) return layer
  const own = layer.sizing === "own"
  const measured = ruler(layer, (own ? layer.width : WORDS_MAX_WIDTH) * frame.width)
  // Half a letter for no words at all, so there is still a box to pick. The browser, a small preview and the
  // download each measure a hair differently; the spare keeps all three from starting a new line.
  const spare = 2 + layer.fontSize * 0.04 + measured.width * 0.005
  const width = own ? layer.width : Math.min(WORDS_MAX_WIDTH, Math.max(0.02, (Math.max(measured.width, layer.fontSize / 2) + spare) / frame.width))
  const height = Math.min(3, Math.max(0.02, (measured.lines * lineHeightOf(layer) * layer.fontSize) / frame.height))
  if (Math.abs(width - layer.width) < 1e-6 && Math.abs(height - layer.height) < 1e-6) return layer
  return { ...layer, ...resizedWordsBox(layer, { width, height }, frame, layer.rotation, layer.align) }
}

const SIZED_BY = ["text", "fontId", "fontSize", "lineHeight", "letterSpacing", "sizing"] as const

/** Whether nothing a words box depends on has changed, so the box is right already. */
export function sizedAlike(was: ThumbnailText, layer: ThumbnailText) {
  if (layer.sizing && (was.width !== layer.width || was.height !== layer.height)) return false
  return SIZED_BY.every((key) => was[key] === layer[key])
}

/**
 * The layers after a change, with the box of every words layer the change
 * touched fitted again. A layer from before boxes were fitted starts to fit
 * at its first such change: words already wrapping in their box keep its
 * width, and a loose box closes round them.
 */
export function refitWords(before: ThumbnailLayer[], after: ThumbnailLayer[], frame: Frame, ruler: WordsRuler): ThumbnailLayer[] {
  let touched = false
  const layers = after.map((layer) => {
    if (layer.type !== "text") return layer
    const was = before.find((one) => one.id === layer.id)
    if (was === layer) return layer
    let next = layer
    if (was?.type === "text") {
      if (sizedAlike(was, layer)) return layer
      if (!layer.sizing) {
        const wraps = ruler(was, was.width * frame.width).lines > was.text.split("\n").length
        next = { ...layer, sizing: wraps ? "own" : "words" }
      }
    }
    const fitted = fitWordsBox(next, frame, ruler)
    if (fitted !== layer) touched = true
    return fitted
  })
  return touched ? layers : after
}
