import * as React from "react"

/** The same fifteen seconds the Bots and Trade Overviews read at. */
const REFRESH_MS = 15_000

/**
 * What the route read, read again from Trade's own database every fifteen
 * seconds while the browser tab shows, because copies change without a click.
 * A newer answer from the route wins, and a failed read keeps the last one.
 */
export function useKeptFresh<T>(first: T, load: () => Promise<T>): T {
  const [held, setHeld] = React.useState({ first, value: first })
  if (held.first !== first) setHeld({ first, value: first })
  const latest = React.useRef(load)
  React.useEffect(() => {
    latest.current = load
  })
  React.useEffect(() => {
    let stopped = false
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      latest
        .current()
        .then((value) => {
          if (!stopped) setHeld((now) => (now.first === first ? { first, value } : now))
        })
        .catch(() => undefined)
    }, REFRESH_MS)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [first])
  return held.first === first ? held.value : first
}
