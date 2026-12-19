import * as React from "react"
import { useRouter, useRouterState } from "@tanstack/react-router"

/**
 * Small values this browser keeps for a person between visits: a window's
 * last picks, a half-typed box, the place a panel was left at
 * (`workspace/docs/coming-back.md`; Tyler, 7 Dec 2026: "do the same for every
 * pages in projects dashboard").
 *
 * - **One key per person.** Signing out does not empty storage, so the key
 *   names the signed-in person ("guest" for a guest from Project), and the
 *   next person on the same browser starts afresh.
 * - **Read without a flash or a mismatch.** The page is drawn on the server
 *   too, which has no storage, so the first draw uses the start value and the
 *   kept one follows before anything is painted (`useSyncExternalStore`).
 * - **A value that no longer reads** (an old shape, a hand edit) is ignored
 *   and the start value stands. Blocked storage forgets quietly.
 * - **Typing is cleared once it is used**: the caller calls `forget` after a
 *   send or a save, so the box opens empty next time.
 */

type KeptStore = "local" | "session"

const listeners = new Set<() => void>()

function storageOf(store: KeptStore): Storage | null {
  try {
    if (typeof window === "undefined") return null
    return store === "session" ? window.sessionStorage : window.localStorage
  } catch {
    return null
  }
}

function tell() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

/** The full key: what is kept, whose, and what it belongs to (a video, a project). */
export function keptKey(name: string, owner: string, ...scope: Array<string | null | undefined>) {
  return ["content-kept", name, owner, ...scope.filter((part): part is string => Boolean(part))].join(":")
}

function readKeptRaw(key: string, store: KeptStore = "local"): string | null {
  try {
    return storageOf(store)?.getItem(key) ?? null
  } catch {
    return null
  }
}

/** The kept value, or undefined when there is none or it no longer reads. */
export function readKept<T>(key: string, check: (value: unknown) => value is T, store: KeptStore = "local"): T | undefined {
  const raw = readKeptRaw(key, store)
  if (raw === null) return undefined
  try {
    const value: unknown = JSON.parse(raw)
    return check(value) ? value : undefined
  } catch {
    return undefined
  }
}

export function writeKept(key: string, value: unknown, store: KeptStore = "local") {
  try {
    storageOf(store)?.setItem(key, JSON.stringify(value))
  } catch {
    // Full or blocked: the value is simply not kept.
  }
  tell()
}

export function forgetKept(key: string, store: KeptStore = "local") {
  try {
    storageOf(store)?.removeItem(key)
  } catch {
    // Blocked: nothing was kept either.
  }
  tell()
}

/**
 * The signed-in person's id, read from the signed-in area's data without
 * needing to sit under it: a guest's editor is outside it and gets "guest".
 * Read, not watched: the person only changes by signing in or out, which
 * leaves every page that keeps anything. A window drawn with no router, as a
 * test draws one, has nobody signed in.
 */
export function useKeptOwner(): string {
  const router = useRouter({ warn: false })
  const shell = router?.state?.matches.find((match) => match.routeId === "/_authenticated")?.loaderData as
    | { user?: { id?: string } }
    | undefined
  return shell?.user?.id ?? "guest"
}

/** The page's path, for a value kept per page: inside a project it names the project. */
export function useKeptPath(): string {
  return useRouterState({ select: (state) => state.location.pathname })
}

/**
 * State kept under `key` (null keeps nothing, for a value with nothing to
 * belong to yet). Returns the value, a setter that keeps the next value, and
 * `forget`, which drops the kept one so the start value shows again.
 */
export function useKept<T>(
  key: string | null,
  start: T,
  check: (value: unknown) => value is T,
  store: KeptStore = "local"
): [T, (next: T | ((previous: T) => T)) => void, () => void] {
  const raw = React.useSyncExternalStore(
    subscribe,
    () => (key ? readKeptRaw(key, store) : null),
    () => null
  )
  // The start value as first given, so a caller passing a fresh literal each
  // render does not make the value change identity every time.
  const [first] = React.useState(start)
  const value = React.useMemo(() => {
    if (raw === null) return first
    try {
      const parsed: unknown = JSON.parse(raw)
      return check(parsed) ? parsed : first
    } catch {
      return first
    }
    // `check` is a guard that never changes what it accepts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, first])
  const set = React.useCallback(
    (next: T | ((previous: T) => T)) => {
      if (!key) return
      const resolved =
        typeof next === "function" ? (next as (previous: T) => T)(readKept(key, check, store) ?? first) : next
      writeKept(key, resolved, store)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, store, first]
  )
  const forget = React.useCallback(() => {
    if (key) forgetKept(key, store)
  }, [key, store])
  return [value, set, forget]
}

export const isString = (value: unknown): value is string => typeof value === "string"
export const isBoolean = (value: unknown): value is boolean => typeof value === "boolean"
export const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
export const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((each) => typeof each === "string")

/** A guard for one of a fixed list of strings. */
export function oneOf<T extends string>(allowed: readonly T[]) {
  return (value: unknown): value is T => typeof value === "string" && (allowed as readonly string[]).includes(value)
}

/** A guard for a small record whose named fields are all text, or null for none. */
export function textFieldsOrNull<K extends string>(names: readonly K[]) {
  return (value: unknown): value is Record<K, string> | null =>
    value === null ||
    (typeof value === "object" && names.every((name) => typeof (value as Record<string, unknown>)[name] === "string"))
}
