/**
 * Split at scene changes (`workspace/docs/scene-splits.md`; Features task
 * Part 8): where a clip's footage cuts from one shot to another, as points
 * on the timeline to split the clip at.
 *
 * ffmpeg scores how different each frame is from the one before, 0 to 1. A
 * hard cut scores well above `SCENE_THRESHOLD`; a pan or a person moving
 * stays under it. A fade spreads its change over many frames, so it may not
 * be found at all, and a flash can be found where there is no cut.
 */

/** ffmpeg's scene score a frame must pass to count as a cut. */
export const SCENE_THRESHOLD = 0.3
/** No piece shorter than this: a cut this close to another, or to an edge, is left out. */
export const MIN_SCENE_MS = 1_000
/** The most cuts one press makes, so a strobe-lit clip does not become a thousand slivers. */
export const MAX_SCENE_CUTS = 200
/** The longest stretch of footage one press reads. */
export const MAX_SCENE_READ_MS = 2 * 60 * 60_000

export const SCENES_BUSY_MESSAGE = "Scene changes are being found in another clip. Try again when it is done."
export const NO_SCENES_MESSAGE = "No scene changes found in this clip."
export const SCENES_FAILED_MESSAGE = "The scene changes could not be found. Try again."
export const SCENES_TOO_LONG_MESSAGE = "This clip is over two hours long. Split it in shorter parts first."
export const SCENES_CLIP_CHANGED_MESSAGE = "The clip changed while its scenes were being found. Try again."
/** What the press answers with, shown as it is. */
export const SCENE_MESSAGES: readonly string[] = [
  SCENES_BUSY_MESSAGE,
  NO_SCENES_MESSAGE,
  SCENES_FAILED_MESSAGE,
  SCENES_TOO_LONG_MESSAGE,
  SCENES_CLIP_CHANGED_MESSAGE,
]

/**
 * The cut times in what ffmpeg's `metadata=print` wrote, in ms from where
 * the read started. Each selected frame writes a line with `pts_time:`.
 */
export function parseSceneTimes(printed: string): number[] {
  const times: number[] = []
  for (const match of printed.matchAll(/pts_time:(-?\d+(?:\.\d+)?)/g)) {
    const ms = Math.round(Number(match[1]) * 1000)
    if (Number.isFinite(ms) && ms >= 0) times.push(ms)
  }
  return times.sort((a, b) => a - b)
}

type SplitClip = { startMs: number; durationMs: number; speed?: number }

/**
 * The cut times, in ms of footage from the clip's trim start, as points on
 * the timeline inside the clip: each at least `MIN_SCENE_MS` from the last
 * and from both edges, and at most `MAX_SCENE_CUTS` of them.
 */
export function sceneSplitPoints(clip: SplitClip, footageMs: number[]): number[] {
  const speed = clip.speed ?? 1
  const end = clip.startMs + clip.durationMs
  const points: number[] = []
  for (const ms of [...footageMs].sort((a, b) => a - b)) {
    const at = Math.round(clip.startMs + ms / speed)
    if (at - clip.startMs < MIN_SCENE_MS || end - at < MIN_SCENE_MS) continue
    if (points.length && at - points[points.length - 1] < MIN_SCENE_MS) continue
    points.push(at)
    if (points.length >= MAX_SCENE_CUTS) break
  }
  return points
}
