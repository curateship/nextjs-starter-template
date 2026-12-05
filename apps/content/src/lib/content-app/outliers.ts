import { typical } from "@/lib/viral/viral"

/**
 * The trackers' outliers (`workspace/docs/ig-account-tracker.md`,
 * `workspace/docs/tools.md`): a post or video at 3 times its kind's usual or
 * more. IG Account Tracker and YT Channel Tracker both work them out here,
 * so the two always agree on what an outlier is.
 */

/** This many times its kind's usual or more is an outlier (IG task Part 14: "3 times the account's usual or more"). */
export const OUTLIER_TIMES = 3

/** A kind needs this many items with numbers before any usual is said, as IG Research's Outlier figure does. */
const OUTLIER_MIN_ITEMS = 5

/** How many of its kind posted nearest to an item make its usual: about ten either side. */
export const OUTLIER_NEIGHBOURS = 20

/**
 * Each item's measure against the usual of its kind at the time it was
 * posted: the middle of the `OUTLIER_NEIGHBOURS` items of its kind posted
 * nearest to it, itself left out, so one huge hit does not drag it up.
 *
 * Against one usual for the whole account, every item was divided by the
 * same number, so Outliers first came out in exactly the order of Most
 * viewed (Tyler, 4 Dec 2026: "outlier list the exact same list as most
 * viewed"). Held against its own time, a video that did 500k when the
 * channel got 20k a video comes before one that did 5M when it got 3M.
 * Answers the times, by key, for every item with enough of its kind beside it.
 */
export function outlierTimesBy<T>(
  items: readonly T[],
  ways: { key: (item: T) => string; kind: (item: T) => string; measure: (item: T) => number | null; postedAt: (item: T) => string }
): Map<string, number> {
  const byKind = new Map<string, { key: string; value: number; at: number }[]>()
  for (const item of items) {
    const value = ways.measure(item)
    if (value === null) continue
    const kind = ways.kind(item)
    const list = byKind.get(kind) ?? []
    list.push({ key: ways.key(item), value, at: Date.parse(ways.postedAt(item)) || 0 })
    byKind.set(kind, list)
  }
  const out = new Map<string, number>()
  for (const measured of byKind.values()) {
    if (measured.length < OUTLIER_MIN_ITEMS) continue
    measured.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key))
    const take = Math.min(OUTLIER_NEIGHBOURS, measured.length - 1)
    measured.forEach((item, at) => {
      // The nearest `take` others in time: half before and half after, more from one side at either end.
      // The window of take + 1 always holds the item itself, which is then left out.
      const from = Math.max(0, Math.min(at - Math.floor(take / 2), measured.length - 1 - take))
      const around = measured.slice(from, from + take + 1).filter((other) => other !== item)
      const usual = typical(around.map((other) => other.value))
      if (usual && usual > 0) out.set(item.key, item.value / usual)
    })
  }
  return out
}

export function isOutlier(times: number | undefined): boolean {
  return times !== undefined && times >= OUTLIER_TIMES
}

/** "3.2x usual", "40x usual". */
export function timesText(times: number): string {
  return times >= 10 ? `${Math.round(times)}x usual` : `${times.toFixed(1).replace(/\.0$/, "")}x usual`
}
