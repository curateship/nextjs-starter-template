/**
 * The City tracker places a visitor opened last, kept in their own browser and
 * never on the server (task city-tracker/01, Part 38). It is the listings'
 * list in `lib/directory/recently-viewed.ts` with a key of its own.
 *
 * Every site has an address of its own, so one site's list is never read on
 * another, and the server checks each id against the visited site as well. A
 * private window or a full store throws, and the answer then is an empty list.
 */

const KEY = "city-tracker-recently-viewed"

/** How many opened places the browser remembers, and how many the row draws. */
export const RECENT_PLACES_KEPT = 8
export const RECENT_PLACES_SHOWN = 4

/** A place's id is a 36-character UUID. Anything else in storage is ignored. */
const PLACE_ID = /^[\w-]{1,36}$/

export function readRecentPlaces(): string[] {
  try {
    const held: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(held)
      ? [...new Set(held.filter((id): id is string => typeof id === "string" && PLACE_ID.test(id)))].slice(0, RECENT_PLACES_KEPT)
      : []
  } catch {
    return []
  }
}

/** Puts a place at the front, dropping its older spot and the oldest past eight. */
export function rememberPlace(id: string) {
  if (!PLACE_ID.test(id)) return
  try {
    const kept = [id, ...readRecentPlaces().filter((each) => each !== id)].slice(0, RECENT_PLACES_KEPT)
    window.localStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Full or blocked. The list keeps what it had.
  }
}

export function clearRecentPlaces() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Blocked, so there was nothing to clear.
  }
}
