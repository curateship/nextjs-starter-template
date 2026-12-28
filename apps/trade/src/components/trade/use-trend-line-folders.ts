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

/**
 * The folders whose coins send trend line alerts, for the settings window. The
 * picks are held until Save changes, like every other setting there.
 */
export function useTrendLineFolders({ marketKey, interval }: TrendLineChart) {
  const [loaded, setLoaded] = React.useState<TrendLineAlertCoins | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [picked, setPicked] = React.useState<string[] | null>(null)
  const [attempt, setAttempt] = React.useState(0)

  React.useEffect(() => {
    let stale = false
    loadTrendLineCoins({ marketKey, interval })
      .then((next) => {
        if (stale) return
        setLoaded(next)
        setError(null)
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

  const save = () => {
    if (!picked) return
    const same =
      loaded?.picked.length === picked.length &&
      loaded.picked.every((id) => picked.includes(id))
    if (same) return
    saveTrendLineAlertFolders(picked).catch((problem: unknown) => {
      showErrorToast(getTrendLineFoldersErrorMessage(problem))
    })
  }

  return {
    coins: loaded,
    notes: loaded?.notes ?? [],
    error,
    picked: picked ?? [],
    pick: setPicked,
    save,
    retry: () => {
      setError(null)
      setAttempt((count) => count + 1)
    },
  }
}
