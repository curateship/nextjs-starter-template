import { formatClockTime, formatDuration } from "@/lib/format/format-time"
import { appName, isChatApp, type AnyApp, type SwipeDecision } from "@/lib/dating/options"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"

type Moment = Date | string

/**
 * What a sample's foot and reply box say, in place of a red error on each
 * click (task "features/08-dashboard-polish", part 35). The dashboard never
 * asks the server for a sample, and the server would refuse if it did.
 */
export const SAMPLE_LINE = "This is a sample. Nothing reaches a phone."

function asDate(value: Moment): Date {
  return typeof value === "string" ? new Date(value) : value
}

/**
 * A day and month, such as "18 Oct", in the reader's own time zone. A day in
 * another year says which, "18 Oct 2026", so in January an October chat does
 * not read as ten months ahead.
 */
export function dayWords(value: Moment, now: Date = new Date()): string {
  const at = asDate(value)
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) })
}

/** The same day in full inside a sentence, "December 3", with the year when it is not this one. */
export function longDayWords(value: Moment, now: Date = new Date()): string {
  const at = asDate(value)
  return at.toLocaleDateString("en-US", { month: "long", day: "numeric", ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) })
}

/** "YYYY-MM-DD" of a moment in the reader's own time zone. */
export function dayKey(at: Date) {
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`
}

/** Today (or later), yesterday or an older day, in the reader's own time zone. */
function dayOf(at: Date, now: Date): "today" | "yesterday" | "older" {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (at.getTime() >= startOfToday) return "today"
  if (at.getTime() >= startOfToday - 86_400_000) return "yesterday"
  return "older"
}

/** "Sat, 18 Oct", the day a message came, in the reader's own time zone, with the year when it is not this one. */
export function chatDayWords(value: Moment): string {
  const at = asDate(value)
  return `${at.toLocaleDateString("en-GB", { weekday: "short" })}, ${dayWords(at)}`
}

/**
 * How the Dating screens say a time: the clock for today, "Yesterday" and the
 * clock, or the day and month, in the reader's own time zone.
 */
export function whenWords(value: Moment | null, now: Date = new Date()): string {
  if (!value) return ""
  const at = asDate(value)
  const day = dayOf(at, now)
  if (day === "today") return formatClockTime(at)
  if (day === "yesterday") return `Yesterday ${formatClockTime(at)}`
  return `${dayWords(at, now)} ${formatClockTime(at)}`
}

/** The same time inside a sentence: "today at 9:16 AM", "yesterday at 9:16 AM" or "on 22 Oct at 9:16 AM". */
export function onDayWords(value: Moment, now: Date = new Date()): string {
  const at = asDate(value)
  const day = dayOf(at, now)
  if (day === "older") return `on ${dayWords(at, now)} at ${formatClockTime(at)}`
  return `${day} at ${formatClockTime(at)}`
}

export function nameAndAge(name: string, age: number | null): string {
  return age ? `${name}, ${age}` : name
}

export function swipeWords(swipe: SwipeDecision, by: "member" | "ai" | null): string {
  if (swipe === "none") return "Not swiped"
  const done = swipe === "super" ? "Super Liked" : swipe === "like" ? "Liked" : "Passed"
  return `${done} by ${by === "ai" ? "the AI" : "you"}`
}

export function dollars(value: number): string {
  return value < 10 ? `$${value.toFixed(2)}` : `$${Math.round(value)}`
}

/** A date's day and time, such as "Sat 3 Jan, 7:00 PM", in the reader's own time zone, with the year when it is not this one. */
export function dateTimeWords(value: Moment, now: Date = new Date()): string {
  const at = asDate(value)
  // The weekday is asked for alone: with a year beside it, the browser puts a comma after it.
  const weekday = at.toLocaleDateString("en-GB", { weekday: "short" })
  return `${weekday} ${dayWords(at, now)}, ${formatClockTime(at)}`
}

/** What the date window says of a day or time already gone, or null while it is ahead. It still saves: an old date may be written down. */
export function passedDateWords(at: Date | null, now: Date): string | null {
  if (!at || at >= now) return null
  return `${at.toDateString() === now.toDateString() ? "That time" : "That day"} has passed. Date will ask how it went.`
}

/** A date this near says its weekday; a later one its day and month. */
const WEEK_MS = 7 * 86_400_000

/**
 * A date's day in a few words, for the list's Needs column and its grey line
 * (task "features/08-dashboard-polish", part 5): "Was 25 Oct" once it has
 * passed, "Date Sun 7:00 PM" in the coming week, and "Date 3 Jan" after that,
 * so a weekday never stands for a day months away.
 */
export function dateDayWords(value: Moment, now: Date = new Date()): string {
  const at = asDate(value)
  if (at.getTime() < now.getTime()) return `Was ${dayWords(at, now)}`
  if (at.getTime() - now.getTime() <= WEEK_MS) return `Date ${at.toLocaleDateString("en-GB", { weekday: "short" })} ${formatClockTime(at)}`
  return `Date ${dayWords(at, now)}`
}

/** A moment still to come, inside a sentence: "at 9:40 PM" today, "tomorrow at 9:40 AM", or "on Fri 25 Dec at 9:40 AM". */
export function comingWords(value: Moment, now: Date = new Date()): string {
  const at = asDate(value)
  const day = (from: Date, ahead: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + ahead).toDateString()
  if (at.toDateString() === day(now, 0)) return `at ${formatClockTime(at)}`
  if (at.toDateString() === day(now, 1)) return `tomorrow at ${formatClockTime(at)}`
  return `on ${at.toLocaleDateString("en-GB", { weekday: "short" })} ${dayWords(at, now)} at ${formatClockTime(at)}`
}

/** Where a read the member asked for stands: another walk may have the phone first. */
export function phoneReadWords({ running }: { running: boolean }): string {
  return running ? "On the phone now" : "Waiting for the phone"
}

/** What a stopped app waits for, and what Resume does about it. */
export function resumeWords(app: AnyApp, stopped: NonNullable<DatingDashboard["apps"][number]["stopped"]>): string {
  const onApp = appName(app)
  if (stopped.lookAgainAt) return `Date looks at ${onApp} again by itself ${comingWords(stopped.lookAgainAt)}. Resume looks now.`
  // No picture of a chat app is kept to click a button on, so its new label has to go in (`src/server/chat-apps/screen-words.ts`).
  if (stopped.reason === "app_changed" && isChatApp(app)) return `Nothing runs on ${onApp} until its new label is in Date's code. Resume looks for it again.`
  return `Nothing runs on ${onApp} until you sort it out on the phone and click Resume.`
}

/** A moment lately: the clock for today, "Tue 9:40 PM" within the week, "3 Dec 9:40 PM" before that. */
export function lastWeekWords(value: Moment, now: Date = new Date()): string {
  const at = asDate(value)
  if (dayOf(at, now) === "today") return formatClockTime(at)
  const day = now.getTime() - at.getTime() < WEEK_MS ? at.toLocaleDateString("en-GB", { weekday: "short" }) : dayWords(at, now)
  return `${day} ${formatClockTime(at)}`
}

/** How long something lasted: "for 3h", or "20m so far" while it still does. */
export function lastedWords(from: Moment, to: Moment | null, now: Date = new Date()): string {
  const took = formatDuration(asDate(to ?? now).getTime() - asDate(from).getTime())
  return to ? `for ${took}` : `${took} so far`
}

/** The button that sets a date's time: it only names the calendar once Google Calendar is connected. */
export function planDateWords(calendarConnected: boolean): string {
  return calendarConnected ? "Add to calendar" : "Set the time and place"
}
