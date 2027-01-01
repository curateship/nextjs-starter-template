import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

const DAY_OR_MONTH = /^\d{4}-\d{2}(-\d{2})?$/

/** The dates kept here today, or null. Ones kept on an earlier day are over. */
function keptToday(storageKey: string, today: string) {
  try {
    const { on, shown } = JSON.parse(window.localStorage.getItem(storageKey) ?? "null") ?? {}
    return on === today && typeof shown === "string" && DAY_OR_MONTH.test(shown) ? shown : null
  } catch {
    return null
  }
}

/**
 * The month a Calendar shows, or the first day a Timeline does, kept in this
 * browser until the day is over: coming back the same day opens on it, and the
 * next day starts at today again (Shell look, part 60).
 */
export function useKeptDates(storageKey: string, today: string, usual: string) {
  const [shown, setShown] = React.useState(usual)
  const first = React.useRef(usual)
  useEffectBeforePaint(() => {
    setShown(keptToday(storageKey, today) ?? first.current)
  }, [storageKey, today])
  const show = (next: string) => {
    setShown(next)
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ on: today, shown: next }))
    } catch {
      // A browser that keeps nothing starts at today each time.
    }
  }
  return [shown, show] as const
}
