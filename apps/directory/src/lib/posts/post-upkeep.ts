import { isInSeason, type YearDay } from "@/lib/posts/post-featured"
import type { PostStage } from "@/lib/posts/post-stages"

/**
 * What a post on the site needs from an admin (task posts/01, Parts 29 to 31
 * and 38). Browser-safe: the Filter, the left page and the open post's amber
 * lines all say it with these words. None of it ever stops a post going out.
 */

const POST_GAPS = ["cover", "category", "summary", "hiddenCard", "brokenLink"] as const
export type PostGap = (typeof POST_GAPS)[number]

/** The chip on a row: what is missing. */
export const POST_GAP_LABELS: Record<PostGap, string> = {
  cover: "No cover",
  category: "No category",
  summary: "No summary",
  hiddenCard: "Hidden card",
  brokenLink: "Broken link",
}

/** The Filter's Show choices. */
export const POST_SHOWS = ["needs-work", "check-again", "nobody-opens"] as const
export type PostShow = (typeof POST_SHOWS)[number]
export const POST_SHOW_LABELS: Record<PostShow, string> = {
  "needs-work": "Needs work",
  "check-again": "Time to check again",
  "nobody-opens": "Nobody opens",
}

export function postGaps(post: {
  coverImage: string
  coverVideo: string
  categories: number
  summary: string
  firstSentence: string
  hiddenCards: number
  brokenLinks: number
}): PostGap[] {
  const missing: Record<PostGap, boolean> = {
    cover: !post.coverImage && !post.coverVideo,
    category: post.categories === 0,
    // The first sentence stands in for a summary nobody wrote.
    summary: !post.summary.trim() && !post.firstSentence.trim(),
    hiddenCard: post.hiddenCards > 0,
    brokenLink: post.brokenLinks > 0,
  }
  return POST_GAPS.filter((gap) => missing[gap])
}

/** Every reason a post is on the Needs you tab. None for one that isn't. */
export function whyPostNeedsYou(post: {
  stage: PostStage
  waiting: boolean
  gaps: PostGap[]
  timeToCheck: boolean
}): string[] {
  if (post.stage === "ready") return ["Ready to publish"]
  if (post.stage !== "published") return []
  const reasons = [...(post.waiting ? ["Change waiting"] : []), ...post.gaps.map((gap) => POST_GAP_LABELS[gap])]
  if (reasons.length) return reasons
  return post.timeToCheck ? ["Time to check again"] : []
}

const DAY_MS = 24 * 60 * 60 * 1000
const CHECK_AGAIN_DAYS = 365
export const NOBODY_OPENS_DAYS = 30
/** How many days before a yearly season starts its post is worth a look. */
const BEFORE_A_SEASON = 30

function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** The last day the season ended, before today. */
function lastSeasonEnd(to: YearDay, today: string): string {
  const year = Number(today.slice(0, 4))
  const thisYear = `${year}-${to}`
  return thisYear < today ? thisYear : `${year - 1}-${to}`
}

/**
 * Whether a published post is due a look: nobody has published, updated or
 * checked it in a year. A post featured every year is due a month before its
 * season starts, when nobody has looked since the last one ended, so a guide
 * to patios is right before May and not after.
 */
export function isTimeToCheck(
  post: { lastLooked: string; featuredFromDay: YearDay | null; featuredToDay: YearDay | null },
  today: string
): boolean {
  if (post.lastLooked < addDays(today, -CHECK_AGAIN_DAYS)) return true
  if (!post.featuredFromDay || !post.featuredToDay) return false
  const day = today.slice(5)
  if (isInSeason(day, post.featuredFromDay, post.featuredToDay)) return false
  const soon = addDays(today, BEFORE_A_SEASON).slice(5)
  return isInSeason(post.featuredFromDay, day, soon) && post.lastLooked <= lastSeasonEnd(post.featuredToDay, today)
}
