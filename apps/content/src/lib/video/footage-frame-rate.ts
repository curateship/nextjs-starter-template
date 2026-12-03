/**
 * How many frames a second a video is exported at, worked out from the clips
 * it is made of (`workspace/docs/frame-rate.md`).
 *
 * Tyler, 3 Dec 2026: "Shouldnt this be set within the timeline itself or the
 * format the video is recorded rather than export?" One clip filmed at 60
 * makes the whole video 60, so no clip loses frames. Clips filmed at 30 then
 * show each frame twice and look the same as before.
 */

import type { RenderFrameRate } from "./render"
import type { ProjectTimeline } from "./timeline-schema"

/**
 * Over this, a clip counts as filmed at 60. Screen recordings and phones
 * often film at an uneven rate that averages 44 or 55 a second, and 50 is
 * the European 60, so the line sits well clear of 30.
 */
const SIXTY_FROM = 40

/**
 * ffprobe's average frame rate, such as "30000/1001", in frames a second.
 * Null for "0/0" and anything else that is not a rate.
 */
export function parseFrameRate(text: string | null | undefined): number | null {
  const match = /^(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/.exec(text?.trim() ?? "")
  if (!match) return null
  const rate = Number(match[1]) / Number(match[2] ?? 1)
  return Number.isFinite(rate) && rate > 0 ? rate : null
}

/** What the footage gives, and whether a clip has not been read yet. */
export type FootageFrameRate = { rate: RenderFrameRate; unread: boolean }

/**
 * 60 when any video clip was filmed at more than 40 frames a second, else 30.
 * `rates` holds each file's rate: null while it is being read, 0 when it
 * could not be. A clip not read yet counts as 30 until it is.
 */
export function footageFrameRate(
  tracks: ProjectTimeline["tracks"],
  rates: ReadonlyMap<string, number | null>
): FootageFrameRate {
  let sixty = false
  let unread = false
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (clip.kind !== "video" || !clip.mediaId) continue
      const rate = rates.get(clip.mediaId)
      if (rate === undefined || rate === null) unread = true
      else if (rate > SIXTY_FROM) sixty = true
    }
  }
  return { rate: sixty ? 60 : 30, unread }
}

/** The rate an export is made at: the one picked, or the footage's. */
export function videoFrameRate(
  picked: RenderFrameRate | null | undefined,
  footage: FootageFrameRate
): RenderFrameRate {
  return picked ?? footage.rate
}
