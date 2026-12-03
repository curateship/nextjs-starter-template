/**
 * Rendering part of a project, from a start to an end. The Export window
 * offered it until 3 Dec 2026 (Tyler: "remove the "which part" feature. We
 * dont need to export a specific part of a video"). An export asked for
 * before then keeps its part, and a retry of it still renders only that.
 *
 * The part is cut out of the timeline before the render sees it, the way the
 * editor's own split cuts a clip: a clip under the start loses the stretch
 * before it and its fades in, a clip under the end loses the stretch after it
 * and its fades out, and everything moves back so the file starts at the
 * part's start. The render then draws an ordinary, shorter timeline, so
 * everything an export does works the same on a part.
 *
 */

import { LEFT_OF_CUT, RIGHT_OF_CUT } from "@/lib/video/clip-fades"
import { sourceMsAt } from "@/lib/video/clip-playback"
import { markersInStretch, type TimelineMarker } from "@/lib/video/timeline-markers"

type StretchClip = {
  startMs: number
  durationMs: number
  trimStartMs: number
  speed?: number
  transition?: unknown
  wordTimes?: { startMs: number; endMs: number }[]
}

/**
 * The timeline from `startMs` to `endMs`, moved back to start at nought.
 * Clips wholly outside it are left out.
 */
export function timelineStretch<
  Clip extends StretchClip,
  Track extends { clips: Clip[] },
  Timeline extends { tracks: Track[]; markers?: TimelineMarker[] },
>(timeline: Timeline, startMs: number, endMs: number): Timeline {
  return {
    ...timeline,
    // The pins inside the part, counted from its start, so the export's
    // chapters start where its file does (timeline-markers.md).
    ...(timeline.markers
      ? { markers: markersInStretch(timeline.markers, startMs, endMs) }
      : {}),
    tracks: timeline.tracks.map((track) => ({
      ...track,
      clips: track.clips.flatMap((clip) => {
        const clipEndMs = clip.startMs + clip.durationMs
        if (clipEndMs <= startMs || clip.startMs >= endMs) return []
        let piece: Clip = { ...clip }
        if (piece.startMs < startMs) {
          const offset = startMs - piece.startMs
          piece = {
            ...piece,
            ...RIGHT_OF_CUT,
            startMs,
            durationMs: piece.durationMs - offset,
            trimStartMs: sourceMsAt(clip, offset),
            // Its edge is now a cut through one piece of footage, which
            // cannot blend in from the clip before.
            transition: undefined,
            // A caption's word times count from its own start.
            ...(clip.wordTimes
              ? {
                  wordTimes: clip.wordTimes.map((word) => ({
                    ...word,
                    startMs: word.startMs - offset,
                    endMs: word.endMs - offset,
                  })),
                }
              : {}),
          }
        }
        if (piece.startMs + piece.durationMs > endMs) {
          piece = { ...piece, ...LEFT_OF_CUT, durationMs: endMs - piece.startMs }
        }
        return [{ ...piece, startMs: piece.startMs - startMs }]
      }),
    })),
  }
}
