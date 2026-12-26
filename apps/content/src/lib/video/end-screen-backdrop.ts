import { z } from "zod"

import { isPlacedPicture } from "./clip-size"
import { END_SCREEN_ASPECT, END_SCREEN_BOXES, endScreenFromMs, type EndScreenBox } from "./end-screen"
import type { AspectRatio, ProjectTimeline } from "./timeline-schema"

/**
 * The end screen backdrop (`workspace/docs/youtube/end-screen.md`): the last
 * 20 seconds of a wide video go darker, with a thin light outline round the
 * two spots where YouTube puts its video box and its Subscribe circle, and a
 * line of words over each. Tyler, 26 Dec 2026: "Darken and outline. The whole
 * picture gets darker, with a thin light outline around the two spots. The
 * walk stays easy to see behind it."
 *
 * It belongs to the video and not to a track, so it is always the last 20
 * seconds however the clips move. The player and the export both draw it from
 * the numbers here.
 */

type Track = ProjectTimeline["tracks"][number]

export const END_SCREEN_WORDS_MAX = 30

export const endScreenBackdropSchema = z
  .object({
    /** The words over the video box, and over the Subscribe circle. Empty shows none. */
    video: z.string().max(END_SCREEN_WORDS_MAX),
    subscribe: z.string().max(END_SCREEN_WORDS_MAX),
  })
  .strict()
export type EndScreenBackdrop = z.infer<typeof endScreenBackdropSchema>

export const DEFAULT_END_SCREEN_BACKDROP: EndScreenBackdrop = { video: "Watch next", subscribe: "Subscribe" }

/** The words last typed as the settings row has them, or the starting ones. */
export function readEndScreenWords(value: unknown): EndScreenBackdrop {
  const read = endScreenBackdropSchema.safeParse(value)
  return read.success ? read.data : DEFAULT_END_SCREEN_BACKDROP
}

export const END_SCREEN_OUTRO_MESSAGE = "Your outro covers the whole end screen, so a backdrop would never show."
export const END_SCREEN_WIDE_MESSAGE = "End screens are for wide videos."

/** How much of the black shows: 0 is none, 1 is a black picture. */
export const BACKDROP_DARKNESS = 0.5
/** It comes in over this long, so the picture doesn't jump. */
export const BACKDROP_FADE_MS = 500

// In a 1920 by 1080 frame, which every wide video is drawn in proportion to.
export const BACKDROP_FRAME = { width: 1920, height: 1080 }
export const BACKDROP_OUTLINE = { width: 4, opacity: 0.85 }
const CORNER = 12
/** Clear of YouTube's own box, so the outline shows round it. */
const OUTLINE_GAP = 6
/** From the outline up to the words. */
const WORDS_GAP = 14
const WORDS_SIZE = 44
/** A capital is at most about this much of the font's size across. */
const WIDEST_LETTER = 0.75

type Outline = { id: EndScreenBox["id"]; x: number; y: number; width: number; height: number; corner: number }

/** The outline round each of YouTube's spots, just outside it. */
export const BACKDROP_OUTLINES: readonly Outline[] = END_SCREEN_BOXES.map((box) => {
  const width = box.width * BACKDROP_FRAME.width + OUTLINE_GAP * 2
  const height = box.height * BACKDROP_FRAME.height + OUTLINE_GAP * 2
  return {
    id: box.id,
    x: box.left * BACKDROP_FRAME.width - OUTLINE_GAP,
    y: box.top * BACKDROP_FRAME.height - OUTLINE_GAP,
    width,
    height,
    corner: box.id === "subscribe" ? height / 2 : CORNER,
  }
})

export type BackdropWords = {
  id: EndScreenBox["id"]
  text: string
  /** The middle across, and the bottom of the last line, as shares of the frame. */
  x: number
  bottom: number
  /** As a text clip has them: a share of the frame's width, and a size for a frame 1080 tall. */
  wrapWidth: number
  fontSize: number
}

/** The words to draw. They sit over YouTube's spot and grow upwards, so a second line never lands on it. */
export function backdropWords(backdrop: EndScreenBackdrop): BackdropWords[] {
  return BACKDROP_OUTLINES.flatMap((outline) => {
    const text = backdrop[outline.id].trim()
    if (!text) return []
    const middle = (outline.x + outline.width / 2) / BACKDROP_FRAME.width
    // As wide as the frame allows round that middle, and no wider than leaves a gap at its edge.
    const wrapWidth = Math.min(outline.width / BACKDROP_FRAME.width, 2 * Math.min(middle, 1 - middle) - 0.01)
    // A line only breaks at a space, so one very long word is made smaller instead of running off the picture.
    const longest = Math.max(...text.split(/\s+/).map((word) => word.length))
    return [
      {
        id: outline.id,
        text,
        x: middle,
        bottom: (outline.y - WORDS_GAP) / BACKDROP_FRAME.height,
        wrapWidth,
        fontSize: Math.min(WORDS_SIZE, Math.floor((wrapWidth * BACKDROP_FRAME.width) / (longest * WIDEST_LETTER))),
      },
    ]
  })
}

/**
 * When the backdrop starts and which track it sits straight above: the
 * highest one with a video or picture filling the frame while it is up.
 * Words, stickers and small pictures on the tracks above that stay bright.
 * With none, it goes under every track (`tracks.length`). Null when it isn't
 * drawn: a video that isn't wide, or an outro that takes the whole 20 seconds.
 */
export function backdropPlace(
  tracks: readonly Track[],
  aspect: AspectRatio,
  durationMs: number,
  outroMs = 0
): { fromMs: number; trackIndex: number } | null {
  const fromMs = aspect === END_SCREEN_ASPECT ? endScreenFromMs(durationMs, outroMs) : null
  if (fromMs === null) return null
  const covering = tracks.findIndex((track) =>
    track.clips.some(
      (clip) =>
        (clip.kind === "video" || clip.kind === "image") &&
        !isPlacedPicture(clip) &&
        clip.startMs + clip.durationMs > fromMs
    )
  )
  return { fromMs, trackIndex: covering === -1 ? tracks.length : covering }
}

/** How much of the backdrop shows at a moment, from 0 to 1. */
export function backdropLevelAt(ms: number, fromMs: number) {
  return Math.min(1, Math.max(0, (ms - fromMs) / BACKDROP_FADE_MS))
}

/** The dark and the two outlines as SVG for the export, for a frame this size. */
export function backdropSvg(size: { width: number; height: number }): string {
  const { width, height } = BACKDROP_FRAME
  return [
    `<rect width="${size.width}" height="${size.height}" fill="#000000" fill-opacity="${BACKDROP_DARKNESS}"/>`,
    `<g transform="scale(${size.width / width} ${size.height / height})" fill="none" stroke="#ffffff" stroke-opacity="${BACKDROP_OUTLINE.opacity}" stroke-width="${BACKDROP_OUTLINE.width}">`,
    ...BACKDROP_OUTLINES.map((one) => `<rect x="${one.x}" y="${one.y}" width="${one.width}" height="${one.height}" rx="${one.corner}"/>`),
    "</g>",
  ].join("")
}
