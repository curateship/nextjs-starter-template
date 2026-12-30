import * as React from "react"

import {
  getTrendLineFoldersErrorMessage,
  getTrendLineFoldersLoadErrorMessage,
  loadTrendLineCoins,
  saveTrendLineAlertFolders,
  type TrendLineChart,
} from "@/lib/api/trade/trend-lines"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { TrendLineAlertCoins } from "@/lib/trade/trend-line-chart"

/** How long the picks must sit still before they are written down. */
const SETTLE_MS = 800

/**
 * The saves on their way, one after the other so the last pick wins. It
 * outlives the view: going back saves, and opening it again has to wait for
 * that save, or the list would come back without it.
 */
let saving: Promise<unknown> = Promise.resolve()

const samePicks = (a: string[] | null, b: string[]) =>
  a?.length === b.length && a.every((id) => b.includes(id))

/**
 * The folders whose coins send trend line alerts, for the Indicators menu. A
 * pick saves itself once the ticks sit still, like every other setting there.
 */
export function useTrendLineFolders({ marketKey, interval }: TrendLineChart) {
  const [loaded, setLoaded] = React.useState<TrendLineAlertCoins | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [picked, setPicked] = React.useState<string[] | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  // What the server has, so ticking a folder and back again saves nothing.
  const savedRef = React.useRef<string[] | null>(null)
  const waitingRef = React.useRef<{
    picks: string[]
    timer: ReturnType<typeof setTimeout>
  } | null>(null)

  React.useEffect(() => {
    let stale = false
    saving
      .then(() => loadTrendLineCoins({ marketKey, interval }))
      .then((next) => {
        if (stale) return
        setLoaded(next)
        setError(null)
        savedRef.current ??= next.picked
        // Reset to defaults may have been pressed before the answer came.
        setPicked((current) => current ?? next.picked)
      })
      .catch((problem: unknown) => {
        if (!stale) setError(getTrendLineFoldersLoadErrorMessage(problem))
      })
    return () => {
      stale = true
    }
  }, [marketKey, interval, attempt])

  const write = React.useCallback(() => {
    if (!waitingRef.current) return
    const { picks, timer } = waitingRef.current
    clearTimeout(timer)
    waitingRef.current = null
    if (samePicks(savedRef.current, picks)) return
    savedRef.current = picks
    saving = saving
      .then(() => saveTrendLineAlertFolders(picks))
      // Read again, because the number of coins watched has changed.
      .then(() => setAttempt((count) => count + 1))
      .catch((problem: unknown) => {
        savedRef.current = null
        showErrorToast(getTrendLineFoldersErrorMessage(problem))
      })
  }, [])

  // Going back or closing the menu saves a pick still waiting out its pause.
  React.useEffect(() => write, [write])

  const pick = (picks: string[]) => {
    setPicked(picks)
    if (waitingRef.current) clearTimeout(waitingRef.current.timer)
    waitingRef.current = { picks, timer: setTimeout(write, SETTLE_MS) }
  }

  return {
    coins: loaded,
    notes: loaded?.notes ?? [],
    error,
    picked: picked ?? [],
    pick,
    retry: () => {
      setError(null)
      setAttempt((count) => count + 1)
    },
  }
}
