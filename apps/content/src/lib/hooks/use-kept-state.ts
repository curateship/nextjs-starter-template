import * as React from "react"

/** The values kept under a name, for this tab. */
const kept = new Map<string, unknown>()

/**
 * `useState` that starts from the last value kept under `name` in this tab,
 * and keeps every change under it. A list that reads itself when it appears
 * draws what it last showed at once and reads again behind it, as `useLoad`'s
 * `remember` does, instead of a "Reading…" line every time it is opened
 * again (Tyler, 28 Nov 2026, of Promote: "when clicking on the tab, the table
 * refreshes. This doesnt happen with other tables").
 *
 * The copy lives in this tab's memory only, so a reload starts afresh, and a
 * name should carry whatever the value belongs to (the project, the network).
 */
export function useKeptState<T>(name: string, initial: T | (() => T)) {
  const [value, setValue] = React.useState<T>(() => {
    if (kept.has(name)) return kept.get(name) as T
    return typeof initial === "function" ? (initial as () => T)() : initial
  })
  React.useEffect(() => {
    kept.set(name, value)
  }, [name, value])
  return [value, setValue] as const
}
