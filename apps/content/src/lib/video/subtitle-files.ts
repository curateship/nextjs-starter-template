import { srtTime, toSrt, type SubtitleLine } from "./srt"
import { MAX_SUBTITLE_LINES, SUBTITLE_TEXT_MAX, subtitleWords } from "./subtitles"

/**
 * Subtitle files in and out (`workspace/docs/subtitles.md`, Parts 7 and 8):
 * an .srt, a .vtt or YouTube's own .sbv read into lines, and the lines
 * written back out as any of the three or as plain words. A file's times are
 * the video's own, counted from the start of its timeline.
 */

export const SUBTITLE_FILE_KINDS = ["srt", "vtt", "sbv", "txt"] as const
export type SubtitleFileKind = (typeof SUBTITLE_FILE_KINDS)[number]

export const SUBTITLE_FILE_LABEL: Record<SubtitleFileKind, string> = {
  srt: ".srt",
  vtt: ".vtt",
  sbv: ".sbv",
  txt: "Plain words",
}

/** What the file picker offers. */
export const SUBTITLE_FILE_ACCEPT = ".srt,.vtt,.sbv,text/vtt,application/x-subrip"
/** Bigger than any real subtitle file, small enough to read in the browser at once. */
export const SUBTITLE_FILE_MAX_BYTES = 2_000_000

export const SUBTITLE_FILE_TOO_BIG_MESSAGE = "That file is too big to be a subtitle file. Pick an .srt, .vtt or .sbv file."
export const SUBTITLE_FILE_KIND_MESSAGE = "That is not a subtitle file. Pick an .srt, .vtt or .sbv file."
export const SUBTITLE_FILE_EMPTY_MESSAGE = "That file has no subtitle lines in it."
const SUBTITLE_FILE_TOO_MANY_MESSAGE = `That file has more than ${MAX_SUBTITLE_LINES.toLocaleString("en")} lines, which is more than a video holds.`

/** "h:mm:ss.mmm", "mm:ss.mmm" or "hh:mm:ss,mmm", whichever the file wrote. */
const TIME = String.raw`(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})`
const ARROW_LINE = new RegExp(String.raw`^\s*${TIME}\s*-->\s*${TIME}(?:\s.*)?$`)
const SBV_LINE = new RegExp(String.raw`^\s*${TIME}\s*,\s*${TIME}\s*$`)

function ms(hours: string | undefined, minutes: string, seconds: string, fraction: string) {
  return (
    (Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000 + Number(fraction.padEnd(3, "0"))
  )
}

/** Tags a player styles with (<i>, <c.yellow>, <v Sam>, {\an8}) off, and the common entities read. */
function plainText(lines: string[]) {
  return subtitleWords(
    lines
      .join("\n")
      .replace(/<[^>]*>/g, "")
      .replace(/\{\\[^}]*\}/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
  )
}

type SubtitleFileRead = { lines: SubtitleLine[] } | { error: string }

/**
 * The lines in a file's words, in time order. A file that cannot be read
 * says which of its lines went wrong first, counted from 1 as a text editor
 * counts them; a line with no words is left out.
 */
export function readSubtitleFile(contents: string): SubtitleFileRead {
  const rows = contents.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n")
  const vtt = /^WEBVTT\b/.test(rows[0]?.trim() ?? "")
  const lines: SubtitleLine[] = []
  let row = vtt ? 1 : 0
  while (row < rows.length) {
    // Blank lines between cues, however many.
    if (!rows[row].trim()) {
      row += 1
      continue
    }
    const start = row
    const block: string[] = []
    while (row < rows.length && rows[row].trim()) block.push(rows[row++])
    // A .vtt's notes, styles and regions are not lines.
    if (vtt && /^(NOTE|STYLE|REGION)\b/.test(block[0].trim())) continue
    // An .srt numbers its cues and a .vtt may name them: the time is on the
    // first or second line of the block.
    const timeAt = [0, 1].find((index) => ARROW_LINE.test(block[index] ?? "") || SBV_LINE.test(block[index] ?? ""))
    if (timeAt === undefined) {
      const bad = start + (block.length > 1 && /^\s*\d+\s*$/.test(block[0]) ? 1 : 0)
      return { error: `Line ${bad + 1} should be a time, such as 00:00:01,000 --> 00:00:03,500, and it reads "${rows[bad].trim().slice(0, 60)}".` }
    }
    const match = (block[timeAt].match(ARROW_LINE) ?? block[timeAt].match(SBV_LINE))!
    const startMs = ms(match[1], match[2], match[3], match[4])
    const endMs = ms(match[5], match[6], match[7], match[8])
    if (endMs <= startMs) {
      return { error: `Line ${start + timeAt + 1} ends before it starts.` }
    }
    const text = plainText(block.slice(timeAt + 1))
    if (text.length > SUBTITLE_TEXT_MAX) {
      return { error: `The words under line ${start + timeAt + 1} run past ${SUBTITLE_TEXT_MAX} characters.` }
    }
    if (!text) continue
    lines.push({ startMs, endMs, text })
    if (lines.length > MAX_SUBTITLE_LINES) return { error: SUBTITLE_FILE_TOO_MANY_MESSAGE }
  }
  if (!lines.length) return { error: SUBTITLE_FILE_EMPTY_MESSAGE }
  return { lines: lines.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs) }
}

/** 1250 as "00:00:01.250", the time a .vtt file writes. */
function vttTime(ms: number) {
  return srtTime(ms).replace(",", ".")
}

/** 1250 as "0:00:01.250", the time YouTube's .sbv writes. */
function sbvTime(ms: number) {
  return vttTime(ms).replace(/^0(\d)/, "$1")
}

/** The lines a file can hold: words in them and a real length. */
function fileLines(lines: SubtitleLine[]) {
  return lines
    .map((line) => ({ ...line, text: subtitleWords(line.text) }))
    .filter((line) => line.text && line.endMs > line.startMs)
}

/** The file's words, or "" when there is nothing to write. */
export function writeSubtitleFile(kind: SubtitleFileKind, lines: SubtitleLine[]): string {
  const kept = fileLines(lines)
  if (!kept.length) return ""
  if (kind === "srt") return toSrt(kept)
  if (kind === "vtt") {
    return `WEBVTT\n\n${kept.map((line) => `${vttTime(line.startMs)} --> ${vttTime(line.endMs)}\n${line.text}\n`).join("\n")}`
  }
  if (kind === "sbv") {
    return kept.map((line) => `${sbvTime(line.startMs)},${sbvTime(line.endMs)}\n${line.text}\n`).join("\n")
  }
  return `${kept.map((line) => line.text.replace(/\n/g, " ")).join("\n")}\n`
}

/** "My video (Spanish).srt": the video's name, its language when it has one. */
export function subtitleFileName(videoName: string, language: string | null, kind: SubtitleFileKind) {
  const base = (videoName.trim() || "Subtitles").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100)
  return `${base}${language ? ` (${language})` : ""}.${kind}`
}

/** The kind a picked file's name says it is, or null for anything else. */
export function subtitleFileKindOf(fileName: string): Exclude<SubtitleFileKind, "txt"> | null {
  const extension = fileName.toLowerCase().split(".").pop()
  return extension === "srt" || extension === "vtt" || extension === "sbv" ? extension : null
}
