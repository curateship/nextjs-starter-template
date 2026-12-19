import * as React from "react"
import { useRouter } from "@tanstack/react-router"

/**
 * Reloads one page's data, and resolves only once the new data is in.
 *
 * The router's own `invalidate()` reloads in the background and resolves
 * before the data arrives, so a card held in its new place until then jumped
 * back for a moment (Travel polish 2, part 8). It also joins a reload that is
 * already running, which may have read the trip before this save. So `sync`
 * waits for the data, and a reload asked for during another one starts after
 * it. Every reload asked for meanwhile shares that next one.
 */
export function useTripRefresh(routeId: string) {
  const router = useRouter()
  const running = React.useRef<Promise<void> | null>(null)
  const next = React.useRef<Promise<void> | null>(null)

  return React.useCallback(() => {
    function reload() {
      const mine = router.invalidate({ sync: true, filter: (match) => match.routeId === routeId }).finally(() => {
        if (running.current === mine) running.current = null
      })
      running.current = mine
      return mine
    }
    if (!running.current) return reload()
    const again = () => {
      next.current = null
      return reload()
    }
    next.current ??= running.current.then(again, again)
    return next.current
  }, [routeId, router])
}
