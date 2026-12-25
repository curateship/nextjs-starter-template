import { outlierTimesBy } from "@/lib/content-app/outliers"
import { plural } from "@/lib/format/plural"
import { typical } from "@/lib/viral/viral"
import { captionTitle, soundsOf, type SoundRow } from "@/lib/viral/instagram"
import { formatShortDay } from "@/lib/viral/viral-view"

/**
 * IG Account Tracker's sums (`workspace/docs/ig-account-tracker.md`). Tyler,
 * 1 Dec 2026: "I want to same channel tracker for youtube but for IG.
 * Obviously IG does have not CPM so we can remove that". Everything a tally
 * shows is worked out here from the account's posts and runs, in the browser
 * and on the server alike, so the time dropdown and the sorts never ask the
 * server again.
 *
 * A post is a reel, a carousel or a photo (Tyler, 1 Dec 2026: "Reels,
 * Carousels, Photos"). Only reels have plays; carousels and photos are
 * measured by their likes.
 */

export const POST_KINDS = ["reel", "carousel", "photo"] as const
export type PostKind = (typeof POST_KINDS)[number]

export const POST_KIND_LABELS: Record<PostKind, string> = { reel: "Reels", carousel: "Carousels", photo: "Photos" }
const POST_KIND_ONE: Record<PostKind, string> = { reel: "reel", carousel: "carousel", photo: "photo" }

/**
 * The networks whose accounts the tracker follows. TikTok Account Tracker is
 * IG Account Tracker on TikTok, kept in the same tables under `network`
 * (Features task Part 3; `workspace/docs/tiktok-account-tracker.md`).
 */
export const TRACKER_NETWORKS = ["instagram", "tiktok"] as const
export type TrackerNetwork = (typeof TRACKER_NETWORKS)[number]

/**
 * What each network's tracker calls things on screen. A TikTok post is always
 * a video, kept as a reel, so its tabs, sorts and sums are the reels' own.
 */
export const TRACKER_WORDS: Record<TrackerNetwork, { app: string; tool: string; kinds: Record<PostKind, string>; one: string; posts: string }> = {
  instagram: { app: "Instagram", tool: "IG Account Tracker", kinds: POST_KIND_LABELS, one: "reel", posts: "posts" },
  tiktok: { app: "TikTok", tool: "TikTok Account Tracker", kinds: { reel: "Videos", carousel: "Carousels", photo: "Photos" }, one: "video", posts: "videos" },
}

/** The kinds a network's posts come in: TikTok's are videos alone. */
export function kindsOf(network: TrackerNetwork): readonly PostKind[] {
  return network === "tiktok" ? ["reel"] : POST_KINDS
}

/** One of the account's posts, as a tally keeps it. */
export type IgPost = {
  code: string
  kind: PostKind
  caption: string
  /** The caption's first line, as the post's name in lists. */
  title: string
  thumbnailUrl: string | null
  /** A carousel's slides, first first; empty otherwise. */
  slides: string[]
  /** Null when Instagram hides it, and always for a carousel or a photo. */
  plays: number | null
  likes: number | null
  comments: number | null
  /** ISO time it went up. Instagram dates every post to the second. */
  postedAt: string
  durationSeconds: number
  sound: { id: string | null; name: string | null; artist: string | null; original: boolean } | null
  pinned: boolean
  /** Marked "Paid partnership" by the account. */
  paid: boolean
  /** The brands named on a paid partnership. */
  sponsors: string[]
  /** The accounts it was posted together with (a collab). */
  coauthors: string[]
  /** When its numbers were last read; older posts keep their last read's. */
  readAt: string
}

/** What a post is measured by: its plays for a reel, its likes for the rest. */
export function measureOf(post: Pick<IgPost, "kind" | "plays" | "likes">): number | null {
  return post.kind === "reel" ? post.plays : post.likes
}

export const MEASURE_WORD: Record<PostKind, string> = { reel: "views", carousel: "likes", photo: "likes" }

/** A post's address on its network; a TikTok one needs the account's handle. */
export function postUrl(post: Pick<IgPost, "code" | "kind">, network: TrackerNetwork = "instagram", handle = ""): string {
  if (network === "tiktok") return `https://www.tiktok.com/@${encodeURIComponent(handle)}/video/${encodeURIComponent(post.code)}`
  return `https://www.instagram.com/${post.kind === "reel" ? "reel" : "p"}/${encodeURIComponent(post.code)}/`
}

export function profileUrl(handle: string, network: TrackerNetwork = "instagram"): string {
  if (network === "tiktok") return `https://www.tiktok.com/@${encodeURIComponent(handle)}`
  return `https://www.instagram.com/${encodeURIComponent(handle)}/`
}

/** A post's name in lists: the caption's first line, or what it is when there is none. */
export function postTitle(caption: string, kind: PostKind, network: TrackerNetwork = "instagram"): string {
  return captionTitle(caption) || `A ${network === "tiktok" ? TRACKER_WORDS.tiktok.one : POST_KIND_ONE[kind]} with no caption`
}

/** Each kind's posts and their numbers added up. `counted` is how many had their likes shown. */
export type IgKindTotals = Record<PostKind, { posts: number; plays: number; likes: number; comments: number; counted: number }>

export function igKindTotals(posts: readonly Pick<IgPost, "kind" | "plays" | "likes" | "comments">[]): IgKindTotals {
  const totals = Object.fromEntries(POST_KINDS.map((kind) => [kind, { posts: 0, plays: 0, likes: 0, comments: 0, counted: 0 }])) as IgKindTotals
  for (const post of posts) {
    const side = totals[post.kind]
    side.posts += 1
    side.plays += post.plays ?? 0
    side.comments += post.comments ?? 0
    if (post.likes !== null) {
      side.likes += post.likes
      side.counted += 1
    }
  }
  return totals
}

/** A run's profile words, for Bio and link changes (Part 21). */
export type IgProfile = { name: string; bio: string; link: string; category: string }

/** Which read a run was: the first, Run again, the weekly run or a daily check. */
export type IgRunKind = "first" | "again" | "weekly" | "daily"

/** What a read is: a run, or a read of older posts filling in the account (Part 3). */
export type IgReadKind = IgRunKind | "fill"

export const RUN_KIND_WORDS: Record<IgRunKind, string> = { first: "First read", again: "Run again", weekly: "Weekly run", daily: "Daily check" }

export type IgRun = {
  id: string
  ranAt: string
  kind: IgRunKind
  followers: number | null
  following: number | null
  mediaCount: number | null
  totals: IgKindTotals
  profile: IgProfile
  postsRead: number
}

// ---- Engagement (Part 8) and the Rating (Part 9) ------------------------------------------------------

/**
 * What engagement is counted against: followers on Instagram, views on
 * TikTok, where no read without a phone sees an account's followers
 * (`workspace/docs/tiktok-account-tracker.md`).
 */
export type EngagementBase = { network: TrackerNetwork; followers: number | null }

/**
 * Likes plus comments for every 100 followers (Instagram) or every 100 views
 * (TikTok), the number that tells whether an account's people care. Null when
 * the likes were hidden or the base is unknown.
 */
export function engagementOf(post: Pick<IgPost, "likes" | "comments" | "plays">, base: EngagementBase): number | null {
  const over = base.network === "tiktok" ? post.plays : base.followers
  if (post.likes === null || !over) return null
  return ((post.likes + (post.comments ?? 0)) / over) * 100
}

/**
 * The account's engagement over the posts given: the average post's likes
 * plus comments for every 100 followers, or on TikTok every like and comment
 * over every view. Posts with hidden likes are left out of the sum; null when
 * none is left or the base is unknown.
 */
export function accountEngagement(posts: readonly Pick<IgPost, "likes" | "comments" | "plays">[], base: EngagementBase): number | null {
  if (base.network === "tiktok") {
    const counted = posts.filter((post) => post.likes !== null && post.plays)
    const views = counted.reduce((sum, post) => sum + (post.plays ?? 0), 0)
    if (!views) return null
    return (counted.reduce((sum, post) => sum + (post.likes ?? 0) + (post.comments ?? 0), 0) / views) * 100
  }
  if (!base.followers) return null
  const counted = posts.filter((post) => post.likes !== null)
  if (!counted.length) return null
  const engaged = counted.reduce((sum, post) => sum + (post.likes ?? 0) + (post.comments ?? 0), 0)
  return (engaged / counted.length / base.followers) * 100
}

/** "3.4", "0.62", "12": two figures for a small number, none after the point past 10. */
export function engagementText(value: number | null): string {
  if (value === null) return "-"
  if (value >= 10) return String(Math.round(value))
  if (value >= 1) return value.toFixed(1).replace(/\.0$/, "")
  return value.toFixed(2).replace(/0$/, "")
}

/**
 * Engagement saying what it counts: "78 per 100" in a table and on a card,
 * "78 per 100 followers" where there is room. A bare "78" said nothing of
 * likes and comments for every 100 followers (polish batch 12).
 */
export function engagementPer100(value: number | null, { followers = false, network = "instagram" }: { followers?: boolean; network?: TrackerNetwork } = {}): string {
  if (value === null) return "-"
  return `${engagementText(value)} per 100${followers ? (network === "tiktok" ? " views" : " followers") : ""}`
}

export type IgRating = { rating: number; engagement: number }

/**
 * Each account's Rating on the saved list, 1 to 10, from its engagement
 * against the other tracked accounts' (Tyler, 1 Dec 2026: "Engagement
 * rate"). The best is 10, and each other is measured against it, as YT
 * Channel Tracker's is: half its engagement is a 5, never under 1. The sample
 * and an account with nothing read get none.
 */
export function igRatings(rows: readonly { id: string; isSample: boolean; engagement: number | null }[]): Map<string, IgRating> {
  const rated = rows.filter((row): row is { id: string; isSample: boolean; engagement: number } => !row.isSample && row.engagement !== null && row.engagement > 0)
  const out = new Map<string, IgRating>()
  if (!rated.length) return out
  const best = Math.max(...rated.map((row) => row.engagement))
  for (const row of rated) out.set(row.id, { rating: Math.max(1, Math.round((10 * row.engagement) / best)), engagement: row.engagement })
  return out
}

/** Every play over every reel, or null with no reel plays read: the list's Avg plays. */
export function averagePlays(totals: IgKindTotals): number | null {
  return totals.reel.posts && totals.reel.plays ? totals.reel.plays / totals.reel.posts : null
}

// ---- Outlier posts (Part 14) ------------------------------------------------------------------------------

/**
 * Each post's measure against its kind's usual at the time it was posted:
 * plays for reels, likes for carousels and photos (`outlierTimesBy` in
 * `src/lib/content-app/outliers.ts`).
 */
export function outlierTimes(posts: readonly Pick<IgPost, "code" | "kind" | "plays" | "likes" | "postedAt">[]): Map<string, number> {
  return outlierTimesBy(posts, { key: (post) => post.code, kind: (post) => post.kind, measure: measureOf, postedAt: (post) => post.postedAt })
}

// ---- Sorts, search and time --------------------------------------------------------------------------------

/**
 * The Posts tab's sorts (Part 6, Part 14): most viewed first unless another is picked. Most engaged and Title are
 * the Engagement and Post headings' own (Tyler, 1 Dec 2026: "Every table header should be sortable").
 */
export const POST_ORDERS = ["plays", "likes", "newest", "comments", "outlier", "engagement", "title"] as const
export type PostOrder = (typeof POST_ORDERS)[number]

const POST_ORDER_LABELS: Record<PostOrder, string> = {
  plays: "Most viewed",
  likes: "Most liked",
  newest: "Newest",
  comments: "Most comments",
  outlier: "Outliers first",
  engagement: "Most engaged",
  title: "Title, A to Z",
}

/** Most played reads as Most liked on carousels and photos, which have no plays. */
export function orderLabel(order: PostOrder, kind: PostKind): string {
  return order === "plays" && kind !== "reel" ? "Most liked" : POST_ORDER_LABELS[order]
}

export function sortPosts<P extends Pick<IgPost, "code" | "kind" | "plays" | "likes" | "comments" | "postedAt" | "title">>(
  posts: readonly P[],
  order: PostOrder,
  outliers: Map<string, number> = new Map(),
  network: TrackerNetwork = "instagram"
): P[] {
  const big = (value: number | null | undefined) => value ?? -1
  const by: Record<PostOrder, (a: P, b: P) => number> = {
    plays: (a, b) => big(measureOf(b)) - big(measureOf(a)),
    likes: (a, b) => big(b.likes) - big(a.likes),
    newest: (a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt),
    comments: (a, b) => big(b.comments) - big(a.comments),
    outlier: (a, b) => big(outliers.get(b.code)) - big(outliers.get(a.code)),
    // Every post of a tally shares its followers, so likes plus comments order them as engagement does; TikTok's is per view.
    engagement:
      network === "tiktok"
        ? (a, b) => big(engagementOf(b, { network, followers: null })) - big(engagementOf(a, { network, followers: null }))
        : (a, b) => big(b.likes === null ? null : b.likes + (b.comments ?? 0)) - big(a.likes === null ? null : a.likes + (a.comments ?? 0)),
    title: (a, b) => a.title.localeCompare(b.title),
  }
  return [...posts].sort((a, b) => by[order](a, b) || Date.parse(b.postedAt) - Date.parse(a.postedAt) || a.code.localeCompare(b.code))
}

/** The posts whose captions hold every word typed. */
export function searchPosts<P extends Pick<IgPost, "caption">>(posts: readonly P[], text: string): P[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return [...posts]
  return posts.filter((post) => {
    const caption = post.caption.toLowerCase()
    return words.every((word) => caption.includes(word))
  })
}

// ---- Followers (Parts 10, 19, 20) --------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000

/** Runs with followers read, oldest first. */
function followerRuns(runs: readonly Pick<IgRun, "ranAt" | "followers">[]) {
  return runs
    .filter((run): run is { ranAt: string; followers: number } => run.followers !== null)
    .sort((a, b) => Date.parse(a.ranAt) - Date.parse(b.ranAt))
}

/**
 * How many followers the account gained since about a week ago (Parts 10 and
 * 20): the newest run's followers less those of the newest run at least six
 * days before it, or of the oldest run when none is that old. Null with
 * fewer than two runs.
 */
export function followerChange(runs: readonly Pick<IgRun, "ranAt" | "followers">[]): { change: number; since: string } | null {
  const read = followerRuns(runs)
  if (read.length < 2) return null
  const newest = read[read.length - 1]
  const weekBefore = [...read].reverse().find((run) => Date.parse(newest.ranAt) - Date.parse(run.ranAt) >= 6 * DAY_MS)
  const older = weekBefore ?? read[0]
  return { change: newest.followers - older.followers, since: older.ranAt }
}

/**
 * "+1,240 since Nov 24", the one wording the tracker list's panel and the tally both use for follower growth
 * (polish batch 12: "Followers this week +1,500" on one, "since Nov 24" on the other). "Needs two runs" before
 * the second run, and "Followers not read yet" once there are two runs or more and still no growth, because
 * the runs did not read the follower count: the TikTok sample had 4 runs and still said it needed two
 * (Polish/07 Part 36).
 */
export function followerGrowthText(change: number | null, since: string | null, runs: number): string {
  if (change === null || since === null) return runs < 2 ? "Needs two runs" : "Followers not read yet"
  return `${signedCount(change)} since ${formatShortDay(since)}`
}

/** "+1,240", "-35", "0". */
export function signedCount(value: number): string {
  return `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(value).toLocaleString("en-US")}`
}

/** The follower counts a forecast aims at, each the next one up. */
const MILESTONES = [1_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000]

type FollowerForecast =
  | { state: "too-few" }
  | { state: "not-growing"; perDay: number }
  | { state: "barely"; perDay: number }
  | { state: "growing"; perDay: number; target: number; on: string }

/** How many of the newest runs the forecast's pace is taken from. */
const FORECAST_RUNS = 4
/** A round number further off than five years gets no date. */
const FORECAST_DAYS_MAX = 5 * 365

/** "57 followers a day", or by the week when it gains less than one a day. */
export function followerPaceText(perDay: number): string {
  const count = (value: number) => `${value.toLocaleString("en-US")} ${plural(value, "follower")}`
  if (perDay >= 1) return `${count(Math.round(perDay))} a day`
  const perWeek = Math.round(perDay * 7)
  return perWeek ? `${count(perWeek)} a week` : "under 1 follower a week"
}

/**
 * "At this pace, 100k followers by March" (Part 19): the pace of the last
 * four runs' followers, from the oldest of them to the newest, carried on to
 * the next round number. Needs two runs a day or more apart.
 */
export function followerForecast(runs: readonly Pick<IgRun, "ranAt" | "followers">[]): FollowerForecast {
  const read = followerRuns(runs).slice(-FORECAST_RUNS)
  if (read.length < 2) return { state: "too-few" }
  const first = read[0]
  const last = read[read.length - 1]
  const days = (Date.parse(last.ranAt) - Date.parse(first.ranAt)) / DAY_MS
  if (days < 1) return { state: "too-few" }
  const perDay = (last.followers - first.followers) / days
  if (perDay <= 0) return { state: "not-growing", perDay }
  const target = MILESTONES.find((milestone) => milestone > last.followers) ?? Math.ceil((last.followers * 2) / 1_000_000) * 1_000_000
  const daysLeft = (target - last.followers) / perDay
  if (daysLeft > FORECAST_DAYS_MAX) return { state: "barely", perDay }
  const on = new Date(Date.parse(last.ranAt) + daysLeft * DAY_MS)
  return { state: "growing", perDay, target, on: on.toISOString() }
}

/** "100k", "2.5M": a milestone in words. */
export function milestoneText(value: number): string {
  if (value >= 1_000_000) return `${String(value / 1_000_000).replace(/\.0$/, "")}M`
  if (value >= 1_000) return `${String(value / 1_000)}k`
  return String(value)
}

// ---- Posting gaps (Part 18) --------------------------------------------------------------------------------

/** Whole days since the newest post, and the longest stretch between two posts in the posts given. */
export function postingGaps(
  posts: readonly Pick<IgPost, "postedAt">[],
  at: Date = new Date()
): { sinceLast: number | null; lastAt: string | null; longest: { days: number; from: string; to: string } | null } {
  const times = posts.map((post) => Date.parse(post.postedAt)).sort((a, b) => a - b)
  if (!times.length) return { sinceLast: null, lastAt: null, longest: null }
  const last = times[times.length - 1]
  let longest: { days: number; from: string; to: string } | null = null
  for (let index = 1; index < times.length; index += 1) {
    const gap = times[index] - times[index - 1]
    if (!longest || gap > longest.days * DAY_MS) {
      longest = { days: gap / DAY_MS, from: new Date(times[index - 1]).toISOString(), to: new Date(times[index]).toISOString() }
    }
  }
  return {
    sinceLast: Math.max(0, Math.floor((at.getTime() - last) / DAY_MS)),
    lastAt: new Date(last).toISOString(),
    longest: longest ? { ...longest, days: Math.round(longest.days) } : null,
  }
}

/** "Today", "Yesterday", "9 days ago". */
export function daysAgoText(days: number | null): string {
  if (days === null) return "-"
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  return `${days.toLocaleString("en-US")} days ago`
}

/** The days counted back for Posts a week, as YT Channel Tracker's pace. */
export const PACE_DAYS = 90

export function postsAWeek(posts: readonly Pick<IgPost, "kind" | "postedAt">[], kind: PostKind, at: Date = new Date()): number {
  const from = at.getTime() - PACE_DAYS * DAY_MS
  const count = posts.filter((post) => post.kind === kind && Date.parse(post.postedAt) >= from).length
  return Math.round((count / (PACE_DAYS / 7)) * 10) / 10
}

// ---- Best day and hour (Part 23) ---------------------------------------------------------------------------

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const

/** A kind needs this many posts before a best day and hour are named, as YT Channel Tracker's best day does. */
export const BEST_TIME_MIN_POSTS = 10

/**
 * The weekday and the hour whose posts did best on average, one kind, in
 * UTC: by plays for reels, likes for the rest. A day or an hour needs two
 * posts to count, so one lucky post does not win it. Null with too few posts.
 */
export function bestTime(
  posts: readonly Pick<IgPost, "kind" | "postedAt" | "plays" | "likes">[],
  kind: PostKind
): { day: (typeof WEEKDAYS)[number]; hour: number | null; average: number } | null {
  const side = posts.flatMap((post) => {
    const value = post.kind === kind ? measureOf(post) : null
    return value === null ? [] : [{ at: new Date(post.postedAt), value }]
  })
  if (side.length < BEST_TIME_MIN_POSTS) return null
  const best = (slots: number, slotOf: (at: Date) => number) => {
    const sums = Array.from({ length: slots }, () => ({ posts: 0, total: 0 }))
    for (const post of side) {
      const slot = sums[slotOf(post.at)]
      slot.posts += 1
      slot.total += post.value
    }
    let found: { slot: number; average: number } | null = null
    sums.forEach((slot, index) => {
      if (slot.posts < 2) return
      const average = slot.total / slot.posts
      if (!found || average > found.average) found = { slot: index, average }
    })
    return found as { slot: number; average: number } | null
  }
  const day = best(7, (at) => at.getUTCDay())
  if (!day) return null
  const hour = best(24, (at) => at.getUTCHours())
  return { day: WEEKDAYS[day.slot], hour: hour?.slot ?? null, average: Math.round(day.average) }
}

/** "4 PM", "12 AM". */
export function hourText(hour: number): string {
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return `${twelve} ${hour < 12 ? "AM" : "PM"}`
}

// ---- Caption length vs plays (Part 24) ---------------------------------------------------------------------

/** The caption bands, in letters. */
const CAPTION_BANDS = [
  { key: "short", label: "Short, under 50 letters", from: 0, to: 50 },
  { key: "medium", label: "Medium, 50 to 300", from: 50, to: 300 },
  { key: "long", label: "Long, 300 and over", from: 300, to: Infinity },
] as const

/** Reels needed before the card says anything, as Hashtags that win needs 8 finds. */
export const CAPTION_MIN_REELS = 8

/** A band leads when its average plays are this many times the next band's. */
const CAPTION_LEAD = 1.25

type CaptionBand = { key: string; label: string; reels: number; averagePlays: number | null }

/**
 * Average plays for short, medium and long captions, reels only. A band
 * needs two reels to count. `winner` is the band whose average beats every
 * other counted band's by a quarter or more, else null: "No clear winner".
 */
export function captionBands(posts: readonly Pick<IgPost, "kind" | "caption" | "plays">[]): { bands: CaptionBand[]; winner: string | null; enough: boolean } {
  const reels = posts.filter((post): post is typeof post & { plays: number } => post.kind === "reel" && post.plays !== null)
  const bands = CAPTION_BANDS.map((band) => {
    const inBand = reels.filter((post) => post.caption.length >= band.from && post.caption.length < band.to)
    const plays = inBand.reduce((sum, post) => sum + post.plays, 0)
    return { key: band.key, label: band.label, reels: inBand.length, averagePlays: inBand.length ? Math.round(plays / inBand.length) : null }
  })
  if (reels.length < CAPTION_MIN_REELS) return { bands, winner: null, enough: false }
  const counted = bands.filter((band) => band.reels >= 2 && band.averagePlays !== null).sort((a, b) => (b.averagePlays ?? 0) - (a.averagePlays ?? 0))
  const [first, second] = counted
  const winner = first && second && (first.averagePlays ?? 0) >= (second.averagePlays ?? 0) * CAPTION_LEAD ? first.key : null
  return { bands, winner, enough: true }
}

// ---- Reel lengths ------------------------------------------------------------------------------------------

/** The bands reels are sorted into, in seconds, as YT Channel Tracker's long videos are in minutes. */
const REEL_BANDS = [
  { key: "under15", label: "Under 15 seconds", from: 0, to: 15 },
  { key: "15to30", label: "15 to 30 seconds", from: 15, to: 30 },
  { key: "30to60", label: "30 to 60 seconds", from: 30, to: 60 },
  { key: "60up", label: "A minute and over", from: 60, to: Infinity },
] as const

/** Each band's reels and their average plays, reels with hidden plays left out. */
export function reelBands(posts: readonly Pick<IgPost, "kind" | "durationSeconds" | "plays">[]): { key: string; label: string; reels: number; averagePlays: number | null }[] {
  const reels = posts.filter((post): post is typeof post & { plays: number } => post.kind === "reel" && post.plays !== null && post.durationSeconds > 0)
  return REEL_BANDS.map((band) => {
    const inBand = reels.filter((post) => post.durationSeconds >= band.from && post.durationSeconds < band.to)
    const plays = inBand.reduce((sum, post) => sum + post.plays, 0)
    return { key: band.key, label: band.label, reels: inBand.length, averagePlays: inBand.length ? Math.round(plays / inBand.length) : null }
  })
}

// ---- Sounds (Part 12) --------------------------------------------------------------------------------------

/** The account's reels as `soundsOf` reads finds: its own audio is listed under the account and marked Original. */
export function accountSounds(posts: readonly IgPost[], handle: string): SoundRow[] {
  return soundsOf(
    posts
      .filter((post) => post.kind === "reel")
      .map((post) => ({
        soundId: post.sound?.id ?? null,
        soundName: post.sound?.name ?? null,
        soundArtist: post.sound?.artist ?? null,
        soundOriginal: post.sound?.original ?? false,
        channelName: handle,
        views: post.plays,
      }))
  )
}

/** The sound a reel counts under, as `soundsOf` keys it. */
export function soundKeyOfPost(post: IgPost, handle: string): string | null {
  if (!post.sound) return null
  if (post.sound.id) return post.sound.id
  return post.sound.original ? `original:${handle.toLowerCase()}` : null
}

// ---- Paid partnerships and collabs (Part 13) ---------------------------------------------------------------

type Partnerships = { paid: number; collabs: number; brands: { name: string; posts: number }[]; partners: { name: string; posts: number }[] }

export function partnerships(posts: readonly Pick<IgPost, "paid" | "sponsors" | "coauthors">[]): Partnerships {
  const brands = new Map<string, number>()
  const partners = new Map<string, number>()
  let paid = 0
  let collabs = 0
  for (const post of posts) {
    if (post.paid) {
      paid += 1
      for (const sponsor of new Set(post.sponsors)) brands.set(sponsor, (brands.get(sponsor) ?? 0) + 1)
    }
    if (post.coauthors.length) {
      collabs += 1
      for (const partner of new Set(post.coauthors)) partners.set(partner, (partners.get(partner) ?? 0) + 1)
    }
  }
  const list = (counts: Map<string, number>) =>
    [...counts.entries()].map(([name, count]) => ({ name, posts: count })).sort((a, b) => b.posts - a.posts || a.name.localeCompare(b.name))
  return { paid, collabs, brands: list(brands), partners: list(partners) }
}

// ---- What changed between runs (Parts 10 and 21) -----------------------------------------------------------

/** The profile's changes between two runs, in words. */
export function profileChanges(older: IgProfile, newer: IgProfile): string[] {
  const lines: string[] = []
  if (older.name !== newer.name) lines.push(newer.name ? `Name changed to ${newer.name}` : "Name taken off")
  if (older.bio !== newer.bio) lines.push(newer.bio ? "Bio changed" : "Bio taken off")
  if (older.link !== newer.link) lines.push(newer.link ? `Link changed to ${newer.link}` : "Link in bio taken off")
  if (older.category !== newer.category) lines.push(newer.category ? `Category changed to ${newer.category}` : "Category taken off")
  return lines
}

/** What changed between an older run and a newer one: posts, plays, followers and the profile. */
export function runChanges(older: IgRun, newer: IgRun, formatCount: (value: number) => string, network: TrackerNetwork = "instagram"): string[] {
  const words = TRACKER_WORDS[network]
  const lines: string[] = []
  for (const kind of POST_KINDS) {
    const posts = newer.totals[kind].posts - older.totals[kind].posts
    if (posts) lines.push(`${Math.abs(posts).toLocaleString("en-US")} ${posts > 0 ? "more" : "fewer"} ${Math.abs(posts) === 1 ? (kind === "reel" ? words.one : POST_KIND_ONE[kind]) : words.kinds[kind].toLowerCase()}`)
  }
  const plays = newer.totals.reel.plays - older.totals.reel.plays
  if (plays) lines.push(`${formatCount(Math.abs(plays))} ${plays > 0 ? "more" : "fewer"} views on ${words.kinds.reel.toLowerCase()}`)
  if (older.followers !== null && newer.followers !== null && older.followers !== newer.followers) {
    const change = newer.followers - older.followers
    lines.push(`${formatCount(Math.abs(change))} ${change > 0 ? "more" : "fewer"} followers`)
  }
  return [...lines, ...profileChanges(older.profile, newer.profile)]
}

// ---- Months ------------------------------------------------------------------------------------------------

/** What the Months chart counts, picked in the header. */
export const IG_MONTH_MEASURES = ["posts", "plays", "likes", "engagement"] as const
export type IgMonthMeasure = (typeof IG_MONTH_MEASURES)[number]
export const IG_MONTH_MEASURE_LABELS: Record<IgMonthMeasure, string> = { posts: "Posts", plays: "Views", likes: "Likes", engagement: "Engagement" }

type IgMonth = {
  month: string
  posts: Record<PostKind, number>
  plays: Record<PostKind, number>
  likes: Record<PostKind, number>
  /** The month's engagement over every post with likes shown, or null. */
  engagement: number | null
}

/** Every month from the first post's to the last's, empty months kept so the bars stand in time. Months are UTC. */
export function igMonthsOf(posts: readonly Pick<IgPost, "kind" | "plays" | "likes" | "comments" | "postedAt">[], base: EngagementBase): IgMonth[] {
  if (!posts.length) return []
  const keyOf = (iso: string) => new Date(iso).toISOString().slice(0, 7)
  const keys = posts.map((post) => keyOf(post.postedAt)).sort()
  const empty = () => Object.fromEntries(POST_KINDS.map((kind) => [kind, 0])) as Record<PostKind, number>
  const months = new Map<string, IgMonth & { counted: { likes: number; comments: number; posts: number } }>()
  let [year, month] = keys[0].split("-").map(Number)
  const [lastYear, lastMonth] = keys[keys.length - 1].split("-").map(Number)
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    const key = `${year}-${String(month).padStart(2, "0")}`
    months.set(key, { month: key, posts: empty(), plays: empty(), likes: empty(), engagement: null, counted: { likes: 0, comments: 0, posts: 0 } })
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  for (const post of posts) {
    const row = months.get(keyOf(post.postedAt))
    if (!row) continue
    row.posts[post.kind] += 1
    row.plays[post.kind] += post.plays ?? 0
    row.likes[post.kind] += post.likes ?? 0
    if (post.likes !== null) {
      row.counted.likes += post.likes
      row.counted.comments += post.comments ?? 0
      row.counted.posts += 1
    }
  }
  return [...months.values()].map(({ counted, ...row }) => {
    // TikTok's month is every like and comment over every view (`accountEngagement`).
    if (base.network === "tiktok") return { ...row, engagement: row.plays.reel ? ((counted.likes + counted.comments) / row.plays.reel) * 100 : null }
    return { ...row, engagement: base.followers && counted.posts ? ((counted.likes + counted.comments) / counted.posts / base.followers) * 100 : null }
  })
}

// ---- What reading costs (Parts 3, 4, 7, 16) ----------------------------------------------------------------

/** The tracker's own share of a reading account's day, to begin with (task: "It starts at 100"). */
export const TRACKER_POSTS_PER_DAY = 100

/** The most of Instagram's pages read with no account in a day (Tyler, 24 Dec 2026: "500 a day"); 0 switches those reads off. */
export const SIGNED_OUT_POSTS_PER_DAY = { min: 0, max: 5_000, start: 500 } as const

/** A first read takes the profile and this many of the newest posts at once; older ones are filled in after. */
export const FIRST_READ_POSTS = 100
/** A weekly run reads new posts, and the numbers of at least this many of the newest again. */
export const WEEKLY_POSTS = 24
/** A daily check reads the profile and at least the newest 12. */
export const DAILY_POSTS = 12
/** The most one read of older posts takes in at a time. */
export const FILL_POSTS = 60

/**
 * Posts a day the tracker needs for its daily checks and weekly runs before
 * any older post is filled in: 12 a daily check, and 24 a weekly run spread
 * over its week. 10 weekly accounts and 3 daily checks: 240 / 7 is about 35,
 * plus 36, so 71 of 100.
 */
export function trackerDailyNeed(weekly: number, daily: number): number {
  return Math.ceil((weekly * WEEKLY_POSTS) / 7 + daily * DAILY_POSTS)
}

/** How many daily checks the tracker's number can hold beside nothing else: 100 holds 8. */
export function dailyChecksRoom(trackerPerDay: number): number {
  return Math.floor(trackerPerDay / DAILY_POSTS)
}

/**
 * When an account will be read whole (Part 3): its posts left, and those of
 * every account ahead of it in the filling-in, over the posts a day left for
 * filling in. Null when nothing is left for it, so the bar says the day's
 * number is used up.
 */
export function fillDays(postsLeft: number, postsAhead: number, fillPerDay: number): number | null {
  if (postsLeft <= 0) return 0
  if (fillPerDay <= 0) return null
  return Math.ceil((postsLeft + postsAhead) / fillPerDay)
}

const WEEKDAY_WORDS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONTH_WORDS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "rest tomorrow", "rest by Thursday", "rest by Mar 3": when the filling-in should end. */
export function restByWords(days: number | null, at: Date = new Date()): string {
  if (days === null) return "rest once the tracker has posts left in a day"
  if (days <= 0) return "nothing left"
  if (days === 1) return "rest tomorrow"
  const on = new Date(at.getTime() + days * DAY_MS)
  if (days < 7) return `rest by ${WEEKDAY_WORDS[on.getUTCDay()]}`
  return `rest by ${MONTH_WORDS[on.getUTCMonth()]} ${on.getUTCDate()}`
}

// ---- Bought followers (Part 25) ----------------------------------------------------------------------------

/** The follower bands accounts are compared within. */
const SIZE_BANDS = [
  { label: "under 10,000 followers", from: 0, to: 10_000 },
  { label: "10,000 to 100,000 followers", from: 10_000, to: 100_000 },
  { label: "100,000 to 1 million followers", from: 100_000, to: 1_000_000 },
  { label: "over 1 million followers", from: 1_000_000, to: Infinity },
] as const

/** Other tracked accounts of its size needed before an account is judged. */
const WARNING_MIN_PEERS = 3

/** Engagement under this share of its size band's usual is flagged. */
const WARNING_SHARE = 0.25

type FollowerWarning =
  | { state: "warn"; engagement: number; usual: number; band: string; peers: number }
  | { state: "fine"; engagement: number; usual: number; band: string; peers: number }
  | { state: "too-few"; band: string; peers: number }
  | { state: "unknown" }

/**
 * Bought followers warning (Part 25). No published benchmark of
 * engagement by account size could be cited, so an account is compared with
 * the other accounts Tyler tracks of the same size: under a quarter of their
 * usual engagement is flagged. It is a guess, and an account with a real but
 * quiet audience can be flagged wrongly.
 */
export function followerWarning(
  account: { id: string; followers: number | null; engagement: number | null },
  everyone: readonly { id: string; isSample: boolean; followers: number | null; engagement: number | null }[]
): FollowerWarning {
  if (!account.followers || account.engagement === null) return { state: "unknown" }
  const followers = account.followers
  const band = SIZE_BANDS.find((each) => followers >= each.from && followers < each.to) ?? SIZE_BANDS[SIZE_BANDS.length - 1]
  const peers = everyone
    .filter((row) => row.id !== account.id && !row.isSample && row.engagement !== null && row.followers !== null && row.followers >= band.from && row.followers < band.to)
    .map((row) => row.engagement as number)
  if (peers.length < WARNING_MIN_PEERS) return { state: "too-few", band: band.label, peers: peers.length }
  const usual = typical(peers.map((value) => Math.round(value * 10_000))) ?? 0
  const usualRate = usual / 10_000
  const state = account.engagement < usualRate * WARNING_SHARE ? "warn" : "fine"
  return { state, engagement: account.engagement, usual: usualRate, band: band.label, peers: peers.length }
}

// ---- What is pasted (Parts 5 and 15) -----------------------------------------------------------------------

const HANDLE = /^[a-z0-9._]{1,30}$/

/** What Tally an account's box says when what was pasted is not an account. */
const ACCOUNT_INPUT_ERROR = "Paste an Instagram @handle, a plain handle or a profile link, such as instagram.com/handle."
const TIKTOK_INPUT_ERROR = "Paste a TikTok @handle, a plain handle or a profile link, such as tiktok.com/@handle."
/** A TikTok handle: up to 24 letters, numbers, . and _ (TikTok's own rule). */
const TIKTOK_HANDLE = /^[a-z0-9._]{2,24}$/

/** A TikTok handle from "@handle", "handle" or a profile link; a video link or another site is refused. */
function readTikTokInput(text: string): { handle: string } | { refused: string } {
  const typed = text.trim()
  if (!typed) return { refused: TIKTOK_INPUT_ERROR }
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*tiktok\.com(\/|$)/i.test(typed)) {
    let url: URL
    try {
      url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`)
    } catch {
      return { refused: TIKTOK_INPUT_ERROR }
    }
    const parts = url.pathname.split("/").filter(Boolean)
    if (parts.length > 1 || !parts[0]?.startsWith("@")) return { refused: `"${typed}" is not a profile's link. Paste the account's profile link, or its @handle.` }
    const handle = parts[0].slice(1).toLowerCase()
    return TIKTOK_HANDLE.test(handle) ? { handle } : { refused: TIKTOK_INPUT_ERROR }
  }
  if (/^https?:\/\//i.test(typed) || typed.includes("/")) return { refused: `"${typed}" is not a TikTok link. ${TIKTOK_INPUT_ERROR}` }
  const handle = typed.replace(/^@/, "").toLowerCase()
  return TIKTOK_HANDLE.test(handle) ? { handle } : { refused: `"${typed}" is not a TikTok handle. A handle is 2 to 24 letters, numbers, . and _.` }
}

/**
 * An Instagram handle from what was pasted: "@handle", "handle", or a
 * profile link. A post or reel link, another site, or anything else is
 * refused with a sentence.
 */
export function readAccountInput(text: string, network: TrackerNetwork = "instagram"): { handle: string } | { refused: string } {
  if (network === "tiktok") return readTikTokInput(text)
  const typed = text.trim()
  if (!typed) return { refused: ACCOUNT_INPUT_ERROR }
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*instagram\.com(\/|$)/i.test(typed)) {
    let url: URL
    try {
      url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`)
    } catch {
      return { refused: ACCOUNT_INPUT_ERROR }
    }
    const first = url.pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? ""
    if (["p", "reel", "reels", "tv", "stories", "explore"].includes(first)) {
      return { refused: `"${typed}" is a post's link. Paste the account's profile link, or its @handle.` }
    }
    return HANDLE.test(first) ? { handle: first } : { refused: ACCOUNT_INPUT_ERROR }
  }
  if (/^https?:\/\//i.test(typed) || typed.includes("/")) return { refused: `"${typed}" is not an Instagram link. ${ACCOUNT_INPUT_ERROR}` }
  const handle = typed.replace(/^@/, "").toLowerCase()
  return HANDLE.test(handle) ? { handle } : { refused: `"${typed}" is not an Instagram handle. A handle is up to 30 letters, numbers, . and _.` }
}

/** The most accounts one Tally an account box takes at once. */
export const ACCOUNTS_AT_ONCE = 20

/**
 * Several accounts at once (Part 15), one a line or split by commas, each
 * kept once. A wrong one refuses the whole box with its sentence, so nothing
 * is half made.
 */
export function readAccounts(text: string, network: TrackerNetwork = "instagram"): { handles: string[] } | { refused: string } {
  const handles: string[] = []
  for (const part of text.split(/[\n,]/)) {
    if (!part.trim()) continue
    const read = readAccountInput(part, network)
    if ("refused" in read) return read
    if (!handles.includes(read.handle)) handles.push(read.handle)
  }
  if (!handles.length) return { refused: network === "tiktok" ? TIKTOK_INPUT_ERROR : ACCOUNT_INPUT_ERROR }
  if (handles.length > ACCOUNTS_AT_ONCE) return { refused: `Paste at most ${ACCOUNTS_AT_ONCE} accounts at once.` }
  return { handles }
}

// ---- Views of a tally --------------------------------------------------------------------------------------

/** One saved tally on the list. */
export type IgTallyListRow = {
  id: string
  network: TrackerNetwork
  handle: string
  name: string
  avatarUrl: string | null
  followers: number | null
  projectId: string | null
  projectName: string | null
  isSample: boolean
  lastRunAt: string | null
  /** A read is waiting or running, with no account or on a reading account. */
  reading: boolean
  dailyCheck: boolean
  totals: IgKindTotals
  /** Engagement over every post read. */
  engagement: number | null
  /** The newest post's time, for Last posted. */
  lastPostAt: string | null
  /** Followers gained since about a week ago; null with fewer than two runs. */
  followersWeek: number | null
  /** The run `followersWeek` counts from, so the list says "+1,500 since Nov 24" as the tally does. */
  followersSince: string | null
  runs: number
  /** Pinned to the top of the list. */
  pinned: boolean
  /** The notes typed about the account. */
  notes: string
}

/** Said on every tab of a tally no run has read yet: reading, why the last read failed, or waiting its turn. */
export function notReadLine(tally: Pick<IgTallyView, "runs" | "reading" | "readError" | "network">): string | null {
  if (tally.runs.length) return null
  if (tally.network === "tiktok") {
    if (tally.reading) return "Reading the account. The first read takes its newest 100 videos, usually within a minute."
    return tally.readError ?? "Waiting to be read, usually within a minute."
  }
  if (tally.reading) return "Reading the account. The first read takes its newest 100 posts, usually within a few minutes."
  if (tally.readError) return tally.readError
  return "Waiting to be read. Accounts are read one at a time, out of the tracker's posts a day."
}

/** A tally's reading of its older posts (Part 3). */
export type IgFill = { read: number; total: number | null; done: boolean; days: number | null }

/** One tally opened. */
export type IgTallyView = {
  id: string
  network: TrackerNetwork
  handle: string
  userPk: string | null
  name: string
  avatarUrl: string | null
  bio: string
  link: string
  category: string
  followers: number | null
  following: number | null
  mediaCount: number | null
  isPrivate: boolean
  projectId: string | null
  projectName: string | null
  isSample: boolean
  saved: boolean
  dailyCheck: boolean
  lastRunAt: string | null
  posts: IgPost[]
  /** Oldest first. */
  runs: IgRun[]
  reading: boolean
  /** What the read under way is. */
  readKind: IgReadKind | null
  readError: string | null
  fill: IgFill
  /** What Formats it repeats found, and when. */
  formats: IgFormats | null
  /** The other saved tallies' followers and engagement, for the Bought followers warning. */
  peers: { id: string; isSample: boolean; followers: number | null; engagement: number | null }[]
  /** The posts pinned to the top of the tracker's list, by code. A post's own `pinned` is the profile's pin. */
  pinnedPosts: string[]
  /** The notes typed about the account. */
  notes: string
}

/** One format the AI found in the account's best posts (Part 30). */
export type IgFormat = {
  name: string
  /** What the posts in it do, in a line. */
  summary: string
  parts: { role: string; seconds: number; summary: string }[]
  /** The posts it was seen in. */
  codes: string[]
}

export type IgFormats = { formats: IgFormat[]; madeAt: string }

/** Save the top 5 to Vault (Part 31): the most posts it saves at once. */
export const TOP_TO_VAULT = 5

/** A post's numbers at each run that read it (Part 22), oldest first. */
export type IgPostRead = { runId: string; readAt: string; plays: number | null; likes: number | null; comments: number | null }
