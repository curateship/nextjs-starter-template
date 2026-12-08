/**
 * The description's Timestamps kept in step with the Clip preview
 * (`workspace/docs/clip-preview.md`, Timestamps). A preview at the start
 * moves the whole video later, so every typed time such as "02:36 CAA
 * Theatre" would point too early. When the preview's length changes from
 * `fromMs` to `toMs`, every Timestamp line moves by the difference and the
 * rest of the words are left alone.
 *
 * YouTube's rules hold throughout: the first Timestamp is 0:00 and each is at
 * least 10 seconds after the one before. So "00:00 Highlights" heads the list
 * only while the preview is 10 seconds or longer; a shorter preview keeps the
 * first line at 00:00 and moves the others.
 */

export const HIGHLIGHTS_TITLE = "Highlights"
/** YouTube's shortest gap between two Timestamps. */
export const TIMESTAMP_GAP_MS = 10_000

/** A line that starts with a time: "0:00 Intro", "02:36 CAA Theatre", "1:02:03 - End". */
const TIMESTAMP_LINE = /^(\s*)((?:(\d{1,2}):)?(\d{1,2}):([0-5]\d))(?=\s|$)(.*)$/

export type Stamp = { index: number; indent: string; ms: number; rest: string; minuteDigits: number; hours: boolean }

/** The time at the start of a line, or null when the line does not start with one. */
export function readStamp(line: string, index: number): Stamp | null {
  const found = TIMESTAMP_LINE.exec(line)
  if (!found) return null
  const [, indent, , hours, minutes, seconds, rest] = found
  const ms = ((hours ? Number(hours) * 3600 : 0) + Number(minutes) * 60 + Number(seconds)) * 1000
  return { index, indent, ms, rest, minuteDigits: minutes.length, hours: hours !== undefined }
}

/** The time in the line's own style: "02:36" stays two-digit, and hours are added past an hour. */
export function writeTime(ms: number, like: Stamp) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, "0")
  if (hours || like.hours) return `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
  return `${String(minutes).padStart(like.minuteDigits, "0")}:${seconds}`
}

function isHighlights(stamp: Stamp) {
  return stamp.ms === 0 && stamp.rest.trim().replace(/^[-–:]\s*/, "").toLowerCase() === HIGHLIGHTS_TITLE.toLowerCase()
}

/** The words with their Timestamps moved from a preview `fromMs` long to one `toMs` long. */
export function movePreviewTimestamps(words: string, fromMs: number, toMs: number): string {
  if (fromMs === toMs) return words
  let lines = words.split("\n")
  const highlights = lines.map(readStamp).find((stamp) => stamp && isHighlights(stamp))
  if (highlights) lines = lines.filter((_, index) => index !== highlights.index)
  const stamps = lines.map(readStamp).filter((stamp): stamp is Stamp => stamp !== null)
  if (!stamps.length) return words
  const first = stamps[0]
  const out = [...lines]
  for (const stamp of stamps) {
    // The time in the video proper, counted from where it starts.
    const ownMs = Math.max(0, stamp.ms - fromMs)
    const ms = stamp === first && toMs < TIMESTAMP_GAP_MS ? 0 : ownMs + toMs
    out[stamp.index] = `${stamp.indent}${writeTime(ms, stamp)}${stamp.rest}`
  }
  if (toMs >= TIMESTAMP_GAP_MS) {
    out.splice(first.index, 0, `${first.indent}${writeTime(0, first)} ${HIGHLIGHTS_TITLE}`)
  }
  return out.join("\n")
}
