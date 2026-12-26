import { useNavigate } from "@tanstack/react-router"

import { rowAfter } from "@/lib/travel/trips-lists"

/**
 * Opens the next row when a change the person made takes the open one out of
 * the list, on the Trips table and in Places (Travel polish 7, part 18).
 * Without it the first-row rule sends every Delete back to the top. Call it
 * once the change is in and wait for it before the list is read again. It
 * does nothing when something else is open by then.
 */
export function useOpenNext(order: readonly string[], shown: readonly string[]) {
  const navigate = useNavigate()
  return async (gone: readonly string[]) => {
    const left = new Set(gone)
    const next = left.size ? rowAfter(order, left, new Set(shown)) : undefined
    if (!next) return
    await navigate({
      to: ".",
      search: (was: Record<string, unknown>) => (left.has(String(was.open)) ? { ...was, open: next } : was),
      replace: true,
    })
  }
}
