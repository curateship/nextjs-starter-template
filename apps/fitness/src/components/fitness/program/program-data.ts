import * as React from "react"

import type { loadProgram } from "@/lib/api/fitness/programs"
import { reportFitnessError } from "@/lib/fitness/report-error"

/** Everything `loadProgram` hands a program's dashboard. */
export type ProgramPageData = Awaited<ReturnType<typeof loadProgram>>

/**
 * The program cards' save-as-you-go: `soon` waits 700ms after the last change to a
 * field, `now` saves at once (a switch, a pick, a field being left). Saves
 * run one after another, so two quick edits never land out of order. Nothing
 * says Saved: Tyler took that word out on 18 Oct 2026. A refused save says
 * why in the error toast and leaves the typed value alone.
 */
export function useAutoSave() {
  const timers = React.useRef(
    new Map<string, { timer: ReturnType<typeof setTimeout>; action: () => Promise<unknown> }>()
  )
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())

  const now = React.useCallback((key: string, action: () => Promise<unknown>) => {
    const pending = timers.current.get(key)
    if (pending) clearTimeout(pending.timer)
    timers.current.delete(key)
    const run = queue.current.then(async () => {
      try {
        await action()
        return true
      } catch (error) {
        reportFitnessError(error)
        return false
      }
    })
    queue.current = run
    return run
  }, [])

  const soon = React.useCallback(
    (key: string, action: () => Promise<unknown>) => {
      const pending = timers.current.get(key)
      if (pending) clearTimeout(pending.timer)
      timers.current.set(key, { timer: setTimeout(() => void now(key, action), 700), action })
    },
    [now]
  )

  // Leaving the card with a change still waiting sends it rather than losing it.
  React.useEffect(() => {
    const pending = timers.current
    return () => {
      for (const [key, entry] of pending) {
        clearTimeout(entry.timer)
        void entry.action().catch(reportFitnessError)
        pending.delete(key)
      }
    }
  }, [])

  return { now, soon }
}
