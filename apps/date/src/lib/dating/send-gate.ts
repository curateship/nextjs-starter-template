import { SOONEST_REPLY_MINUTES, type BusyTime } from "./settings"

/**
 * When a message nobody clicked Send for may go (section C of
 * "features/12"). One function answers it everywhere: when a draft is given
 * its time, right before the pass sends it, when the phone takes it, and in
 * the words under the draft. What the phone itself is held to (its quiet
 * hours and the messages an hour) is `walkRefusal`.
 */

/** Nothing goes out by itself in this part of their night, on their clock. */
const THEIR_NIGHT = { start: 22, end: 8 } as const

/** While the member is on a date, nothing goes out by itself to anybody, from its start for this long. */
export const ON_A_DATE_MS = 3 * 3_600_000

type GateLead = {
  theirName: string
  starredAt: Date | null
  dateAt: Date | null
  dateOutcome: string | null
  otherDayAt: Date | null
  draftKind: string
  draftNamesDay: boolean
  draftWaits: boolean
}

export type GateFacts = {
  lead: GateLead
  /** Nothing went to their number or username in this chat app yet, and nothing came from it, so it may be a wrong one. */
  newNumber: boolean
  /** When Date read their newest message, in whichever chat. */
  readAt: Date | null
  /** The member answered this chat on their own phone, so the AI is quiet in it until then. */
  quietUntil: Date | null
  /** Their time zone. */
  zone: string
  /** The end of the three hours after a date of the member's with somebody else. */
  onADateUntil: Date | null
}

/** Goes now, waits until a time, or is held until the member does something. */
export type Gate = { go: true } | { go: false; until: Date | null; why: string }

/**
 * From the date's time until the member says how it went, nothing at all goes
 * to that lead by itself (Tyler, 24 Dec 2026). A date they could not make did
 * not happen, so its time passing asks nothing.
 */
export function awaitsOutcome(lead: Pick<GateLead, "dateAt" | "dateOutcome" | "otherDayAt">, now: Date): boolean {
  return lead.dateAt !== null && lead.dateOutcome === null && lead.otherDayAt === null && lead.dateAt <= now
}

export function outcomeWords(theirName: string): string {
  return `Nothing goes out to ${theirName} until you say how the date went.`
}

/** The first moment an answer may go: five minutes after Date read their newest message. */
function soonestAfter(readAt: Date): Date {
  return new Date(readAt.getTime() + SOONEST_REPLY_MINUTES * 60_000)
}

function hourIn(zone: string, at: Date): number {
  const read = (timeZone: string) => Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(at)) % 24
  try {
    return read(zone || "UTC")
  } catch {
    return read("UTC")
  }
}

/** The end of their night, or null while it is day there. */
export function theirNightEnds(zone: string, now: Date): Date | null {
  const night = (at: Date) => {
    const hour = hourIn(zone, at)
    return hour >= THEIR_NIGHT.start || hour < THEIR_NIGHT.end
  }
  if (!night(now)) return null
  // Steps of a quarter of an hour, because a zone may be half an hour off.
  const at = new Date(Math.floor(now.getTime() / 900_000) * 900_000)
  while (night(at)) at.setTime(at.getTime() + 900_000)
  return at
}

export function automaticGate({ lead, newNumber, readAt, quietUntil, zone, onADateUntil }: GateFacts, now: Date): Gate {
  const held = (why: string): Gate => ({ go: false, until: null, why })
  const waits = (until: Date, why: string): Gate => ({ go: false, until, why })
  if (awaitsOutcome(lead, now)) return held(outcomeWords(lead.theirName))
  if (lead.starredAt) return held("You starred this lead, so it waits for your Send.")
  if (lead.draftKind === "first" || newNumber) return held("The first message to a new number waits for your Send.")
  if (lead.draftKind === "after") return held("A message after a date waits for your Send.")
  if (lead.draftNamesDay || lead.draftWaits) return held("It waits for your Send.")
  if (onADateUntil && onADateUntil > now) return waits(onADateUntil, "You are on a date, so nothing goes out by itself.")
  if (quietUntil && quietUntil > now) return waits(quietUntil, "You answered on your own phone, so the AI is quiet here.")
  const soonest = readAt ? soonestAfter(readAt) : null
  if (soonest && soonest > now) return waits(soonest, `Nothing goes out in the first ${SOONEST_REPLY_MINUTES} minutes after Date read their message.`)
  const morning = theirNightEnds(zone, now)
  if (morning) return waits(morning, "It is night where they are.")
  return { go: true }
}

/** Whether the member is busy now, by the times under You. A time past midnight belongs to the day it started. */
export function isBusy(times: BusyTime[], weekday: number, hour: number): boolean {
  return times.some(({ days, start, end }) => {
    if (start === end) return false
    if (start < end) return days.includes(weekday) && hour >= start && hour < end
    return (days.includes(weekday) && hour >= start) || (days.includes((weekday + 6) % 7) && hour < end)
  })
}
