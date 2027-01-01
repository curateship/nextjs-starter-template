import * as React from "react"

const listeners = new Set<() => void>()
let round = 0

/** Said after a type is added, changed, moved or removed, so what shows types reads them again. */
export function typesChanged() {
  round += 1
  for (const listener of listeners) listener()
}

const listen = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/**
 * Goes up each time the person's activity types change. They are changed in
 * the left panel's ⋮, beside the widgets, places and open trip that draw them,
 * so each of those puts this in its `useLoad` keys.
 */
export function useTypesRound() {
  return React.useSyncExternalStore(listen, () => round, () => 0)
}
