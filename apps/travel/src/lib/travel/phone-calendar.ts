import { dateOfDay } from "@/lib/travel/dates"
import type { RepeatCard } from "@/lib/travel/repeat-cards"
import { ruleTime, type RepeatRun } from "@/lib/travel/repeats"

/** What the trip keeps for its phone calendar. */
type PhoneTrip = { startDate: string | null; days: number; repeatsOnPhone: boolean; phoneTypesOff: readonly string[] }

/** An activity with no type, among the types left out. It goes with the person's Other type. */
export const NO_TYPE_ON_PHONE = "none"

const typeIsOn = (trip: Pick<PhoneTrip, "phoneTypesOff">, typeId: string | null) => !trip.phoneTypesOff.includes(typeId ?? NO_TYPE_ON_PHONE)

/**
 * When an activity shows in the trip's phone calendar, or null when it
 * doesn't: it needs a start time, on one of the trip's days, on a trip with a
 * start date, and a type that is ticked there (Travel features 9, part 145). The calendar file and the count in Add to phone calendar both
 * ask here, so the number is always the events in the file.
 */
export function calendarSlot(
  trip: Omit<PhoneTrip, "repeatsOnPhone">,
  activity: { day: number | null; startTime: string | null; typeId: string | null; deletedAt?: Date | string | null }
) {
  if (!typeIsOn(trip, activity.typeId)) return null
  if (activity.deletedAt || activity.day === null || activity.day > trip.days || !activity.startTime) return null
  const date = dateOfDay(trip.startDate, activity.day)
  return date ? { date, time: activity.startTime } : null
}

/** One of a repeat's times as one repeating event: every day from its first to its last, less the ones it isn't on. */
type PhoneSeries = {
  repeat: RepeatCard["repeat"]
  /** Its own for good, so moving the time moves the event a phone already has. */
  id: string
  startTime: string
  durationMinutes: number | null
  /** The days it runs on, first to last. One with its own time that day differs from the series. */
  runs: RepeatRun[]
}

/**
 * The trip's repeats as the phone calendar has them (Travel features 9, part
 * 24): one series for each start time, and one more for each time a weekday
 * has of its own. A repeat goes when Repeats is on for the trip, its own Phone
 * calendar is on (part 25) and its type is ticked (part 145). A day changed to no time is left out, as a
 * card with no time is.
 */
export function phoneSeries(
  trip: Omit<PhoneTrip, "days">,
  cards: readonly Pick<RepeatCard, "repeat" | "run">[]
): PhoneSeries[] {
  if (!trip.startDate || !trip.repeatsOnPhone) return []
  const series = new Map<string, PhoneSeries>()
  for (const { repeat, run } of cards) {
    if (!repeat.onPhone || !run?.startTime || !typeIsOn(trip, repeat.typeId)) continue
    const usual = ruleTime(repeat.rule, run.day, run.slot, trip.startDate)
    const every = repeat.rule.times.find((time) => time.slot === run.slot) ?? repeat.rule.times[0]
    const own = usual.startTime !== every.startTime || usual.durationMinutes !== every.durationMinutes
    // One with no time but on this day is an event of that day alone.
    const { startTime, durationMinutes } = usual.startTime ? usual : run
    const id = [repeat.id, run.slot, ...(usual.startTime ? [] : [`day${run.day}`]), ...(own ? [`${startTime}`.replace(":", ""), durationMinutes ?? 0] : [])].join("-")
    const was = series.get(id)
    if (was) was.runs.push(run)
    else series.set(id, { repeat, id, startTime: startTime!, durationMinutes, runs: [run] })
  }
  return [...series.values()]
}

/** How many of the trip's activities the phone calendar shows, a repeat once. */
export function calendarCount(
  trip: PhoneTrip,
  activities: readonly Parameters<typeof calendarSlot>[1][],
  repeats: readonly Pick<RepeatCard, "repeat" | "run">[]
) {
  const series = new Set(phoneSeries(trip, repeats).map(({ repeat }) => repeat.seriesId))
  return activities.filter((activity) => calendarSlot(trip, activity)).length + series.size
}

/** What Add to phone calendar says it will show. `typesLeftOut` is whether a type that is off has any to show. */
export function calendarCountLine(count: number, typesLeftOut = false) {
  if (count === 0 && typesLeftOut) return "No ticked type has an activity with a start time, so the calendar will be empty."
  if (count === 0) return "No activity has a start time yet, so the calendar will be empty."
  return `${count === 1 ? "1 activity" : `${count} activities`} will show in your calendar.`
}
