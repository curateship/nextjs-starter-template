import { timelineStretch } from "@/lib/video/export-stretch"
import { sortSubtitles, type Subtitle } from "@/lib/video/subtitles"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * Make a Short (Features/08 Part 1; `workspace/docs/shorts-from-a-walk.md`).
 * The video clips picked on a wide video's timeline become a new tall video:
 * the stretch from the first picked clip's start to the last one's end, every
 * track cut to it the way an export of part of a video was, moved back to
 * start at 0:00.
 *
 * Tyler, 9 Dec 2026: "Middle, slide by hand". Every full-frame video and
 * picture fills the tall frame from its middle, the way Fill already works
 * (clip-frame-fit.md), and is moved by dragging the picture in the player.
 */

/** YouTube's longest Short, three minutes. */
export const SHORT_MAX_MS = 180_000

export const SHORT_NO_VIDEO_MESSAGE = "Pick at least one video clip first."
export const SHORT_ALREADY_TALL_MESSAGE = "This video is already tall, so it is a Short as it is."

/** Whether a message is one of the refusals above, said as it is rather than as a failure. */
export function isShortRefusal(message: string) {
  return message === SHORT_NO_VIDEO_MESSAGE || message === SHORT_ALREADY_TALL_MESSAGE || message.startsWith("A Short is at most 3 minutes.")
}

/** "Young street walk Short 2" for a long video that has one Short already. */
export function shortName(videoName: string, shortsSoFar: number) {
  return `${videoName} Short ${shortsSoFar + 1}`
}

/** The refusal, said in the clip menu, or null when the picked clips make a Short. */
export function shortRefusal(timeline: ProjectTimeline, pickedIds: readonly string[]): string | null {
  if (timeline.aspect === "9:16") return SHORT_ALREADY_TALL_MESSAGE
  const stretch = pickedStretch(timeline, pickedIds)
  if (!stretch) return SHORT_NO_VIDEO_MESSAGE
  const length = stretch.endMs - stretch.startMs
  if (length > SHORT_MAX_MS) return `A Short is at most 3 minutes. These clips run ${formatClock(length)}.`
  return null
}

/** From the first picked video clip's start to the last one's end, or null with none picked. */
export function pickedStretch(timeline: ProjectTimeline, pickedIds: readonly string[]) {
  const picked = new Set(pickedIds)
  const clips = timeline.tracks.flatMap((track) => track.clips.filter((clip) => clip.kind === "video" && picked.has(clip.id)))
  if (!clips.length) return null
  return {
    startMs: Math.min(...clips.map((clip) => clip.startMs)),
    endMs: Math.max(...clips.map((clip) => clip.startMs + clip.durationMs)),
  }
}

/**
 * The Short's timeline. Throws the refusal when the picked clips make none, so
 * the menu says it before anything is sent.
 */
export function shortTimeline(timeline: ProjectTimeline, pickedIds: readonly string[]): ProjectTimeline {
  const refusal = shortRefusal(timeline, pickedIds)
  if (refusal) throw new Error(refusal)
  const { startMs, endMs } = pickedStretch(timeline, pickedIds)!
  const cut = timelineStretch({ tracks: timeline.tracks }, startMs, endMs)
  const subtitles = subtitlesInStretch(timeline.subtitles ?? [], startMs, endMs)
  return {
    aspect: "9:16",
    tracks: cut.tracks
      // An empty track would only be an empty row in the new video.
      .filter((track) => track.clips.length)
      .map((track) => ({
        ...track,
        clips: track.clips.map((clip) =>
          (clip.kind === "video" || clip.kind === "image") && fillsWholeFrame(clip)
            ? { ...clip, fit: "cover" as const, fillFocus: undefined }
            : clip
        ),
      })),
    ...(timeline.progressBar ? { progressBar: timeline.progressBar } : {}),
    ...(timeline.frameRate ? { frameRate: timeline.frameRate } : {}),
    ...(subtitles.length ? { subtitles } : {}),
  }
}

/** A picture with no size or box of its own covers the whole frame; a small one keeps its place. */
function fillsWholeFrame(clip: { scale?: number; boxWidth?: number; boxHeight?: number }) {
  return clip.scale === undefined && clip.boxWidth === undefined && clip.boxHeight === undefined
}

/** The subtitles shown inside the stretch, cut to it and moved back with it. */
export function subtitlesInStretch(lines: Subtitle[], startMs: number, endMs: number): Subtitle[] {
  return sortSubtitles(
    lines
      .filter((line) => line.endMs > startMs && line.startMs < endMs)
      .map((line) => ({
        ...line,
        startMs: Math.max(line.startMs, startMs) - startMs,
        endMs: Math.min(line.endMs, endMs) - startMs,
      }))
  )
}
