import type { ChannelEffort, VideoEffortFacts } from "@/lib/content-app/channel-tracker/effort"
import { outlierTimesBy } from "@/lib/content-app/outliers"

/**
 * YT Channel Tracker's sums (`workspace/docs/tools.md`). Everything a tally
 * shows is worked out here from the channel's videos, in the browser and on
 * the server alike, so the time dropdown, the money boxes and the sorts never
 * ask the server again.
 *
 * A video is one of three kinds: a long video, a Short or a live stream
 * (Part 5: streams are their own pile, so one 3-hour stream does not swell
 * the long side).
 */

export const VIDEO_KINDS = ["long", "short", "stream"] as const
export type VideoKind = (typeof VIDEO_KINDS)[number]

export const VIDEO_KIND_LABELS: Record<VideoKind, string> = {
  long: "Long videos",
  short: "Shorts",
  stream: "Live streams",
}

/** One of the channel's videos, as a tally keeps it, with its effort facts (`effort.ts`), each null until known. */
export type TallyVideo = VideoEffortFacts & {
  id: string
  title: string
  thumbnailUrl: string | null
  kind: VideoKind
  durationSeconds: number
  views: number
  /** Null when the channel hides it. */
  likes: number | null
  comments: number | null
  /** ISO time it went up. */
  postedAt: string
  /**
   * True when the date is only YouTube's "5 years ago" and the views are its
   * rounded "8.2M": a video read without a key and not (yet) read in full.
   */
  roughDate: boolean
  /**
   * True when its month is known: read in full, or placed between two read
   * videos of one month (`month-finder.ts`). The Months tab counts these
   * alone, so a pile of "5 years ago" never fills one month.
   */
  monthKnown: boolean
}

/** How much a tally knows of one video (`drizzle/0263`): everything, waiting to be read in full, or the quick read's alone. */
export type TallyVideoDetail = "exact" | "waiting" | "rough" | "month" | "skipped"

/** Whether a run read with the YouTube key or without one, through yt-dlp. */
export type TallyReadBy = "key" | "scrape"

/**
 * How many of the newest videos a tally read without a key reads one by one
 * for their exact date, views, likes and comments (Tyler, 29 Nov 2026:
 * "Exact for newest 200").
 */
export const EXACT_NEWEST = 200

/** A video's page on YouTube: a Short opens as one. */
export function videoUrl(video: Pick<TallyVideo, "id" | "kind">) {
  const id = encodeURIComponent(video.id)
  return video.kind === "short" ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`
}

/**
 * The time dropdown (Part 7; Tyler, 28 Nov 2026: "Filter most viewed videos
 * within a certain time like last month, last 3 month, last 6 month"). All
 * time is the one with no value, and the one a tally opens on.
 */
export const TALLY_WINDOWS = ["month", "3m", "6m", "year"] as const
export type TallyWindow = (typeof TALLY_WINDOWS)[number]

export const TALLY_WINDOW_LABELS: Record<TallyWindow | "all", string> = {
  month: "Last month",
  "3m": "Last 3 months",
  "6m": "Last 6 months",
  year: "Last year",
  all: "All time",
}

const DAY_MS = 24 * 60 * 60 * 1000
const WINDOW_DAYS: Record<TallyWindow, number> = { month: 30, "3m": 91, "6m": 182, year: 365 }

/**
 * Custom dates in the time dropdown, both days kept, as "2026-11-01" (Tyler,
 * 29 Nov 2026: "we should add a new filter in the timeframe for a custom
 * date"). A press on a month on the Months tab is the same thing, from that
 * month's first day to its last ("Clicking on the month row should open up
 * the videos tab and filter to that month only"). Days are read as UTC, the
 * way the Months tab puts a video in its month, so the two always agree.
 */
export type TallyRange = { from: string; to: string }

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** A real day written "2026-11-01", or null. */
export function readDay(value: unknown): string | null {
  if (typeof value !== "string") return null
  const match = DAY.exec(value)
  if (!match) return null
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return date.toISOString().slice(0, 10) === value ? value : null
}

/** One month, "2026-11", as its first and last day. */
export function monthRange(month: string): TallyRange {
  const [year, number] = month.split("-").map(Number)
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` }
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/**
 * The days in words for the dropdown: "Nov 2026" for a whole month, "Nov 3,
 * 2026" for one day, "Nov 1 to 15, 2026", "Oct 20 to Nov 3, 2026", or
 * "Dec 20, 2025 to Jan 5, 2026".
 */
export function rangeWords(range: TallyRange): string {
  const [fromYear, fromMonth, fromDay] = range.from.split("-").map(Number)
  const [toYear, toMonth, toDay] = range.to.split("-").map(Number)
  const month = (number: number) => SHORT_MONTHS[number - 1]
  const whole = monthRange(range.from.slice(0, 7))
  if (whole.from === range.from && whole.to === range.to) return `${month(fromMonth)} ${fromYear}`
  if (range.from === range.to) return `${month(fromMonth)} ${fromDay}, ${fromYear}`
  if (fromYear !== toYear) return `${month(fromMonth)} ${fromDay}, ${fromYear} to ${month(toMonth)} ${toDay}, ${toYear}`
  if (fromMonth !== toMonth) return `${month(fromMonth)} ${fromDay} to ${month(toMonth)} ${toDay}, ${toYear}`
  return `${month(fromMonth)} ${fromDay} to ${toDay}, ${toYear}`
}

/** The videos posted inside the window or the custom days, every one for All time. */
export function videosInWindow<V extends Pick<TallyVideo, "postedAt">>(
  videos: readonly V[],
  window: TallyWindow | TallyRange | null,
  at: Date = new Date()
): V[] {
  if (!window) return [...videos]
  if (typeof window === "object") {
    return videos.filter((video) => {
      const day = new Date(video.postedAt).toISOString().slice(0, 10)
      return day >= window.from && day <= window.to
    })
  }
  const from = at.getTime() - WINDOW_DAYS[window] * DAY_MS
  return videos.filter((video) => Date.parse(video.postedAt) >= from)
}

/** How many videos of each kind, and their views. */
export type KindTotals = Record<VideoKind, { videos: number; views: number }>

export function kindTotals(videos: readonly Pick<TallyVideo, "kind" | "views">[]): KindTotals {
  const totals: KindTotals = { long: { videos: 0, views: 0 }, short: { videos: 0, views: 0 }, stream: { videos: 0, views: 0 } }
  for (const video of videos) {
    totals[video.kind].videos += 1
    totals[video.kind].views += video.views
  }
  return totals
}

/** Views a video gets on average, one side; null with no videos. */
export function averageViews(side: { videos: number; views: number }): number | null {
  return side.videos ? Math.round(side.views / side.videos) : null
}

/** How many of every 100 views went to Shorts (Part 6); null with no views at all. */
export function shortsOutOf100(totals: KindTotals): number | null {
  const all = totals.long.views + totals.short.views + totals.stream.views
  return all ? Math.round((totals.short.views / all) * 100) : null
}

function middleOf(values: readonly number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[half] : Math.round((sorted[half - 1] + sorted[half]) / 2)
}

/**
 * How long one side's videos usually run, in seconds (Part 19): the middle
 * length once they are lined up, so one 3-hour video does not drag it.
 */
export function usualLength(videos: readonly Pick<TallyVideo, "kind" | "durationSeconds">[], kind: VideoKind): number | null {
  return middleOf(videos.filter((video) => video.kind === kind && video.durationSeconds > 0).map((video) => video.durationSeconds))
}

/** The length bands long videos are sorted into (Part 20), in minutes. */
export const LENGTH_BANDS = [
  { key: "under8", label: "Under 8 minutes", from: 0, to: 8 },
  { key: "8to12", label: "8 to 12 minutes", from: 8, to: 12 },
  { key: "12to20", label: "12 to 20 minutes", from: 12, to: 20 },
  { key: "20up", label: "20 minutes and over", from: 20, to: Infinity },
] as const

export type LengthBand = { key: string; label: string; videos: number; averageViews: number | null }

/** Each band's long videos and their average views, the bands with none left in. */
export function lengthBands(videos: readonly Pick<TallyVideo, "kind" | "durationSeconds" | "views">[]): LengthBand[] {
  const long = videos.filter((video) => video.kind === "long")
  return LENGTH_BANDS.map((band) => {
    const inBand = long.filter((video) => video.durationSeconds >= band.from * 60 && video.durationSeconds < band.to * 60)
    const views = inBand.reduce((sum, video) => sum + video.views, 0)
    return { key: band.key, label: band.label, videos: inBand.length, averageViews: inBand.length ? Math.round(views / inBand.length) : null }
  })
}

/** The days counted back for the posting pace (Part 21). */
export const PACE_DAYS = 90

/** A video's date as only YouTube's "5 years ago" says it, which pace and best day leave out (Part 40). */
type MaybeRough = Partial<Pick<TallyVideo, "roughDate">>

/** Videos a week on each side over the last 90 days, to one decimal; exactly dated videos only. */
export function postingPace(videos: readonly (Pick<TallyVideo, "kind" | "postedAt"> & MaybeRough)[], at: Date = new Date()): Record<VideoKind, number> {
  const from = at.getTime() - PACE_DAYS * DAY_MS
  const weeks = PACE_DAYS / 7
  const pace: Record<VideoKind, number> = { long: 0, short: 0, stream: 0 }
  for (const video of videos) if (!video.roughDate && Date.parse(video.postedAt) >= from) pace[video.kind] += 1
  for (const kind of VIDEO_KINDS) pace[kind] = Math.round((pace[kind] / weeks) * 10) / 10
  return pace
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const

/** A side needs this many videos before a best day is named; fewer says so instead. */
export const BEST_DAY_MIN_VIDEOS = 10

/**
 * The weekday whose videos got the most views on average, one side (Part 22),
 * counted on the day in UTC, the time YouTube gives. A day needs two videos to
 * count, so one lucky upload does not win it. Null with too few videos.
 * Exactly dated videos only: a rough date has no weekday.
 */
export function bestDay(
  videos: readonly (Pick<TallyVideo, "kind" | "postedAt" | "views"> & MaybeRough)[],
  kind: VideoKind
): { day: (typeof WEEKDAYS)[number]; averageViews: number; videos: number } | null {
  const side = videos.filter((video) => video.kind === kind && !video.roughDate)
  if (side.length < BEST_DAY_MIN_VIDEOS) return null
  const days = WEEKDAYS.map(() => ({ videos: 0, views: 0 }))
  for (const video of side) {
    const day = days[new Date(video.postedAt).getUTCDay()]
    day.videos += 1
    day.views += video.views
  }
  let best: { index: number; average: number } | null = null
  days.forEach((day, index) => {
    if (day.videos < 2) return
    const average = day.views / day.videos
    if (!best || average > best.average) best = { index, average }
  })
  if (!best) return null
  const { index, average } = best as { index: number; average: number }
  return { day: WEEKDAYS[index], averageViews: Math.round(average), videos: days[index].videos }
}

/** Words too common to say anything about a title. */
const COMMON_WORDS = new Set(
  (
    "the a an and or but of to in on for with at by from as is are was were be been it its this that these those " +
    "you your i me my we our they them their he she his her how what why when where who which do does did not no " +
    "so if than then just can will get got into out up about all more most new vs shorts short video videos part"
  ).split(" ")
)

/** A side needs this many videos before its title words are named. */
export const TITLE_WORDS_MIN_VIDEOS = 8

export type WinningWord = { word: string; inBest: number; best: number }

/**
 * The words that show up most in the titles of a side's best videos, the top
 * quarter by views, compared with the rest (Part 23). A word must be in at
 * least two of the best titles. Empty with too few videos.
 */
export function titleWordsThatWin(videos: readonly Pick<TallyVideo, "kind" | "title" | "views">[], kind: VideoKind, howMany = 8): WinningWord[] {
  const side = videos.filter((video) => video.kind === kind).sort((a, b) => b.views - a.views)
  if (side.length < TITLE_WORDS_MIN_VIDEOS) return []
  const bestCount = Math.max(2, Math.round(side.length / 4))
  const best = side.slice(0, bestCount)
  const rest = side.slice(bestCount)
  const countIn = (list: typeof side) => {
    const counts = new Map<string, number>()
    for (const video of list) for (const word of new Set(titleWords(video.title))) counts.set(word, (counts.get(word) ?? 0) + 1)
    return counts
  }
  const inBest = countIn(best)
  const inRest = countIn(rest)
  return [...inBest.entries()]
    .filter(([, count]) => count >= 2)
    .map(([word, count]) => ({ word, count, lift: count / best.length - (inRest.get(word) ?? 0) / Math.max(1, rest.length) }))
    .filter((entry) => entry.lift > 0)
    .sort((a, b) => b.lift - a.lift || b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, howMany)
    .map((entry) => ({ word: entry.word, inBest: entry.count, best: best.length }))
}

function titleWords(title: string): string[] {
  return (title.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [])
    .map((word) => word.replace(/^'+|'+$/g, ""))
    .filter((word) => word.length >= 3 && !COMMON_WORDS.has(word) && !/^\d+$/.test(word))
}

/** The five most-watched videos of one side (Part 8). */
export function topVideos<V extends Pick<TallyVideo, "kind" | "views">>(videos: readonly V[], kind: VideoKind, howMany = 5): V[] {
  return videos
    .filter((video) => video.kind === kind)
    .sort((a, b) => b.views - a.views)
    .slice(0, howMany)
}

/**
 * The list's sorts (Part 10): most viewed first unless another is picked. Title and Most earned are the Video and
 * Earned headings' own (Tyler, 1 Dec 2026: "Every table header should be sortable").
 */
export const VIDEO_ORDERS = ["views", "newest", "length", "likes", "earned", "outlier", "effort", "title"] as const
export type VideoOrder = (typeof VIDEO_ORDERS)[number]

export const VIDEO_ORDER_LABELS: Record<VideoOrder, string> = {
  views: "Most viewed",
  newest: "Newest",
  length: "Longest",
  likes: "Most liked",
  earned: "Most earned",
  outlier: "Outliers first",
  effort: "Most effort first",
  title: "Title, A to Z",
}

/**
 * Each video's views against its side's usual at the time it was posted, by
 * id, over every video the tally holds (Features task Part 1): a long video is
 * held against the long videos posted nearest to it, a Short against Shorts
 * and a stream against streams (`outlierTimesBy`).
 */
export function videoOutlierTimes(videos: readonly Pick<TallyVideo, "id" | "kind" | "views" | "postedAt">[]): Map<string, number> {
  return outlierTimesBy(videos, { key: (video) => video.id, kind: (video) => video.kind, measure: (video) => video.views, postedAt: (video) => video.postedAt })
}

/**
 * `earned` is each video's dollars, for Most earned; a video with none, or no CPM typed, goes last. `outliers` is
 * `videoOutlierTimes`, for Outliers first; a side with too few videos to say goes by views. `effort` is each video's
 * Effort (`videoEffort`), for Most effort first; a video not read yet goes last.
 */
export function sortVideos<V extends Pick<TallyVideo, "views" | "postedAt" | "durationSeconds" | "likes" | "id" | "title">>(
  videos: readonly V[],
  order: VideoOrder,
  earned: (video: V) => number | null = () => null,
  outliers: Map<string, number> = new Map(),
  effort: (video: V) => number | null = () => null
): V[] {
  const by: Record<VideoOrder, (a: V, b: V) => number> = {
    views: (a, b) => b.views - a.views,
    outlier: (a, b) => (outliers.get(b.id) ?? -1) - (outliers.get(a.id) ?? -1),
    effort: (a, b) => (effort(b) ?? -1) - (effort(a) ?? -1),
    newest: (a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt),
    length: (a, b) => b.durationSeconds - a.durationSeconds,
    likes: (a, b) => (b.likes ?? -1) - (a.likes ?? -1),
    earned: (a, b) => (earned(b) ?? -1) - (earned(a) ?? -1),
    title: (a, b) => a.title.localeCompare(b.title),
  }
  return [...videos].sort((a, b) => by[order](a, b) || b.views - a.views || a.id.localeCompare(b.id))
}

/** The videos whose titles hold every word typed (Part 11). */
export function searchVideos<V extends Pick<TallyVideo, "title">>(videos: readonly V[], text: string): V[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return [...videos]
  return videos.filter((video) => {
    const title = video.title.toLowerCase()
    return words.every((word) => title.includes(word))
  })
}

/**
 * YouTube's bar for getting paid, the part of a channel's views that earned
 * nothing (Tyler, 28 Nov 2026: "money made excluding the minimum YT
 * requirement to monotization", then "long is 8000 hours now with the new yt
 * requirement"). One number each, so a new rule is a one-line change.
 */
export const SHORTS_BAR_VIEWS = 10_000_000
export const LONG_BAR_HOURS = 8_000

/** The subscribers YouTube asks for before a channel can be paid. */
export const SUBSCRIBERS_BAR = 1_000

/** Whether a channel is paid by YouTube, as far as can be told from outside (Part 45). */
export type MonetizedGuess = "yes" | "likely" | "likely-not"

export const MONETIZED_WORDS: Record<MonetizedGuess, string> = {
  yes: "Yes, it has a Join button",
  likely: "Likely, past YouTube's bar",
  "likely-not": "Likely not, under YouTube's bar",
}

/**
 * Is the channel monetized (Tyler, 29 Nov 2026: "yes add the monetized row")?
 * YouTube does not say, and has hidden its old page flag since November 2023,
 * so this answers the way outside checkers do. A Join button is a yes: only
 * channels in YouTube's Partner Program can sell memberships. Without one,
 * it is likely when the channel is past YouTube's bar over its counted videos:
 * 1,000 subscribers, and 8,000 hours watched on long videos and streams
 * (views times length times the share watched) or 10,000,000 Shorts views. A
 * channel once past the bar stays in, so every counted video is added up, not
 * just the last year's. Hidden subscribers are not held against it.
 */
export function monetizedGuess(
  tally: { subscribers: number | null; joinButton: boolean | null; videos: readonly Pick<TallyVideo, "kind" | "views" | "durationSeconds">[] },
  watchedOutOf100: number
): MonetizedGuess {
  if (tally.joinButton) return "yes"
  if (tally.subscribers !== null && tally.subscribers < SUBSCRIBERS_BAR) return "likely-not"
  const share = Math.min(100, Math.max(1, watchedOutOf100)) / 100
  let hours = 0
  let shortsViews = 0
  for (const video of tally.videos) {
    if (video.kind === "short") shortsViews += video.views
    else hours += video.views * (video.durationSeconds / 3600) * share
  }
  return hours >= LONG_BAR_HOURS || shortsViews >= SHORTS_BAR_VIEWS ? "likely" : "likely-not"
}

/**
 * How much of a long video a viewer watches, out of 100, when nothing else
 * is typed. Tyler's own 50-minute video had 180 views and 7 hours watched:
 * 420 minutes over 180 views is 2.3 minutes a view, about 5 out of 100.
 */
export const DEFAULT_WATCHED_OUT_OF_100 = 5

/**
 * The CPMs every tally starts with, in dollars per 1,000 views (Tyler, 29 Nov
 * 2026, of the boxes' grey 4 and 0.05: "those should be the default filled
 * in"). Each tally's own boxes change them, and an emptied box means that side
 * has no money. Kept in step with `drizzle/0264`.
 */
export const DEFAULT_LONG_CPM = 4
export const DEFAULT_SHORTS_CPM = 0.05

/** What the money boxes hold (Part 13): a CPM for each side, in dollars per 1,000 views, and the share watched. */
export type TallyMoneySettings = { longCpm: number | null; shortsCpm: number | null; watchedOutOf100: number }

export const CPM_MAX = 1_000

/** A box's text read as dollars per 1,000 views: blank is none, anything else must be 0 to 1,000. */
export function readCpm(text: string): number | null | "bad" {
  const trimmed = text.trim().replace(/^\$/, "")
  if (!trimmed) return null
  const value = Number(trimmed)
  return Number.isFinite(value) && value >= 0 && value <= CPM_MAX ? Math.round(value * 10_000) / 10_000 : "bad"
}

export type VideoMoney = {
  /** Views that earned nothing, because they came before the channel passed YouTube's bar. */
  unpaidViews: number
  /**
   * False when every view of it came before the channel passed the bar, so it
   * earned nothing at all: its money reads "Not monetized" (Tyler, 29 Nov
   * 2026, of the $0.00 cards: "It should show "Not monotized""). A video
   * that crossed the bar, or came after it, is monetized.
   */
  monetized: boolean
  /** Dollars, or null while that side has no CPM typed. */
  dollars: number | null
}

/**
 * Each video's money (Parts 13 and 14). Views are counted oldest video
 * first: the first 10 million Shorts views earn nothing, and so do the long
 * videos' and streams' views until 8,000 hours have been watched, each view
 * counted as the video's length times the share watched. Worked out over
 * every video the tally holds, whatever the time dropdown shows, so a video's
 * money is the same in every window.
 *
 * It is an estimate: a video's views keep coming after it is posted, and
 * YouTube never says when a channel started earning.
 */
export function moneyByVideo(
  videos: readonly Pick<TallyVideo, "id" | "kind" | "views" | "durationSeconds" | "postedAt">[],
  money: TallyMoneySettings
): Map<string, VideoMoney> {
  const out = new Map<string, VideoMoney>()
  const oldestFirst = [...videos].sort((a, b) => Date.parse(a.postedAt) - Date.parse(b.postedAt) || a.id.localeCompare(b.id))
  let shortsBarLeft = SHORTS_BAR_VIEWS
  let hoursBarLeft = LONG_BAR_HOURS
  const share = Math.min(100, Math.max(1, money.watchedOutOf100)) / 100
  for (const video of oldestFirst) {
    let unpaid: number
    const barMetBefore = video.kind === "short" ? shortsBarLeft <= 0 : hoursBarLeft <= 0
    if (video.kind === "short") {
      unpaid = Math.min(video.views, shortsBarLeft)
      shortsBarLeft -= unpaid
    } else {
      const hoursPerView = (video.durationSeconds / 3600) * share
      if (hoursBarLeft <= 0) unpaid = 0
      // A video with no length adds no hours, so while the bar is not met its views earn nothing.
      else if (hoursPerView <= 0) unpaid = video.views
      else {
        unpaid = Math.min(video.views, Math.ceil(hoursBarLeft / hoursPerView))
        hoursBarLeft = Math.max(0, hoursBarLeft - unpaid * hoursPerView)
      }
    }
    const cpm = video.kind === "short" ? money.shortsCpm : money.longCpm
    out.set(video.id, {
      unpaidViews: unpaid,
      monetized: barMetBefore || video.views - unpaid > 0,
      dollars: cpm === null ? null : ((video.views - unpaid) / 1000) * cpm,
    })
  }
  return out
}

/** Dollars on each side for the videos given, from `moneyByVideo`; a side with no CPM is null. */
export function moneyTotals(
  videos: readonly Pick<TallyVideo, "id" | "kind">[],
  byVideo: Map<string, VideoMoney>,
  money: TallyMoneySettings
): Record<VideoKind, number | null> {
  const totals: Record<VideoKind, number | null> = {
    long: money.longCpm === null ? null : 0,
    short: money.shortsCpm === null ? null : 0,
    stream: money.longCpm === null ? null : 0,
  }
  for (const video of videos) {
    const dollars = byVideo.get(video.id)?.dollars
    const total = totals[video.kind]
    if (dollars !== null && dollars !== undefined && total !== null) totals[video.kind] = total + dollars
  }
  return totals
}

/**
 * Which sides have a video that earned, one past YouTube's bar. A side with
 * none reads "Not monetized" where its dollars would, never $0.00 (Tyler,
 * 29 Nov 2026: "It should show "Not monotized"").
 */
export function monetizedSides(videos: readonly Pick<TallyVideo, "id" | "kind">[], byVideo: Map<string, VideoMoney>): Record<VideoKind, boolean> {
  const sides: Record<VideoKind, boolean> = { long: false, short: false, stream: false }
  for (const video of videos) {
    if (byVideo.get(video.id)?.monetized) sides[video.kind] = true
  }
  return sides
}

/** One month of the chart (Parts 15 and 16), `month` as YYYY-MM. */
export type TallyMonth = {
  month: string
  videos: Record<VideoKind, number>
  views: Record<VideoKind, number>
  /** Dollars on each side; null on a side with no CPM. */
  dollars: Record<VideoKind, number | null>
}

/** Every month from the first video's to the last's, empty months kept so the bars stand in time. */
export function monthsOf(
  videos: readonly Pick<TallyVideo, "id" | "kind" | "views" | "postedAt">[],
  byVideo: Map<string, VideoMoney>,
  money: TallyMoneySettings
): TallyMonth[] {
  if (!videos.length) return []
  const keyOf = (iso: string) => iso.slice(0, 7)
  const keys = videos.map((video) => keyOf(new Date(video.postedAt).toISOString())).sort()
  const months = new Map<string, TallyMonth>()
  const [firstYear, firstMonth] = keys[0].split("-").map(Number)
  const [lastYear, lastMonth] = keys[keys.length - 1].split("-").map(Number)
  let year = firstYear
  let month = firstMonth
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    const key = `${year}-${String(month).padStart(2, "0")}`
    months.set(key, {
      month: key,
      videos: { long: 0, short: 0, stream: 0 },
      views: { long: 0, short: 0, stream: 0 },
      dollars: { long: money.longCpm === null ? null : 0, short: money.shortsCpm === null ? null : 0, stream: money.longCpm === null ? null : 0 },
    })
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  for (const video of videos) {
    const row = months.get(keyOf(new Date(video.postedAt).toISOString()))
    if (!row) continue
    row.videos[video.kind] += 1
    row.views[video.kind] += video.views
    const dollars = byVideo.get(video.id)?.dollars
    const total = row.dollars[video.kind]
    if (dollars !== null && dollars !== undefined && total !== null) row.dollars[video.kind] = total + dollars
  }
  return [...months.values()]
}

/** What one run of a tally counted, kept for every run (Part 17). */
export type RunTotals = KindTotals & { subscribers: number | null }

/** The words of what changed between an older run and a newer one, such as "12 more Shorts, 1.2M more Shorts views". */
export function whatChanged(older: RunTotals, newer: RunTotals, formatCount: (value: number) => string): string[] {
  const lines: string[] = []
  for (const kind of VIDEO_KINDS) {
    const name = VIDEO_KIND_LABELS[kind]
    const videos = newer[kind].videos - older[kind].videos
    const views = newer[kind].views - older[kind].views
    if (videos) lines.push(`${Math.abs(videos).toLocaleString("en-US")} ${videos > 0 ? "more" : "fewer"} ${videos === 1 || videos === -1 ? singular(kind) : name}`)
    if (views) lines.push(`${formatCount(Math.abs(views))} ${views > 0 ? "more" : "fewer"} views on ${name}`)
  }
  if (older.subscribers !== null && newer.subscribers !== null && older.subscribers !== newer.subscribers) {
    const change = newer.subscribers - older.subscribers
    lines.push(`${formatCount(Math.abs(change))} ${change > 0 ? "more" : "fewer"} subscribers`)
  }
  return lines
}

function singular(kind: VideoKind) {
  return kind === "long" ? "long video" : kind === "short" ? "Short" : "live stream"
}

/** Dollars as words: "$1,000", "$12.50", "$0.40". */
export function formatDollars(dollars: number): string {
  const whole = dollars >= 100
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(dollars)
}

/** "14 minutes", "45 seconds", "1 hour 5 minutes". */
export function lengthWords(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} seconds`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return minutes === 1 ? "1 minute" : `${minutes} minutes`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `${hours === 1 ? "1 hour" : `${hours} hours`}${rest ? ` ${rest} ${rest === 1 ? "minute" : "minutes"}` : ""}`
}

/**
 * Every view over every video, all sides, or null with no videos or views
 * read: the channel list's Avg views column and what its Rating measures
 * (Tyler, 29 Nov 2026: "add a col for average view per video").
 */
export function viewsPerVideo(totals: KindTotals): number | null {
  const videos = totals.long.videos + totals.short.videos + totals.stream.videos
  const views = totals.long.views + totals.short.views + totals.stream.views
  return videos > 0 && views > 0 ? views / videos : null
}

/** The Rating setting (Settings → YouTube): views for the effort, where it starts, or views only, the old Rating. */
export const TALLY_RATINGS = ["effort", "views"] as const
export type TallyRatingMode = (typeof TALLY_RATINGS)[number]

export const TALLY_RATING_LABELS: Record<TallyRatingMode, string> = {
  effort: "Views for the effort",
  views: "Views only",
}

/**
 * Added to Effort before views a video is divided by it, so a channel with
 * almost no effort does not shoot to the top on a small number, and Effort 0
 * has something to divide by.
 */
export const EFFORT_EASE = 3

/**
 * Each channel's Rating on the saved list, 1 to 10.
 *
 * - **Views for the effort** (Tyler, 7 Dec 2026: "If effort is low but views
 *   is high. That means thats an outlier and a good metric to copy no?", then
 *   picking "Rating rewards views for the effort"): views a video ÷ (Effort +
 *   3). Two channels at 50,000 views a video with Effort 3 and Effort 9 come
 *   to 8,333 and 4,167, so they rate 10 and 5. A channel whose Effort is not
 *   read yet counts at the list's middle Effort (`effortGuessed`).
 * - **Views only** (Tyler, 29 Nov 2026: "rate a channel from 1-10 on its
 *   videos to views metric"): views a video alone.
 *
 * Views a video is every view over every video, all sides. The channel with
 * the most is 10, and each other is measured against it: half as much is a 5,
 * never under 1 (Tyler, 29 Nov 2026, picking this over a scale where each step
 * multiplies: "2"). The sample channel (made-up numbers) and a channel with no
 * videos read get no rating. One channel alone is a 10.
 */
export type ChannelRating = {
  rating: number
  viewsPerVideo: number
  /** What the rating measures before it is put on 1 to 10, for sorting: views a video, divided by Effort + 3 or not. */
  score: number
  /** The Effort the views were divided by; null for Views only. */
  effort: number | null
  /** True when its Effort is not read yet and the list's middle Effort stood in. */
  effortGuessed: boolean
}

export function channelRatings(
  rows: readonly { id: string; isSample: boolean; totals: KindTotals }[],
  { mode = "views", efforts = new Map() }: { mode?: TallyRatingMode; efforts?: ReadonlyMap<string, ChannelEffort> } = {}
): Map<string, ChannelRating> {
  const perVideo = rows.flatMap((row) => {
    const each = row.isSample ? null : viewsPerVideo(row.totals)
    return each === null ? [] : [{ id: row.id, viewsPerVideo: each }]
  })
  const out = new Map<string, ChannelRating>()
  if (!perVideo.length) return out
  const known = perVideo.flatMap((each) => {
    const effort = efforts.get(each.id)
    return effort ? [effort.effort] : []
  })
  const middleEffort = middleOf(known) ?? 0
  const scored = perVideo.map((each) => {
    // With no Effort read on the list yet there is nothing to divide by, so views alone rate.
    if (mode === "views" || !known.length) return { ...each, score: each.viewsPerVideo, effort: null, effortGuessed: false }
    const effort = efforts.get(each.id)?.effort ?? null
    const counted = effort ?? middleEffort
    return { ...each, score: each.viewsPerVideo / (counted + EFFORT_EASE), effort: counted, effortGuessed: effort === null }
  })
  const best = Math.max(...scored.map((each) => each.score))
  for (const each of scored) {
    out.set(each.id, {
      rating: Math.max(1, Math.round((10 * each.score) / best)),
      viewsPerVideo: each.viewsPerVideo,
      score: each.score,
      effort: each.effort,
      effortGuessed: each.effortGuessed,
    })
  }
  return out
}
