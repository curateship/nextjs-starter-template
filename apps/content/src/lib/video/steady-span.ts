import { clipLoops, clipSpeed, sourceEndMs } from "@/lib/video/clip-playback"
import { MAX_TRANSITION_MS } from "@/lib/video/clip-transitions"

/**
 * The part of a video a clip's steadied copy covers (steady-shaky-footage.md).
 * A copy is made of the part the clip plays, not the whole recording, so a
 * 3 second clip of a 20 minute 4K walk takes seconds rather than hours
 * (Tyler, 8 Dec 2026, after one ran half an hour on a 3 second clip).
 *
 * The part reaches back far enough for the longest blend into the clip,
 * which plays the footage just before the clip's start (`leadInMs`), and a
 * second past its end, then rounds out to whole 5 seconds so a small trim
 * still fits inside the copy already made. A looped clip reads its file
 * round and round, so it gets a copy of the whole file.
 */

export const STEADY_GRID_MS = 5000
const AFTER_END_MS = 1000

/** Where a copy starts and ends in its file. A copy of the whole file has neither. */
export type SteadySpan = { fromMs: number; toMs: number }
export type SteadyCopyRange = { fromMs: number | null; toMs: number | null }

type SpanClip = Parameters<typeof sourceEndMs>[0] &
  Parameters<typeof clipLoops>[0] & { speed?: number }

export function steadySpan(clip: SpanClip): SteadySpan | null {
  if (clipLoops(clip)) return null
  const before = MAX_TRANSITION_MS * clipSpeed(clip)
  const fromMs = Math.max(0, Math.floor((clip.trimStartMs - before) / STEADY_GRID_MS) * STEADY_GRID_MS)
  let toMs = Math.ceil((sourceEndMs(clip) + AFTER_END_MS) / STEADY_GRID_MS) * STEADY_GRID_MS
  if (clip.sourceDurationMs && clip.sourceDurationMs > 0) toMs = Math.min(toMs, Math.ceil(clip.sourceDurationMs))
  return toMs > fromMs ? { fromMs, toMs } : null
}

/** The copy's row id: the file's id alone for a whole-file copy. */
export function steadyCopyKey(mediaId: string, span: SteadySpan | null) {
  return span ? `${mediaId}:${span.fromMs}-${span.toMs}` : mediaId
}

/** Whether a copy holds every frame of this part. A whole-file copy holds them all. */
export function steadyCopyCovers(copy: SteadyCopyRange, span: SteadySpan | null) {
  if (copy.fromMs === null || copy.toMs === null) return true
  return !!span && copy.fromMs <= span.fromMs && copy.toMs >= span.toMs
}

/**
 * The clip as its steadied copy reads it: the copy starts `fromMs` into the
 * file, so every spot in the file is that much earlier in the copy.
 */
export function clipOnSteadyCopy<T extends { trimStartMs: number; sourceDurationMs?: number }>(
  clip: T,
  copy: SteadyCopyRange
): T {
  if (copy.fromMs === null || copy.toMs === null) return clip
  return { ...clip, trimStartMs: clip.trimStartMs - copy.fromMs, sourceDurationMs: copy.toMs - copy.fromMs }
}
