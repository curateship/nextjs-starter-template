import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

const MINUTE_MS = 60_000

/**
 * The time, moved on as each minute starts, for the free time the List says is
 * left today (Travel features 9, part 136). Null while the page is first
 * drawn, since the server's clock and zone aren't the reader's.
 */
export function useMinute() {
  const [now, setNow] = React.useState<Date | null>(null)
  useEffectBeforePaint(() => {
    let timer = 0
    const tick = () => {
      setNow(new Date())
      window.clearTimeout(timer)
      timer = window.setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS))
    }
    // A tab left in the background runs late, so it catches up as it is looked at again.
    const look = () => (document.visibilityState === "visible" ? tick() : undefined)
    tick()
    document.addEventListener("visibilitychange", look)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", look)
    }
  }, [])
  return now
}
