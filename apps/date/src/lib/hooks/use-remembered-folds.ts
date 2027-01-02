import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/**
 * Which headings of a list are folded, kept in this browser under `storageKey`,
 * for `RecordsList`'s `folds`. Every one starts open.
 */
export function useRememberedFolds(storageKey: string) {
  const [shut, setShut] = React.useState<ReadonlySet<string>>(() => new Set())
  // Before the first frame, so a heading left folded never shows open for a moment.
  useEffectBeforePaint(() => {
    try {
      const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]")
      setShut(new Set(Array.isArray(stored) ? stored.filter((key): key is string => typeof key === "string") : []))
    } catch {
      setShut(new Set())
    }
  }, [storageKey])
  const toggle = React.useCallback(
    (key: string) =>
      setShut((was) => {
        const next = new Set(was)
        if (!next.delete(key)) next.add(key)
        try {
          window.localStorage.setItem(storageKey, JSON.stringify([...next]))
        } catch {
          // A browser that won't store it still folds until the page is closed.
        }
        return next
      }),
    [storageKey]
  )
  return { folded: (key: string) => shut.has(key), toggle }
}
