import { clipLoops, clipSpeed, sourceEndMs } from "@/lib/video/clip-playback"
import { MAX_TRANSITION_MS } from "@/lib/video/clip-transitions"
import type { GrainStrength } from "@/lib/video/grain-clean"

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

/** What was done to a copy: steadied, its grain cleaned up (clean-up-grain.md), or both. */
export type CopyKind = { steady: boolean; grain: GrainStrength | null }
export const STEADY_ONLY: CopyKind = { steady: true, grain: null }

export function sameKind(a: CopyKind, b: CopyKind) {
  return a.steady === b.steady && a.grain === b.grain
}

/**
 * The copies a clip needs. A clip with Steady on needs the steadied one, which
 * an export waits for, so it is asked for first. A clip with its grain cleaned
 * up needs one for the preview alone, steadied too if the clip is: the export
 * cleans the picture itself.
 */
export function copyKindsFor(clip: { steady?: boolean; grain?: GrainStrength }): CopyKind[] {
  return [
    ...(clip.steady ? [STEADY_ONLY] : []),
    ...(clip.grain ? [{ steady: !!clip.steady, grain: clip.grain }] : []),
  ]
}

/** The copy's row id: the file, the part unless it is the whole file, and what was done unless it was only steadied. */
export function steadyCopyKey(mediaId: string, span: SteadySpan | null, kind: CopyKind = STEADY_ONLY) {
  const part = span ? `:${span.fromMs}-${span.toMs}` : ""
  const done = kind.grain ? `~${kind.steady ? "steady-" : ""}${kind.grain}` : ""
  return `${mediaId}${part}${done}`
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
