import * as React from "react"

const listeners = new Set<() => void>()
/** What was chosen on this visit, which still holds when the browser won't store it. */
const held = new Map<string, string>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab of this browser changed it.
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

function read(key: string) {
  try {
    return window.localStorage.getItem(key) ?? held.get(key) ?? null
  } catch {
    return held.get(key) ?? null
  }
}

function readAs<Layout extends object>(stored: string | null, start: Layout): Layout {
  try {
    const saved = Object(JSON.parse(stored ?? "{}")) as Record<string, unknown>
    const kept = Object.entries(start).map(([key, value]) => {
      const mine = saved[key]
      const fits = Array.isArray(value) ? Array.isArray(mine) && mine.every((item) => typeof item === "string") : typeof mine === typeof value
      return [key, fits ? mine : value]
    })
    return Object.fromEntries(kept) as Layout
  } catch {
    return start
  }
}

/**
 * How something is laid out in this browser: yes or no answers and lists of
 * names, kept under one key and read by every part of the page at once. The
 * server and the first drawing have only `start`, so `ready` says when the
 * saved ones are in. `start` is made once, outside the component.
 */
export function useBrowserLayout<Layout extends object>(key: string, start: Layout) {
  const ready = React.useSyncExternalStore(subscribe, () => true, () => false)
  const stored = React.useSyncExternalStore(subscribe, () => read(key), () => null)
  const layout = React.useMemo(() => readAs(stored, start), [start, stored])
  const change = (next: Partial<Layout>) => {
    const text = JSON.stringify({ ...readAs(read(key), start), ...next })
    held.set(key, text)
    try {
      window.localStorage.setItem(key, text)
    } catch {
      // Storage is blocked; `held` has it for this visit.
    }
    for (const listener of listeners) listener()
  }
  return { layout, change, ready }
}

const PHONE = "(max-width: 639px)"

function watchPhone(onChange: () => void) {
  const media = window.matchMedia(PHONE)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

/** Whether the window is phone-narrow, under 640px. The server can't know, so it draws the wider page. */
export function usePhone() {
  return React.useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false)
}
