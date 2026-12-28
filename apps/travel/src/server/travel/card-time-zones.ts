import tzLookup from "@photostructure/tz-lookup"

import { staysForDay } from "@/lib/travel/best-order"
import { sortColumn } from "@/lib/travel/board"
import type { ActivityRow, TripRow } from "@/server/travel/access"

type ZoneTrip = Pick<TripRow, "timeZone" | "timeZoneGuessed">
type ZoneCard = Pick<ActivityRow, "id" | "day" | "position" | "startTime" | "durationMinutes" | "dayPart" | "nights" | "place" | "deletedAt">

/**
 * The time zone at a card's place, read from a table in the package with no
 * outside call: a phone reads its calendar every hour or so, and a lookup that
 * failed would put an event an hour out with nothing to say so. The package
 * stays in server files; it is no use to a browser.
 */
function zoneAt(card: Pick<ZoneCard, "place"> | undefined | null) {
  const { lat, lng } = card?.place ?? {}
  if (typeof lat !== "number" || typeof lng !== "number") return null
  try {
    return tzLookup(lat, lng)
  } catch {
    // A position off the globe, typed or pasted.
    return null
  }
}

/** What a clock in this time zone reads at a moment, to the minute. */
function clockIn(timeZone: string, at: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "short", timeStyle: "short" }).format(at)
}

/** Whether two time zones read the same around noon on a date, as Paris and Brussels do. */
function sameClock(one: string, other: string, date: string) {
  if (one === other) return true
  const noon = new Date(`${date}T12:00:00Z`)
  return clockIn(one, noon) === clockIn(other, noon)
}

/**
 * The time zone of each card on a trip, for the phone's calendar (Travel
 * features 8, part 5), so a 10:00 breakfast in London on a trip to Paris is
 * 10:00 in London. It is the first of these there is:
 *
 * 1. the card's own place;
 * 2. the last card before it that day with a place on the map;
 * 3. where you slept the night before, so a flight with no address leaves on
 *    the clock of the place you woke up in;
 * 4. the trip's own time zone.
 *
 * A time zone picked by hand in Trip settings covers the whole trip. One that
 * reads the same as the trip's that day is left as the trip's, so a trip
 * round one time zone has one name for it, and a place by a border doesn't
 * take its neighbour's.
 *
 * A repeat, given in `repeats`, takes the clock of where it is that day the
 * same way, and never sets it for the cards after it (Travel features 9,
 * stage 2: a repeat never says where you are).
 */
export function cardTimeZones(
  trip: ZoneTrip,
  cards: readonly ZoneCard[],
  repeats: readonly Omit<ZoneCard, "deletedAt">[] = []
): (cardId: string, date: string) => string | null {
  if (trip.timeZone && !trip.timeZoneGuessed) return () => trip.timeZone
  const live = cards.filter((card) => !card.deletedAt && card.day !== null)
  const stays = sortColumn(live.filter((card) => card.nights && zoneAt(card)))
  const zones = new Map<string, string>()
  const all = [...live, ...repeats]
  for (const day of new Set(all.map((card) => card.day!))) {
    let zone = zoneAt(staysForDay(stays, day - 1).end)
    for (const card of sortColumn(all.filter((each) => each.day === day))) {
      const own = zoneAt(card) ?? zone
      if (own) zones.set(card.id, own)
      if ("deletedAt" in card) zone = own
    }
  }
  return (cardId, date) => {
    const zone = zones.get(cardId)
    if (!zone) return trip.timeZone
    return trip.timeZone && sameClock(zone, trip.timeZone, date) ? trip.timeZone : zone
  }
}
