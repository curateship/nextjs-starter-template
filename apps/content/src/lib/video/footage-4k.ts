/**
 * Whether a video's footage can be exported in 4K (`workspace/docs/4k-export.md`).
 *
 * Tyler, 6 Dec 2026, picked "New 4K row" for the Export window: a fourth
 * quality above Best, shown only when a clip was filmed in 4K, so a video
 * made of phone clips or screen recordings never offers a size its footage
 * does not have.
 */

import type { ProjectTimeline } from "./timeline-schema"

/**
 * The shorter side of a 4K frame: 3840 by 2160 wide, 2160 by 3840 tall. A
 * clip counts as 4K at this or more, whichever way up it was filmed.
 */
export const FOUR_K_SHORT_SIDE = 2160

/**
 * True when any video clip's original was filmed at 4K or more. `shortSides`
 * holds each file's shorter side: null while it is being read, 0 when it
 * could not be. A clip not read yet does not count, the way the Frame rate
 * card counts it as 30 until it is (footage-frame-rate.ts), so the row
 * appears once its file has been read.
 */
export function footageIs4k(
  tracks: ProjectTimeline["tracks"],
  shortSides: ReadonlyMap<string, number | null>
) {
  return tracks.some((track) =>
    track.clips.some(
      (clip) =>
        clip.kind === "video" &&
        Boolean(clip.mediaId) &&
        (shortSides.get(clip.mediaId!) ?? 0) >= FOUR_K_SHORT_SIDE
    )
  )
}
