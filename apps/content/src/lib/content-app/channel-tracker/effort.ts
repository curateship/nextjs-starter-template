import { lengthWords, type TallyVideo } from "@/lib/content-app/channel-tracker/tally"

/**
 * YT Channel Tracker's Effort (`workspace/docs/tools.md`, "Effort"; Tyler,
 * 7 Dec 2026: "Add a new parameter rating for "Effort""). How much work a
 * channel puts into its long videos, 0 to 10, from three checks, each ranked
 * against every channel on the list (his answers: "Against the list" for
 * each, then "Rank on the list"). Graded, never ticked ("a video that has a
 * lot of subtitles vs a video that has a few. Those should not be counted
 * the same").
 *
 * Long videos alone count (his answer, "Long videos only"), and only those
 * whose facts are known: a fact YouTube has not given yet is null, never 0.
 * Intro preview was left out, since YouTube has no field for it. Subtitle
 * languages were left out too ("languages shouldnt count then"): a channel
 * gets dozens from a translating service for almost no work. They are still
 * read and summed, since runs keep the sum, but never scored.
 */

/** One video's effort facts, each null until known. */
export type VideoEffortFacts = {
  /** Lines in the subtitle file the channel uploaded; 0 with none. YouTube's automatic subtitles never count. */
  subtitleLines: number | null
  /** Languages the channel uploaded subtitles in; 0 with none. */
  subtitleLanguages: number | null
  /** Lines of the description holding a time such as 0:00 (`countTimestamps`). */
  timestamps: number | null
}

export const EFFORT_CHECKS = ["subtitles", "timestamps", "length"] as const
type EffortCheck = (typeof EFFORT_CHECKS)[number]

export const EFFORT_CHECK_LABELS: Record<EffortCheck, string> = {
  subtitles: "Subtitles",
  timestamps: "Timestamps",
  length: "Length",
}

/** The sums a channel's Effort is worked out from, over its long videos whose facts are known. */
export type EffortFacts = {
  /** Every long video, known or not. */
  long: number
  /** Long videos whose facts are all known. */
  known: number
  /** Their seconds, subtitle lines, timestamps and subtitle languages, added up. Languages are kept for the runs that store them, never scored. */
  seconds: number
  lines: number
  timestamps: number
  languages: number
}

export const NO_EFFORT_FACTS: EffortFacts = { long: 0, known: 0, seconds: 0, lines: 0, timestamps: 0, languages: 0 }

type EffortVideo = Pick<TallyVideo, "kind" | "durationSeconds"> & VideoEffortFacts

/** A long video with a length whose three facts are all known. */
export function effortKnown(video: EffortVideo): boolean {
  return video.kind === "long" && video.durationSeconds > 0 && video.subtitleLines !== null && video.subtitleLanguages !== null && video.timestamps !== null
}

/** The sums over the long videos given. */
export function effortFacts(videos: readonly EffortVideo[]): EffortFacts {
  const facts = { ...NO_EFFORT_FACTS }
  for (const video of videos) {
    if (video.kind !== "long") continue
    facts.long += 1
    if (!effortKnown(video)) continue
    facts.known += 1
    facts.seconds += video.durationSeconds
    facts.lines += video.subtitleLines ?? 0
    facts.timestamps += video.timestamps ?? 0
    facts.languages += video.subtitleLanguages ?? 0
  }
  return facts
}

/**
 * What each check measures: subtitle lines a minute, timestamps a minute and
 * the average length in seconds. A minute of video is the measure so a
 * 40-minute walk is not held to a 10-minute video's count. Null with no known
 * long video.
 */
type EffortMeasures = Record<EffortCheck, number>

export function effortMeasures(facts: EffortFacts): EffortMeasures | null {
  if (!facts.known || facts.seconds <= 0) return null
  const minutes = facts.seconds / 60
  return {
    subtitles: facts.lines / minutes,
    timestamps: facts.timestamps / minutes,
    length: facts.seconds / facts.known,
  }
}

/**
 * A check's measure in words, beside its score (Polish/10 Part 4): "2.1 lines
 * a minute", "0.3 a minute" (its label says Timestamps), "24 minutes".
 */
export function effortMeasureWords(check: EffortCheck, measures: EffortMeasures): string {
  const perMinute = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 })
  if (check === "subtitles") return `${perMinute(measures.subtitles)} lines a minute`
  if (check === "timestamps") return `${perMinute(measures.timestamps)} a minute`
  return lengthWords(measures.length)
}

/** Every channel's measure on each check, smallest first: what a check is ranked against. Null with nobody known. */
export type EffortList = Record<EffortCheck, number[]>

export function effortList(list: readonly (EffortMeasures | null)[]): EffortList | null {
  const known = list.filter((each): each is EffortMeasures => each !== null)
  if (!known.length) return null
  return Object.fromEntries(EFFORT_CHECKS.map((check) => [check, known.map((each) => each[check]).sort((a, b) => a - b)])) as EffortList
}

/** Effort, 0 to 10, and each check's own number, 0 to 10. */
export type EffortScore = { effort: number; checks: Record<EffortCheck, number> }

/**
 * Each check ranked on the list (Tyler, 7 Dec 2026, picking "Rank on the
 * list"): the share of the list's channels doing as much or less, out of 10.
 * The most on the list is 10, the middle about 5, and one extreme channel
 * (one channel of 8-hour videos) cannot push everyone else to 0.
 * Doing none at all is 0. One past the most (an unsaved tally, a draft) is
 * 10. Effort is the three averaged.
 */
export function effortScore(measures: EffortMeasures, list: EffortList): EffortScore {
  const exact = EFFORT_CHECKS.map((check) => {
    const values = list[check]
    if (measures[check] <= 0 || !values.length) return 0
    return (10 * values.filter((value) => value <= measures[check]).length) / values.length
  })
  return {
    effort: Math.round(exact.reduce((sum, each) => sum + each, 0) / EFFORT_CHECKS.length),
    checks: Object.fromEntries(EFFORT_CHECKS.map((check, index) => [check, Math.round(exact[index])])) as Record<EffortCheck, number>,
  }
}

/** A channel's (or a month's, or a run's) Effort from its sums, ranked on the list; null with nothing known or no list. */
export function effortFrom(facts: EffortFacts | null, list: EffortList | null): EffortScore | null {
  const measures = facts ? effortMeasures(facts) : null
  return measures && list ? effortScore(measures, list) : null
}

/** One video's own score against the list, or null while its facts are not known (or it is not a long video). */
export function videoEffort(video: EffortVideo, list: EffortList | null): EffortScore | null {
  if (!list || !effortKnown(video)) return null
  const measures = effortMeasures(effortFacts([video]))
  return measures ? effortScore(measures, list) : null
}

/** A channel's Effort on the list, with how many long videos it was counted on. */
export type ChannelEffort = EffortScore & { known: number; long: number }

/**
 * Every channel's Effort against the whole list (whatever the search or the
 * project shows, so a channel's Effort never moves with a filter), and the
 * list each check is ranked on. The sample's made-up videos are left out.
 */
export function channelEfforts(rows: readonly { id: string; isSample: boolean; effort: EffortFacts }[]): {
  efforts: Map<string, ChannelEffort>
  list: EffortList | null
} {
  const measured = rows.filter((row) => !row.isSample).map((row) => ({ row, measures: effortMeasures(row.effort) }))
  const list = effortList(measured.map((each) => each.measures))
  const efforts = new Map<string, ChannelEffort>()
  if (!list) return { efforts, list }
  for (const { row, measures } of measured) {
    if (measures) efforts.set(row.id, { ...effortScore(measures, list), known: row.effort.known, long: row.effort.long })
  }
  return { efforts, list }
}

/** A time such as 0:00, 12:45 or 1:02:03, not a clock time such as 5:30pm or a ratio such as 16:9. */
const TIME = /(?<![\d:])(?:\d{1,2}:)?\d{1,2}:[0-5]\d(?![\d:])(?!\s?[ap]\.?m\b)/i

/** How many lines of a description hold a timestamp (Tyler: "timestamp in discriptions"). */
export function countTimestamps(description: string): number {
  return description.split(/\r?\n/).filter((line) => TIME.test(line)).length
}

/** What a video's check measures, for comparing a channel's own videos (`effortPays`). */
function videoMeasure(video: EffortVideo, check: EffortCheck): number {
  const minutes = video.durationSeconds / 60
  if (check === "subtitles") return (video.subtitleLines ?? 0) / minutes
  if (check === "timestamps") return (video.timestamps ?? 0) / minutes
  return video.durationSeconds
}

/** A half needs this many videos before its views are said. */
export const EFFORT_PAYS_MIN_VIDEOS = 5

/** Views a video of the channel's long videos above the middle on a check, and of the rest. */
type EffortPay = { more: number; fewer: number } | null

/**
 * Does effort pay (Tyler, 7 Dec 2026, picking "Does effort pay?")? For each
 * check, the channel's known long videos above the middle on it against the
 * rest, by views a video. Null when either side has fewer than
 * `EFFORT_PAYS_MIN_VIDEOS`, as when every video has the same.
 */
export function effortPays(videos: readonly (EffortVideo & Pick<TallyVideo, "views">)[]): Record<EffortCheck, EffortPay> {
  const known = videos.filter(effortKnown)
  return Object.fromEntries(
    EFFORT_CHECKS.map((check) => {
      const values = known.map((video) => videoMeasure(video, check)).sort((a, b) => a - b)
      const middle = values.length ? values[Math.floor((values.length - 1) / 2)] : 0
      const more = known.filter((video) => videoMeasure(video, check) > middle)
      const fewer = known.filter((video) => videoMeasure(video, check) <= middle)
      if (more.length < EFFORT_PAYS_MIN_VIDEOS || fewer.length < EFFORT_PAYS_MIN_VIDEOS) return [check, null]
      const average = (list: typeof known) => Math.round(list.reduce((sum, video) => sum + video.views, 0) / list.length)
      return [check, { more: average(more), fewer: average(fewer) }]
    })
  ) as Record<EffortCheck, EffortPay>
}

const EFFORT_PAY_WORDS: Record<EffortCheck, { more: string; fewer: string }> = {
  subtitles: { more: "More subtitles", fewer: "Fewer" },
  timestamps: { more: "More timestamps", fewer: "Fewer" },
  length: { more: "Longer videos", fewer: "Shorter" },
}

/**
 * One row of the Does effort pay? card, naming what is more and that the
 * number is views a video (Polish/10 Part 3): "More subtitles 42K views a
 * video · Fewer 18K", "Longer videos 42K views a video · Shorter 18K".
 */
export function effortPayLine(check: EffortCheck, pay: { more: number; fewer: number }, formatCount: (value: number) => string) {
  const words = EFFORT_PAY_WORDS[check]
  return `${words.more} ${formatCount(pay.more)} views a video · ${words.fewer} ${formatCount(pay.fewer)}`
}

/**
 * What the outliers had in common (Tyler, 7 Dec 2026, picking "Outliers'
 * effort"): of the outliers whose facts are known, how many had subtitles,
 * timestamps, and a length past the channel's middle long video. Empty with no known outlier.
 */
export function outliersEffort(
  outliers: readonly EffortVideo[],
  usualLongSeconds: number | null
): { check: EffortCheck; had: number; of: number }[] {
  const known = outliers.filter(effortKnown)
  if (!known.length) return []
  const had: Record<EffortCheck, (video: EffortVideo) => boolean> = {
    subtitles: (video) => (video.subtitleLines ?? 0) > 0,
    timestamps: (video) => (video.timestamps ?? 0) > 0,
    length: (video) => usualLongSeconds !== null && video.durationSeconds > usualLongSeconds,
  }
  return EFFORT_CHECKS.filter((check) => check !== "length" || usualLongSeconds !== null).map((check) => ({
    check,
    had: known.filter(had[check]).length,
    of: known.length,
  }))
}

/** "8 of 10 outliers had timestamps". */
export function outlierEffortWords(line: { check: EffortCheck; had: number; of: number }): string {
  const what: Record<EffortCheck, string> = {
    subtitles: "had subtitles",
    timestamps: "had timestamps",
    length: "ran longer than the channel's usual long video",
  }
  return `${line.had} of ${line.of} ${line.of === 1 ? "outlier" : "outliers"} ${what[line.check]}`
}
