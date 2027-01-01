import { clipSpeed } from "./clip-playback"
import { MIN_TRANSITION_MS, TRANSITION_ADJACENCY_EPS_MS } from "./clip-transitions"
import { isFootageClip } from "./close-gaps"
import type { ProjectTimeline } from "./timeline-schema"

/**
 * Smooth every cut (`workspace/docs/smooth-cuts.md`). Tyler, 8 Dec 2026: the
 * fades at each cut on the footage happen "On their own", with a switch in
 * The ⋮ of Projects, under Walk editing to turn them off.
 *
 * Nothing is saved on the clips. The editor's preview and the export draw
 * the timeline through this, so a cut made, moved or undone is smoothed the
 * moment it exists, and switching it off takes every one away at once. A fade
 * or a blend set by hand on a clip is left exactly as it is.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

/** The sound fades out this long before a cut and back in this long after it: no click, and too short to hear a dip. */
export const SMOOTH_SOUND_MS = 40
/** The picture crossfades for this long across a cut. */
export const SMOOTH_PICTURE_MS = 200

/**
 * The tracks with every cut between two pieces of footage smoothed: the
 * sound fades out and in, and the picture crossfades. A crossfade plays the
 * incoming clip's footage from before its start, so it is shortened where
 * the file has less than that before it, and left off under the shortest
 * blend allowed. The same list comes back when no cut needs anything.
 */
export function withSmoothCuts(tracks: Track[]): Track[] {
  let changed = false
  const next = tracks.map((track) => {
    const clips = [...track.clips].sort((a, b) => a.startMs - b.startMs)
    const patched = new Map<string, Partial<Clip>>()
    const patch = (clip: Clip, values: Partial<Clip>) => patched.set(clip.id, { ...patched.get(clip.id), ...values })
    for (let index = 1; index < clips.length; index++) {
      const before = clips[index - 1]
      const after = clips[index]
      if (!isFootageClip(before, track) || !isFootageClip(after, track)) continue
      if (Math.abs(after.startMs - (before.startMs + before.durationMs)) > TRANSITION_ADJACENCY_EPS_MS) continue
      if (before.fadeOutMs === undefined) patch(before, { fadeOutMs: SMOOTH_SOUND_MS })
      if (after.fadeInMs === undefined) patch(after, { fadeInMs: SMOOTH_SOUND_MS })
      // A picture fade set at this cut is a fade through black on purpose, such as the fade into the walk after the
      // Clip preview. A crossfade would win over it (pictureFades in clip-fades.ts) and the fade would never show
      // (Tyler, 8 Dec 2026: "The picture fade in feature does not work").
      if (after.transition || after.pictureFadeInMs || before.pictureFadeOutMs) continue
      const footageBefore = after.trimStartMs / clipSpeed(after)
      const durationMs = Math.floor(Math.min(SMOOTH_PICTURE_MS, footageBefore, before.durationMs, after.durationMs))
      if (durationMs >= MIN_TRANSITION_MS) patch(after, { transition: { kind: "crossfade", durationMs } })
    }
    if (!patched.size) return track
    changed = true
    return { ...track, clips: track.clips.map((clip) => (patched.has(clip.id) ? { ...clip, ...patched.get(clip.id) } : clip)) }
  })
  return changed ? next : tracks
}
