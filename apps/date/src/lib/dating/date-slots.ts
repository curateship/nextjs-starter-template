import { dayAfter, weekdayOf } from "./phone-clock"
import { EVENING_FROM, WEEKDAY_WORDS, type DatingYou } from "./settings"

/**
 * The times a message offers for a date, and the one they picked (task
 * "features/14", Parts 1 to 4). A slot is a day with its evening, its
 * afternoon, or the whole of it when Date only knows the day. Days are
 * "2099-01-05" and times "19:30", so both compare as words.
 */

export type DateSlot = { day: string; part: "evening" | "afternoon" | "day"; /** "19:30", or empty when none was named. */ time: string }

/** What they picked of what was offered, with their own words that say so. It only fills in the window: the member sets the time. */
export type DatePick = { day: string; time: string; place: string; line: string }

/** The days the settings offer an afternoon on: Saturday and Sunday. */
export const AFTERNOON_DAYS = [6, 0] as const

/** The time filled in for a slot nobody named one for. */
const USUAL_START = { evening: "19:00", afternoon: "15:00", day: "19:00" } as const

/** The most rounds of other days for one yes (Tyler, 25 Dec 2026: "Offer once more"). */
const OTHER_DAY_ROUNDS = 2

type FreeTimes = Pick<DatingYou, "freeEvenings" | "freeAfternoons" | "usualEveningTime" | "usualAfternoonTime">
export type Taken = Pick<DateSlot, "day" | "part">

/** The part of its day a date that starts at this hour takes. */
export function partOfDay(hour: number): "evening" | "afternoon" {
  return hour >= EVENING_FROM ? "evening" : "afternoon"
}

/** Whether the member ticked any time they are free. */
export function hasFreeTimes(free: Pick<FreeTimes, "freeEvenings" | "freeAfternoons">): boolean {
  return free.freeEvenings.length + free.freeAfternoons.length > 0
}

/**
 * The next two times the member is free, on two different days, soonest
 * first. From tomorrow, because a yes often comes late in the day, and seven
 * days at most, so a weekday's name means one day. A day with both ticked
 * offers its afternoon, and its evening once the afternoon is taken.
 */
export function nextFreeSlots(free: FreeTimes, today: string, taken: readonly Taken[]): DateSlot[] {
  const isFree = (day: string, part: DateSlot["part"]) => !taken.some((each) => each.day === day && (each.part === part || each.part === "day"))
  const slots: DateSlot[] = []
  for (let ahead = 1; ahead <= 7 && slots.length < 2; ahead += 1) {
    const day = dayAfter(today, ahead)
    const weekday = weekdayOf(day)
    if (free.freeAfternoons.includes(weekday) && isFree(day, "afternoon")) slots.push({ day, part: "afternoon", time: free.usualAfternoonTime })
    else if (free.freeEvenings.includes(weekday) && isFree(day, "evening")) slots.push({ day, part: "evening", time: free.usualEveningTime })
  }
  return slots
}

/** "7:30 PM", and "3 PM" on the hour, as somebody would write it. */
export function clockWords(time: string): string {
  const [hour, minutes] = time.split(":").map(Number)
  return `${hour % 12 || 12}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""} ${hour < 12 ? "AM" : "PM"}`
}

/** One slot as the AI is given it: "Thursday around 7:30 PM", "Saturday afternoon". */
export function slotWords({ day, part, time }: DateSlot): string {
  const name = WEEKDAY_WORDS[weekdayOf(day)]
  return time ? `${name} around ${clockWords(time)}` : part === "day" ? name : `${name} ${part}`
}

/** What a message offers: "these evenings: Thursday or Saturday", or "these times:" with each its own once there is an afternoon or a time. */
export function offerWords(slots: readonly DateSlot[]): string {
  const plain = slots.every((slot) => slot.part === "evening" && !slot.time)
  return plain ? `these evenings: ${slots.map((slot) => WEEKDAY_WORDS[weekdayOf(slot.day)]).join(" or ")}` : `these times: ${slots.map(slotWords).join(" or ")}`
}

/** The start of a weekday's name is enough: "Thu", "Thurs" and "Thursday". */
function dayPattern(weekday: number): RegExp {
  const name = WEEKDAY_WORDS[weekday].toLowerCase()
  return new RegExp(`\\b(?:${name}|${name.slice(0, 3)}|${name.slice(0, 4)}|${name.slice(0, 5)})s?\\b`, "i")
}

const CLOCK = /(\b(?:at|around|about|by|from|after|say)\s+|[@~]\s*)?\b(\d{1,2})(?:[:.](\d{2}))?(?:\s*([ap])\.?m\b)?/gi

/** The first time of day in some words. A bare number counts only after "at" or "around", and is the afternoon or evening one: nobody means 7 in the morning. */
function firstTime(words: string): string {
  for (const [, before, hours, minutes, half] of words.matchAll(CLOCK)) {
    if (!before && !minutes && !half) continue
    const hour = Number(hours)
    if (hour > 23 || Number(minutes ?? 0) > 59 || (half && (hour < 1 || hour > 12))) continue
    const onClock = half ? (hour % 12) + (half.toLowerCase() === "p" ? 12 : 0) : hour >= 1 && hour < 12 ? hour + 12 : hour
    return `${String(onClock).padStart(2, "0")}:${minutes ?? "00"}`
  }
  return ""
}

/** The time a message names for one weekday: what follows its name, up to the next day's, or anywhere when it names one day only. */
function timeFor(words: string, weekday: number): string {
  const found = WEEKDAY_WORDS.flatMap((_, each) => {
    const at = words.search(dayPattern(each))
    return at < 0 ? [] : [{ weekday: each, at }]
  }).sort((a, b) => a.at - b.at)
  if (found.length < 2) return firstTime(words)
  const place = found.findIndex((each) => each.weekday === weekday)
  return place < 0 ? "" : firstTime(words.slice(found[place].at, found[place + 1]?.at))
}

/** The days a message sent on this day names, as dates in the week after it: "Thursday or Saturday", or "tomorrow". */
function daysNamed(words: string, sentOn: string): string[] {
  return Array.from({ length: 7 }, (_, ahead) => dayAfter(sentOn, ahead + 1)).filter(
    (day, ahead) => new RegExp(`\\b${WEEKDAY_WORDS[weekdayOf(day)]}`, "i").test(words) || (ahead === 0 && /\b(?:tomorrow|tmrw?)\b/i.test(words))
  )
}

/**
 * The times a message offers, once it is on its way: the draft's own that its
 * words still name, and any other day they name, whole. `unchanged` says the
 * draft went as the AI wrote it, so a time it wrote in letters still stands;
 * in the member's own words only a time that is there does.
 */
export function slotsInWords(words: string, sentOn: string, drafted: readonly DateSlot[], unchanged: boolean): DateSlot[] {
  const kept = drafted
    .filter((slot) => slot.day > sentOn && dayPattern(weekdayOf(slot.day)).test(words))
    .map((slot) => {
      const time = timeFor(words, weekdayOf(slot.day)) || (unchanged ? slot.time : "")
      return { day: slot.day, part: time ? partOfDay(Number(time.slice(0, 2))) : slot.part, time }
    })
  const others = daysNamed(words, sentOn)
    .filter((day) => !kept.some((slot) => slot.day === day))
    .map((day) => ({ day, part: "day" as const, time: timeFor(words, weekdayOf(day)) }))
  return [...kept, ...others].sort((a, b) => (a.day < b.day ? -1 : 1))
}

const HOURS_IN_LETTERS = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"]

/** Whether a line of theirs names this time, so one the AI read off it is never made up. */
function namesTime(line: string, time: string): boolean {
  const hour = Number(time.slice(0, 2))
  const minutes = time.slice(3)
  if (minutes !== "00" && !line.includes(minutes) && !/half|quarter/i.test(line)) return false
  return new RegExp(`\\b(?:${hour}|${hour % 12 || 12}|${HOURS_IN_LETTERS[hour % 12]}${hour === 12 ? "|noon" : ""})(?!\\d)`, "i").test(line)
}

/**
 * The time to fill in for what they picked: the hour in their own line, or
 * else the one that was offered, or else a usual start.
 */
export function pickedTime(slot: DateSlot, line: string, said: string): string {
  const theirs = /^([01]\d|2[0-3]):[0-5]\d$/.test(said) && namesTime(line, said) ? said : ""
  return theirs || slot.time || USUAL_START[slot.part]
}

/** The next day of this name after a day, for one they named that nobody offered. Null when it is no weekday. */
export function nextDayNamed(name: string, after: string): string | null {
  const weekday = WEEKDAY_WORDS.findIndex((each) => each.toLowerCase() === name.trim().toLowerCase())
  if (weekday < 0) return null
  return Array.from({ length: 7 }, (_, ahead) => dayAfter(after, ahead + 1)).find((day) => weekdayOf(day) === weekday) ?? null
}

/** The Monday to Sunday week a day is in, as the month draws it. */
export function weekOf(day: string): string[] {
  const monday = dayAfter(day, -((weekdayOf(day) + 6) % 7))
  return Array.from({ length: 7 }, (_, ahead) => dayAfter(monday, ahead))
}

/** The parts of a match that say where another day stands. */
type OtherDayFacts = { otherDayAt: Date | null; otherDayOfferedAt: Date | null; otherDayRounds: number }

/**
 * Where it stands once they can't make the day agreed, or the ones offered:
 *
 * - `none`: nothing of the kind, or the member set a new time.
 * - `asks`: they want another day, and the next draft offers two.
 * - `offered`: two others went out, so the lead waits on them.
 * - `waits`: two rounds went out and neither suited, so the member picks.
 */
export function otherDayState({ otherDayAt, otherDayOfferedAt, otherDayRounds }: OtherDayFacts): "none" | "asks" | "offered" | "waits" {
  if (!otherDayAt) return "none"
  if (otherDayOfferedAt) return "offered"
  return otherDayRounds < OTHER_DAY_ROUNDS ? "asks" : "waits"
}

/** Whether they want another day and none is on offer, so the lead waits on the member. */
export function wantsOtherDay(match: OtherDayFacts): boolean {
  const state = otherDayState(match)
  return state === "asks" || state === "waits"
}

/** Whether a yes still needs its time: none is set, or they can't make the one that is. */
export function needsATime(match: { dateAt: Date | null; otherDayAt: Date | null }): boolean {
  return match.dateAt === null || match.otherDayAt !== null
}
