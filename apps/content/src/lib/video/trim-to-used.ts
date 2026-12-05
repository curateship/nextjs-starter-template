import type { ProjectTimeline } from "@/lib/video/timeline-schema"

/**
 * Trim originals to what's used (`workspace/docs/trim-to-used.md`; Features
 * task Part 7): the sums, with nothing to do with files or the
 * database, so the plan the window shows and the cut the worker makes agree.
 *
 * A file's used parts are where each clip of it reads the file: from its
 * trim start for as long as it runs, times its speed. Each is widened by
 * `TRIM_PAD_MS` either side, so a small change to the cut still has footage,
 * and parts that touch are joined. The kept file is those parts one after
 * another; a clip then reads the same moment at its new place.
 */

/** Kept either side of each used part (Tyler, 4 Dec 2026: "keeps a few seconds either side"). */
export const TRIM_PAD_MS = 3_000
/** Less than this share freed is not worth a cut that cannot be undone. */
export const TRIM_MIN_SAVING = 0.1

export const TRIMMING_ALREADY = "This video is being trimmed already."
export const NOTHING_TO_TRIM = "Nothing to trim: every file is used in full, used somewhere else, or looped."
/** The refusals the window shows as they are. */
export const TRIM_REFUSALS: readonly string[] = [TRIMMING_ALREADY, NOTHING_TO_TRIM, "Video not found"]

export type SourceRange = { fromMs: number; toMs: number }
/** One kept part: where it was in the original, and where it starts in the kept file. */
export type KeptPart = SourceRange & { atMs: number }

type TimelineClip = ProjectTimeline["tracks"][number]["clips"][number]

/** The clips that read this file, on any lane. */
function clipsOf(timeline: ProjectTimeline, mediaId: string): TimelineClip[] {
  return timeline.tracks.flatMap((track) => track.clips.filter((clip) => clip.mediaId === mediaId && (clip.kind === "video" || clip.kind === "audio")))
}

/** The part of the file one clip reads. */
export function clipSourceRange(clip: Pick<TimelineClip, "trimStartMs" | "durationMs" | "speed">): SourceRange {
  return { fromMs: clip.trimStartMs, toMs: clip.trimStartMs + clip.durationMs * (clip.speed ?? 1) }
}

/**
 * The parts of the file to keep, widened and joined, oldest moment first; or
 * null when a clip loops, since a looped clip may read the whole file.
 */
export function usedRanges(timeline: ProjectTimeline, mediaId: string, totalMs: number): SourceRange[] | null {
  const clips = clipsOf(timeline, mediaId)
  if (clips.some((clip) => clip.loop)) return null
  const widened = clips
    .map(clipSourceRange)
    .map((range) => ({ fromMs: Math.max(0, range.fromMs - TRIM_PAD_MS), toMs: Math.min(totalMs, range.toMs + TRIM_PAD_MS) }))
    .filter((range) => range.toMs > range.fromMs)
    .sort((a, b) => a.fromMs - b.fromMs)
  return joinRanges(widened)
}

/** Ranges that touch or overlap become one. Expects them in order. */
export function joinRanges(ranges: SourceRange[]): SourceRange[] {
  const joined: SourceRange[] = []
  for (const range of ranges) {
    const last = joined[joined.length - 1]
    if (last && range.fromMs <= last.toMs) last.toMs = Math.max(last.toMs, range.toMs)
    else joined.push({ ...range })
  }
  return joined
}

export function keptMs(ranges: SourceRange[]): number {
  return ranges.reduce((sum, range) => sum + (range.toMs - range.fromMs), 0)
}

/**
 * Each part moved back to the keyframe at or before its start, since a file
 * is cut without being made again and can only start a part on a keyframe.
 * Parts that then touch are joined. `keyframesMs` in order.
 */
export function alignToKeyframes(ranges: SourceRange[], keyframesMs: number[]): SourceRange[] {
  const aligned = ranges.map((range) => {
    let start = 0
    for (const frame of keyframesMs) {
      if (frame <= range.fromMs) start = frame
      else break
    }
    return { fromMs: start, toMs: range.toMs }
  })
  return joinRanges(aligned)
}

/** Where each kept part starts in the kept file. */
export function placeParts(ranges: SourceRange[]): KeptPart[] {
  let at = 0
  return ranges.map((range) => {
    const part = { ...range, atMs: at }
    at += range.toMs - range.fromMs
    return part
  })
}

/**
 * The timeline with every clip of `mediaId` reading the kept file instead,
 * at the same moment of footage; or null when a clip reads footage that was
 * not kept (the video changed since the plan was made).
 */
export function remapTimeline(timeline: ProjectTimeline, mediaId: string, nextMediaId: string, parts: KeptPart[], nextTotalMs: number): ProjectTimeline | null {
  let lost = false
  const tracks = timeline.tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) => {
      if (clip.mediaId !== mediaId) return clip
      const range = clipSourceRange(clip)
      // A hair of slack for the rounding of speeds and the file's own timing.
      const part = parts.find((each) => range.fromMs >= each.fromMs - 1 && range.toMs <= each.toMs + 1)
      if (!part) {
        lost = true
        return clip
      }
      const { url: _url, ...rest } = clip
      return {
        ...rest,
        mediaId: nextMediaId,
        trimStartMs: Math.max(0, part.atMs + (clip.trimStartMs - part.fromMs)),
        sourceDurationMs: nextTotalMs,
      }
    }),
  }))
  return lost ? null : { ...timeline, tracks }
}

/** A size as the window and the bell say it: whole MB under a gigabyte, one decimal above. */
export function trimBytesText(bytes: number) {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`
}

/** One file of a plan, as much of it as the window needs. */
export type TrimPlanLine = { name: string; freedBytes: number; skipped: string | null }

/** The window's words: what the trim cuts and frees, and each file left whole with why. */
export function trimPlanWords(files: TrimPlanLine[]) {
  const cut = files.filter((file) => !file.skipped)
  const freed = cut.reduce((sum, file) => sum + file.freedBytes, 0)
  return {
    lead: `Cuts ${cut.length} ${cut.length === 1 ? "file" : "files"} down to the parts this video uses, keeping ${TRIM_PAD_MS / 1000} seconds either side, and frees about ${trimBytesText(freed)}. The cut-away footage is gone for good, and older saved versions of this video lose it too.`,
    whole: files.filter((file) => file.skipped).map((file) => `${file.name}: ${file.skipped}`),
  }
}
