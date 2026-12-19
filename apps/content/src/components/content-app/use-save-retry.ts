import * as React from "react"

/** How long a failed save waits before it tries again: 5 seconds, 15, then every minute. */
export const SAVE_RETRY_AFTER_MS = [5_000, 15_000, 60_000]

/**
 * Tries a failed save again by itself, sooner first and then once a minute,
 * and at once when the browser is back online, as the video editor does
 * (editor-keys.md, "A save that fails"). Call `failed` after a save that did
 * not go through and may be tried again, and `settled` once one did, or once
 * there is nothing left to send.
 */
export function useSaveRetry(save: () => void) {
  const saveRef = React.useRef(save)
  React.useEffect(() => {
    saveRef.current = save
  })
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const tries = React.useRef(0)
  // The last save goes out as the editor closes; should that one fail, nothing is left to try it again.
  const mounted = React.useRef(false)

  const stopWaiting = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])
  const failed = React.useCallback(() => {
    stopWaiting()
    if (!mounted.current) return
    const wait = SAVE_RETRY_AFTER_MS[Math.min(tries.current, SAVE_RETRY_AFTER_MS.length - 1)]
    tries.current += 1
    timer.current = setTimeout(() => {
      timer.current = null
      saveRef.current()
    }, wait)
  }, [stopWaiting])
  const settled = React.useCallback(() => {
    stopWaiting()
    tries.current = 0
  }, [stopWaiting])

  React.useEffect(() => {
    mounted.current = true
    function online() {
      if (!timer.current) return
      stopWaiting()
      saveRef.current()
    }
    window.addEventListener("online", online)
    return () => {
      mounted.current = false
      window.removeEventListener("online", online)
      stopWaiting()
    }
  }, [stopWaiting])

  return React.useMemo(() => ({ failed, settled }), [failed, settled])
}
