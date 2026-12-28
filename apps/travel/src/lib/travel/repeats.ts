import { dateOfDay, daysBetween, weekday } from "@/lib/travel/dates"
import { kilometresBetween, SAME_AREA_KM, type Spot } from "@/lib/travel/day-area"
import { clashes, takenSpan, type Span } from "@/lib/travel/day-times"
import { closedAllDay } from "@/lib/travel/hours"
import { picksDays, REPEAT_RAIN_FROM, type DaySkip, type OffDays, type OnlyCity, type OverlapOk, type OwnTime, type RepeatRule, type RepeatTime } from "@/lib/travel/repeat-rules"
import type { OpeningHours, PhotoCredit, Place } from "@/lib/travel/rules"

/**
 * Which days a repeat activity is on (Travel features 9, stage 2). A repeat is
 * one record with a rule, and this one function says what it puts on each day.
 * The Board, the other tabs, the server and the phone calendar all ask it, so
 * no two of them can disagree. Pure: the holidays, the forecast and the flights
 * are handed in, and whatever couldn't be read leaves the repeat showing.
 */

/** Where one day differs from its repeat, by the day's number and the time's slot. */
export type RepeatDayRow = {
  day: number
  slot: number
  /** Put there by hand, for a repeat of so many times a week. */
  added: boolean
  /** Shown although the rule or a skip leaves the day out. */
  shown: boolean
  skip: DaySkip | null
  rain: number | null
  ownTime: OwnTime | null
  done: boolean
  notes: string
  ticks: string[] | null
  overlapOk: OverlapOk | null
}

/** A repeat as the trip page holds it. */
export type Repeat = {
  id: string
  /** Shared by the two halves "From this day on" makes, which count as one repeat wherever something counts once. */
  seriesId: string
  title: string
  typeId: string | null
  rule: RepeatRule
  place: Place | null
  openingHours: OpeningHours | null
  website: string | null
  menuUrl: string | null
  phone: string | null
  notes: string
  costCents: number | null
  costOnce: boolean
  rating: number | null
  goAgain: boolean
  photoUrl: string | null
  photoCredit: PhotoCredit | null
  /** The photos after the first, in its row's order. */
  photos: { url: string; credit: PhotoCredit | null }[]
  color: string | null
  skipHolidays: boolean
  skipFlights: boolean
  skipClosed: boolean
  skipRain: boolean
  onlyCity: OnlyCity | null
  onPhone: boolean
  inBar: boolean
  bookOver: boolean
  locked: boolean
  offDays: OffDays
  days: RepeatDayRow[]
}

/** What a new repeat starts as, before what was typed. The four switches start on (Tyler, 27 Dec 2026). */
export const NEW_REPEAT = {
  typeId: null,
  place: null,
  openingHours: null,
  website: null,
  menuUrl: null,
  phone: null,
  notes: "",
  costCents: null,
  costOnce: false,
  rating: null,
  goAgain: false,
  photoUrl: null,
  photoCredit: null,
  color: null,
  skipHolidays: true,
  skipFlights: true,
  skipClosed: true,
  skipRain: false,
  onlyCity: null,
  onPhone: true,
  inBar: true,
  bookOver: false,
  locked: false,
  offDays: [],
} satisfies Omit<Repeat, "id" | "seriesId" | "title" | "rule" | "photos" | "days">

/** What the trip knows about its days. */
export type RepeatFacts = {
  days: number
  startDate: string | null
  /** The first day that isn't over: today during the trip, Day 1 before it, past the last day after it. */
  firstOpenDay: number
  flightDays: ReadonlySet<number>
  /** Days that are a public holiday where they are spent. Empty while they couldn't be read. */
  holidays: ReadonlySet<number>
  /** Each day's chance of rain, for the days the forecast reaches. */
  rain: ReadonlyMap<number, number>
  /** Where each day is spent, Day 1 first, or null when nobody knows. */
  spots: readonly (Spot | null)[]
  /** What the cards of a day take of it, for a repeat that can be booked over (part 129). */
  taken: ReadonlyMap<number, readonly Span[]>
}

/** One time of a repeat on one day. */
export type RepeatRun = OwnTime & {
  day: number
  slot: number
  done: boolean
  /** Its start or length is that day's own. */
  changed: boolean
  /** Which of the days it runs on this is, for "4 of 10". */
  nth: number
  row: RepeatDayRow | null
}

/** Why a day the rule gives has none. */
type LeftOutWhy = DaySkip | "off" | "holiday" | "flight" | "closed" | "city" | "booked"
export type LeftOut = { day: number; slot: number; why: LeftOutWhy; rain: number | null }

export type RepeatPlan = { runs: RepeatRun[]; leftOut: LeftOut[] }

/** The Monday a date's week starts on, as a count of days, so two of them subtract. */
function weekStart(iso: string) {
  return daysBetween("1970-01-05", iso) - ((weekday(iso) + 6) % 7)
}

/** Whether a day is in this half of a repeat cut in two. */
export function covers({ part }: Pick<RepeatRule, "part">, day: number) {
  return day >= (part.from ?? 1) && (part.to === null || day <= part.to)
}

/** Whether the rule alone puts it on a day, before anything is switched off, skipped or changed. */
function ruleGives(rule: RepeatRule, day: number, startDate: string | null) {
  const first = rule.from ?? 1
  if (day < first || (rule.to !== null && day > rule.to) || !covers(rule, day)) return false
  switch (rule.kind) {
    case "daily":
      return true
    case "every":
      return (day - first) % rule.every === 0
    case "weekdays": {
      const date = dateOfDay(startDate, day)
      if (!date || !rule.weekdays.includes(weekday(date))) return false
      return !rule.everyOther || ((weekStart(date) - weekStart(dateOfDay(startDate, first)!)) / 7) % 2 === 0
    }
    case "weekly":
    case "days":
      return false
  }
}

/** Whether a repeat, or this half of one, has a day before this one, so "from this day on" would leave something. */
export function hasDaysBefore({ rule, days }: { rule: RepeatRule; days: readonly { day: number }[] }, day: number, startDate: string | null) {
  if (days.some((row) => row.day < day)) return true
  for (let each = rule.part.from ?? 1; each < day; each += 1) if (ruleGives(rule, each, startDate)) return true
  return false
}

/** Its times on a day, with the weekday's own where it has one (part 114). */
function timesOn(rule: RepeatRule, day: number, startDate: string | null): RepeatTime[] {
  const date = rule.kind === "weekdays" && rule.byWeekday.length ? dateOfDay(startDate, day) : null
  const own = date ? rule.byWeekday.find((each) => each.weekday === weekday(date)) : undefined
  if (!own) return rule.times
  const [first, ...rest] = rule.times
  return [{ slot: first.slot, startTime: own.startTime, durationMinutes: own.durationMinutes }, ...rest]
}

/** The repeat's own time for a slot on a day, whatever that day was changed to. */
export const ruleTime = (rule: RepeatRule, day: number, slot: number, startDate: string | null) =>
  timesOn(rule, day, startDate).find((time) => time.slot === slot) ?? rule.times[0]

const isOff = (offDays: OffDays, day: number) => offDays.some((off) => day >= off.from && (off.to === null || day <= off.to))

/** What leaves a whole day out, in the order the task gives. */
function skipOn(repeat: Repeat, day: number, facts: RepeatFacts): { why: LeftOutWhy; rain: number | null } | null {
  if (isOff(repeat.offDays, day)) return { why: "off", rain: null }
  if (repeat.skipHolidays && facts.holidays.has(day)) return { why: "holiday", rain: null }
  if (repeat.skipFlights && facts.flightDays.has(day)) return { why: "flight", rain: null }
  const date = dateOfDay(facts.startDate, day)
  if (repeat.skipClosed && date && closedAllDay(repeat.openingHours, weekday(date))) return { why: "closed", rain: null }
  const spot = facts.spots[day - 1]
  if (repeat.onlyCity && spot) {
    const city = { latitude: repeat.onlyCity.lat, longitude: repeat.onlyCity.lng }
    if (kilometresBetween(city, spot) > SAME_AREA_KM) return { why: "city", rain: null }
  }
  // A day that is over never changes because of later weather. The rain it had is on its own row.
  const rain = facts.rain.get(day) ?? null
  if (repeat.skipRain && day >= facts.firstOpenDay && rain !== null && rain >= REPEAT_RAIN_FROM) return { why: "rain", rain }
  return null
}

/**
 * Whether a repeat that can be booked over gives way on a day (part 129). It is worked out each time and never saved,
 * so moving or deleting what is on then brings the repeat back by itself.
 */
function isBookedOver(repeat: Repeat, day: number, time: OwnTime, facts: RepeatFacts) {
  const span = repeat.bookOver ? takenSpan(time) : null
  return span !== null && clashes(span, facts.taken.get(day) ?? [])
}

/** One half of a repeat, `already` being how many days the half before it was on. */
function planOne(repeat: Repeat, facts: RepeatFacts, already: number): RepeatPlan {
  const { rule } = repeat
  const rows = new Map(repeat.days.map((row) => [`${row.day}.${row.slot}`, row]))
  const runs: RepeatRun[] = []
  const leftOut: LeftOut[] = []
  let on = already
  const run = (day: number, time: RepeatTime, row: RepeatDayRow | null) =>
    runs.push({
      day,
      slot: time.slot,
      startTime: row?.ownTime ? row.ownTime.startTime : time.startTime,
      durationMinutes: row?.ownTime ? row.ownTime.durationMinutes : time.durationMinutes,
      done: row?.done ?? false,
      changed: row?.ownTime != null,
      nth: on + 1,
      row,
    })
  for (let day = 1; day <= facts.days; day += 1) {
    const before = runs.length
    if (picksDays(rule)) {
      // He picked each day himself, so no kind of day is skipped.
      for (const row of repeat.days) {
        if (row.day !== day || !row.added) continue
        const time = { ...rule.times[0], slot: row.slot }
        const why = row.skip ?? (row.done ? null : isOff(repeat.offDays, day) ? "off" : isBookedOver(repeat, day, row.ownTime ?? time, facts) ? "booked" : null)
        if (why) leftOut.push({ day, slot: row.slot, why, rain: null })
        else run(day, time, row)
      }
    } else {
      const given = ruleGives(rule, day, facts.startDate) && (rule.after === null || on < rule.after)
      const skip = given ? skipOn(repeat, day, facts) : null
      for (const time of timesOn(rule, day, facts.startDate)) {
        const row = rows.get(`${day}.${time.slot}`) ?? null
        const out = (why: LeftOutWhy, rain: number | null = null) => leftOut.push({ day, slot: time.slot, why, rain })
        // The day's own row wins. One ticked Done always shows, unless it was taken off by hand.
        if (row?.skip === "hand" || row?.skip === "card") out(row.skip)
        else if (row?.shown || row?.done) run(day, time, row)
        else if (!given) continue
        else if (skip) out(skip.why, skip.rain)
        else if (row?.skip === "rain") out("rain", row.rain)
        else if (isBookedOver(repeat, day, row?.ownTime ?? time, facts)) out("booked")
        else run(day, time, row)
      }
    }
    if (runs.length > before) on += 1
  }
  return { runs, leftOut }
}

/** The half that comes first, first. */
export const byPart = (a: Pick<Repeat, "rule">, b: Pick<Repeat, "rule">) => (a.rule.part.from ?? 1) - (b.rule.part.from ?? 1)

/** Every repeat of a trip, by its id. Two halves of one are counted on from each other. */
export function planRepeats(repeats: readonly Repeat[], facts: RepeatFacts): ReadonlyMap<string, RepeatPlan> {
  // One that can be booked over gives way to the other repeats too, whose days are worked out first.
  const firm = repeats.filter((repeat) => !repeat.bookOver)
  if (firm.length === 0 || firm.length === repeats.length) return planAll(repeats, facts)
  const taken = new Map(facts.taken)
  for (const { runs } of planAll(firm, facts).values()) {
    for (const run of runs) {
      const span = takenSpan(run)
      if (span) taken.set(run.day, [...(taken.get(run.day) ?? []), span])
    }
  }
  return planAll(repeats, { ...facts, taken })
}

function planAll(repeats: readonly Repeat[], facts: RepeatFacts): ReadonlyMap<string, RepeatPlan> {
  const plans = new Map<string, RepeatPlan>()
  const counted = new Map<string, number>()
  for (const repeat of [...repeats].sort(byPart)) {
    const plan = planOne(repeat, facts, counted.get(repeat.seriesId) ?? 0)
    plans.set(repeat.id, plan)
    counted.set(repeat.seriesId, (counted.get(repeat.seriesId) ?? 0) + new Set(plan.runs.map((run) => run.day)).size)
  }
  return plans
}

/** Every half of the same repeat, itself included, the earlier first. */
export function seriesOf(repeats: readonly Repeat[], repeat: Pick<Repeat, "seriesId">) {
  return repeats.filter((each) => each.seriesId === repeat.seriesId).sort(byPart)
}
