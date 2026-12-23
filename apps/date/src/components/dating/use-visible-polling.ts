import * as React from "react"

/**
 * Asks again every `everyMs` while the tab is in view, and not at all while
 * it is hidden (task "features/08-dashboard-polish", part 42): a dashboard
 * left open in a background tab stops asking the server, and asks at once
 * when the tab shows again, so what it draws is never older than a glance.
 *
 * `read` is handed `live`, which turns false once the caller is gone or the
 * loop has started again, so a late answer is thrown away. The next ask waits
 * for the last to finish, whether it worked or not: `read` says its own
 * failures. A new `read` or `everyMs` starts the loop again with an ask
 * straight away, as the loops this replaced did.
 */
export function useVisiblePolling(read: (live: () => boolean) => Promise<unknown>, everyMs: number) {
  React.useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let asking = false
    const tick = () => {
      if (!live || asking || document.hidden) return
      asking = true
      void read(() => live)
        // Said by the caller; here a failed ask only means asking again.
        .catch(() => {})
        .finally(() => {
          asking = false
          if (live && !document.hidden) timer = setTimeout(tick, everyMs)
        })
    }
    const onVisibility = () => {
      clearTimeout(timer)
      tick()
    }
    document.addEventListener("visibilitychange", onVisibility)
    tick()
    return () => {
      live = false
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [read, everyMs])
}
