import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/**
 * The row a list had open last, kept in this browser, so going to another
 * dashboard and back opens it again. The address wins, and a row that is gone
 * gives way to the list's first. `ids` is null until the list has loaded.
 *
 * `settled` is false until both are known. Until then nothing may open the
 * first row, or it would take the kept one's place.
 */
export function useKeptRow(storageKey: string, openId: string | undefined, ids: readonly string[] | null) {
  const [kept, setKept] = React.useState<string | null | undefined>(undefined)
  useEffectBeforePaint(() => {
    try {
      setKept(window.localStorage.getItem(storageKey))
    } catch {
      setKept(null)
    }
  }, [storageKey])
  const wanted = openId ?? kept
  const shown = wanted && ids?.includes(wanted) ? wanted : undefined
  React.useEffect(() => {
    if (!shown) return
    try {
      window.localStorage.setItem(storageKey, shown)
    } catch {
      // A browser that keeps nothing opens on the first row.
    }
  }, [shown, storageKey])
  return { openId: shown, settled: kept !== undefined && ids !== null }
}
