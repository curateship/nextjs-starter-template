import type { Activity, TripPage } from "@/lib/api/travel/trips"
import { NO_CITY } from "@/lib/travel/city"
import { firstOpenDay } from "@/lib/travel/dates"
import { spotsByDay } from "@/lib/travel/day-area"
import { takenSpan, type Span } from "@/lib/travel/day-times"
import type { OwnTime } from "@/lib/travel/repeat-rules"
import { planRepeats, type Repeat, type RepeatFacts, type RepeatPlan, type RepeatRun } from "@/lib/travel/repeats"
import type { DayHoliday, DayWeather } from "@/lib/travel/weather"

/**
 * A repeat drawn on a day (Travel features 9, stage 2). It has everything a
 * card shows, so the same components draw it. It has no `tripId`, so it is
 * never an `Activity`: the type checker stops it reaching a function that
 * saves, moves or deletes one.
 */

/** What drawing an activity needs. Every activity is one. */
export type DrawnCard = Omit<Activity, "tripId">

export type RepeatCard = DrawnCard & {
  repeat: Repeat
  /** The day and time it is drawn for, or null for a repeat open on no day. */
  run: RepeatRun | null
  /** How many days it runs on, when a search shows it on one of them only (part 32). */
  onDays?: number
}

export const isRepeatCard = (card: DrawnCard): card is RepeatCard => "repeat" in card

/**
 * The made-up id of one time on one day. It is longer than the 36 letters every
 * server function takes, so one that slips through is refused there too.
 */
export const runId = (repeatId: string, day: number, slot: number) => `${repeatId}~${day}~${slot}`

/** The repeat, day and time in a made-up id, or null for an activity's. */
export function readRunId(id: string) {
  const [repeatId, day, slot] = id.split("~")
  return day === undefined || slot === undefined ? null : { repeatId, day: Number(day), slot: Number(slot) }
}

/** An open activity's id as the address holds it: a repeat is its own id and the day it is open on, such as "9-0". */
export function openSearch(id: string): { open: string; on?: string } {
  const run = readRunId(id)
  return run ? { open: run.repeatId, on: `${run.day}-${run.slot}` } : { open: id }
}

/** After every card at the same time, in the order the repeats were made. */
const AFTER_CARDS = 100_000

/** `time` is what its fields show in place of the day's own, for a change to every day. */
export function repeatCard(repeat: Repeat, run: RepeatRun | null, order = 0, time: OwnTime | null = run): RepeatCard {
  return {
    id: run ? runId(repeat.id, run.day, run.slot) : repeat.id,
    day: run?.day ?? null,
    position: AFTER_CARDS + order,
    title: repeat.title,
    typeId: repeat.typeId,
    startTime: time ? time.startTime : repeat.rule.times[0].startTime,
    durationMinutes: time ? time.durationMinutes : repeat.rule.times[0].durationMinutes,
    dayPart: null,
    nights: null,
    done: run?.done ?? false,
    mustDo: false,
    locked: repeat.locked,
    overlapOk: run?.row?.overlapOk ?? null,
    place: repeat.place,
    // Read from its address each time: a repeat keeps no city of its own.
    ...NO_CITY,
    openingHours: repeat.openingHours,
    website: repeat.website,
    menuUrl: repeat.menuUrl,
    phone: repeat.phone,
    notes: repeat.notes,
    costCents: repeat.costCents,
    rating: repeat.rating,
    goAgain: repeat.goAgain,
    photoUrl: repeat.photoUrl,
    photoCredit: repeat.photoCredit,
    updatedAt: "",
    repeat,
    run,
  }
}

const NO_REPEATS: readonly Repeat[] = []

/** The trip's repeats. A page kept for no signal from before them has none. */
export const repeatsOf = (page: Pick<TripPage, "repeats">) => page.repeats ?? NO_REPEATS

/** A repeat cut in two is its later half, which kept the id it was made with. */
export function eachOfSeries(repeats: readonly Repeat[]): Repeat[] {
  const latest = new Map<string, Repeat>()
  for (const repeat of repeats) {
    const was = latest.get(repeat.seriesId)
    if (!was || (repeat.rule.part.from ?? 0) > (was.rule.part.from ?? 0)) latest.set(repeat.seriesId, repeat)
  }
  return [...latest.values()]
}

/** Each repeat once, on no day, where a list has it on its own: Trip settings, a note's card list and Rate the trip. */
export const eachRepeat = (page: Pick<TripPage, "repeats">): RepeatCard[] =>
  eachOfSeries(repeatsOf(page)).map((repeat, order) => repeatCard(repeat, null, order))

/** The little of a trip its repeats' days are worked out from, which the trip page and the server both have. */
export type RepeatTrip = {
  trip: Pick<TripPage["trip"], "days" | "startDate" | "timeZone">
  activities: readonly (Parameters<typeof spotsByDay>[1][number] & Pick<Activity, "typeId">)[]
  types: readonly { id: string; builtin: string | null }[]
  repeats?: Repeat[]
}
type RepeatWeather = { forecast: readonly Pick<DayWeather, "day" | "rain">[]; holidays: readonly Pick<DayHoliday, "day">[] }

/** What a repeat's days are worked out from, for the page as it is and the weather read so far. */
function repeatFacts({ trip, activities, types }: RepeatTrip, { forecast, holidays }: RepeatWeather, at?: Date): RepeatFacts {
  const flights = new Set(types.filter((type) => type.builtin === "flight").map((type) => type.id))
  const taken = new Map<number, Span[]>()
  for (const card of activities) {
    const span = card.day === null ? null : takenSpan(card)
    if (span) taken.set(card.day!, [...(taken.get(card.day!) ?? []), span])
  }
  return {
    taken,
    days: trip.days,
    startDate: trip.startDate,
    firstOpenDay: firstOpenDay(trip, at),
    flightDays: new Set(activities.flatMap((card) => (card.day !== null && card.typeId && flights.has(card.typeId) ? card.day : []))),
    holidays: new Set(holidays.map((holiday) => holiday.day)),
    rain: new Map(forecast.flatMap(({ day, rain }) => (rain === null ? [] : [[day, rain] as const]))),
    spots: spotsByDay(trip.days, activities),
  }
}

export type TripRepeats = {
  facts: RepeatFacts
  plans: ReadonlyMap<string, RepeatPlan>
  /** Every repeat on every day it runs, day by day. */
  cards: readonly RepeatCard[]
  /** What runs on one day, in the order the repeats were made. */
  on: (day: number) => readonly RepeatCard[]
  /** The days with a repeat skipped by hand, which "Bring repeats back" is for (part 15). */
  skipped: ReadonlySet<number>
}

const NOTHING_ON: readonly RepeatCard[] = []

export function planTrip(page: RepeatTrip, weather: RepeatWeather, at?: Date): TripRepeats {
  const repeats = repeatsOf(page)
  const facts = repeatFacts(page, weather, at)
  const plans = planRepeats(repeats, facts)
  const byDay = new Map<number, RepeatCard[]>()
  repeats.forEach((repeat, order) => {
    for (const run of plans.get(repeat.id)!.runs) byDay.set(run.day, [...(byDay.get(run.day) ?? []), repeatCard(repeat, run, order)])
  })
  return {
    facts,
    plans,
    cards: [...byDay.entries()].sort(([a], [b]) => a - b).flatMap(([, cards]) => cards),
    on: (day) => byDay.get(day) ?? NOTHING_ON,
    skipped: new Set([...plans.values()].flatMap(({ leftOut }) => leftOut.flatMap(({ day, why }) => (why === "hand" ? day : [])))),
  }
}

/** Each repeat's cards, whichever of its halves they came from. `by` tells them apart further, such as by place. */
function bySeries(cards: readonly RepeatCard[], by: (card: RepeatCard) => string = () => "") {
  const groups = new Map<string, RepeatCard[]>()
  for (const card of cards) {
    const key = `${card.repeat.seriesId} ${by(card)}`
    groups.set(key, [...(groups.get(key) ?? []), card])
  }
  return [...groups.values()]
}

/** Every day a repeat runs on, whichever half it is in, first to last. */
export const runsOf = ({ cards }: Pick<TripRepeats, "cards">, { seriesId }: Pick<Repeat, "seriesId">) =>
  cards.filter((card) => card.repeat.seriesId === seriesId)

const nearest = (cards: readonly RepeatCard[], from: number) => cards.find((card) => card.day! >= from) ?? cards.at(-1)!

/** Each repeat once, on the nearest day it runs: `from`, which is today, or later first. */
export const onceEach = (cards: readonly RepeatCard[], from: number, by?: (card: RepeatCard) => string) =>
  bySeries(cards, by).map((group) => nearest(group, from))

/**
 * What a search on the Board or the List shows of the repeats it found: each on its nearest day only, with how many
 * days it is on (Travel features 9, part 32).
 */
export function nearestRuns(found: readonly RepeatCard[], from: number): RepeatCard[] {
  return bySeries(found).flatMap((cards) => {
    const { day } = nearest(cards, from)
    const onDays = new Set(cards.map((card) => card.day)).size
    return cards.filter((card) => card.day === day).map((card) => ({ ...card, onDays }))
  })
}

/** What to open for a repeat's own id: the nearest day it runs. Any other id, and a repeat on no day, stays as it is. */
export function openOnDay({ cards, facts }: Pick<TripRepeats, "cards" | "facts">, id: string) {
  const own = cards.filter((card) => card.repeat.id === id)
  return own.length ? nearest(own, facts.firstOpenDay).id : id
}

/** The ones a search found, which keep their day on screen. A day with only repeats is otherwise empty. */
export const foundRepeats = (cards: readonly RepeatCard[]) => cards.filter((card) => card.onDays !== undefined)
