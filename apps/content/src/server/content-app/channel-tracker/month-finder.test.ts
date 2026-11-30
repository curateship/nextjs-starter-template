import { describe, expect, it } from "vitest"

import { countingMonths, planMonths, settledVideos, type FinderRow } from "./month-finder"

const day = (text: string) => new Date(`${text}T12:00:00Z`)

/** Rows in the tab's order, newest first; a date string means read in full, null means only "5 years ago". */
function rows(...dates: Array<string | null>): FinderRow[] {
  return dates.map((date, place) => ({ videoId: `v${place}`, detail: date ? "exact" : "rough", postedAt: day(date ?? "2021-11-30") }))
}

/** Reads the planned video as if YouTube gave it this date, until the plan has nothing left to read. */
function finish(start: FinderRow[], truth: string[]) {
  const table = start.map((row) => ({ ...row }))
  let reads = 0
  for (;;) {
    const plan = planMonths(table)
    for (const done of plan.placed) {
      const row = table.find((each) => each.videoId === done.videoId)!
      row.detail = "month"
      row.postedAt = done.postedAt
    }
    if (!plan.read) return { table, reads }
    const row = table.find((each) => each.videoId === plan.read)!
    row.detail = "exact"
    row.postedAt = day(truth[Number(plan.read.slice(1))])
    reads += 1
  }
}

describe("finding each older video's month", () => {
  it("places everything between two read videos of one month in that month, and reads nothing more", () => {
    const plan = planMonths(rows("2021-03-28", null, null, "2021-03-02"))
    expect(plan.placed.map((each) => [each.videoId, each.postedAt.toISOString().slice(0, 7)])).toEqual([
      ["v1", "2021-03"],
      ["v2", "2021-03"],
    ])
    expect(plan.read).toBeNull()
  })

  it("reads the oldest end first, then the middle of a stretch spanning two months", () => {
    expect(planMonths(rows("2021-05-10", null, null, null, null)).read).toBe("v4")
    expect(planMonths(rows("2021-05-10", null, null, null, "2021-01-02")).read).toBe("v2")
  })

  it("never reads a video YouTube would not show again, and tries its neighbour", () => {
    const table = rows("2021-05-10", null, null, null, "2021-01-02")
    table[2].detail = "skipped"
    expect(planMonths(table).read).toBe("v1")
  })

  it("counts a month only once every video that could be in it is found", () => {
    // Read: Dec, then Mar; the two unknown videos between could be in any month from Mar to Dec, so none counts.
    const table = rows("2021-12-20", null, null, "2021-03-15", "2021-03-01")
    expect([...settledVideos(table)]).toEqual([])
    table[1].detail = "skipped"
    table[2].detail = "skipped"
    // Nothing unknown is left: Dec and both Marches count; a video YouTube would not show never holds a month back.
    expect([...settledVideos(table)].sort()).toEqual(["v0", "v3", "v4"])
    // An unknown video older than the oldest read one holds back that month and every month before it.
    const tail = rows("2021-12-20", "2021-06-01", null)
    expect([...settledVideos(tail)]).toEqual(["v0"])
  })

  it("names the months still being counted, so they show as Counting rather than missing", () => {
    // Read: May, then Feb; the unknown video between could be in Feb, Mar, Apr or May.
    expect([...countingMonths(rows("2021-05-10", null, "2021-02-03"), day("2026-11-29"))]).toEqual(["2021-02", "2021-03", "2021-04", "2021-05"])
    // Nothing unknown: nothing is being counted.
    expect([...countingMonths(rows("2021-05-10", "2021-02-03"), day("2026-11-29"))]).toEqual([])
  })

  it("finds every month of a year's 120 videos in far fewer reads than 120, each in its true month", () => {
    // Ten videos a month, newest first, from Dec 2021 back to Jan 2021, then the newest one already read.
    const truth = Array.from({ length: 120 }, (_, place) => {
      const month = 12 - Math.floor(place / 10)
      return `2021-${String(month).padStart(2, "0")}-${String(28 - (place % 10) * 2).padStart(2, "0")}`
    })
    const start = rows(truth[0], ...Array<null>(119).fill(null))
    const { table, reads } = finish(start, truth)
    expect(table.every((row, place) => row.postedAt.toISOString().slice(0, 7) === truth[place].slice(0, 7))).toBe(true)
    expect(reads).toBeLessThan(60)
  })
})
