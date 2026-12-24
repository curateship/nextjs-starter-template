import { z } from "zod"

/**
 * A video's subtitles (`workspace/docs/subtitles.md`): lines kept beside the
 * video, each with a start, an end and its words, that YouTube shows when the
 * viewer presses CC. Tyler, 5 Dec 2026: "This is not the caption for
 * transcript on our existing app. THis is caption like youtube subtitle so it
 * should be called subtitiles NOT caption."
 *
 * Captions are words drawn on the picture. Subtitles never are: they live on
 * the timeline beside the markers, are undone with the clips, and leave the
 * app only as a file. Nothing here touches the browser or a server.
 */

export const MAX_SUBTITLE_LINES = 2_000
export const SUBTITLE_TEXT_MAX = 300
/** A line typed by hand starts this long, or shorter when the next one starts sooner. */
export const NEW_SUBTITLE_MS = 2_000
/** The shortest a line can be squeezed to by dragging or a cut. */
export const MIN_SUBTITLE_MS = 100

export const SUBTITLES_FULL_MESSAGE = `A video holds at most ${MAX_SUBTITLE_LINES.toLocaleString("en")} subtitle lines. Delete some to add more.`
export const SUBTITLE_NO_ROOM_MESSAGE =
  "There is no room for a new line here. Move the playhead to a gap between lines."

export const subtitleSchema = z
  .object({
    id: z.string().min(1).max(64),
    startMs: z.number().finite().min(0),
    // May sit before the start while a time is being typed; the check marks it.
    endMs: z.number().finite().min(0),
    text: z.string().max(SUBTITLE_TEXT_MAX),
  })
  .strict()

export type Subtitle = z.infer<typeof subtitleSchema>

/** In time order, so the list, the lane and the file read the same way. */
export function sortSubtitles(lines: Subtitle[]) {
  return [...lines].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
}

/** The line showing at `ms`, if any. A line runs from its start up to, not including, its end. */
export function subtitleAt(lines: Subtitle[], ms: number): Subtitle | null {
  return lines.find((line) => line.startMs <= ms && ms < line.endMs) ?? null
}

/**
 * A new, empty line at `atMs`: 2 seconds long, or up to the next line when
 * that starts sooner. A playhead inside a line starts the new one where that
 * line ends. A string says why there is no line.
 */
export function addSubtitle(lines: Subtitle[], atMs: number, id: string): { lines: Subtitle[]; line: Subtitle } | string {
  if (lines.length >= MAX_SUBTITLE_LINES) return SUBTITLES_FULL_MESSAGE
  const sorted = sortSubtitles(lines)
  const covering = subtitleAt(sorted, atMs)
  const startMs = Math.max(0, Math.round(covering ? covering.endMs : atMs))
  const next = sorted.find((line) => line.startMs >= startMs && line.id !== covering?.id)
  const endMs = Math.min(startMs + NEW_SUBTITLE_MS, next ? next.startMs : Number.POSITIVE_INFINITY)
  if (endMs - startMs < MIN_SUBTITLE_MS) return SUBTITLE_NO_ROOM_MESSAGE
  const line = { id, startMs, endMs, text: "" }
  return { lines: sortSubtitles([...lines, line]), line }
}

/**
 * The line that starts right where this one ends, with no room between them
 * for a new line, or null when there is a real gap or nothing after it.
 */
export function lineStraightAfter(lines: Subtitle[], id: string): Subtitle | null {
  const sorted = sortSubtitles(lines)
  const index = sorted.findIndex((line) => line.id === id)
  const next = index === -1 ? undefined : sorted[index + 1]
  return next && next.startMs - sorted[index].endMs < MIN_SUBTITLE_MS ? next : null
}

export function changeSubtitle(
  lines: Subtitle[],
  id: string,
  patch: Partial<Pick<Subtitle, "startMs" | "endMs" | "text">>
): Subtitle[] {
  return sortSubtitles(
    lines.map((line) =>
      line.id === id
        ? {
            ...line,
            ...(patch.startMs !== undefined ? { startMs: Math.max(0, Math.round(patch.startMs)) } : {}),
            ...(patch.endMs !== undefined ? { endMs: Math.max(0, Math.round(patch.endMs)) } : {}),
            ...(patch.text !== undefined ? { text: patch.text.slice(0, SUBTITLE_TEXT_MAX) } : {}),
          }
        : line
    )
  )
}

export function removeSubtitles(lines: Subtitle[], ids: Iterable<string>) {
  const gone = new Set(ids)
  return lines.filter((line) => !gone.has(line.id))
}

/**
 * How far a line can be dragged on the lane: never past the end of the line
 * before it or the start of the line after it, so two lines never overlap by
 * dragging.
 */
export function subtitleRoom(lines: Subtitle[], id: string): { minMs: number; maxMs: number } {
  const sorted = sortSubtitles(lines)
  const index = sorted.findIndex((line) => line.id === id)
  return {
    minMs: index > 0 ? sorted[index - 1].endMs : 0,
    maxMs: index >= 0 && index < sorted.length - 1 ? sorted[index + 1].startMs : Number.POSITIVE_INFINITY,
  }
}

/**
 * The words with spaces tidied and blank lines dropped, the way a file
 * writes them. A line keeps at most its line breaks.
 */
export function subtitleWords(text: string) {
  return text
    .split("\n")
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
}

/**
 * Which part of the timeline an export drew (`workspace/docs/subtitles.md`):
 * a part of it from `startMs` to `endMs`, or the whole with an intro of
 * `introMs` in front. The render never does both (intro-and-outro.md).
 */
export type ExportWindow = { startMs: number; endMs: number | null; introMs: number }

export const WHOLE_TIMELINE: ExportWindow = { startMs: 0, endMs: null, introMs: 0 }

/**
 * The lines as an export's file shows them: only those inside the part
 * exported, cut to it and counted from its start, then later by the intro's
 * length. The words are always the video's as they are now.
 */
export function subtitlesInWindow<T extends { startMs: number; endMs: number }>(lines: T[], window: ExportWindow): T[] {
  const endMs = window.endMs ?? Number.POSITIVE_INFINITY
  return lines.flatMap((line) => {
    if (line.endMs <= window.startMs || line.startMs >= endMs) return []
    const startMs = Math.max(line.startMs, window.startMs) - window.startMs + window.introMs
    const end = Math.min(line.endMs, endMs) - window.startMs + window.introMs
    return end > startMs ? [{ ...line, startMs, endMs: end }] : []
  })
}

/** 61_250 as "1:01.2": minutes, seconds and tenths, with hours in front once there are any. */
export function subtitleTime(ms: number) {
  const tenths = Math.max(0, Math.round(ms / 100))
  const hours = Math.floor(tenths / 36_000)
  const minutes = Math.floor((tenths % 36_000) / 600)
  const seconds = `${String(Math.floor((tenths % 600) / 10)).padStart(2, "0")}.${tenths % 10}`
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`
}

/**
 * A time typed into a row, in milliseconds: "1:01.2", "61.25", "0:01,5" or
 * "1:02:03". Null for anything else.
 */
export function readSubtitleTime(value: string): number | null {
  const match = value.trim().replace(",", ".").match(/^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d{0,3})?)$/)
  if (!match) return null
  const [, first, second, seconds] = match
  const hours = second !== undefined ? Number(first) : 0
  const minutes = second !== undefined ? Number(second) : Number(first ?? 0)
  const ms = Math.round((hours * 3600 + minutes * 60 + Number(seconds)) * 1000)
  return Number.isFinite(ms) ? ms : null
}
