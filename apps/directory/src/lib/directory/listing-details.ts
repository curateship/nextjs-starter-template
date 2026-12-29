export const MAX_LISTING_GALLERY_IMAGES = 12
/** A property takes more photos than a listing (task real-estate/01, Part 1), and up to six floor plans (Part 4). */
export const MAX_REAL_ESTATE_GALLERY_IMAGES = 30
export const MAX_REAL_ESTATE_FLOOR_PLANS = 6

export const LISTING_WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const

export type ListingWeekday = (typeof LISTING_WEEKDAYS)[number]
/** One stretch of a day a place is open, as 24-hour `HH:MM` times. */
export type ListingShift = { open: string; close: string }
/**
 * A day's opening: one stretch, or nothing at all when the day is closed.
 *
 * A day used to be able to carry a second stretch, for a restaurant that serves
 * lunch and then dinner. Tyler removed it on 25 Sep 2026, so a day is one pair
 * of times and a second stretch saved before then is ignored everywhere it used
 * to be read.
 */
export type ListingDayHours = ListingShift
export type ListingHours = Record<ListingWeekday, ListingDayHours | null>
export type ListingCoordinates = { latitude: number; longitude: number }

export const LISTING_WEEKDAY_LABELS: Record<ListingWeekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
}

export function blankListingHours(): ListingHours {
  return Object.fromEntries(
    LISTING_WEEKDAYS.map((day) => [day, null])
  ) as ListingHours
}

/** The first day switched on with one of its times rubbed out. A half-filled day is saved as closed. */
export function halfFilledDay(hours: ListingHours): ListingWeekday | undefined {
  return LISTING_WEEKDAYS.find((day) => {
    const shift = hours[day]
    return shift ? !(shift.open && shift.close) : false
  })
}

export function cleanListingGallery(value: unknown, max = MAX_LISTING_GALLERY_IMAGES): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const gallery: string[] = []
  for (const item of value) {
    if (typeof item !== "string") continue
    const url = item.trim().slice(0, 600)
    if (!isSafeMediaUrl(url) || seen.has(url)) continue
    seen.add(url)
    gallery.push(url)
    if (gallery.length === max) break
  }
  return gallery
}

export function cleanListingHours(value: unknown): ListingHours {
  const hours = blankListingHours()
  if (!value || typeof value !== "object" || Array.isArray(value)) return hours
  const source = value as Record<string, unknown>
  for (const day of LISTING_WEEKDAYS) {
    const shift = cleanShift(source[day])
    if (!shift) continue
    hours[day] = shift
  }
  return hours
}

/** A pair of times, or nothing. A half-filled pair is not a shift. */
function cleanShift(value: unknown): ListingShift | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const entry = value as Record<string, unknown>
  const open = cleanTime(entry.open)
  const close = cleanTime(entry.close)
  return open && close ? { open, close } : null
}

/**
 * A day's stretches: the one it has, or none when it is closed.
 *
 * Still a list rather than one value, because every caller walks a day's
 * stretches and a closed day has to come back as nothing to walk.
 */
export function listingDayShifts(
  value: ListingDayHours | null
): ListingShift[] {
  return value ? [{ open: value.open, close: value.close }] : []
}

/**
 * "11:30 AM–3 PM, 5–10 PM", which is how a day reads on the page.
 *
 * A day that opens and closes at the same minute never shuts, and "12 AM–12 AM"
 * is not how anybody says that.
 */
export function formatListingDayHours(value: ListingDayHours | null) {
  return listingDayShifts(value)
    .map((shift) =>
      shift.open === shift.close
        ? "Open 24 hours"
        : `${formatListingTime(shift.open)}–${formatListingTime(shift.close)}`
    )
    .join(", ")
}

/** A save accepts a complete valid pair or no pin at all. */
export function requireListingCoordinates(
  latitude: unknown,
  longitude: unknown
): ListingCoordinates | null {
  const bothBlank = isBlankCoordinate(latitude) && isBlankCoordinate(longitude)
  if (bothBlank) return null
  const coordinates = cleanListingCoordinates(latitude, longitude)
  if (!coordinates) {
    throw new Error(
      "Add both coordinates using numbers from -90 to 90 and -180 to 180."
    )
  }
  return coordinates
}

/** A public read treats hand-edited or incomplete database values as no pin. */
export function cleanListingCoordinates(
  latitude: unknown,
  longitude: unknown
): ListingCoordinates | null {
  const lat = numericCoordinate(latitude)
  const lng = numericCoordinate(longitude)
  if (lat === null || lng === null) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { latitude: lat, longitude: lng }
}

const NUMBER = String.raw`(-?\d+(?:\.\d+)?)`
const NUMBER_PAIR = new RegExp(`^\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*$`)
/** How a place's own spot is written inside a Google Maps link. */
const PLACE_POINT = new RegExp(`!3d${NUMBER}!4d${NUMBER}`, "g")

function googleMapsUrl(input: string): URL | null {
  const text = input.trim()
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
}

function isGoogleMapsHost(url: URL) {
  return /^(?:(?:www|maps)\.)?google\.(?:com|ca|co\.uk|com\.au|de|fr|es|it|nl|co\.jp)$/.test(url.hostname.toLowerCase())
}

/**
 * The spot in a pasted Google Maps link, or in the two numbers a right-click
 * on the map copies. Null when there is none.
 *
 * A link's "@43.77,-79.73" is only where the map was centred when it was
 * copied, so it is never used: on 21 Dec 2026 it pinned a Thornhill restaurant
 * in Brampton. The place's own spot is the "!3d…!4d…" further along. A Share
 * link has neither, and it is not followed.
 */
export function coordinatesFromGoogleMapsUrl(input: string): ListingCoordinates | null {
  const pair = input.match(NUMBER_PAIR)
  if (pair) return cleanListingCoordinates(pair[1], pair[2])

  const url = googleMapsUrl(input)
  if (!url || !isGoogleMapsHost(url)) return null

  const place = [...url.href.replace(/%21/g, "!").matchAll(PLACE_POINT)].at(-1)
  if (place) return cleanListingCoordinates(place[1], place[2])

  for (const key of ["query", "q", "destination"]) {
    const match = url.searchParams.get(key)?.match(NUMBER_PAIR)
    if (match) return cleanListingCoordinates(match[1], match[2])
  }
  return null
}

/** What to do about a paste `coordinatesFromGoogleMapsUrl` found no spot in. */
export function googleMapsLinkHelp(input: string): string {
  const url = googleMapsUrl(input)
  if (url && /^(?:maps\.app\.goo\.gl|goo\.gl|g\.page|share\.google)$/.test(url.hostname.toLowerCase())) {
    return "A Share link doesn't say where the place is. Open it, then copy the link from the browser's address bar."
  }
  if (url && isGoogleMapsHost(url)) {
    return "This link doesn't say where the place is. Open it, click the place, then copy the link from the browser's address bar."
  }
  return "This isn't a Google Maps link. Open the place in Google Maps, then copy the link from the browser's address bar."
}

/** Google Maps with a marker on the spot, to check a pin by eye. */
export function googleMapsPointUrl(coordinates: ListingCoordinates) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${coordinates.latitude},${coordinates.longitude}`)}`
}

export function googleMapsDirectionsUrl(coordinates: ListingCoordinates) {
  const destination = `${coordinates.latitude},${coordinates.longitude}`
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`
}

export function formatListingTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number)
  const date = new Date(2000, 0, 1, hours, minutes)
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: minutes ? "2-digit" : undefined,
  }).format(date)
}

/**
 * The day, the day before and the time of day in a site's wall-clock reading,
 * like "2026-10-20T01:30" from `wallClockAt`.
 *
 * The day before is part of the answer because a bar open from 8pm to 2am is
 * open at 1:30 on Tuesday on Monday's hours. "Open now" on the browse page
 * asks the database the same two questions `listingHoursStatus` asks below.
 */
export function wallClockWeekdays(wallClock: string): {
  today: ListingWeekday
  yesterday: ListingWeekday
  time: string
} {
  const [date = "", time = "00:00"] = wallClock.split("T")
  // Read as a date in UTC, which only names the weekday and so cannot be
  // moved a day by the server's own time zone.
  const sundayFirst = new Date(`${date}T00:00:00Z`).getUTCDay()
  const index = (sundayFirst + 6) % 7
  return {
    today: LISTING_WEEKDAYS[index]!,
    yesterday: LISTING_WEEKDAYS[(index + 6) % 7]!,
    time: time.slice(0, 5),
  }
}

/**
 * "Open now · closes 10 PM", at the moment a clock on the site's own wall
 * reads, like "2026-10-20T01:30" from `wallClockAt`. Never the reader's clock:
 * a visitor in London asks whether the place is open in Toronto.
 */
export function listingHoursStatus(hours: ListingHours, wallClock: string) {
  const { today: day, time } = wallClockWeekdays(wallClock)
  const dayIndex = LISTING_WEEKDAYS.indexOf(day)
  const minutes = minutesFor(time)
  // Yesterday's last stretch can still be running: a bar that opens at 8pm and
  // closes at 2am is open at one in the morning on the following day's page.
  const ranPastMidnight = listingDayShifts(
    hours[LISTING_WEEKDAYS[(dayIndex + 6) % 7]!]
  ).find(
    (shift) =>
      minutesFor(shift.open) >= minutesFor(shift.close) &&
      minutes < minutesFor(shift.close)
  )
  if (ranPastMidnight) {
    return ranPastMidnight.open === ranPastMidnight.close
      ? "Open now · all day"
      : `Open now · closes ${formatListingTime(ranPastMidnight.close)}`
  }

  const today = hours[day]
  if (!today) return closedUntil("Closed today", hours, dayIndex)
  const shifts = listingDayShifts(today)
  const openNow = shifts.find((shift) => {
    const open = minutesFor(shift.open)
    const close = minutesFor(shift.close)
    return open < close
      ? minutes >= open && minutes < close
      : minutes >= open || minutes < close
  })
  if (openNow) {
    return openNow.open === openNow.close
      ? "Open now · all day"
      : `Open now · closes ${formatListingTime(openNow.close)}`
  }

  // Closed, the useful sentence is when they open: later today before opening
  // time, or the next day with hours once today's are over.
  const next = shifts.find((shift) => minutesFor(shift.open) > minutes)
  if (next) return `Closed now · opens ${formatListingTime(next.open)}`
  return closedUntil("Closed now", hours, dayIndex)
}

/**
 * "Closed now · opens tomorrow 12 PM", or "· opens Sat 12 PM" further off,
 * naming the next day with hours after today. A week with no hours at all
 * leaves the first words alone.
 */
function closedUntil(
  words: string,
  hours: ListingHours,
  dayIndex: number
): string {
  for (let ahead = 1; ahead <= 7; ahead += 1) {
    const day = LISTING_WEEKDAYS[(dayIndex + ahead) % 7]!
    const [first] = listingDayShifts(hours[day])
    if (!first) continue
    const when = ahead === 1 ? "tomorrow" : LISTING_WEEKDAY_LABELS[day].slice(0, 3)
    return `${words} · opens ${when} ${formatListingTime(first.open)}`
  }
  return words
}

/**
 * A picture address a page may point at: a same-site path or an http(s) URL.
 * Shared with the custom-field cleaner so a photo field and the gallery agree
 * on what counts as a picture rather than each deciding for itself.
 */
export function isSafeMediaUrl(value: string) {
  if (!value) return false
  if (value.startsWith("/") && !value.startsWith("//")) return true
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

function cleanTime(value: unknown) {
  if (typeof value !== "string") return null
  const time = value.trim()
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null
}

function numericCoordinate(value: unknown) {
  if (isBlankCoordinate(value)) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function isBlankCoordinate(value: unknown) {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  )
}

function minutesFor(value: string) {
  const [hours, minutes] = value.split(":").map(Number)
  return hours * 60 + minutes
}
