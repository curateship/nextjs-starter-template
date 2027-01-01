import * as React from "react"

import { getProjectErrorMessage } from "@/lib/project/errors"

export type Loaded<T> = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; value: T }

/**
 * Loads when what needs it shows, with a retry on failure, and again whenever
 * `reload` changes. The old rows stay on screen until the new ones arrive.
 */
export function useLoaded<T>(load: () => Promise<T>, reload: unknown) {
  const [loaded, setLoaded] = React.useState<Loaded<T>>({ state: "loading" })
  const [tries, setTries] = React.useState(0)
  React.useEffect(() => {
    let live = true
    load().then(
      (value) => live && setLoaded({ state: "ready", value }),
      (error: unknown) => live && setLoaded({ state: "error", message: getProjectErrorMessage(error) })
    )
    return () => {
      live = false
    }
  }, [load, tries, reload])
  const retry = () => {
    setLoaded({ state: "loading" })
    setTries((n) => n + 1)
  }
  return { loaded, retry }
}
