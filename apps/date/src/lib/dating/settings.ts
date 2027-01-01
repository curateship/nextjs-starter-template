import { z } from "zod"

import { plural } from "@/lib/format/plural"

import { CHAT_APPS, isChatApp, type AnyApp } from "./options"
import { hourWords } from "./phone-clock"

/**
 * The member's Dating settings, in three groups (Tyler, 23 Dec 2026: "You
 * once, Rules per app" and "One cap for everything"):
 *
 * - **You**: what the AI is told about the member and what they want. Typed
 *   once, used on every app.
 * - **Rules**: how one app decides, and the limits that keep its account
 *   looking like a person. One set per app.
 * - **The monthly cap** on AI spend: once, across every app.
 *
 * Shown as rows of the Dating dashboard's left ⋮, which save each change by
 * themselves. Tyler's choices, 17 Oct 2026, are the defaults here.
 */

/**
 * The style dial. The member's own example messages set the voice; the dial
 * nudges it one way. "examples" means no nudge.
 */
export const DATING_STYLES = ["examples", "playful", "direct", "dry", "warm"] as const
export type DatingStyle = (typeof DATING_STYLES)[number]

export const DATING_STYLE_WORDS: Record<DatingStyle, string> = {
  examples: "Like my examples, no nudge",
  playful: "A bit more playful",
  direct: "A bit more direct",
  dry: "A bit drier",
  warm: "A bit warmer",
}

export const MAX_EXAMPLES = 5
export const MAX_EXAMPLE_LENGTH = 500

/** The longest About me, Looking for and Dealbreakers may be. */
export const MAX_YOU_LENGTH = 4_000

/** At most this many words or phrases on Words the AI never uses. */
export const MAX_NEVER_WORDS = 20

/** At most this many usual places. */
export const MAX_USUAL_PLACES = 5

/** The days of the week, Sunday first as JavaScript counts them. */
export const WEEKDAY_WORDS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const

/** The Free evenings row's order: the week from Monday. */
export const WEEK_FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0] as const

/** How an automated reply's wait is picked, inside the same two numbers (Tyler, 24 Dec 2026: "Inside 10 to 90 minutes"). */
export const REPLY_PACES = ["random", "theirs"] as const
export type ReplyPace = (typeof REPLY_PACES)[number]

export const REPLY_PACE_WORDS: Record<ReplyPace, string> = {
  random: "A random wait",
  theirs: "As long as they take",
}

/** At most this many people on the People I know list. */
export const MAX_KNOWN_PEOPLE = 200

/** Someone the member knows, passed without an AI call when a card has this name and age. */
export const knownPersonShape = z.object({
  name: z.string().trim().min(1).max(120),
  age: z.number().int().min(18).max(99),
})
export type KnownPerson = z.infer<typeof knownPersonShape>

/** At most this many busy times. */
export const MAX_BUSY_TIMES = 5

/** Busy on these days of the week, from one hour to another on the phone's clock. */
export const busyTimeShape = z.object({
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  start: z.number().int().min(0).max(23),
  end: z.number().int().min(0).max(23),
})
export type BusyTime = z.infer<typeof busyTimeShape>

/** A time of day as its box holds it, "19:30", or empty. */
const clockTime = z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/)

/** A date that starts from this hour on takes the evening, and an earlier one the afternoon. */
export const EVENING_FROM = 16
const inTheEvening = (time: string) => Number(time.slice(0, 2)) >= EVENING_FROM

/** You: the member's own, used on every app. */
export const datingYouShape = z.object({
  /** Facts about the member the AI may use. It never makes one up. */
  aboutMe: z.string().max(MAX_YOU_LENGTH).default(""),
  lookingFor: z.string().max(MAX_YOU_LENGTH).default(""),
  dealbreakers: z.string().max(MAX_YOU_LENGTH).default(""),
  ageMin: z.number().int().min(18).max(99).default(18),
  ageMax: z.number().int().min(18).max(99).default(99),
  /** Each app's own distance filter, in kilometres. The phone copies it and the ages into every app. Tyler's choice, 18 Oct 2026: 25 to start with. */
  maxDistanceKm: z.number().int().min(2).max(160).default(25),
  /** Cards with one of these names and ages are passed without an AI call. Tyler, 18 Oct 2026: typed as "Sarah, 31". */
  knownPeople: z.array(knownPersonShape).max(MAX_KNOWN_PEOPLE).default([]),
  /** Messages the member has sent, three to five, so the AI writes in their voice. */
  examples: z.array(z.string().max(MAX_EXAMPLE_LENGTH)).max(MAX_EXAMPLES).default([]),
  style: z.enum(DATING_STYLES).default("examples"),
  /** The member's last ten own messages, written or changed by them, are also examples of their voice. On to start with (18 Oct 2026). */
  learnFromSends: z.boolean().default(true),
  /** Words and phrases no draft may hold, one a line (24 Dec 2026). */
  neverWords: z.array(z.string().trim().min(1).max(60)).max(MAX_NEVER_WORDS).default([]),
  /** The evenings the member is free, as days of the week. Offered only after a yes (Tyler, 24 Dec 2026). */
  freeEvenings: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  /** The afternoons the member is free, as days of the week. The settings offer the weekend (Tyler, 25 Dec 2026). */
  freeAfternoons: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  /** When a date usually starts, "19:30", said with the day that is offered. Empty, only the day is. One each (Tyler, 25 Dec 2026). */
  usualEveningTime: clockTime.default(""),
  usualAfternoonTime: clockTime.default(""),
  /** Places the member likes for a date, offered beside the evenings and as picks when they set the time. */
  usualPlaces: z.array(z.string().trim().min(1).max(120)).max(MAX_USUAL_PLACES).default([]),
  /** When the member is busy, such as Monday to Friday, 9 to 5. Inside them an automatic reply waits twice as long (Tyler, 24 Dec 2026). */
  busyTimes: z.array(busyTimeShape).max(MAX_BUSY_TIMES).default([]),
  /** The AI is shown the photos they send. Off, a photo is kept and the AI does not see it. */
  lookAtPhotos: z.boolean().default(true),
  /** With this many dates set in the next 7 days the AI suggests no new one. Null is no limit, which it starts as. */
  datesPerWeek: z.number().int().min(1).max(14).nullable().default(null),
})
export type DatingYou = z.infer<typeof datingYouShape>

/** The AI stops calling, on every app, once this month's spend across all of them reaches this, in dollars. */
export const spendCapShape = z.number().min(0).max(1_000)

/** The member's own order of the chat apps, each once. An app added to Date later goes last. */
export const chatAppOrderShape = z
  .array(z.enum(CHAT_APPS))
  .max(20)
  .transform((order) => [...new Set([...order, ...CHAT_APPS])])

/** Under this score the AI does not suggest moving to a chat app. */
export const moveAtScoreShape = z.number().int().min(0).max(100)

/** Days the member is not free, "2099-01-05", marked on the Dates month (Tyler, 25 Dec 2026). The AI offers none of them. */
export const daysOffShape = z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(400)

/** Swiping holds, on every app, while this many leads wait on the member. Null is no limit, which it starts as (Tyler, 25 Dec 2026: "One for all apps"). */
export const pauseSwipingShape = z.number().int().min(1).max(500).nullable()

/**
 * What is kept once for the member: You, the cap, how leads move to a chat
 * app, and the days off. The days off are not part of You: they are marked on
 * the month, and You is saved whole from settings that may have been open since before.
 */
export const datingMemberShape = datingYouShape.extend({
  spendCapDollars: spendCapShape.default(20),
  pauseSwipingAt: pauseSwipingShape.default(null),
  daysOff: daysOffShape.default([]),
  chatAppOrder: chatAppOrderShape.default([...CHAT_APPS]),
  moveAtScore: moveAtScoreShape.default(80),
})
export type DatingMemberSettings = z.infer<typeof datingMemberShape>

/** The AI sends nothing sooner than this after Date read their newest message (Tyler, 24 Dec 2026: "Minimum wait is 5 min"). */
export const SOONEST_REPLY_MINUTES = 5

const replyMinutes = z
  .number()
  .int()
  .min(0)
  .max(1_440)
  .transform((minutes) => Math.max(minutes, SOONEST_REPLY_MINUTES))

/** "10 to 90 min", and a wait of whole hours in hours: "5 min to 24 hours". */
export function replyWaitWords(soonest: number, latest: number): string {
  const inHours = (minutes: number) => minutes >= 60 && minutes % 60 === 0
  const words = (minutes: number) => (inHours(minutes) ? `${minutes / 60} ${plural(minutes / 60, "hour")}` : `${minutes} min`)
  if (inHours(soonest) !== inHours(latest)) return `${words(soonest)} to ${words(latest)}`
  return `${inHours(soonest) ? soonest / 60 : soonest} to ${words(latest)}`
}

/** Rules: one set per app. */
export const datingRulesShape = z.object({
  /** Like a card scored at this or more, out of 100. */
  likeAbove: z.number().int().min(0).max(100).default(70),
  /** Tyler, 17 Oct 2026: "AI can craft messages and I will send it, but that should be an option if I want it automated later." Off to start with. */
  automate: z.boolean().default(false),
  /** With automate on, a reply goes out this many minutes after Date read their message, drawn at random between the two. Never under 5: a lower number saved before is read as 5. */
  replyDelayMin: replyMinutes.default(10),
  replyDelayMax: replyMinutes.default(90),
  /** How the wait between those two is picked: at random, or about as long as they take to answer. */
  replyPace: z.enum(REPLY_PACES).default("random"),
  /** The AI may suggest a date once both sides have sent this many messages, and asks on its next message at the second (24 Dec 2026). */
  dateAfter: z.number().int().min(1).max(30).default(4),
  dateNowAt: z.number().int().min(1).max(30).default(6),
  swipesPerHour: z.number().int().min(1).max(300).default(60),
  /** Swipes from midnight to midnight on the phone's clock. Tyler's choice, 18 Oct 2026: 150. */
  swipesPerDay: z.number().int().min(1).max(2_000).default(150),
  /** The AI's swiping ends for the day at this many likes and Super Likes since midnight. Null is no limit, which it starts as (Tyler, 24 Dec 2026: "No limit until I set one"). */
  likesPerDay: z.number().int().min(1).max(2_000).nullable().default(null),
  /**
   * The swiping window, in the phone's own hours: Start runs by itself at the
   * first and stops at the second. Both empty means no schedule. Tyler, 18 Oct
   * 2026: one window, every day, such as 7pm to 10pm. Since 24 Dec 2026 there
   * may be a second one, the "2" pair ("Same two every day").
   */
  scheduleStart: z.number().int().min(0).max(23).nullable().default(null),
  scheduleEnd: z.number().int().min(0).max(23).nullable().default(null),
  scheduleStart2: z.number().int().min(0).max(23).nullable().default(null),
  scheduleEnd2: z.number().int().min(0).max(23).nullable().default(null),
  messagesPerHour: z.number().int().min(1).max(100).default(20),
  /** Nothing happens on the phone from this hour to that one, in the phone's own time. Equal hours means no quiet time. */
  quietStart: z.number().int().min(0).max(23).default(1),
  quietEnd: z.number().int().min(0).max(23).default(7),
  /** A chat app only: the member's number or username there, which the AI may give out. Empty, it never gives one (Tyler, 24 Dec 2026: "I choose"). */
  giveAddress: z.string().trim().max(80).default(""),
})
export type DatingRules = z.infer<typeof datingRulesShape>

/** A chat app's Rules start with a shorter wait (Tyler, 24 Dec 2026: "5 to 30 minutes"). The swiping values are there and nothing reads them. */
export const chatRulesShape = datingRulesShape.extend({ replyDelayMin: replyMinutes.default(5), replyDelayMax: replyMinutes.default(30) })

/** The shape an app's Rules are read and saved through. */
export function rulesShapeOf(app: AnyApp): typeof datingRulesShape {
  return isChatApp(app) ? chatRulesShape : datingRulesShape
}

/** Everything one app runs on: the member's own, and its Rules. */
export type DatingSettings = DatingMemberSettings & DatingRules

export const DEFAULT_DATING_YOU: DatingYou = datingYouShape.parse({})
export const DEFAULT_DATING_RULES: DatingRules = datingRulesShape.parse({})
export const DEFAULT_CHAT_RULES: DatingRules = chatRulesShape.parse({})

/** What is wrong with You as a whole, in words, or null. */
export function datingYouProblem(you: DatingYou): string | null {
  if (you.ageMin > you.ageMax) return "The youngest age is above the oldest. Swap them round."
  if (you.usualEveningTime && !inTheEvening(you.usualEveningTime)) return "A usual evening time starts at 4:00 PM or later. An earlier one goes under Usual afternoon time."
  if (you.usualAfternoonTime && inTheEvening(you.usualAfternoonTime)) return "A usual afternoon time is before 4:00 PM. A later one goes under Usual evening time."
  return null
}

/** What is wrong with a set of Rules as a whole, in words, or null. */
export function datingRulesProblem(rules: DatingRules): string | null {
  if (rules.replyDelayMin > rules.replyDelayMax) return "The shortest reply wait is longer than the longest."
  if (rules.dateAfter > rules.dateNowAt) return "The AI would have to ask for a date before it may suggest one. Suggest a date at can't be above Ask now at."
  for (const [start, end] of [
    [rules.scheduleStart, rules.scheduleEnd],
    [rules.scheduleStart2, rules.scheduleEnd2],
  ]) {
    if ((start === null) !== (end === null)) return "The swiping schedule needs both a start and an end hour, or neither."
    if (start !== null && start === end) return "The swiping schedule starts and ends at the same hour."
  }
  const [first, second] = swipeWindows(rules)
  if (first && second && hourWindowsOverlap(first, second)) return "The two swiping windows share an hour. Pick hours that don't overlap."
  return null
}

/** One swiping window: from this hour to that one, on the phone's clock. `slot` says which pair of hours it is. */
export type SwipeWindow = { start: number; end: number; slot: 1 | 2 }

/** An app's swiping windows, none, one or two, in the order they are typed. */
export function swipeWindows(rules: Pick<DatingRules, "scheduleStart" | "scheduleEnd" | "scheduleStart2" | "scheduleEnd2">): SwipeWindow[] {
  const windows: SwipeWindow[] = []
  if (rules.scheduleStart !== null && rules.scheduleEnd !== null) windows.push({ start: rules.scheduleStart, end: rules.scheduleEnd, slot: 1 })
  if (rules.scheduleStart2 !== null && rules.scheduleEnd2 !== null) windows.push({ start: rules.scheduleStart2, end: rules.scheduleEnd2, slot: 2 })
  return windows
}

/** "7:00 PM to 10:00 PM", or "12:00 PM to 1:00 PM and 7:00 PM to 10:00 PM". */
export function swipeWindowWords(windows: readonly SwipeWindow[]): string {
  return windows.map((window) => `${hourWords(window.start)} to ${hourWords(window.end)}`).join(" and ")
}

/** Whether an hour of the day falls in a window from one hour to another, which may run past midnight. */
export function inHourWindow(start: number, end: number, hour: number): boolean {
  if (start === end) return false
  return start < end ? hour >= start && hour < end : hour >= start || hour < end
}

/**
 * Whether two swiping windows share an hour. Two apps on one phone may
 * not, because the phone runs one app at a time (Tyler, 20 Oct 2026: "Own
 * hours, no overlap").
 */
export function hourWindowsOverlap(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  for (let hour = 0; hour < 24; hour += 1) {
    if (inHourWindow(a.start, a.end, hour) && inHourWindow(b.start, b.end, hour)) return true
  }
  return false
}

/** A box of lines read back: the ones that are right, and what is wrong with the first that is not, in words. */
export type ReadLines<T> = { kept: T[]; problem: string | null }

/**
 * One entry a line, empty lines and repeats skipped: Words the AI never uses
 * and Usual places. A line that is too long is left out, and so are the ones
 * past `max`.
 */
export function parseLines(text: string, { max, longest, what }: { max: number; longest: number; what: string }): ReadLines<string> {
  const lines: string[] = []
  let problem: string | null = null
  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (!line || lines.some((kept) => kept.toLowerCase() === line.toLowerCase())) continue
    if (line.length > longest) problem ??= `"${line.slice(0, 40)}…" is longer than ${longest} characters.`
    else lines.push(line)
  }
  if (lines.length > max) problem ??= `The list holds ${max} ${what} at most. Take ${lines.length - max} off.`
  return { kept: lines.slice(0, max), problem }
}

/** "Sarah, 31" for each person, one a line, as the People I know box shows them. */
export function knownPeopleText(people: KnownPerson[]): string {
  return people.map((person) => `${person.name}, ${person.age}`).join("\n")
}

/**
 * The People I know box read back: one person a line, a name then an age.
 * Empty lines are skipped, and a line that is not a name and an age from 18 to
 * 99 is left out.
 */
export function parseKnownPeople(text: string): ReadLines<KnownPerson> {
  const people: KnownPerson[] = []
  let problem: string | null = null
  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (!line) continue
    const parsed = /^(.+?)[,\s]+(\d{1,3})$/.exec(line)
    const person = parsed ? knownPersonShape.safeParse({ name: parsed[1].replace(/,\s*$/, ""), age: Number(parsed[2]) }) : null
    if (person?.success) people.push(person.data)
    else problem ??= `"${line}" is not a name and an age, such as "Sarah, 31". Ages run from 18 to 99.`
  }
  if (people.length > MAX_KNOWN_PEOPLE) problem ??= `The list holds ${MAX_KNOWN_PEOPLE} people at most. Take ${people.length - MAX_KNOWN_PEOPLE} off.`
  return { kept: people.slice(0, MAX_KNOWN_PEOPLE), problem }
}
