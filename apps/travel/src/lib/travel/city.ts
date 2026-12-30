import { z } from "zod"

import { countryCodeOf, countryName, plainText } from "@/lib/travel/countries"
import type { Place } from "@/lib/travel/rules"

/**
 * The city a place is in (Travel features 11, part 2; Tyler, 29 Dec 2026: "a
 * place should have its city recorded so a trip's places list should only show
 * places within that city so this would be automatic"). Client-safe, and it
 * asks nothing of the network: a city comes from Google's own answer when a
 * place has one, and from its address otherwise.
 */
export type City = { name: string; /** Two letters, or null when nothing says. */ country: string | null }

/** A city Google gave with a place, on its way back from the browser to be saved. */
export const citySchema = z.object({ name: z.string().trim().min(1).max(120), country: z.string().length(2).nullable() })

/** What an activity and a saved place keep of their city. */
export type CityRecord = { city: string | null; cityCountry: string | null; cityFor: string | null; cityByHand: boolean }

/** A record that keeps no city of its own, such as a repeat's: it is read from the address each time. */
export const NO_CITY: CityRecord = { city: null, cityCountry: null, cityFor: null, cityByHand: false }

/** A country as an address names it: its code, or null for a name no country has, and its name to show. */
export type Country = { code: string | null; name: string }

/** Countries that are one city, which an address names once. */
const CITY_STATES = new Set(["SG", "HK", "MO", "MC", "VA", "GI"])

/** New York's boroughs, which its addresses name in place of the city. */
const NEW_YORK = new Set(["manhattan", "brooklyn", "queens", "bronx", "the bronx", "staten island"])

/** Letters alone that short are a state or a province, such as "ON" or "NY". */
const isCode = (word: string | undefined) => word !== undefined && /^[A-Z]{2,3}$/.test(word)

/** States and provinces written out, for a destination such as "Austin, Texas". Georgia is a country too, so the trip's saved country decides it. */
const STATES = new Set(
  (
    "alabama alaska arizona arkansas california colorado connecticut delaware florida georgia hawaii idaho illinois indiana iowa " +
    "kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada " +
    "ohio oklahoma oregon pennsylvania tennessee texas utah vermont virginia washington wisconsin wyoming " +
    "alberta manitoba ontario quebec saskatchewan nunavut yukon queensland tasmania"
  ).split(" ")
)
for (const state of [
  "new hampshire", "new jersey", "new mexico", "new york", "north carolina", "north dakota", "rhode island", "south carolina",
  "south dakota", "west virginia", "british columbia", "new brunswick", "nova scotia", "prince edward island",
  "newfoundland and labrador", "new south wales", "south australia", "western australia", "victoria",
])
  STATES.add(state)

const partsOf = (text: string | null | undefined) =>
  (text ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)

/**
 * The town in one part of an address, without the postcode or the state
 * around it: "75001 Paris", "Tokyo 111-0032", "London SW1A 1AA" and "Sydney
 * NSW 2000" keep their town, and "ON M5V 3L9" or "603-8361" has none.
 */
function townOf(part: string) {
  const words = part.split(/\s+/)
  const hasDigit = (word: string | undefined) => word !== undefined && /\d/.test(word)
  while (hasDigit(words.at(-1))) words.pop()
  if (isCode(words.at(-1))) words.pop()
  if (words.at(-1) === "-") words.pop()
  if (hasDigit(words[0])) {
    while (hasDigit(words[0])) words.shift()
    // The Dutch "1012 AB Amsterdam".
    if (words.length > 1 && isCode(words[0])) words.shift()
  }
  return words.join(" ") || null
}

const isWard = (part: string) => /\b(ward|ku)$/i.test(part)
/** A temple, a station and the like in front of the city, which a typed address often starts with: "Nanzen-ji, Kyoto". */
const isLandmark = (part: string) => /-(ji|dera|in|gu|jo)$|\b(temple|shrine|station|castle|market|park|airport|hotel)$/i.test(part)
const isDistrict = (part: string) => /\b(district|gun)$/i.test(part)

/**
 * The city in a Japanese address, its parts from the smallest to the
 * prefecture. All of Tokyo's prefecture is Tokyo, so Shibuya and Mitaka are.
 * Elsewhere it is the town before the prefecture, unless that is a ward, a
 * landmark or a street, when the prefecture's part is the city itself: Kyoto and Osaka.
 */
function japaneseCity(parts: readonly string[]) {
  const named = parts.map((part) => ({ part, town: townOf(part) })).filter(({ town }) => town)
  const prefecture = named.at(-1)?.town
  if (!prefecture) return null
  if (plainText(prefecture) === "tokyo") return "Tokyo"
  const before = named.slice(0, -1).filter(({ part }) => !isDistrict(part)).at(-1)
  if (!before || isWard(before.part) || isLandmark(before.part) || /\d/.test(before.part)) return prefecture
  return before.town!.replace(/ City$/, "")
}

/**
 * Where an address is, read from its end: "1-1 Asakusa, Taito City, Tokyo,
 * Japan" is Japan, in Tokyo. Google writes the country last, except in the
 * Japanese order, where it is first and a 〒 postcode follows. A place typed
 * with no commas, or none at all, says nothing, and the Countries widget
 * says how many those are rather than guessing.
 */
export function whereFromAddress(address: string | null | undefined): { country: string; city: string | null } | null {
  const parts = partsOf(address)
  if (parts.length < 2) return null
  // "Japan, 〒321-1431 Tochigi, Nikko, Sannai, 2301": the prefecture, then down to the street.
  if (parts[1].startsWith("〒")) return { country: parts[0], city: japaneseCity([parts[2] ?? "", parts[1]].filter(Boolean)) }
  const last = parts[parts.length - 1]
  // "Singapore 018956": the country is the city too.
  const country = last.replace(/\s+\d+$/, "")
  // "ON M5V 3L9", "NY 10001" or "10117 Berlin": Google left the country off.
  if (/\d/.test(country) || (country !== last && /\b[A-Z]{2,3}$/.test(country))) return null
  const code = countryCodeOf(country)
  if (code && CITY_STATES.has(code)) return { country, city: countryName(code) }
  if (country !== last) return { country, city: null }
  if (code === "JP") return { country, city: japaneseCity(parts.slice(0, -1)) }
  // With no country at the end, as in "6121 Mayfield Rd Unit 22, Brampton ON", a part with a number is the street.
  const beside = code || !/\d/.test(parts[parts.length - 2]) ? townOf(parts[parts.length - 2]) : null
  if (beside) return { country, city: code === "US" && NEW_YORK.has(plainText(beside)) ? "New York" : beside }
  // A postcode or a state on its own: the town is the part before, unless that is a street with its number.
  const before = parts[parts.length - 3]
  const town = before && !/\d/.test(before) ? townOf(before) : null
  return { country, city: town && code === "US" && NEW_YORK.has(plainText(town)) ? "New York" : town }
}

/**
 * The country and city of an address, "日本" and "Japan" being one country
 * (Travel features 8, part 1). A name no country has keeps its spelling.
 */
export function countryAt(address: string | null | undefined): (Country & { city: string | null }) | null {
  const where = whereFromAddress(address)
  if (!where) return null
  const code = countryCodeOf(where.country)
  return { code, name: code ? countryName(code) : where.country, city: where.city }
}

/** The city an address names, or null. */
export function cityAt(address: string | null | undefined): City | null {
  const where = countryAt(address)
  return where?.city ? { name: where.city, country: where.code } : null
}

/** One piece of an address as Google splits it. */
export type AddressPart = { longText?: string; shortText?: string; types?: string[] }

/** The city in Google's own split of an address, by the same rules, or null when it names none. */
export function cityFromParts(parts: readonly AddressPart[] | undefined): City | null {
  const find = (type: string) => parts?.find((part) => part.types?.includes(type))
  const text = (type: string) => find(type)?.longText?.trim() || null
  const short = find("country")?.shortText?.toUpperCase() ?? ""
  const country = /^[A-Z]{2}$/.test(short) ? short : null
  const named = (name: string | null) => (name ? { name: name.slice(0, 120), country } : null)
  if (country && CITY_STATES.has(country)) return named(countryName(country))
  if (country === "JP") {
    if (/^tokyo\b/.test(plainText(text("administrative_area_level_1") ?? ""))) return named("Tokyo")
    return named(text("locality")?.replace(/ City$/, "") ?? null)
  }
  const borough = text("sublocality_level_1") ?? text("locality")
  if (country === "US" && borough && NEW_YORK.has(plainText(borough))) return named("New York")
  // Google puts the part of London a place is in under locality, and London itself under the postal town.
  return named(country === "GB" ? (text("postal_town") ?? text("locality")) : (text("locality") ?? text("postal_town")))
}

/** What to keep of a place's city: Google's own answer when it gave one, else the one its address names. */
export function cityFields(place: Pick<Place, "address"> | null, found?: City | null): CityRecord {
  const address = place?.address || null
  const city = found ?? cityAt(address)
  return { city: city?.name ?? null, cityCountry: city?.country ?? null, cityFor: address, cityByHand: false }
}

/** What to keep of a city typed by hand. "Kyoto, Japan" names its country; "Kyoto" takes the address's. Emptied, the address says again. */
export function cityTyped(typed: string | null, place: Pick<Place, "address"> | null): CityRecord {
  const words = typed?.trim() ?? ""
  if (!words) return cityFields(place)
  const country = countryAt(place?.address)?.code ?? null
  const city = cityInWords(words, country) ?? { name: words, country }
  return { city: city.name.slice(0, 120), cityCountry: city.country, cityFor: place?.address || null, cityByHand: true }
}

/** The four columns of a record, for a copy that keeps its city. */
export const cityRecordOf = ({ city, cityCountry, cityFor, cityByHand }: CityRecord): CityRecord => ({ city, cityCountry, cityFor, cityByHand })

/**
 * The city of a card or a saved place. One typed by hand is always it, and a
 * recorded one while the address it was read from is still the place's.
 * Otherwise the address is read here, so a list is right before older places
 * have had theirs recorded.
 */
export function cityOf(card: CityRecord & { place: Pick<Place, "address"> | null }): City | null {
  const address = card.place?.address || null
  if (!card.cityByHand && card.cityFor !== address) return cityAt(address)
  return card.city ? { name: card.city, country: card.cityCountry } : null
}

/** The country and city of a card or a saved place, for the Countries widget and Places' By country. */
export function whereIs(card: CityRecord & { place: Pick<Place, "address"> | null }): (Country & { city: string | null }) | null {
  const where = countryAt(card.place?.address)
  const city = cityOf(card)
  if (city?.country) return { code: city.country, name: countryName(city.country), city: city.name }
  return where && { ...where, city: city?.name ?? null }
}

/** A city's name as two are compared: no capitals, accents or spaces, and no "City" at its end, so "New York City" is New York. */
export const cityNameKey = (name: string) =>
  plainText(name)
    .replace(/ city$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")

/** Whether two cities are one: the same name, in the same country when both say theirs. */
export function sameCity(a: City, b: City) {
  return cityNameKey(a.name) === cityNameKey(b.name) && (!a.country || !b.country || a.country === b.country)
}

/**
 * The one city some words name, such as a trip's destination: "Tokyo, Japan"
 * and "Austin, TX" are the part before the country or the state, and "Kyoto"
 * is itself, in the country given. A country, or several cities, is none.
 */
export function cityInWords(words: string | null | undefined, country: string | null): City | null {
  let parts = partsOf(words)
  if (!parts.length) return null
  const lastCode = countryCodeOf(parts.at(-1))
  if (parts.length === 1) {
    if (lastCode) return CITY_STATES.has(lastCode) ? { name: countryName(lastCode), country: lastCode } : null
    return severalNames(parts[0]) ? null : { name: parts[0], country }
  }
  // "Atlanta, Georgia" is in the US when the trip's own country says so.
  const isState = STATES.has(plainText(parts.at(-1)!)) && country !== null && country !== lastCode
  if (lastCode && !isState) {
    if (CITY_STATES.has(lastCode)) return { name: countryName(lastCode), country: lastCode }
    parts = parts.slice(0, -1)
    if (parts.some(severalNames)) return null
    if (lastCode === "JP") {
      const name = japaneseCity(parts)
      return name ? { name, country: lastCode } : null
    }
    if (parts.length > 1 && (isCode(parts.at(-1)) || STATES.has(plainText(parts.at(-1)!)))) parts = parts.slice(0, -1)
    return nameOf(parts.at(-1)!, lastCode)
  }
  // Several names with no country or state after them are several cities, not one.
  if (!isCode(parts.at(-1)) && !STATES.has(plainText(parts.at(-1)!))) return null
  parts = parts.slice(0, -1)
  return parts.length === 1 && !severalNames(parts[0]) ? nameOf(parts[0], country) : null
}

const severalNames = (part: string) => /\s(and|to|then|&|\+)\s|[/&+]/i.test(part)

function nameOf(part: string, country: string | null): City | null {
  const name = townOf(part)
  if (!name) return null
  return { name: NEW_YORK.has(plainText(name)) && (country === "US" || country === null) ? "New York" : name, country }
}
