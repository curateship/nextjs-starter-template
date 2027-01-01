import type { SavedPlace } from "@/lib/api/travel/saved-places"
import type { TripPlace } from "@/lib/api/travel/trips-dashboard"
import type { TripListRow } from "@/lib/api/travel/trips"
import type { ActivityType, TypeLook } from "@/lib/travel/activity-types"
import { cityRecordOf, whereIs, type Country } from "@/lib/travel/city"
import { countryName, flagAndName, type CountryMark } from "@/lib/travel/countries"
import { addDays, countdown, daysBetween, todayIn, tripHasEnded } from "@/lib/travel/dates"
import { CURRENCIES, type Currency } from "@/lib/travel/rules"
import { placeNoteLine } from "@/lib/travel/notes"
import { placeNameKey, samePlace } from "@/lib/travel/same-place"
import type { TripTab } from "@/lib/travel/trips-search"

/**
 * The Trips dashboard's sums, kept apart from the screens so each can be
 * tested on its own (Tyler, 12 Nov 2026).
 */

/**
 * The currency New trip starts on (Travel features 5, part 1): the one on the
 * newest trip the person made, archived trips included. The sample trip and
 * trips in the Bin don't count, and with no trip of their own it is US dollars.
 */
export function usualCurrency(trips: readonly Pick<TripListRow, "currency" | "isSample" | "deletedAt" | "createdAt">[]): Currency {
  let newest: (typeof trips)[number] | null = null
  for (const trip of trips) {
    if (trip.isSample || trip.deletedAt) continue
    if (!newest || trip.createdAt > newest.createdAt) newest = trip
  }
  const currency = CURRENCIES.find((code) => code === newest?.currency)
  return currency ?? "USD"
}

/**
 * Which Trips tab a trip is under. Upcoming holds every trip that hasn't
 * ended, trips with no dates included; Past the ones that have. A deleted
 * trip is in the Bin, whatever else it is.
 */
export function tabOf(
  row: Pick<TripListRow, "deletedAt" | "archived" | "startDate" | "days" | "timeZone">,
  at: Date = new Date()
): TripTab {
  if (row.deletedAt) return "bin"
  if (row.archived) return "archived"
  return tripHasEnded(row, at) ? "past" : "upcoming"
}

/** What the Tags block and the Trips table's Filter both say while no trip has a tag (Travel polish 4, part 28). */
export const NO_TAGS_LINE = "No tags yet. A trip's Tags line gives it some."

/** Upcoming's folds (Tyler, 12 Nov 2026: "Upcoming by month"), in their order. */
export const MONTH_GROUPS = ["This month", "Next month", "Later", "No dates"] as const
export type MonthGroup = (typeof MONTH_GROUPS)[number]

/**
 * The fold an upcoming trip sits in: one on now or starting this calendar
 * month is This month, next calendar month is Next month, and the rest
 * Later. A trip with no dates has its own fold, last.
 */
export function monthGroupOf(row: Pick<TripListRow, "startDate" | "timeZone">, at: Date = new Date()): MonthGroup {
  if (!row.startDate) return "No dates"
  const [year, month] = todayIn(row.timeZone, at).split("-").map(Number)
  const [startYear, startMonth] = row.startDate.split("-").map(Number)
  const ahead = (startYear - year) * 12 + (startMonth - month)
  if (ahead <= 0) return "This month"
  if (ahead === 1) return "Next month"
  return "Later"
}

/**
 * Past's folds (Travel features 6, part 16): one per year, newest first, by
 * the day the trip started, so one over New Year sits in the year it began.
 * The rows keep the order they came in.
 */
export function yearGroupsOf<T extends Pick<TripListRow, "startDate">>(rows: readonly T[]): { label: string; rows: T[] }[] {
  const byYear = new Map<string, T[]>()
  for (const row of rows) {
    const year = row.startDate?.slice(0, 4) ?? "No dates"
    byYear.set(year, [...(byYear.get(year) ?? []), row])
  }
  return [...byYear].sort(([a], [b]) => b.localeCompare(a)).map(([label, held]) => ({ label, rows: held }))
}

/**
 * Past by country (Travel features 8, part 2): a fold per country, A to Z,
 * and "No country" last. A trip through France and the UK has a row under each
 * (Tyler, 26 Dec 2026: "Under both"). The rows keep the order they came in.
 */
export function tripCountryGroupsOf<T extends Pick<TripListRow, "countries">>(rows: readonly T[]): { key: string; label: string; rows: T[] }[] {
  const codes = [...new Set(rows.flatMap((row) => row.countries))].sort((a, b) => countryName(a).localeCompare(countryName(b)))
  const groups = codes.map((code) => ({
    key: `country:${code}`,
    label: flagAndName(code),
    rows: rows.filter((row) => row.countries.includes(code)),
  }))
  const none = rows.filter((row) => row.countries.length === 0)
  return none.length ? [...groups, { key: "country", label: "No country", rows: none }] : groups
}

/**
 * The trip Overview leads with: the one on today when there is one, else
 * the soonest dated trip still to come. Archived trips and the Bin are left
 * out.
 */
export function nextTripOf(trips: readonly TripListRow[], at: Date = new Date()): TripListRow | null {
  const live = trips.filter((trip) => tabOf(trip, at) === "upcoming" && trip.startDate)
  const onNow = live.find((trip) => countdown(trip, at) === "on now")
  if (onNow) return onNow
  return (
    [...live]
      .filter((trip) => daysBetween(todayIn(trip.timeZone, at), trip.startDate!) > 0)
      .sort((a, b) => a.startDate!.localeCompare(b.startDate!))[0] ?? null
  )
}

/**
 * The trip Overview names when no dated one is coming: the first under
 * Upcoming's No dates, which is A to Z.
 */
export function undatedTripOf(trips: readonly TripListRow[], at: Date = new Date()): TripListRow | null {
  return (
    trips
      .filter((trip) => tabOf(trip, at) === "upcoming" && !trip.startDate)
      .sort((a, b) => a.name.localeCompare(b.name))[0] ?? null
  )
}

/** Which day of a trip that's on today, as "Day 3 of 7"; null when it isn't on. */
export function dayOfTripLine(trip: Pick<TripListRow, "startDate" | "days" | "timeZone">, at: Date = new Date()) {
  if (!trip.startDate || countdown(trip, at) !== "on now") return null
  const day = daysBetween(trip.startDate, todayIn(trip.timeZone, at)) + 1
  return `Day ${day} of ${trip.days}`
}

/**
 * The row to open once some leave a list (Travel polish 7, part 18): the one
 * after the last of them, or the one before it when none follows. `order` is
 * every row as listed; one in a shut fold isn't in `shown` and is passed over.
 */
export function rowAfter(order: readonly string[], gone: ReadonlySet<string>, shown: ReadonlySet<string>): string | undefined {
  const last = order.reduce((at, id, index) => (gone.has(id) ? index : at), -1)
  const stays = (id: string) => shown.has(id) && !gone.has(id)
  return order.slice(last + 1).find(stays) ?? order.slice(0, last + 1).reverse().find(stays)
}

/** One row of the Places section: a saved place, or a card from a trip (Go again and Been). */
export type PlaceRow =
  | { kind: "saved"; id: string; saved: SavedPlace }
  | {
      kind: "trip"
      /** The card's own id, so `?open=` still lands on it. */
      id: string
      /** The latest visit, or the latest one on the trip the row is under. */
      card: TripPlace
      /** Every visit to the place, the latest first, this one included. */
      visits: TripPlace[]
      /** The same place in Places, ticked Been here: one more visit, from before Travel (Travel features 7, part 4). */
      before?: SavedPlace
    }

/** Where a trip's name would be, for a place ticked Been here (Tyler, 23 Dec 2026: "Nothing, just the tick"). */
export const BEFORE_TRAVEL = "Before Travel"

export function savedRow(place: SavedPlace): PlaceRow {
  return { kind: "saved", id: place.id, saved: place }
}

export function cardRow(card: TripPlace): PlaceRow {
  return { kind: "trip", id: card.id, card, visits: [card] }
}

/**
 * Been's rows (Travel features 6, part 15): one per place, however many times
 * it was visited, or with `byTrip` one under each trip it was on. Two cards
 * are one place by `samePlace`, the rule that keeps a place off a trip twice.
 * Cards with no place never join, so two called "Lunch" stay apart. The rows
 * keep the cards' own order.
 */
export function visitRows(cards: readonly TripPlace[], byTrip = false): PlaceRow[] {
  const order = new Map(cards.map((card, index) => [card.id, index]))
  const groups: TripPlace[][] = []
  // Only cards with the same Google id or the same name can be one place, so each is compared with those alone.
  const near = new Map<string, TripPlace[][]>()
  for (const card of cards) {
    const keys = card.place ? [`id:${card.place.placeId}`, `name:${placeNameKey(card)}`].slice(card.place.placeId ? 0 : 1) : []
    let group = keys.flatMap((key) => near.get(key) ?? []).find((held) => held.every((visit) => samePlace(visit, card)))
    if (group) group.push(card)
    else groups.push((group = [card]))
    for (const key of keys) {
      const held = near.get(key) ?? []
      if (!held.includes(group)) near.set(key, [...held, group])
    }
  }
  const went = (card: TripPlace) => (card.tripStart ? addDays(card.tripStart, (card.day ?? 1) - 1) : "")
  const rows = groups.flatMap((group): (PlaceRow & { kind: "trip" })[] => {
    const visits = [...group].sort((a, b) => went(b).localeCompare(went(a)) || order.get(b.id)! - order.get(a.id)!)
    const shown = byTrip ? visits.filter((card, index) => visits.findIndex((each) => each.tripId === card.tripId) === index) : [visits[0]]
    return shown.map((card) => ({ kind: "trip", id: card.id, card, visits }))
  })
  return rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!)
}

/** Whether a card was at a saved place. As between cards, one with no place joins nothing. */
export function wasAt(card: TripPlace, saved: SavedPlace) {
  return Boolean(card.place && saved.place) && samePlace(card, saved)
}

/**
 * Been's rows with the saved places ticked Been here (Travel features 7, part
 * 4). One that was also visited on a trip joins that row as its earliest
 * visit; the rest follow the cards, each its own row that opens the saved
 * place. With `byTrip` every one of them has a row, for the Before Travel fold.
 */
export function beenRows(cards: readonly TripPlace[], saved: readonly SavedPlace[], byTrip = false): PlaceRow[] {
  const rows = visitRows(
    cards.filter((card) => card.done),
    byTrip
  )
  const alone: SavedPlace[] = []
  for (const place of saved) {
    if (!place.been || (place.place && alone.some((held) => held.place && samePlace(held, place)))) continue
    let joined = false
    for (const [index, row] of rows.entries()) {
      if (row.kind !== "trip" || !row.visits.some((visit) => wasAt(visit, place))) continue
      joined = true
      if (!row.before) rows[index] = { ...row, before: place }
    }
    if (!joined || byTrip) alone.push(place)
  }
  return [...rows, ...alone.map(savedRow)]
}

/** Whether a row is the one an id opens: its own, any visit to it, or its saved place ticked Been here. */
export function rowHolds(row: PlaceRow, id: string | undefined) {
  return row.id === id || (row.kind === "trip" && (row.before?.id === id || row.visits.some((visit) => visit.id === id)))
}

/** How many times a trip row's place was visited, before Travel included. */
export function visitCount(row: Extract<PlaceRow, { kind: "trip" }>) {
  return row.visits.length + (row.before ? 1 : 0)
}

/** A trip row's stars: the latest visit that has any. */
export function rowRating(row: PlaceRow) {
  return row.kind === "trip" ? (row.visits.find((visit) => visit.rating !== null)?.rating ?? null) : null
}

/** "Kyoto · Day 3", with "3 visits" before it once there is more than one. */
export function visitLine(card: TripPlace, visits = 1) {
  return [visits > 1 ? `${visits} visits` : null, card.tripName, card.day === null ? "Ideas" : `Day ${card.day}`].filter(Boolean).join(" · ")
}

/** Why it was saved: the first line of its notes, under its name (Travel features 11, part 18). */
export const noteLine = (row: PlaceRow) => (row.kind === "saved" ? placeNoteLine(row.saved.notes) : (row.visits.find((visit) => visit.line)?.line ?? null))

/** "Went in March 2025", by the day of the trip it was on, or "Went on Kyoto" for a trip with no dates (Travel features 11, part 19). */
export function wentLine({ tripStart, tripName, day }: Pick<TripPlace, "tripStart" | "tripName" | "day">) {
  if (!tripStart) return `Went on ${tripName}`
  const month = new Date(`${addDays(tripStart, (day ?? 1) - 1)}T00:00:00Z`)
  return `Went in ${month.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}`
}

/** What every place has, whichever kind it is. */
export function placeFacts(row: PlaceRow) {
  const source = row.kind === "saved" ? row.saved : row.card
  // A visit typed by hand may have no address or picture where an earlier one has.
  const visits = row.kind === "trip" ? [...row.visits, ...(row.before ? [row.before] : [])] : []
  const pictured = source.photoUrl ? source : visits.find((visit) => visit.photoUrl)
  const placed = typeof source.place?.lat === "number" ? null : visits.find((visit) => typeof visit.place?.lat === "number")
  const at = placed ?? source
  return {
    title: source.title,
    typeId: source.typeId,
    place: at.place,
    ...cityRecordOf(at),
    photoUrl: pictured?.photoUrl ?? null,
    photoCredit: pictured?.photoCredit ?? null,
    website: source.website,
    phone: source.phone,
    menuUrl: source.menuUrl,
  }
}

/** One country been to: the cities its places name, and how many places say it, which is none for one marked by hand. */
export type BeenCountry = Country & { cities: string[]; places: number }

/** The countries been to, and how many places have no address that names one. */
export type BeenPlaces = { countries: BeenCountry[]; unknown: number }

const inBeenOrder = (countries: readonly BeenCountry[]) =>
  [...countries].sort((a, b) => b.cities.length - a.cities.length || a.name.localeCompare(b.name))

/**
 * The countries been to, one rule for the Countries widget and the World map
 * so their numbers always agree (Travel features 8, part 3): each card marked
 * Done and each saved place ticked Been here. A Flight card doesn't count, so
 * a change of planes in Frankfurt isn't a visit to Germany. `unknown` is how
 * many have no address that names a country.
 *
 * The server works it out for Overview (`overview-places.ts`), from places
 * read with trips in the bin left out, so the dashboard is sent a few
 * countries and not every place he has been to. The countries marked Been by
 * hand are added in the browser, with `withMarkedBeen`.
 */
export function beenFromPlaces(places: readonly TripPlace[], saved: readonly SavedPlace[]): BeenPlaces {
  const cards = places.filter((place) => place.done && !place.flight)
  const been = [
    ...cards,
    // One also visited on a trip adds only an address, so it is never a second place with none.
    ...saved.filter((place) => place.been && (whereIs(place) || !cards.some((card) => wasAt(card, place)))),
  ]
  const countries = new Map<string, Country & { cities: Set<string>; places: number }>()
  let unknown = 0
  for (const place of been) {
    const where = whereIs(place)
    if (!where) {
      unknown += 1
      continue
    }
    const held = countries.get(where.name) ?? { code: where.code, name: where.name, cities: new Set<string>(), places: 0 }
    if (where.city) held.cities.add(where.city)
    held.places += 1
    countries.set(where.name, held)
  }
  return {
    countries: inBeenOrder([...countries.values()].map((country) => ({ ...country, cities: [...country.cities].sort() }))),
    unknown,
  }
}

/** With each country marked Been by hand that no place names (Travel features 8, part 4), in the same order. */
export function withMarkedBeen(been: BeenPlaces, marks: readonly CountryMark[]): BeenPlaces {
  const countries = [...been.countries]
  for (const { country: code, mark } of marks) {
    const name = countryName(code)
    if (mark === "been" && !countries.some((country) => country.name === name)) countries.push({ code, name, cities: [], places: 0 })
  }
  return { countries: inBeenOrder(countries), unknown: been.unknown }
}

/** The most rows one of Overview's list widgets shows; the rest are a scroll away in their section. */
export const OVERVIEW_LIST_MAX = 50

/** One of Overview's best rated places, as far as its row goes. */
export type RatedPlace = { id: string; title: string; type: TypeLook | null; tripId: string; tripName: string; rating: number }

/** What Overview's Best rated, Countries and World map draw. */
export type OverviewPlaces = {
  /** The best rated places from trips, the most stars first and then by name, 50 at most. */
  rated: RatedPlace[]
  /** How many places have stars in all, for the line under a full list. */
  ratedCount: number
  /** The countries been to, before the ones marked Been by hand, which the page adds as they are clicked. */
  been: BeenPlaces
}

/**
 * Overview's three widgets about places, from every place done on a trip not
 * in the bin and every saved place. The server works this out
 * (`overview-places.ts`) and sends the answer alone. `types` is for the icon
 * beside each of the best rated.
 */
export function overviewPlacesOf(places: readonly TripPlace[], saved: readonly SavedPlace[], types: readonly ActivityType[] = []): OverviewPlaces {
  const lookOf = (typeId: string | null): TypeLook | null => {
    const type = types.find((each) => each.id === typeId)
    return type ? { icon: type.icon, color: type.color } : null
  }
  const rated = places
    .filter((place) => place.rating !== null)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title))
  return {
    rated: rated.slice(0, OVERVIEW_LIST_MAX).map(({ id, title, typeId, tripId, tripName, rating }) => ({ id, title, type: lookOf(typeId), tripId, tripName, rating: rating ?? 0 })),
    ratedCount: rated.length,
    been: beenFromPlaces(places, saved),
  }
}

/** What a country is on the World map, the strongest first: a country been to stays that while a trip back is planned. */
export const MAP_STATES = ["been", "planned", "want"] as const
export type MapState = (typeof MAP_STATES)[number]

/**
 * The World map's countries (Travel features 8, parts 3 and 4; Tyler, 26 Dec
 * 2026: "Been and planned"). Planned is every country on a trip in the
 * Upcoming tab, dated or not.
 */
export function mapStatesOf(
  been: readonly BeenCountry[],
  trips: readonly TripListRow[],
  marks: readonly CountryMark[]
): Map<string, MapState> {
  const states = new Map<string, MapState>()
  for (const { country, mark } of marks) if (mark === "want") states.set(country, "want")
  for (const trip of trips) if (tabOf(trip) === "upcoming") for (const code of trip.countries) states.set(code, "planned")
  for (const { code } of been) if (code) states.set(code, "been")
  return states
}

/**
 * The upcoming trips to a country, for the World map's menu (Travel polish 8,
 * part 21): the ones that make it Planned, the soonest first and undated ones
 * last.
 */
export function upcomingTripsTo(country: string, trips: readonly TripListRow[]): TripListRow[] {
  return trips
    .filter((trip) => tabOf(trip) === "upcoming" && trip.countries.includes(country))
    .sort(
      (a, b) =>
        Number(!a.startDate) - Number(!b.startDate) ||
        (a.startDate ?? "").localeCompare(b.startDate ?? "") ||
        a.name.localeCompare(b.name)
    )
}

/** One country's fold and the city folds inside it. A place with no country has no city either, so its fold holds one unnamed city. */
export type CountryGroup = { country: Country | null; cities: { city: string | null; rows: PlaceRow[] }[] }

/**
 * Places' By country (Travel features 7, part 5; Tyler, 23 Dec 2026:
 * "Country, cities inside"): countries A to Z, the cities inside each A to Z,
 * and the ones an address doesn't say last. It reads a place's city as the
 * Countries widget does, so the two always agree. The rows keep their order.
 */
export function countryGroupsOf(rows: readonly PlaceRow[]): CountryGroup[] {
  const countries = new Map<string, { country: Country | null; cities: Map<string | null, PlaceRow[]> }>()
  for (const row of rows) {
    const where = whereIs(placeFacts(row))
    // By its shown name, which one country's every spelling shares.
    const key = where?.name ?? ""
    const held = countries.get(key) ?? { country: where && { code: where.code, name: where.name }, cities: new Map<string | null, PlaceRow[]>() }
    const city = where?.city ?? null
    held.cities.set(city, [...(held.cities.get(city) ?? []), row])
    countries.set(key, held)
  }
  const byName = (a: string | null, b: string | null) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b))
  return [...countries.values()]
    .sort((a, b) => byName(a.country?.name ?? null, b.country?.name ?? null))
    .map(({ country, cities }) => ({
      country,
      cities: [...cities].sort(([a], [b]) => byName(a, b)).map(([city, held]) => ({ city, rows: held })),
    }))
}

/**
 * What to say after many saved places were added to a trip and some were
 * not (Travel features 7, part 2): "4 added. 2 were already on Tokyo." Null
 * when every one went on, since the trip opening says it.
 */
export function addedToTripLine({ added, already, gone }: { added: number; already: number; gone: number }, tripName: string) {
  if (!already && !gone) return null
  if (!added && !gone) return already === 1 ? `That place is already on ${tripName}.` : `All ${already} are already on ${tripName}.`
  return [
    `${added} added.`,
    already ? `${already} ${already === 1 ? "was" : "were"} already on ${tripName}.` : null,
    gone ? `${gone} ${gone === 1 ? "is" : "are"} no longer in Places.` : null,
  ]
    .filter(Boolean)
    .join(" ")
}
