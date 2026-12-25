import * as React from "react"

/** Whole seconds until a moment, counted down on screen. 0 once it is here, and always 0 for null. */
export function useSecondsLeft(until: Date | null): number {
  const at = until ? new Date(until).getTime() : 0
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (!at || at <= Date.now()) return
    const timer = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= at) clearInterval(timer)
    }, 500)
    return () => clearInterval(timer)
  }, [at])
  return Math.max(0, Math.ceil((at - now) / 1_000))
}
