/**
 * When a file was filmed, taken or recorded, from the tags ffprobe reads out
 * of it (workspace/docs/media-panel.md, "List or grid"). Cameras write it two
 * ways, and each is kept the way it can be read right:
 *
 * - **A day in local time** (an iPhone's own date, a photo's "taken" date):
 *   the day as the camera wrote it, `{ on: "2026-12-04" }`.
 * - **A moment in UTC** (every camera's `creation_time`; a DJI drone writes
 *   only this): the full moment, `{ at: "2026-12-05T01:00:00.000Z" }`, which
 *   the list shows as the day it was where the viewer is. Its UTC day would
 *   be wrong for an evening clip west of London: 8pm on Dec 4 in Toronto is
 *   already Dec 5 in UTC.
 */
export type Recorded = { on: string } | { at: string }

/** A camera with no clock set writes 1904 or 1970; nothing filmed before this is believed. */
const EARLIEST = "1990-01-01"

/**
 * The tags tried, best first, and how each is written. Keys are compared
 * without case.
 */
const DATE_TAGS: { key: string; written: "local" | "utc" }[] = [
  // "2026-12-04T19:18:43-0500"
  { key: "com.apple.quicktime.creationdate", written: "local" },
  // "2026:12:04 19:18:43"
  { key: "exififd/datetimeoriginal", written: "local" },
  // "2026-12-05T00:18:43.000000Z"
  { key: "creation_time", written: "utc" },
  // Some sound files': "2024-01-02", with no time.
  { key: "date", written: "local" },
]

/**
 * When the file was recorded, or null when no tag holds a believable date:
 * none at all, a zero date, one before 1990, or one after tomorrow (a wrong
 * clock).
 */
export function recordedFromTags(tags: Record<string, string> | undefined, today: Date = new Date()): Recorded | null {
  if (!tags) return null
  const byKey = new Map(Object.entries(tags).map(([key, value]) => [key.toLowerCase(), value]))
  // A day ahead of UTC's today, as a file filmed this evening east of here may carry tomorrow's date.
  const latest = new Date(today.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  for (const { key, written } of DATE_TAGS) {
    const value = byKey.get(key)
    const day = dayOf(value)
    if (!day || day < EARLIEST || day > latest) continue
    if (written === "local") return { on: day }
    const at = momentOf(value!)
    if (at) return { at }
  }
  return null
}

/** The "YYYY-MM-DD" at the start of a tag, whether written with dashes or EXIF's colons. */
function dayOf(value: string | undefined) {
  const match = /^\s*(\d{4})[-:](\d{2})[-:](\d{2})/.exec(value ?? "")
  if (!match) return null
  const [, year, month, day] = match
  // A real day of the calendar, so "2026:02:31" is not believed.
  const checked = new Date(`${year}-${month}-${day}T00:00:00Z`)
  if (Number.isNaN(checked.getTime()) || checked.toISOString().slice(0, 10) !== `${year}-${month}-${day}`) return null
  return `${year}-${month}-${day}`
}

/** A UTC tag as an ISO moment, to the second: "2026-12-05T00:18:43.000Z". */
function momentOf(value: string) {
  const match = /^\s*(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/.exec(value)
  if (!match) return null
  const moment = new Date(`${match[1]}T${match[2]}Z`)
  return Number.isNaN(moment.getTime()) ? null : moment.toISOString()
}
