import {
  dayWithoutYear,
  daysBetween,
  hasPassed,
  isLaterThan,
  lastDayOf,
  shortDay,
  trackerDateInWords,
  trackerDateShort,
  trackerDateText,
  type TrackerDate,
} from "@/lib/city-tracker/tracker-date"
import {
  isUpcoming,
  standingLabel,
  TRACKER_STAGE_LABELS,
  TRACKER_STATUS_LABELS,
  type TrackerStage,
  type TrackerStanding,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import { NEW_TAG_DAYS } from "@/lib/real-estate/real-estate-fields"

/**
 * The words that come from a place's status, its dates and its timeline (task
 * city-tracker/01, Parts 4, 14, 19, 20, 21, 24 and 29). They are worked out
 * when they are read, so nothing here is ever stored and nothing goes stale.
 */

/** What changed: the status, the stage, or the opening expected. */
export type StepWhat = "status" | "stage" | "date"

/** How the place stood just before a step. */
export type StepBefore = Omit<TrackerStanding, "lastDay">

export type TrackerStep = {
  id: string
  what: StepWhat
  status: TrackerStatus
  stage: TrackerStage | null
  cancelled: boolean
  /** When it happened. */
  happened: TrackerDate
  /** The opening expected after it, while it hasn't opened. */
  expected: TrackerDate | null
  /** Null on a place's first step, and on one typed by hand. */
  before: StepBefore | null
  byHand: boolean
  wasPublic: boolean
  savedAt: Date
}

const RANK: Record<TrackerStatus, number> = { soon: 0, building: 1, open: 2, closed: 3 }

/**
 * Oldest first. Two dates that don't overlap say it themselves. When they do,
 * as "December 2026" and December 30, 2026 do, the site's own steps go by when
 * they were saved, and one typed by hand by what usually comes first.
 */
export function inTimeOrder(steps: readonly TrackerStep[]): TrackerStep[] {
  return [...steps].sort((a, b) => {
    if (lastDayOf(a.happened) < b.happened.start) return -1
    if (lastDayOf(b.happened) < a.happened.start) return 1
    const saved = a.savedAt.getTime() - b.savedAt.getTime()
    const usual = RANK[a.status] - RANK[b.status]
    return (a.byHand || b.byHand ? usual || saved : saved || usual) || a.id.localeCompare(b.id)
  })
}

/** "Opened", "Under construction", "Opening moved from June 2026 to March 2027". */
export function stepText(step: Pick<TrackerStep, "what" | "status" | "stage" | "cancelled" | "expected" | "before">): string {
  if (step.what === "date") {
    const from = step.before?.date
    if (from && step.expected) return `Opening moved from ${trackerDateInWords(from)} to ${trackerDateInWords(step.expected)}`
    return step.expected ? `Opening set for ${trackerDateInWords(step.expected)}` : "Opening date taken off"
  }
  if (step.cancelled) return "Cancelled"
  if (step.status === "open") return "Opened"
  if (step.status === "building" && step.stage && step.stage !== "building") return TRACKER_STAGE_LABELS[step.stage]
  return TRACKER_STATUS_LABELS[step.status]
}

/** The moves of a published place's expected opening to a later time (Part 19), oldest first. */
export function pushedBackSteps(steps: readonly TrackerStep[]): TrackerStep[] {
  return inTimeOrder(steps).filter(
    (step) => step.wasPublic && !step.byHand && step.before?.date && step.expected && isLaterThan(step.expected, step.before.date)
  )
}

/** "Was June 2026, now March 2027. Moved twice", or "" when it never moved or has opened. */
export function pushedBackText(place: Pick<TrackerStanding, "status" | "date">, steps: readonly TrackerStep[]): string {
  if (!isUpcoming(place) || !place.date) return ""
  const moves = pushedBackSteps(steps)
  const from = moves[0]?.before?.date
  if (!from || !isLaterThan(place.date, from)) return ""
  const times = moves.length === 1 ? "" : moves.length === 2 ? ". Moved twice" : `. Moved ${moves.length} times`
  return `Was ${trackerDateInWords(from)}, now ${trackerDateInWords(place.date)}${times}`
}

/** Opening soon or under construction, and the whole of its date is behind us (Part 14). */
export function isPastItsDate(place: Pick<TrackerStanding, "status" | "date">, today: string): boolean {
  return isUpcoming(place) && place.date !== null && hasPassed(place.date, today)
}

/** The date beside the status: "Opening June 2027", "Was due June 2026", "Opened December 2026". */
export function standingDateText(place: TrackerStanding, today: string): string {
  if (!place.status) return ""
  if (place.lastDay) return `Last day ${dayWithoutYear(place.lastDay, today)}`
  if (isUpcoming(place)) {
    if (!place.date) return "No date yet"
    const date = trackerDateInWords(place.date)
    return isPastItsDate(place, today) ? `Was due ${date}` : `Opening ${date}`
  }
  if (!place.date) return "Opening date not known"
  const verb = place.cancelled ? "Cancelled" : place.status === "closed" ? "Closed" : "Opened"
  return `${verb} ${trackerDateInWords(place.date)}`
}

/**
 * The status as the dashboard's list says it: a label, and the date alone
 * under it, so nothing is said twice.
 */
export function standingInList(place: TrackerStanding, today: string): { label: string; date: string } {
  const label = place.status === "open" ? "Opened" : standingLabel(place)
  if (!place.status) return { label, date: "" }
  if (place.lastDay) return { label: "Open", date: `Last day ${shortDay(place.lastDay, today)}` }
  if (!place.date) return { label, date: isUpcoming(place) ? "No date yet" : "Date not known" }
  const date = trackerDateShort(place.date)
  if (isPastItsDate(place, today)) return { label, date: `Was due ${date}` }
  return { label, date: place.status === "building" ? `Opening ${date}` : date }
}

/** The same as one line of words: "Opened Oct 15, 2026", "Closed fall 2026". */
export function standingLine(place: TrackerStanding, today: string): string {
  const { label, date } = standingInList(place, today)
  const joined = place.date && !place.lastDay && (place.status === "open" || place.status === "closed")
  if (joined) return `${label} ${place.date!.exact === "season" ? date.toLowerCase() : date}`
  if (place.status === "soon" && place.date && !isPastItsDate(place, today)) return `Opening ${place.date.exact === "season" ? date.toLowerCase() : date}`
  return [label, date].filter(Boolean).join(" · ")
}

/** A countdown starts this many days out. "Opens in 412 days" helps nobody (Part 21). */
export const COUNTDOWN_DAYS = 60

/** "Opens in 12 days", for an exact day that is near enough, or "". */
export function countdownText(place: Pick<TrackerStanding, "status" | "date">, today: string): string {
  if (!isUpcoming(place) || place.date?.exact !== "day") return ""
  const days = daysBetween(today, place.date.start)
  if (days < 0 || days > COUNTDOWN_DAYS) return ""
  if (days === 0) return "Opens today"
  return days === 1 ? "Opens tomorrow" : `Opens in ${days} days`
}

/**
 * The one label beside a card's status (Part 29): the last day, then the
 * countdown, then "Was due", then Updated. `changedDay` is the site's own day
 * of the last change visitors could see.
 */
export function cardLabel(place: TrackerStanding & { changedDay: string | null }, today: string): string {
  if (place.lastDay) return standingDateText(place, today)
  const countdown = countdownText(place, today)
  if (countdown) return countdown
  if (isPastItsDate(place, today)) return standingDateText(place, today)
  const age = place.changedDay ? daysBetween(place.changedDay, today) : null
  return age !== null && age >= 0 && age < NEW_TAG_DAYS ? "Updated" : ""
}

/** "An office", "an LRT stop", but "a university". */
const ANYTHING_WITH_AN = /^(?!uni|eu|one)[aeio]|^u(?!ni)|^[AEFHILMNORSX](?=[A-Z])/

/**
 * The line that writes itself while a place has no summary (Part 24): "A
 * condo in Leslieville, opening spring 2027. Storeys: 42."
 */
export function firstLine(
  place: TrackerStanding & { kind: string; neighbourhood: string; fact: string },
  today: string
): string {
  const kind = place.kind ? startLower(place.kind) : "place"
  const start = `${ANYTHING_WITH_AN.test(kind) ? "An" : "A"} ${kind}${place.neighbourhood ? ` in ${place.neighbourhood}` : ""}`
  return [`${start}${tailOf(place, today)}.`, place.fact ? `${place.fact}.` : ""].filter(Boolean).join(" ")
}

/** What a place under construction says of itself while it has no date. */
const NO_DATE_WORDS: Record<TrackerStage, string> = {
  planned: "planned",
  approved: "approved",
  building: "being built",
  finishing: "nearly finished",
}

function tailOf(place: TrackerStanding, today: string): string {
  if (!place.status) return ""
  if (place.lastDay) return `, last day ${dayWithoutYear(place.lastDay, today)}`
  if (isUpcoming(place)) {
    if (!place.date) return `, ${place.stage ? NO_DATE_WORDS[place.stage] : "opening soon"}`
    return `, ${isPastItsDate(place, today) ? "was due" : "opening"} ${trackerDateInWords(place.date)}`
  }
  if (!place.date) return ", open now"
  return `, ${place.cancelled ? "cancelled" : place.status === "closed" ? "closed" : "opened"} ${trackerDateInWords(place.date)}`
}

/** "condo" from "Condo", but "LRT stop" stays as it is. */
function startLower(words: string): string {
  return /^\p{Lu}\p{Ll}/u.test(words) || /^\p{Lu}$/u.test(words) ? words.charAt(0).toLowerCase() + words.slice(1) : words
}

/** "December 2026" for a step on the page. */
export function stepDateText(step: Pick<TrackerStep, "happened">): string {
  return trackerDateText(step.happened)
}
