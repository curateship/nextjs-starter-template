import { plural } from "@/lib/format/plural"

import type { ChatApp, DatingApp } from "./options"
import { BAND_NEEDS_LIKES } from "./options"

/**
 * What Overview works out from the counts (task "features/10", Parts 27 to
 * 31): why chats end, why cards get passed, which hours match best, whether
 * the like line is worth raising and when the AI cap will be reached. The
 * counting is `src/server/dating/insights.ts`; what is here takes numbers and
 * gives words or a suggestion, so the tests can ask it anything.
 */

/** Matches out of 100 likes, rounded, or null for no likes. */
export function perHundredLikes(likes: number, matches: number): number | null {
  return likes > 0 ? Math.round((matches / likes) * 100) : null
}

// ------------------------------------------------------ Where chats end --

/** Fewer ended chats than this and the widget says "not enough yet". */
export const ENDS_NEEDS_CHATS = 20

/** What came last in a chat that ended. Each ended chat counts under one, so they add up. */
export const CHAT_ENDS = ["opener", "follow_up", "date", "other", "them", "you", "no", "no_spark"] as const
export type ChatEnd = (typeof CHAT_ENDS)[number]

export const CHAT_END_WORDS: Record<ChatEnd, string> = {
  opener: "First message, no answer",
  follow_up: "Follow-up, no answer",
  date: "Date suggestion, no answer",
  other: "Another message, no answer",
  them: "They unmatched",
  you: "You unmatched",
  no: "They said no",
  no_spark: "No spark after the date",
}

/** The ones always listed, even at none. The others show once there is one. */
const ALWAYS_LISTED: readonly ChatEnd[] = ["opener", "follow_up", "date", "them", "no"]

/** How many messages each way a chat had when a date was suggested. The last has no end. */
const DATE_STEPS = [1, 4, 6, 8] as const

export type ChatEnds = {
  /** Every ended chat, the sum of `ends`. */
  total: number
  ends: Array<{ end: ChatEnd; count: number }>
  /** Date suggestions by how many messages each way came before them, and how many got a yes. */
  suggestions: Array<{ from: number; to: number | null; asked: number; yes: number }>
}

/** The ends to list, the most common first. */
export function listedEnds(ends: ChatEnds["ends"]): ChatEnds["ends"] {
  return CHAT_ENDS.map((end) => ends.find((row) => row.end === end) ?? { end, count: 0 })
    .filter((row) => row.count > 0 || ALWAYS_LISTED.includes(row.end))
    .sort((a, b) => b.count - a.count)
}

/** Each date suggestion put with the others that came as far into a chat. */
export function groupSuggestions(suggestions: Array<{ each: number; yes: boolean }>): ChatEnds["suggestions"] {
  return DATE_STEPS.flatMap((from, index) => {
    const to = index + 1 < DATE_STEPS.length ? DATE_STEPS[index + 1] - 1 : null
    // One sent before either side wrote anything belongs with the earliest.
    const inStep = suggestions.filter(({ each }) => Math.max(each, 1) >= from && (to === null || each <= to))
    return inStep.length ? [{ from, to, asked: inStep.length, yes: inStep.filter((one) => one.yes).length }] : []
  })
}

/** "At 4 to 5 messages each: 3 of 8 said yes." */
export function suggestionWords(step: ChatEnds["suggestions"][number]): string {
  const where = step.to === null ? `${step.from} or more` : `${step.from} to ${step.to}`
  return `At ${where} messages each: ${step.yes} of ${step.asked} said yes.`
}

// ------------------------------------------------- Why cards get passed --

/** Why a card was passed, in words, and how many this month. The counts add up to `total`. */
export type PassReasons = { total: number; reasons: Array<{ words: string; count: number }> }

/** The dealbreakers as the member typed them, one each: a line, or a part of a line between commas. */
export function dealbreakerLines(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean)
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)

/** Two words that start with the same four letters count as one, so "smoker" is "smoking". */
const sameWord = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4))

/**
 * The typed line a dealbreaker the AI named belongs to, so one worded two
 * ways counts once. One that fits no line keeps the AI's own words.
 */
export function typedDealbreaker(named: string, lines: readonly string[]): string {
  const words = plain(named)
  let best = { line: "", share: 0 }
  for (const line of lines) {
    const typed = plain(line)
    if (!typed.length || !words.length) continue
    const shared = typed.filter((word) => words.some((other) => sameWord(word, other))).length
    const share = shared / Math.min(typed.length, words.length)
    if (share > best.share) best = { line, share }
  }
  return best.share >= 0.5 ? best.line : named.trim()
}

// --------------------------------------------------- Best hours to swipe --

/** Likes given in one hour of the day, on the phone's clock, and how many of them matched. */
export type HourNumbers = { hour: number; likes: number; matches: number }

/** An hour with fewer likes than this says "not enough yet". */
export const HOUR_NEEDS_LIKES = 20

// --------------------------------------------------- A like line to raise --

type Band = { from: number; to: number; likes: number; matches: number }

/** The band above the line has to match this many times as often, and by this many out of 100. */
const RAISE_TIMES = 2
const RAISE_MORE = 5

export type LikeLineHint = { app: DatingApp; words: string }

/**
 * Whether an app's like line is worth raising: the band the line sits in
 * matched far less than the one above it. A band with too few likes is never
 * used. `named` puts the app's name in front, for a member with two apps.
 */
export function likeLineHint(app: DatingApp, likeAbove: number, bands: readonly Band[], named = ""): LikeLineHint | null {
  const low = bands.find((band) => likeAbove >= band.from && likeAbove <= band.to)
  const high = low && bands.find((band) => band.from === low.from + 10)
  if (!low || !high || low.likes < BAND_NEEDS_LIKES || high.likes < BAND_NEEDS_LIKES) return null
  const [lowRate, highRate] = [(low.matches / low.likes) * 100, (high.matches / high.likes) * 100]
  if (highRate < lowRate * RAISE_TIMES || highRate < lowRate + RAISE_MORE) return null
  const matched = `${low.matches || "no"} ${plural(low.matches, "match", "matches")} from ${low.likes} ${plural(low.likes, "like")}`
  return { app, words: `${named ? `${named}, ` : ""}${low.from} to ${low.to}: ${matched}. Raise the like line to ${high.from}?` }
}

// ------------------------------------------------------- After the move --

/** One chat app: the leads who moved there, how many of them wrote there, and how many had or have a date. */
export type MovedNumbers = { app: ChatApp; moved: number; answered: number; dates: number }

/** Fewer moves than this says "not enough yet" (Tyler's pick, 24 Dec 2026). */
export const MOVES_NEEDED = 10

// -------------------------------------------------- When the cap is reached --

/** The first day of the month the pace is worth saying. */
const PACE_FROM_DAY = 5

/**
 * Where this month's AI spend is heading: the day it reaches the cap, or what
 * the month ends at. Nothing before the 5th, with nothing spent, or once the
 * cap is reached. The month is the usage meter's, in UTC.
 */
export function capPace(spent: number, cap: number, now: Date): string {
  const day = now.getUTCDate()
  if (day < PACE_FROM_DAY || spent <= 0 || spent >= cap) return ""
  const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()
  const reached = Math.ceil((cap * day) / spent)
  if (reached > days) return `At this pace the month ends at $${Math.round((spent * days) / day)} of $${cap}.`
  const on = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), reached))
  return `At this pace the cap is reached on ${on.toLocaleDateString("en-US", { day: "numeric", month: "short", timeZone: "UTC" })}.`
}

// ---------------------------------------------------- Did the change help? --

type LikeCounts = { likes: number; matches: number }
/** Two weeks of likes and matches each side of a change to the member's own profile. */
export type ChangeEffect = { before: LikeCounts; after: LikeCounts }

/** Fewer likes than this on either side says "not enough yet". */
const EFFECT_NEEDS_LIKES = 20

/** "Before: 4 matches per 100 likes (2 of 50). After: 7 per 100 (3 of 43)." */
export function effectWords({ before, after }: ChangeEffect): string {
  const side = ({ likes, matches }: LikeCounts, unit: string) =>
    likes < EFFECT_NEEDS_LIKES ? `${likes} ${plural(likes, "like")}, not enough yet` : `${perHundredLikes(likes, matches)} ${unit} (${matches} of ${likes})`
  return `Before: ${side(before, "matches per 100 likes")}. After: ${side(after, before.likes < EFFECT_NEEDS_LIKES ? "matches per 100 likes" : "per 100")}.`
}
