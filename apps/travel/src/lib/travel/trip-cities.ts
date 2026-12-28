import type { Activity } from "@/lib/api/travel/trips"
import { areasOf, placeCardsByDay, spotsByDay } from "@/lib/travel/day-area"
import type { OnlyCity } from "@/lib/travel/repeat-rules"

/** Letters alone that short are a state or a province, such as "ON" or "NY". */
const STATE = /^[A-Z]{2,3}$/

/** The town in an address, as Google writes one: the last part before the country, without its postcode or its state. */
export function townOf(address: string) {
  const parts = address.split(",").map((part) => part.trim())
  const places = (parts.length > 1 ? parts.slice(0, -1) : parts)
    .map((part) => part.split(" ").filter((word) => !/\d/.test(word)).join(" "))
    .filter((part) => part && !STATE.test(part))
  return places.at(-1) ?? null
}

/** Each place a trip spends its days in, for "Only in" (Travel features 9, part 130), with the days spent there. */
export function citiesOf(days: number, cards: readonly Pick<Activity, "day" | "nights" | "place" | "position" | "startTime" | "durationMinutes" | "dayPart" | "id">[]): { city: OnlyCity; days: number[] }[] {
  const { areas, areaOfDay } = areasOf(spotsByDay(days, cards), null)
  const saying = placeCardsByDay(days, cards)
  return areas.map(({ latitude, longitude }, index) => {
    const own = areaOfDay.flatMap((area, day) => (area === index ? day + 1 : []))
    const place = saying[own[0] - 1]?.place
    const name = (place?.address && townOf(place.address)) || place?.name || `Day ${own[0]}'s place`
    return { city: { name, lat: latitude, lng: longitude }, days: own }
  })
}
