import * as React from "react"

/** The lists whose New form the left panel's + opens. */
export type NewOnProjects = "projects" | "accounts" | "flow"

// The + sits on pages that don't draw the list, such as a project's own, so what it asked for is kept here until the list shows.
let asked: NewOnProjects | null = null
const listeners = new Set<() => void>()

/** Opens this list's New form, now or as soon as the list shows. Null shuts it. */
export function startNew(list: NewOnProjects | null) {
  asked = list
  for (const tell of listeners) tell()
}

/** Whether a list's New form is open, and opening or shutting it. */
export function useStartNew(list: NewOnProjects): [boolean, (open: boolean) => void] {
  const open = React.useSyncExternalStore(
    (tell) => {
      listeners.add(tell)
      return () => void listeners.delete(tell)
    },
    () => asked === list,
    () => false
  )
  // A list left with its form open opens shut next time.
  React.useEffect(
    () => () => {
      if (asked === list) asked = null
    },
    [list]
  )
  return [open, React.useCallback((next: boolean) => startNew(next ? list : null), [list])]
}
