import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/**
 * Which of a list's folds are shut, kept in this browser under `storageKey`: a trip's days on its List, and
 * Places' trips, types, countries and cities.
 */
export function useRememberedFolds(storageKey: string) {
  const [shut, setShut] = React.useState<ReadonlySet<string>>(() => new Set())
  // Before the first frame, so a fold left shut never shows open for a moment and a trip's List opens at the right place.
  useEffectBeforePaint(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]")
      setShut(new Set(Array.isArray(stored) ? stored.filter((key): key is string => typeof key === "string") : []))
    } catch {
      setShut(new Set())
    }
  }, [storageKey])
  const change = React.useCallback(
    (edit: (next: Set<string>) => void) =>
      setShut((was) => {
        const next = new Set(was)
        edit(next)
        try {
          window.localStorage.setItem(storageKey, JSON.stringify([...next]))
        } catch {
          // A browser that won't store it still folds until the page is closed.
        }
        return next
      }),
    [storageKey]
  )
  return {
    folded: (key: string) => shut.has(key),
    toggle: (key: string) => change((next) => void (next.delete(key) || next.add(key))),
    unfold: React.useCallback((key: string) => change((next) => void next.delete(key)), [change]),
  }
}
