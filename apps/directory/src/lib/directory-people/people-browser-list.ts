/**
 * The people a visitor opened last, kept in their own browser and never on the
 * server (task people/01, Part 36). It is the listings' list in
 * `lib/directory/recently-viewed.ts` with a key of its own.
 *
 * Every site has an address of its own, so one site's list is never read on
 * another, and the server checks each id against the visited site as well. A
 * private window or a full store throws, and the answer then is an empty list.
 */

const KEY = "people-recently-viewed"

/** How many opened people the browser remembers, and how many the row draws. */
export const RECENT_PEOPLE_KEPT = 8
export const RECENT_PEOPLE_SHOWN = 4

/** A person's id is a 36-character UUID. Anything else in storage is ignored. */
const PERSON_ID = /^[\w-]{1,36}$/

export function readRecentPeople(): string[] {
  try {
    const held: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(held)
      ? [...new Set(held.filter((id): id is string => typeof id === "string" && PERSON_ID.test(id)))].slice(0, RECENT_PEOPLE_KEPT)
      : []
  } catch {
    return []
  }
}

/** Puts somebody at the front, dropping their older place and the oldest past eight. */
export function rememberPerson(id: string) {
  if (!PERSON_ID.test(id)) return
  try {
    const kept = [id, ...readRecentPeople().filter((each) => each !== id)].slice(0, RECENT_PEOPLE_KEPT)
    window.localStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Full or blocked. The list keeps what it had.
  }
}

export function clearRecentPeople() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Blocked, so there was nothing to clear.
  }
}
