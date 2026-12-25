import { COUNTRY_ZONES, countryOf, countryOfPlace } from "./chat-address"

/**
 * Where a lead's clock is (part 26 of "features/12"): the member's own pick,
 * else where they said they live, else where their card says, else their
 * number's country. A country with several clocks, and one Date knows nothing
 * of, is the phone's clock.
 */

type ZoneFrom = "picked" | "said" | "card" | "number" | "phone"
export type TheirZone = { zone: string; from: ZoneFrom }

export function isZone(zone: string): boolean {
  if (!zone) return false
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone })
    return true
  } catch {
    return false
  }
}

export function theirZone(lead: { zonePicked: string; zoneSaid: string; livesIn: string; number: string }, phoneZone: string): TheirZone {
  if (isZone(lead.zonePicked)) return { zone: lead.zonePicked, from: "picked" }
  if (isZone(lead.zoneSaid)) return { zone: lead.zoneSaid, from: "said" }
  const card = countryOfPlace(lead.livesIn)
  if (card) return card.zone ? { zone: card.zone, from: "card" } : { zone: phoneZone, from: "phone" }
  const number = countryOf(lead.number)
  if (number?.zone) return { zone: number.zone, from: "number" }
  return { zone: phoneZone, from: "phone" }
}

export const ZONE_FROM_WORDS: Record<ZoneFrom, string> = {
  picked: "You picked it",
  said: "From where they said they live",
  card: "From their card",
  number: "From their number",
  phone: "The phone's clock, because Date can't tell theirs",
}

/** The time zones to pick from: each country's Date knows, and the bigger ones of the countries with several, by city. */
export const ZONE_CHOICES: readonly string[] = [
  ...new Set([
    ...COUNTRY_ZONES,
    ...["America/Toronto", "America/Vancouver", "America/Edmonton", "America/Winnipeg", "America/Halifax", "America/St_Johns"],
    ...["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"],
    ...["America/Mexico_City", "America/Tijuana", "America/Sao_Paulo", "America/Manaus", "America/Santiago", "Europe/Lisbon", "Europe/Moscow", "Asia/Almaty"],
    ...["Australia/Sydney", "Australia/Brisbane", "Australia/Adelaide", "Australia/Perth", "Asia/Jakarta", "Asia/Makassar"],
  ]),
].sort((a, b) => zoneCity(a).localeCompare(zoneCity(b)))

/** The zones offered in the picker, by city: "Asia/Ho_Chi_Minh" is "Ho Chi Minh". */
export function zoneCity(zone: string): string {
  return zone.split("/").pop()?.replace(/_/g, " ") ?? zone
}
