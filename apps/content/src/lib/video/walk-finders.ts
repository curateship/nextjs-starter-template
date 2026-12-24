import type { FinderId, FinderLevel, WalkEditSettings } from "./walk-edit-settings"
import type { WalkScanMetrics } from "./walk-scan"

/**
 * The Review list's finders (`workspace/docs/review-list.md`): stretches of
 * one file worth a look, worked out from its scan (walk-scan.ts) with the
 * settings of the moment, so changing a setting needs no new scan.
 *
 * Every measure is judged against the file's own usual (its middle value), so
 * a night walk is not all dark, fog is not all blurry and a busy street is
 * not all loud. The level picks how far from usual counts: "Only the worst",
 * "Medium" or "Finds more".
 */

type WalkFind = {
  kind: FinderId
  /** Where in the file, in milliseconds of the file. */
  fromMs: number
  toMs: number
}

const LEVEL: Record<FinderLevel, 0 | 1 | 2> = { low: 0, medium: 1, high: 2 }

/** The shortest of each kind worth listing, in seconds. Still comes from the settings. */
const SHORTEST_S: Record<Exclude<FinderId, "still" | "music">, number> = {
  fumble: 1,
  loud: 0.5,
  dark: 2,
  bright: 2,
  shaky: 1.5,
  blurry: 2,
  windy: 1,
}

/** Wind is listed only where the rumble under 150 cycles is at least this share of the sound, out of 100. */
const WINDY_SHARE = 60

function middle(values: number[]) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/** The middle of the values within `half` steps either side of each step. */
function rollingMiddle(values: number[], half: number) {
  return values.map((_, index) => middle(values.slice(Math.max(0, index - half), index + half + 1)))
}

/** The mean of each step and its neighbours, `half` either side, to smooth a jumpy measure. */
function smooth(values: number[], half: number) {
  return values.map((_, index) => {
    const part = values.slice(Math.max(0, index - half), index + half + 1)
    return part.reduce((sum, value) => sum + value, 0) / part.length
  })
}

/**
 * The runs of steps that match, joined across a gap of one step, and kept
 * when at least `shortestS` long.
 */
function runs(match: boolean[], stepMs: number, shortestS: number, kind: FinderId): WalkFind[] {
  const found: WalkFind[] = []
  let start = -1
  let gap = 0
  for (let index = 0; index <= match.length; index++) {
    if (index < match.length && match[index]) {
      if (start < 0) start = index
      gap = 0
      continue
    }
    if (start < 0) continue
    if (index < match.length && gap === 0 && match[index + 1]) {
      gap = 1
      continue
    }
    const end = index - gap
    if ((end - start) * stepMs >= shortestS * 1000) found.push({ kind, fromMs: start * stepMs, toMs: end * stepMs })
    start = -1
    gap = 0
  }
  return found
}

/** Every stretch the switched-on finders see in one file's scan, in time order. */
export function findStretches(scan: WalkScanMetrics, settings: WalkEditSettings): WalkFind[] {
  const { stepMs } = scan
  const on = (id: FinderId) => settings.finders[id].on
  const level = (id: FinderId) => LEVEL[settings.finders[id].level]
  const usual = {
    bright: middle(scan.bright),
    sharp: middle(scan.sharp),
    spread: middle(scan.spread),
    change: middle(scan.change),
    jolt: middle(scan.jolt),
  }
  const dark = scan.bright.map((value) => value < usual.bright * [0.35, 0.45, 0.55][level("dark")])
  const fumble = scan.sharp.map(
    (value, index) =>
      value < usual.sharp * [0.3, 0.4, 0.5][level("fumble")] && scan.spread[index] < usual.spread * [0.4, 0.5, 0.6][level("fumble")]
  )
  const found: WalkFind[] = []

  if (on("still")) {
    const still = scan.change.map((value) => value < usual.change * [0.15, 0.25, 0.4][level("still")])
    found.push(...runs(still, stepMs, settings.stillSeconds, "still"))
  }
  if (on("fumble")) found.push(...runs(fumble, stepMs, SHORTEST_S.fumble, "fumble"))
  if (on("dark")) found.push(...runs(dark, stepMs, SHORTEST_S.dark, "dark"))
  if (on("bright")) {
    const line = usual.bright + (255 - usual.bright) * [0.85, 0.75, 0.65][level("bright")]
    found.push(...runs(scan.bright.map((value) => value > line), stepMs, SHORTEST_S.bright, "bright"))
  }
  if (on("shaky")) {
    // A second's worth together, so one bump is not shake; never below a pixel's jolt.
    const line = Math.max(10, usual.jolt * [4, 3, 2.2][level("shaky")])
    found.push(...runs(smooth(scan.jolt, 1).map((value) => value > line), stepMs, SHORTEST_S.shaky, "shaky"))
  }
  if (on("blurry")) {
    // A hand over the lens and the dark are their own finds, so they are left out here.
    const blurry = scan.sharp.map(
      (value, index) => value < usual.sharp * [0.4, 0.5, 0.6][level("blurry")] && !fumble[index] && !dark[index]
    )
    found.push(...runs(blurry, stepMs, SHORTEST_S.blurry, "blurry"))
  }
  // A scan made before the Windy finder has no `low`, and lists none until it is made again.
  const windy: WalkFind[] = []
  const low = scan.low
  if (on("windy") && low?.length && scan.loud.length) {
    // How loud the rumble under 150 cycles is by itself: the loudness, less the rest of the sound's share.
    const rumble = low.map((share, index) => (scan.loud[index] ?? -100) + 10 * Math.log10(Math.max(share, 1) / 100))
    // Well above this walk's usual rumble, so a walk that is breezy all along is not all Windy.
    const line = middle(rumble) + [15, 10, 6][level("windy")]
    const share = smooth(low, 1)
    windy.push(...runs(smooth(rumble, 1).map((value, index) => value > line && share[index] >= WINDY_SHARE), stepMs, SHORTEST_S.windy, "windy"))
    found.push(...windy)
  }
  if (on("loud") && scan.loud.length) {
    // Louder than the minute around it, so a busy street does not count.
    const around = rollingMiddle(scan.loud, Math.round(30_000 / stepMs))
    const over = [18, 14, 10][level("loud")]
    const loud = runs(scan.loud.map((value, index) => value > around[index] + over), stepMs, SHORTEST_S.loud, "loud")
    // A gust is one row: where a loud burst is also windy it is listed as Windy only.
    found.push(...loud.filter((burst) => !windy.some((gust) => gust.fromMs < burst.toMs && burst.fromMs < gust.toMs)))
  }
  if (on("music") && scan.tone?.length) {
    // Held notes for a second either side, well above this walk's usual and above a floor of its own, so a
    // street that hums all along is not all music (music-tone.ts).
    const usualTone = middle(scan.tone)
    const line = Math.max([60, 45, 35][level("music")], usualTone + [30, 20, 12][level("music")])
    found.push(...runs(smooth(scan.tone, 2).map((value) => value > line), stepMs, settings.musicSeconds, "music"))
  }
  return found.sort((a, b) => a.fromMs - b.fromMs || a.kind.localeCompare(b.kind))
}
