import * as React from "react"
import { getRouteApi } from "@tanstack/react-router"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { NO_TASK_FILTERS, hasTaskFilters, readTaskFilters, type TaskFilters } from "@/lib/project/task-filters"

const authenticatedRoute = getRouteApi("/_authenticated")

/**
 * A list's filters, back as this person left them in this browser (Shell look,
 * part 14). They still live in the address, so a link keeps its own: only an
 * address with no filter of its own takes the kept ones, once, on arrival. The
 * words typed in the search are not kept, since a list that opens half empty
 * for a word typed last week reads as tasks gone missing.
 *
 * Returns the setter to use in place of `onFilters`.
 */
export function useKeptFilters({
  storageKey,
  filters,
  onFilters,
}: {
  storageKey: string
  /** The address's, and nothing else. */
  filters: TaskFilters
  onFilters: (patch: Partial<TaskFilters>) => void
}) {
  const { user } = authenticatedRoute.useLoaderData()
  const key = `${storageKey}:${user.id}`
  const kept = React.useRef<TaskFilters | null>(null)
  const bare = React.useEffectEvent(() => !hasTaskFilters(filters))
  const apply = React.useEffectEvent((next: TaskFilters) => onFilters({ ...NO_TASK_FILTERS, ...next }))

  // Read before a saved view can open itself on arrival, and put in after it:
  // what was on screen last wins over the view it started from.
  useEffectBeforePaint(() => {
    kept.current = bare() ? read(key) : null
  }, [key])
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      if (kept.current) apply(kept.current)
      kept.current = null
    })
    return () => window.clearTimeout(timer)
  }, [key])

  return (patch: Partial<TaskFilters>) => {
    write(key, { ...filters, ...patch })
    onFilters(patch)
  }
}

function read(key: string): TaskFilters | null {
  try {
    const filters = readTaskFilters(JSON.parse(localStorage.getItem(key) ?? "{}"))
    return hasTaskFilters(filters) ? filters : null
  } catch {
    return null
  }
}

function write(key: string, { q: _q, ...filters }: TaskFilters) {
  try {
    if (hasTaskFilters(filters)) localStorage.setItem(key, JSON.stringify(filters))
    else localStorage.removeItem(key)
  } catch {
    // Storage may be blocked; the filters still work, from the address.
  }
}
