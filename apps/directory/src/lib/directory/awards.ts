import { wallClockAt } from "@/lib/events/event-time"

/**
 * The readers' choice vote's rules that the screens and the server share
 * (Tyler's picks, 13 Dec 2026). An awards event such as "Best of Toronto
 * 2026" holds several questions, each naming one category; visitors vote by
 * email link; the winner and two finalists of each question keep a badge.
 *
 * The event stores a day and a clock time for opening and closing, like an
 * event does, and the site stores a time zone. The pair is never turned into
 * one moment and back, so nothing here can shift a vote by the server's or
 * the reader's own clock.
 */

export const MAX_AWARD_TITLE = 200
export const MAX_AWARD_INTRO = 1000
export const MAX_AWARD_QUESTION_TITLE = 120
/** More questions than any awards night has. */
export const MAX_AWARD_QUESTIONS = 40

export const AWARD_STATUSES = ["draft", "published"] as const
export type AwardStatus = (typeof AWARD_STATUSES)[number]

/** How many ballots one internet address may send on one site in an hour, the same as deal claims. */
export const BALLOTS_PER_HOUR = 8

/** How long the link in a ballot's email lasts, the same as a submission's. */
export const BALLOT_LINK_DAYS = 3

/** How many places each question shows when its page opens, A to Z. */
export const BALLOT_FIRST_PLACES = 6

/** How many more places one press of Show more, or one search, brings. */
export const BALLOT_PAGE_PLACES = 24

/** The Votes row's sortable columns, in the order the table draws them. */
export const AWARD_SORT_COLUMNS = ["title", "status", "opens", "updated"] as const
export type AwardSortColumn = (typeof AWARD_SORT_COLUMNS)[number]

/** Words read A to Z; dates start newest first. */
export function awardSortDirection(column: AwardSortColumn): "asc" | "desc" {
  return column === "title" || column === "status" ? "asc" : "desc"
}

/** When voting runs, as stored. Days are "YYYY-MM-DD", clock times "HH:MM". */
export type AwardWhen = {
  opensDate: string
  opensTime: string
  closesDate: string
  closesTime: string
}

/** Before voting opens, while it is open, and after it has closed. */
export type AwardStage = "upcoming" | "open" | "closed"

const DAY = /^\d{4}-\d{2}-\d{2}$/
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/

export function isAwardDay(value: string): boolean {
  if (!DAY.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function isAwardClock(value: string): boolean {
  return CLOCK.test(value)
}

/** "2026-11-01T09:00", which sorts the same as the moment it names. */
export function awardMoment(date: string, clock: string): string {
  return `${date}T${clock}`
}

/** Where voting stands by the site's own clock. */
export function awardStage(when: AwardWhen, timeZone: string, now: Date): AwardStage {
  const clock = wallClockAt(timeZone, now)
  if (clock < awardMoment(when.opensDate, when.opensTime)) return "upcoming"
  if (clock < awardMoment(when.closesDate, when.closesTime)) return "open"
  return "closed"
}

/** The first thing wrong with the days and times, or null when they are fine. */
export function awardWhenProblem(when: AwardWhen): string | null {
  if (!isAwardDay(when.opensDate) || !isAwardClock(when.opensTime)) {
    return "Give the day and time voting opens."
  }
  if (!isAwardDay(when.closesDate) || !isAwardClock(when.closesTime)) {
    return "Give the day and time voting closes."
  }
  if (awardMoment(when.closesDate, when.closesTime) <= awardMoment(when.opensDate, when.opensTime)) {
    return "Voting has to close after it opens."
  }
  return null
}

/**
 * What stops an award from being published, or null. Before voting starts,
 * every question needs a category, because the page leaves out one without
 * and voting then fixes it that way. Once voting has started nobody can give
 * a question a category any more, so one question that has one is enough, or
 * an award taken down mid-vote could never go back up.
 */
export function awardPublishProblem(questions: { title: string; categoryId: string | null }[], started: boolean): string | null {
  if (!questions.some((question) => question.categoryId)) return "Add at least one question with a category before publishing."
  if (started) return null
  const missing = questions.flatMap((question, index) =>
    question.categoryId ? [] : [question.title.trim() || `Question ${index + 1}`]
  )
  return missing.length ? `Pick a category for ${listOfWords(missing)} before publishing.` : null
}

/**
 * The year a badge names: the year voting opened. "Best of Toronto 2026"
 * voted in December 2026 and closing in January still reads 2026.
 */
export function awardYear(when: Pick<AwardWhen, "opensDate">): string {
  return when.opensDate.slice(0, 4)
}

export type AwardPlace = "winner" | "finalist"

/** "Winner, Best patio 2026", the words on a listing's page and its website badge. */
export function awardPlaceLabel(place: AwardPlace, questionTitle: string, year: string): string {
  return `${place === "winner" ? "Winner" : "Finalist"}, ${questionTitle} ${year}`
}

export type RankedCount = {
  listingId: string
  votes: number
  /** 1 for the most votes. Equal votes share a place, and the next one skips. */
  rank: number
  place: AwardPlace | null
}

/**
 * Who places, from each listing's votes. Equal votes share a place, the same
 * rule the rank line on the business dashboard keeps: two listings can both be 2nd, and
 * the next one is then 4th. 1st is the winner, 2nd and 3rd are finalists, so
 * a tie can make two winners or three finalists. A listing nobody voted for
 * never places.
 */
export function rankAwardCounts(counts: { listingId: string; votes: number }[]): RankedCount[] {
  const sorted = counts
    .filter((count) => count.votes > 0)
    .sort((a, b) => b.votes - a.votes || a.listingId.localeCompare(b.listingId))
  let rank = 0
  let previous: number | null = null
  return sorted.map((count, index) => {
    if (count.votes !== previous) {
      rank = index + 1
      previous = count.votes
    }
    const place: AwardPlace | null = rank === 1 ? "winner" : rank <= 3 ? "finalist" : null
    return { ...count, rank, place }
  })
}

/** An award's own page. `forListing` picks that place wherever it is on a ballot. */
export function awardPagePath(slug: string, forListing?: string): string {
  const path = `/awards/${encodeURIComponent(slug)}`
  return forListing ? `${path}?for=${encodeURIComponent(forListing)}` : path
}

/** The printable poster an owner puts up: a QR of their "Vote for us" link. */
export function awardPosterPath(slug: string, forListing: string): string {
  return `/awards/${encodeURIComponent(slug)}/poster?for=${encodeURIComponent(forListing)}`
}

/** Where voting stands, in one line, by the site's own clock and zone. */
export function awardStageLine(award: {
  stage: AwardStage
  opensText: string
  closesText: string
  zone: string
}): string {
  if (award.stage === "upcoming") return `Voting opens ${award.opensText} ${award.zone}.`
  if (award.stage === "open") return `Voting is open until ${award.closesText} ${award.zone}.`
  return `Voting closed ${award.closesText} ${award.zone}.`
}

/** "a", "a and b", "a, b and c": names run together for a sentence. */
export function listOfWords(words: string[]): string {
  if (words.length <= 1) return words.join("")
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`
}
