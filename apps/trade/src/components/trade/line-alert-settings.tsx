import * as React from "react"
import { TrendingUpIcon } from "lucide-react"

import { OnOffRow } from "@/components/trade/setting-rows"
import {
  getLineAlertsPausedLoadErrorMessage,
  getLineAlertsPausedSaveErrorMessage,
  loadLineAlertsPausedSetting,
  saveLineAlertsPausedSetting,
} from "@/lib/api/trade/line-alert-settings"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Line alerts, for alerts on drawn lines. Off pauses every one on the
 * account without switching any of them off, so a week away does not mean
 * re-arming twenty lines on the way back. The row reads on when alerts
 * are watched; what is saved is the pause.
 */
export function LineAlertRow() {
  const mounted = React.useRef(false)
  const [paused, setPaused] = React.useState<boolean | null>(null)
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const load = React.useCallback(() => {
    loadLineAlertsPausedSetting()
      .then((answer) => {
        if (!mounted.current) return
        setPaused(answer)
        setLoadFailed(false)
      })
      .catch((error: unknown) => {
        if (!mounted.current) return
        setLoadFailed(true)
        showErrorToast(getLineAlertsPausedLoadErrorMessage(error))
      })
  }, [])

  React.useEffect(() => {
    mounted.current = true
    load()
    return () => {
      mounted.current = false
    }
  }, [load])

  const change = async (on: boolean) => {
    if (busy || paused === null) return
    const previous = paused
    setPaused(!on)
    setBusy(true)
    try {
      const saved = await saveLineAlertsPausedSetting(!on)
      if (mounted.current) setPaused(saved)
    } catch (error) {
      if (mounted.current) setPaused(previous)
      showErrorToast(getLineAlertsPausedSaveErrorMessage(error))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <OnOffRow
      icon={<TrendingUpIcon />}
      label="Line alerts"
      tip="For alerts set on drawn trendlines and levels. Off pauses every one on the account without switching any of them off. They start watching again when this goes back on, and a cross that happened while paused does not fire."
      on={paused === null ? null : !paused}
      busy={busy}
      onRetry={
        loadFailed
          ? () => {
              setLoadFailed(false)
              load()
            }
          : undefined
      }
      onChange={(next) => void change(next)}
    />
  )
}
