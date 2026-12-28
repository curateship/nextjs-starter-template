import { formatMinutes, formatTime } from "@/lib/travel/board"
import { addDays, dateOfDay, daysBetween, weekday } from "@/lib/travel/dates"
import { whyWords } from "@/lib/travel/repeat-words"
import type { RepeatPlan } from "@/lib/travel/repeats"

/**
 * What an open repeat's panel says of its days (Travel features 9, parts 121
 * and 122): the ones that differ from it, and a page of its small calendar.
 */

type DayAt = { day: number; slot: number }

/** A repeat's half, by its id, and what it does on each day. */
export type HalfPlan = { id: string; plan: RepeatPlan }

/** One line of the list. `back` is the change that undoes it. */
export type DayApart = {
  repeatId: string
  day: number
  slots: number[]
  words: { is: "time"; startTime: string | null } | { is: "length"; durationMinutes: number | null } | { is: "kept" } | { is: "out"; why: RepeatPlan["leftOut"][number]["why"]; rain: number | null }
}

/**
 * The days with another time or length, the ones left out and the ones shown all the same, first to last. A day left
 * out at every one of its times is one line. Switched off isn't here, since its switch says so.
 */
export function daysApart(halves: readonly HalfPlan[], usual: (at: DayAt) => { startTime: string | null }): DayApart[] {
  const lines = halves.flatMap(({ id: repeatId, plan }) => {
    const out = new Map<string, DayApart>()
    for (const { day, slot, why, rain } of plan.leftOut) {
      if (why === "off") continue
      const line = out.get(`${day} ${why}`)
      if (line) line.slots.push(slot)
      else out.set(`${day} ${why}`, { repeatId, day, slots: [slot], words: { is: "out", why, rain } })
    }
    const changed = plan.runs.flatMap(({ day, slot, changed, startTime, durationMinutes, row }): DayApart[] => {
      const at = { repeatId, day, slots: [slot] }
      if (changed) return [{ ...at, words: startTime === usual({ day, slot }).startTime ? { is: "length", durationMinutes } : { is: "time", startTime } }]
      return row?.shown ? [{ ...at, words: { is: "kept" } }] : []
    })
    return [...out.values(), ...changed]
  })
  return lines.sort((a, b) => a.day - b.day || a.slots[0] - b.slots[0])
}

/** How a day is marked: Done once all its times are, then changed, then on, then left out. */
export type DayMark = "done" | "changed" | "on" | "out"
export type MarkedDay = { mark: DayMark; repeatId: string; slot: number }

export function markDays(halves: readonly HalfPlan[]): ReadonlyMap<number, MarkedDay> {
  const days = new Map<number, MarkedDay>()
  for (const { id: repeatId, plan } of halves) {
    for (const { day, slot } of plan.leftOut) if (!days.has(day)) days.set(day, { mark: "out", repeatId, slot })
    const runs = new Map<number, typeof plan.runs>()
    for (const run of plan.runs) runs.set(run.day, [...(runs.get(run.day) ?? []), run])
    for (const [day, on] of runs) {
      const mark = on.every((run) => run.done) ? "done" : on.some((run) => run.changed) ? "changed" : "on"
      days.set(day, { mark, repeatId, slot: on[0].slot })
    }
  }
  return days
}

/** One page of the calendar, seven to a row. A square is a day of the trip, a date outside it, or nothing. */
type DaysPage = { title: string; squares: ({ day: number | null; words: string } | null)[] }

const PAGE = 28
const MONTH = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" })

/** A month a page, Monday first, and four rows of seven numbered days for a trip with no dates. */
export function dayPages({ startDate, days }: { startDate: string | null; days: number }): DaysPage[] {
  if (!startDate) {
    return Array.from({ length: Math.ceil(days / PAGE) }, (_, page) => {
      const first = page * PAGE + 1
      const last = Math.min(days, first + PAGE - 1)
      return {
        title: `Days ${first} to ${last}`,
        squares: Array.from({ length: last - first + 1 }, (_, index) => ({ day: first + index, words: String(first + index) })),
      }
    })
  }
  const pages: DaysPage[] = []
  const last = dateOfDay(startDate, days)!
  for (let first = `${startDate.slice(0, 7)}-01`; first <= last; first = nextMonth(first)) {
    const squares: DaysPage["squares"] = Array.from({ length: (weekday(first) + 6) % 7 }, () => null)
    for (let date = first; date < nextMonth(first); date = addDays(date, 1)) {
      const day = daysBetween(startDate, date) + 1
      squares.push({ day: day >= 1 && day <= days ? day : null, words: String(Number(date.slice(8))) })
    }
    pages.push({ title: MONTH.format(new Date(`${first}T00:00:00Z`)), squares })
  }
  return pages
}

const nextMonth = (first: string) => `${addDays(first, 31).slice(0, 7)}-01`

/** "Day 9 at 4:00 PM", "Day 12 skipped" or "Day 8 skipped, a public holiday". */
export function apartWords({ day, words }: Pick<DayApart, "day" | "words">) {
  switch (words.is) {
    case "time":
      return `Day ${day} ${words.startTime ? `at ${formatTime(words.startTime)}` : "with no time"}`
    case "length":
      return `Day ${day} ${words.durationMinutes ? `for ${formatMinutes(words.durationMinutes)}` : "with no length"}`
    case "kept":
      return `Day ${day} shown anyway`
    case "out":
      return words.why === "hand" ? `Day ${day} skipped` : `Day ${day} skipped, ${whyWords(words)}`
  }
}
