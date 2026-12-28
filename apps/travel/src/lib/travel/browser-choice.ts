import * as React from "react"

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab of this browser changed it.
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

/**
 * A choice this browser remembers that many places on a page read at once, so
 * they all change together. `useRememberedChoice` is for one that a single
 * place holds. The server has none, and the first render on the page agrees.
 */
export function useBrowserChoice(key: string) {
  return React.useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key),
    () => null
  )
}

export function setBrowserChoice(key: string, value: string) {
  window.localStorage.setItem(key, value)
  for (const listener of listeners) listener()
}
