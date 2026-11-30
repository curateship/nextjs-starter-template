import type { TallyVideoDetail } from "@/lib/content-app/channel-tracker/tally"

/**
 * Finding each older video's month without reading every one in full (Tyler,
 * 29 Nov 2026: "a channel does not need to read all 1600 videos. It just
 * needs to read each month individually").
 *
 * A channel's tab lists its videos newest first, so two videos read in full
 * with the same month hold only videos of that month between them. The
 * finder reads the middle video of each stretch whose two ends fall in
 * different months, halving it until every stretch sits inside one month,
 * and gives every video in such a stretch that month. About 4 reads a month
 * at 15 videos a month, where reading each would take 15.
 *
 * This file only plans, from the rows as they stand; `findOneMonth` in
 * `tallies.ts` reads the video it names and writes the months.
 */

export type FinderRow = { videoId: string; detail: TallyVideoDetail; postedAt: Date }

export type MonthPlan = {
  /** Videos whose month is now known, each with a day inside it. */
  placed: Array<{ videoId: string; postedAt: Date }>
  /** The one video to read in full next, or null when nothing more can be learned. */
  read: string | null
}

const monthOf = (at: Date) => `${at.getUTCFullYear()}-${at.getUTCMonth()}`

/** Still to place: a quick read's date alone, or a video YouTube would not show (read once, never again). */
const unplaced = (row: FinderRow) => row.detail === "rough" || row.detail === "skipped"

/**
 * The plan for one side of a channel, its rows in the tab's order, newest
 * first. Only videos read in full are fixed points; a placed video's day is
 * a stand-in inside its month.
 */
export function planMonths(rows: readonly FinderRow[]): MonthPlan {
  const placed: MonthPlan["placed"] = []
  const anchors = rows.flatMap((row, place) => (row.detail === "exact" ? [place] : []))

  // Stretches between two read videos of one month: everything inside is that month.
  const open: Array<{ from: number; to: number }> = []
  for (let index = 1; index < anchors.length; index += 1) {
    const from = anchors[index - 1]
    const to = anchors[index]
    if (to - from < 2) continue
    const newer = rows[from].postedAt
    const older = rows[to].postedAt
    if (monthOf(newer) === monthOf(older)) {
      const middle = new Date((newer.getTime() + older.getTime()) / 2)
      for (let place = from + 1; place < to; place += 1) if (unplaced(rows[place])) placed.push({ videoId: rows[place].videoId, postedAt: middle })
    } else if (rows.slice(from + 1, to).some(unplaced)) {
      open.push({ from, to })
    }
  }

  // Each end needs a read video before anything past it can be placed: the oldest first, then the newest.
  const canRead = (place: number) => rows[place].detail === "rough"
  const last = anchors.length ? anchors[anchors.length - 1] : -1
  for (let place = rows.length - 1; place > last; place -= 1) if (canRead(place)) return { placed, read: rows[place].videoId }
  const first = anchors.length ? anchors[0] : rows.length
  for (let place = 0; place < first; place += 1) if (canRead(place)) return { placed, read: rows[place].videoId }

  // The widest stretch still spanning two months, read at its middle, or the nearest readable video to it.
  open.sort((a, b) => b.to - b.from - (a.to - a.from))
  for (const stretch of open) {
    const middle = Math.floor((stretch.from + stretch.to) / 2)
    for (let step = 0; step < stretch.to - stretch.from; step += 1) {
      for (const place of [middle - step, middle + step]) {
        if (place > stretch.from && place < stretch.to && canRead(place)) return { placed, read: rows[place].videoId }
      }
    }
  }
  return { placed, read: null }
}

const monthNumber = (at: Date) => at.getUTCFullYear() * 12 + at.getUTCMonth()

/**
 * The videos whose month counts on the Months tab: read in full or placed,
 * and in a month the finder has finished (Tyler, 29 Nov 2026, of months
 * showing 1 video while the finder was halfway: "why does it say 1?").
 *
 * A video still unknown (a quick read's date alone, or waiting to be read)
 * sits between the nearest read video newer than it and the nearest older
 * one, so it may belong to any month from the older one's to the newer
 * one's. Those months are not finished, and none of their videos count yet.
 * A video YouTube would not show (`skipped`) never blocks a month: it can
 * never be known, so it is left out rather than holding its months back.
 *
 * Rows of one side, in the tab's order, newest first. Returns the ids of the
 * videos that count.
 */
export function settledVideos(rows: readonly FinderRow[]): Set<string> {
  return monthState(rows).settled
}

/**
 * The months of one side still being counted, "2021-03", between the side's
 * oldest video and `at`: each month an unknown video could belong to. They
 * show as "Counting" on the Months tab rather than missing (Tyler, 29 Nov
 * 2026: "i dont know ... why some months are not shown", then "so fix it").
 */
export function countingMonths(rows: readonly FinderRow[], at: Date): Set<string> {
  const { open } = monthState(rows)
  const months = new Set<string>()
  if (!open.length || !rows.length) return months
  const oldest = Math.min(...rows.map((row) => monthNumber(row.postedAt)))
  const newest = monthNumber(at)
  for (const [from, to] of open) {
    for (let month = Math.max(from, oldest); month <= Math.min(to, newest); month += 1) {
      months.add(`${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`)
    }
  }
  return months
}

function monthState(rows: readonly FinderRow[]): { settled: Set<string>; open: Array<[number, number]> } {
  const anchors = rows.flatMap((row, place) => (row.detail === "exact" ? [place] : []))
  const open: Array<[number, number]> = []
  let anchor = 0
  for (let place = 0; place < rows.length; place += 1) {
    while (anchor < anchors.length && anchors[anchor] < place) anchor += 1
    const detail = rows[place].detail
    if (detail !== "rough" && detail !== "waiting") continue
    const newer = anchor > 0 ? anchors[anchor - 1] : null
    const older = anchor < anchors.length ? anchors[anchor] : null
    open.push([
      older === null ? Number.NEGATIVE_INFINITY : monthNumber(rows[older].postedAt),
      newer === null ? Number.POSITIVE_INFINITY : monthNumber(rows[newer].postedAt),
    ])
  }
  const settled = new Set<string>()
  for (const row of rows) {
    if (row.detail !== "exact" && row.detail !== "month") continue
    const month = monthNumber(row.postedAt)
    if (!open.some(([from, to]) => month >= from && month <= to)) settled.add(row.videoId)
  }
  return { settled, open }
}
