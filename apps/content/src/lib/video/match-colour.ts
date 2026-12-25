import {
  clipColour,
  colourMatrix,
  MAX_CLIP_BRIGHTNESS,
  MAX_CLIP_CONTRAST,
  MAX_CLIP_SATURATION,
  MAX_CLIP_WARMTH,
  MIN_CLIP_BRIGHTNESS,
  MIN_CLIP_CONTRAST,
  MIN_CLIP_SATURATION,
  MIN_CLIP_WARMTH,
  UNTOUCHED_COLOUR,
  type ClipColour,
} from "./clip-colour"
import { sourceSpanMs } from "./clip-playback"
import { applyLook, type FilmLookId } from "./film-looks"
import type { ProjectTimeline } from "./timeline-schema"

/**
 * Match others to this, on a clip's right-click menu
 * (`workspace/docs/match-colour.md`; Features/18 Part 3). Tyler, 25 Dec 2026,
 * picked that it starts "From the good clip". The other clips' brightness,
 * contrast, saturation and warmth are worked out so their pictures end up like
 * the good one's as it now looks. Sums on small frames: no AI and no cost.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

export const NOTHING_TO_MATCH_MESSAGE = "No other footage to match."
export const MATCH_BUSY_MESSAGE = "Colours are already being matched. Try again when that is done."
export const MATCH_FAILED_MESSAGE = "The colours could not be matched. Try again."
export const MATCH_CHANGED_MESSAGE = "The clips changed while their colours were being matched. Try again."

/** Most files one match reads. A walk is a handful. */
export const MAX_MATCH_FILES = 60
export const TOO_MANY_FILES_MESSAGE = `One match reads ${MAX_MATCH_FILES} files at most. Pick fewer clips and try again.`
/** Most stretches of one file: a walk cut into more pieces than this is measured on the first ones. */
export const MAX_MATCH_STRETCHES = 200

/** A video or picture clip from a file, that is not an ad. */
export function canMatchColour(clip: Clip) {
  return (clip.kind === "video" || clip.kind === "image") && !!clip.mediaId && !clip.ad
}

export type MatchStretch = { fromMs: number; toMs: number }
export type MatchFile = { mediaId: string; stretches: MatchStretch[] }

/**
 * What one match changes: the clips from the good clip's own file, which take
 * its numbers as they are, and the clips from other files, which each file gets
 * one set of numbers for. The other picked clips, or every one on the good
 * clip's track with none picked.
 */
export function matchPlan(tracks: Track[], goodId: string, selectedIds: readonly string[]) {
  const home = tracks.find((track) => track.clips.some((clip) => clip.id === goodId))
  const good = home?.clips.find((clip) => clip.id === goodId)
  if (!home || !good || !canMatchColour(good)) return null
  const every = tracks.flatMap((track) => track.clips).filter(canMatchColour)
  const picked = selectedIds.includes(goodId) ? every.filter((clip) => clip.id !== goodId && selectedIds.includes(clip.id)) : []
  const clips = picked.length ? picked : home.clips.filter((clip) => clip.id !== goodId && canMatchColour(clip))
  if (!clips.length) return null
  const files = [...new Set(clips.map((clip) => clip.mediaId!))].filter((id) => id !== good.mediaId)
  const fileOf = (mediaId: string): MatchFile => ({
    mediaId,
    stretches: every.filter((clip) => clip.mediaId === mediaId).slice(0, MAX_MATCH_STRETCHES).map(stretchOf),
  })
  return { good, clips, goodFile: fileOf(good.mediaId!), files: files.map(fileOf) }
}

/** The part of its file a clip plays. A picture, and a file played round again, is read from its start. */
function stretchOf(clip: Clip): MatchStretch {
  const fromMs = clip.loop ? 0 : clip.trimStartMs
  const endMs = fromMs + (clip.loop && clip.sourceDurationMs ? clip.sourceDurationMs : sourceSpanMs(clip))
  return { fromMs, toMs: Math.max(fromMs + 1, endMs) }
}

/** `count` moments spread evenly across the stretches laid end to end. A moment two clips share is read once. */
export function sampleMoments(stretches: MatchStretch[], count: number): number[] {
  const wholeMs = stretches.reduce((sum, one) => sum + one.toMs - one.fromMs, 0)
  const moments = new Set<number>()
  for (let index = 0; index < count; index++) {
    let leftMs = (wholeMs * (index + 0.5)) / count
    for (const one of stretches) {
      const lengthMs = one.toMs - one.fromMs
      if (leftMs < lengthMs) {
        moments.add(Math.round(one.fromMs + leftMs))
        break
      }
      leftMs -= lengthMs
    }
  }
  return [...moments]
}

/** Red, green and blue, 0 to 1, one pixel after another. */
type Pixels = Float32Array

export function pixelsFrom(rgb: Uint8Array): Pixels {
  return Float32Array.from(rgb, (value) => value / 255)
}

/** The pixels with a film look on, as the preview and the export both draw it first. */
function withLook(pixels: Pixels, look: FilmLookId | null): Pixels {
  if (!look) return pixels
  const out = new Float32Array(pixels.length)
  for (let at = 0; at < pixels.length; at += 3) out.set(applyLook(look, [pixels[at], pixels[at + 1], pixels[at + 2]]), at)
  return out
}

/**
 * How a picture looks, in a video's own light and colour channels, where the
 * sliders work: how light it is, how far light and dark are apart, which way
 * its greys lean, and how far its colours are from those greys.
 *
 * A grey surface, such as pavement, shows the light it was filmed in, and a
 * brass door only shows itself. So the lean is read where most of the picture's
 * colours crowd together, not from an average of them all. Tried on six parts
 * of one night walk, filmed in one go and so needing no change: the average
 * asked for up to 40 of warmth, this for 7, and both added about 21 to a part
 * tinted blue.
 */
type Measure = { light: number; contrast: number; blue: number; red: number; colour: number }

/** How far from the crowd a colour can be, for its light, and still count. */
const CROWD = 0.12

function measure(pixels: Pixels, colour: ClipColour): Measure {
  const m = colourMatrix(colour)
  const count = pixels.length / 3
  const lights = new Float32Array(count)
  const blues = new Float32Array(count)
  const reds = new Float32Array(count)
  const leans: [blue: number, red: number][] = []
  let light = 0
  let squares = 0
  for (let index = 0; index < count; index++) {
    const at = index * 3
    const channel = (row: number) =>
      Math.min(1, Math.max(0, m[row] * pixels[at] + m[row + 1] * pixels[at + 1] + m[row + 2] * pixels[at + 2] + m[row + 4]))
    const [r, g, b] = [channel(0), channel(5), channel(10)]
    const l = 0.299 * r + 0.587 * g + 0.114 * b
    light += l
    squares += l * l
    lights[index] = l
    blues[index] = (b - l) / 1.772
    reds[index] = (r - l) / 1.402
    // Near black there is no colour to read, and near white it is cut off.
    if (l > 0.08 && l < 0.92) leans.push([blues[index] / l, reds[index] / l])
  }
  const mean = light / count
  const [blue, red] = crowdOf(leans)
  let colourful = 0
  for (let index = 0; index < count; index++) colourful += Math.hypot(blues[index] - blue * lights[index], reds[index] - red * lights[index])
  return { light: mean, contrast: Math.sqrt(Math.max(0, squares / count - mean ** 2)), blue: blue * mean, red: red * mean, colour: colourful / count }
}

/** Where the colours crowd: from their middle, moved to the average of what is near it, four times over. */
function crowdOf(leans: [number, number][]): [number, number] {
  if (!leans.length) return [0, 0]
  const middle = (which: 0 | 1) => leans.map((lean) => lean[which]).sort((a, b) => a - b)[leans.length >> 1]
  let [blue, red] = [middle(0), middle(1)]
  for (let round = 0; round < 4; round++) {
    let [weight, blues, reds] = [0, 0, 0]
    for (const lean of leans) {
      const near = Math.exp(-((lean[0] - blue) ** 2 + (lean[1] - red) ** 2) / CROWD ** 2)
      weight += near
      blues += near * lean[0]
      reds += near * lean[1]
    }
    if (weight < 1e-6) break
    ;[blue, red] = [blues / weight, reds / weight]
  }
  return [blue, red]
}

/**
 * The furthest a slider goes from the good clip's own number: a quarter of the
 * way from its middle to its end. A night file matched to a day one is moved a
 * little, never wrecked.
 */
const SHARE = 0.25
const RANGES: Record<keyof ClipColour, [min: number, max: number]> = {
  brightness: [MIN_CLIP_BRIGHTNESS, MAX_CLIP_BRIGHTNESS],
  contrast: [MIN_CLIP_CONTRAST, MAX_CLIP_CONTRAST],
  saturation: [MIN_CLIP_SATURATION, MAX_CLIP_SATURATION],
  warmth: [MIN_CLIP_WARMTH, MAX_CLIP_WARMTH],
}

function limited(key: keyof ClipColour, value: number, good: ClipColour) {
  const [min, max] = RANGES[key]
  const middle = UNTOUCHED_COLOUR[key]
  const low = Math.max(min, good[key] - (middle - min) * SHARE)
  const high = Math.min(max, good[key] + (max - middle) * SHARE)
  return Math.min(high, Math.max(low, value))
}

/** A picture this flat, or this grey, says nothing about how strong its contrast or colours should be. */
const FLAT = 0.01

/**
 * One file's four numbers. It starts from the good clip's own and moves each by
 * what is still missing, a few times over, because contrast moves how light a
 * picture is and saturation moves its lean. Stored in whole hundredths, as the
 * sliders are.
 */
export function matchedColour(
  good: { pixels: Pixels; colour: ClipColour; look: FilmLookId | null },
  other: Pixels
): ClipColour {
  const target = measure(withLook(good.pixels, good.look), good.colour)
  const pixels = withLook(other, good.look)
  let colour = { ...good.colour }
  for (let round = 0; round < ROUNDS; round++) {
    const now = measure(pixels, colour)
    const contrast = now.contrast > FLAT ? limited("contrast", (colour.contrast * target.contrast) / now.contrast, good.colour) : colour.contrast
    const saturation =
      now.colour > FLAT && target.colour > FLAT ? limited("saturation", (colour.saturation * target.colour) / now.colour, good.colour) : colour.saturation
    colour = { ...colour, contrast, saturation }
    // Measured again, so brightness and warmth make up for what contrast and saturation just moved, limits included.
    const next = measure(pixels, colour)
    const lifted = measure(pixels, { ...colour, brightness: colour.brightness + NUDGE })
    const warmed = measure(pixels, { ...colour, warmth: colour.warmth + NUDGE })
    const perLight = (lifted.light - next.light) / NUDGE
    const blue = (warmed.blue - next.blue) / NUDGE
    const red = (warmed.red - next.red) / NUDGE
    const lean = blue ** 2 + red ** 2
    colour = {
      ...colour,
      brightness: perLight > 0.05 ? limited("brightness", colour.brightness + (target.light - next.light) / perLight, good.colour) : colour.brightness,
      // The lean can be off towards green or pink too, which no slider moves: only the part along blue to orange counts.
      warmth:
        lean > 1e-6
          ? limited("warmth", colour.warmth + ((target.blue - next.blue) * blue + (target.red - next.red) * red) / lean, good.colour)
          : colour.warmth,
    }
  }
  return Object.fromEntries(Object.entries(colour).map(([key, value]) => [key, Math.round(value * 100) / 100])) as ClipColour
}

const ROUNDS = 5
const NUDGE = 0.02

/** Whether two sets of numbers are the same, read as the sliders read them. */
export function sameColour(a: Partial<ClipColour>, b: Partial<ClipColour>) {
  const [one, two] = [clipColour(a), clipColour(b)]
  return (Object.keys(one) as (keyof ClipColour)[]).every((key) => one[key] === two[key])
}
