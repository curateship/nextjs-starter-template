import type { AspectRatio } from "@/lib/video/timeline-schema"

/**
 * YouTube's end screen (Features/08 Parts 3 and 7;
 * `workspace/docs/youtube/end-screen.md`): a Subscribe circle and one video
 * box over the last 20 seconds of a long video.
 *
 * Measured on 9 Dec 2026 from YouTube's own end screen data
 * (`endscreen.endscreenRenderer.elements` on the watch page) of 256 walking
 * tour videos found by searching YouTube. 99 had an end screen, and 18 of
 * those were exactly one video and one Subscribe. 8 of the 18 used the same
 * places, the ones below: the video bottom left, Subscribe bottom right.
 * Every video box was 0.323 of the player's width, or 0.449 when made bigger
 * by hand, and every Subscribe circle 0.154. Elements came up 19.5 to 20.5
 * seconds before the end, when the creator left them at YouTube's longest.
 *
 * Each box is a share of a 16:9 frame: `left` and `top` from its top left
 * corner, `width` and `height` of the frame's width and height. YouTube gives
 * a width and a shape, so the heights are worked out: the 16:9 video box is
 * as tall a share as it is wide, and the round Subscribe is 0.154 × 16 / 9 of
 * the frame's height.
 */

/** How long before the end the boxes are up. YouTube's longest end screen. */
export const END_SCREEN_MS = 20_000

/** End screens are drawn on long videos, which are wide; a tall video is a Short and has none. */
export const END_SCREEN_ASPECT: AspectRatio = "16:9"

export type EndScreenBox = { id: "video" | "subscribe"; label: string; left: number; top: number; width: number; height: number }

export const END_SCREEN_BOXES: readonly EndScreenBox[] = [
  { id: "video", label: "the video box", left: 0.023, top: 0.525, width: 0.323, height: 0.323 },
  { id: "subscribe", label: "Subscribe", left: 0.823, top: 0.549, width: 0.154, height: 0.274 },
]

/**
 * Where on the timeline the end screen comes up. The project's outro is put
 * on after the timeline at export (intro-and-outro.md), so it takes the first
 * of the 20 seconds; with an outro of 20 seconds or more, nothing on the
 * timeline is under the end screen and this is null.
 */
export function endScreenFromMs(durationMs: number, outroMs = 0): number | null {
  if (durationMs <= 0 || outroMs >= END_SCREEN_MS) return null
  return Math.max(0, durationMs + outroMs - END_SCREEN_MS)
}

/** Whether `ms` falls under the end screen on a video `durationMs` long with an outro `outroMs` long. */
export function inEndScreen(ms: number, durationMs: number, outroMs = 0) {
  const from = endScreenFromMs(durationMs, outroMs)
  return from !== null && ms >= from && ms <= durationMs
}

/** The box a point on the frame (shares, 0.5/0.5 the middle) falls inside, if any. */
export function endScreenBoxAt(x: number, y: number): EndScreenBox | null {
  return END_SCREEN_BOXES.find((box) => x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height) ?? null
}

type OverlayClip = {
  id: string
  kind: string
  name: string
  startMs: number
  durationMs: number
  x?: number
  y?: number
  scale?: number
  boxWidth?: number
  boxHeight?: number
}

export type EndScreenClash = { clipId: string; name: string; atMs: number; box: EndScreenBox }

/** How long a clip's name may run in the Export window's end screen warning before it is cut. */
export const CLASH_NAME_MAX = 30

/**
 * A clip's name as the end screen warning says it: in quotes, and cut with "…" past about 30 characters, so a
 * text clip's whole sentence doesn't fill the line (Polish/13 Part 28). A clip with no name is "a clip".
 */
export function clashNameWords(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ")
  if (!trimmed) return "a clip"
  const cut = trimmed.length > CLASH_NAME_MAX ? `${trimmed.slice(0, CLASH_NAME_MAX).trimEnd()}…` : trimmed
  return `"${cut}"`
}

/**
 * Text, shapes and stickers, and pictures or videos smaller than the frame,
 * whose middle sits inside an end screen box while it is up. A full-frame
 * picture is the video itself and is meant to be under the boxes. Each clip is
 * named once, at the first moment it is under one.
 */
export function endScreenClashes(
  tracks: readonly { clips: readonly OverlayClip[] }[],
  aspect: AspectRatio,
  durationMs: number,
  outroMs = 0
): EndScreenClash[] {
  const from = aspect === END_SCREEN_ASPECT ? endScreenFromMs(durationMs, outroMs) : null
  if (from === null) return []
  const clashes: EndScreenClash[] = []
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (clip.startMs + clip.durationMs <= from) continue
      if (!overlays(clip)) continue
      const box = endScreenBoxAt(clip.x ?? 0.5, clip.y ?? 0.5)
      if (box) clashes.push({ clipId: clip.id, name: clip.name, atMs: Math.max(clip.startMs, from), box })
    }
  }
  return clashes.sort((a, b) => a.atMs - b.atMs)
}

function overlays(clip: OverlayClip) {
  if (clip.kind === "text" || clip.kind === "shape") return true
  if (clip.kind === "video" || clip.kind === "image") return clip.scale !== undefined || clip.boxWidth !== undefined || clip.boxHeight !== undefined
  return false
}
