import { COMPARE_MOST } from "@/lib/real-estate/real-estate-compare"
import type { Deal } from "@/lib/real-estate/real-estate-fields"

/**
 * The two lists a visitor's browser keeps about properties (task
 * real-estate/01, Parts 27 and 29): the ones opened last, and the ones ticked
 * to compare. No account, and nothing is stored on the server.
 *
 * Kept in localStorage, which belongs to one address, and every site has an
 * address of its own, so one site's lists are never read on another. The
 * server checks each id against the visited site as well. Every read and
 * write is wrapped: a private window, a blocked site or a full store throws,
 * and the answer then is an empty list.
 */

const RECENT_KEY = "real-estate-recently-viewed"
const COMPARE_KEY = "real-estate-compare"

/** How many opened properties the browser remembers, and how many the row draws. */
export const RECENT_REAL_ESTATE_KEPT = 8
export const RECENT_REAL_ESTATE_SHOWN = 3

/** A property's id is a 36-character UUID. Anything else in storage is ignored. */
const PROPERTY_ID = /^[\w-]{1,36}$/

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function readJson(key: string): unknown {
  try {
    const raw = storage()?.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown | null) {
  try {
    if (value === null) storage()?.removeItem(key)
    else storage()?.setItem(key, JSON.stringify(value))
  } catch {
    // Full or blocked. The list simply keeps what it had.
  }
}

const idsOf = (value: unknown, most: number) =>
  Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === "string" && PROPERTY_ID.test(id)))].slice(0, most)
    : []

// ---------------------------------------------------------------------------
// Recently viewed
// ---------------------------------------------------------------------------

/** The properties opened last, newest first. */
export function readRecentRealEstate(): string[] {
  return idsOf(readJson(RECENT_KEY), RECENT_REAL_ESTATE_KEPT)
}

/** Puts a property at the front, dropping its older place and the oldest past eight. */
export function rememberRealEstate(id: string) {
  if (!PROPERTY_ID.test(id)) return
  write(RECENT_KEY, [id, ...readRecentRealEstate().filter((each) => each !== id)].slice(0, RECENT_REAL_ESTATE_KEPT))
}

export function clearRecentRealEstate() {
  write(RECENT_KEY, null)
}

// ---------------------------------------------------------------------------
// Compare
// ---------------------------------------------------------------------------

/** What is ticked to compare: one tab's properties, never a mix of the two. */
export type CompareList = { deal: Deal; ids: string[] }

const EMPTY: CompareList = { deal: "sale", ids: [] }

// The list as text and as a value, so the same text always gives back the
// same object. `useSyncExternalStore` reads it on every render and needs
// that, or it would render again forever.
let lastText: string | null = null
let lastList: CompareList = EMPTY

function parseCompare(text: string | null): CompareList {
  if (!text) return EMPTY
  try {
    const value: unknown = JSON.parse(text)
    if (!value || typeof value !== "object") return EMPTY
    const { deal, ids } = value as { deal?: unknown; ids?: unknown }
    const kept = idsOf(ids, COMPARE_MOST)
    return kept.length ? { deal: deal === "rent" ? "rent" : "sale", ids: kept } : EMPTY
  } catch {
    return EMPTY
  }
}

export function readCompareList(): CompareList {
  let text: string | null = null
  try {
    text = storage()?.getItem(COMPARE_KEY) ?? null
  } catch {
    text = null
  }
  if (text !== lastText) {
    lastText = text
    lastList = parseCompare(text)
  }
  return lastList
}

/** What a server render and the first browser render both see: nothing ticked. */
export const emptyCompareList = () => EMPTY

const listeners = new Set<() => void>()

/** Tells every Compare tick and the bar on the page that the list changed. */
export function subscribeToCompare(listener: () => void) {
  listeners.add(listener)
  // Another tab of the same site changed it.
  const onStorage = (event: StorageEvent) => {
    if (event.key === COMPARE_KEY || event.key === null) listener()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

function saveCompare(list: CompareList) {
  write(COMPARE_KEY, list.ids.length ? list : null)
  for (const listener of listeners) listener()
}

/**
 * What ticking a property would do: add it, take it off, or need an answer
 * first. A full list refuses a fifth, and a property from the other tab asks
 * to start again, because a sale and a rental are never compared.
 */
export function compareTickOutcome(list: CompareList, property: { id: string; deal: Deal }) {
  if (list.ids.includes(property.id)) return "remove" as const
  if (list.ids.length && list.deal !== property.deal) return "other-tab" as const
  if (list.ids.length >= COMPARE_MOST) return "full" as const
  return "add" as const
}

export function addToCompare(property: { id: string; deal: Deal }) {
  const list = readCompareList()
  if (list.ids.includes(property.id) || list.ids.length >= COMPARE_MOST) return
  saveCompare({ deal: property.deal, ids: [...(list.deal === property.deal ? list.ids : []), property.id] })
}

export function removeFromCompare(id: string) {
  const list = readCompareList()
  saveCompare({ deal: list.deal, ids: list.ids.filter((each) => each !== id) })
}

/** Starts a new comparison with one property, when it is from the other tab. */
export function startCompareWith(property: { id: string; deal: Deal }) {
  saveCompare({ deal: property.deal, ids: [property.id] })
}

export function clearCompare() {
  saveCompare(EMPTY)
}
