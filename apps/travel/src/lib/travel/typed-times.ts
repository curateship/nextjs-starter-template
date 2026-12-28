import { timeOfMinutes } from "@/lib/travel/day-hours"
import type { Span } from "@/lib/travel/day-times"
import { WORKDAYS, type RepeatRule } from "@/lib/travel/repeat-rules"

/** Reading a time somebody typed, on its own or inside an activity's name (Travel features 9, parts 36, 38 and 47). */

const DAY = 24 * 60
type Half = "am" | "pm"

/** An hour and minutes as minutes after midnight. Null when there is no such time. */
function atHalf(hour: number, minute: number, half: Half | null): number | null {
  if (minute > 59 || hour > 23 || (half && (hour < 1 || hour > 12))) return null
  return half ? (hour % 12) * 60 + minute + (half === "pm" ? 12 * 60 : 0) : hour * 60 + minute
}

/** With no am or pm, "3:00" is the 3 o'clock inside the day's hours, the morning's when both are. "03:00" and "15:00" say which. */
function atNearest(typedHour: string, minute: number, hours: Span): number | null {
  const hour = Number(typedHour)
  if (hour === 0 || hour > 12 || typedHour.startsWith("0")) return atHalf(hour, minute, null)
  const both = (["am", "pm"] as const).map((half) => atHalf(hour, minute, half)).filter((time) => time !== null)
  return both.find((time) => time >= hours.start && time < hours.end) ?? atHalf(hour, minute, null)
}

/** On a day that runs past midnight, a time in its small hours is that night's and not the morning before (part 77). */
const thatNight = (minutes: number, { start, end }: Span) => (end > DAY && minutes < start && minutes + DAY <= end ? minutes + DAY : minutes)

/** "9:15", "915am", "9 pm" and "21:30" as "09:15" and the like, or null for anything else. */
export function parseClock(text: string, hours: Span): string | null {
  const typed = text.trim().toLowerCase().replaceAll(".", "")
  const found = /^(\d{1,2})(?::?(\d{2}))?\s*([ap])?m?$/.exec(typed)
  if (!found || (typed.endsWith("m") && !found[3])) return null
  const [, hour, minute = "0", half] = found
  const minutes = half ? atHalf(Number(hour), Number(minute), `${half}m` as Half) : atNearest(hour, Number(minute), hours)
  return minutes === null ? null : timeOfMinutes(thatNight(minutes, hours))
}

const CLOCK = String.raw`(\d{1,2})(?::([0-5]\d))?\s?(am|pm)?`
const RANGE = new RegExp(String.raw`(?<![\w:.'/-])(?:(?:at|from)\s+|@\s?)?${CLOCK}\s?(?:-|–|—|to|until)\s?${CLOCK}(?![\w:/])`, "gi")
const SINGLE = new RegExp(String.raw`(?<![\w:.'/-])(?:(?:at|from)\s+|@\s?)?${CLOCK}(?![\w:/-])`, "gi")

type TypedTime = { words: string; at: number; startTime: string; durationMinutes: number | null }

/** The start and end of "1-3pm": the reading that makes it shortest, so "11-1pm" is 11 AM and "9-5pm" is 9 AM. */
function readRange(found: RegExpMatchArray, hours: Span): { start: number; length: number } | null {
  const [, h1, m1 = "0", p1, h2, m2 = "0", p2] = found
  // Two numbers with a dash are a time only with am, pm or a colon somewhere.
  if (!p1 && !p2 && !found[2] && !found[5]) return null
  const readings = (hour: string, minute: string, half: string | undefined) => {
    const h = Number(hour)
    const halves: (Half | null)[] = half ? [half.toLowerCase() as Half] : h === 0 || h > 12 || hour.startsWith("0") ? [null] : ["am", "pm"]
    return halves.map((each) => atHalf(h, Number(minute), each)).filter((time) => time !== null)
  }
  const starts = !p1 && !p2 ? [atNearest(h1, Number(m1), hours)].filter((time) => time !== null) : readings(h1, m1, p1)
  const pairs = starts.flatMap((start) => readings(h2, m2, p2).map((end) => ({ start, length: (end - start + DAY) % DAY || DAY })))
  return pairs.sort((a, b) => a.length - b.length)[0] ?? null
}

function findTime(text: string, hours: Span): TypedTime | null {
  for (const found of text.matchAll(RANGE)) {
    const range = readRange(found, hours)
    if (range) return { words: found[0], at: found.index, startTime: timeOfMinutes(thatNight(range.start, hours)), durationMinutes: range.length < DAY ? range.length : null }
  }
  for (const found of text.matchAll(SINGLE)) {
    const [, hour, minute, half] = found
    if (!half && minute === undefined) continue
    const start = half ? atHalf(Number(hour), Number(minute ?? 0), half.toLowerCase() as Half) : atNearest(hour, Number(minute), hours)
    if (start !== null) return { words: found[0], at: found.index, startTime: timeOfMinutes(thatNight(start, hours)), durationMinutes: null }
  }
  return null
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const NAME = `(?:${WEEKDAYS.join("|")})`
const JOIN = String.raw`(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)`
const REPEATS: { words: RegExp; days: (found: RegExpExecArray) => RepeatPattern | null }[] = [
  { words: /\bevery\s+(\d{1,2})\s+days\b/i, days: ([, every]) => (Number(every) >= 2 ? { kind: "every", weekdays: [], every: Number(every) } : null) },
  { words: /\bevery\s+other\s+day\b/i, days: () => ({ kind: "every", weekdays: [], every: 2 }) },
  { words: /\b(?:every\s?day|daily)\b/i, days: () => ({ kind: "daily", weekdays: [], every: 2 }) },
  { words: /\b(?:on\s+)?(?:every\s+weekday|weekdays)\b/i, days: () => ({ kind: "weekdays", weekdays: [...WORKDAYS], every: 2 }) },
  {
    // "Mondays", "every Monday" and "Mondays and Thursdays". "Monday market" is a name.
    words: new RegExp(String.raw`\b(?:(?:on\s+)?${NAME}s(?:${JOIN}${NAME}s)*|every\s+${NAME}(?:${JOIN}${NAME})*)\b`, "i"),
    days: ([words]) => ({
      kind: "weekdays",
      weekdays: WEEKDAYS.flatMap((name, day) => (words.toLowerCase().includes(name) ? day : [])),
      every: 2,
    }),
  },
]

export type RepeatPattern = Pick<RepeatRule, "kind" | "weekdays" | "every">

function findRepeat(text: string, dated: boolean): { words: string; at: number; days: RepeatPattern } | null {
  for (const { words, days } of REPEATS) {
    const found = words.exec(text)
    const read = found && days(found)
    // Weekdays mean nothing on a trip with no dates.
    if (found && read && (dated || read.kind !== "weekdays")) return { words: found[0], at: found.index, days: read }
  }
  return null
}

/** What an activity's name says: the name without the words used, and what they mean. */
type NameReading = {
  title: string
  time: Omit<TypedTime, "at"> | null
  repeat: { words: string; days: RepeatPattern } | null
}

/** Words somebody asked to have left in the name. */
export type KeptWords = { time?: boolean; repeat?: boolean }

/**
 * Reads "Every day 1pm-3pm Working on video editing". A time needs am or pm, a
 * colon, or two times with a dash and one of those, so "Studio 54" and "24h
 * gym" are names. A repeat needs a time in the same line, so "Every Day Cafe"
 * is one too.
 */
export function readName(text: string, { hours, dated, kept = {} }: { hours: Span; dated: boolean; kept?: KeptWords }): NameReading {
  const time = kept.time ? null : findTime(text, hours)
  const rest = time ? cut(text, time) : text
  const repeat = time && !kept.repeat ? findRepeat(rest, dated) : null
  if (!time) return { title: text.trim(), time: null, repeat: null }
  const title = (repeat ? cut(rest, repeat) : rest).replace(/\s{2,}/g, " ").replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
  return {
    title,
    time: { words: time.words.trim(), startTime: time.startTime, durationMinutes: time.durationMinutes },
    repeat: repeat && { words: repeat.words, days: repeat.days },
  }
}

const cut = (text: string, { at, words }: { at: number; words: string }) => `${text.slice(0, at)} ${text.slice(at + words.length)}`
