import * as React from "react"

import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A Dashboards block's hidden sections and their order. A change shows at
 * once and the saves go out one after another, so two quick ones never land
 * the wrong way round. A failed save puts back what was stored last.
 */
export function useSavedSections<Sections extends object>(store: {
  load: () => Promise<Sections>
  /** Saves what changed and answers with it as stored. */
  save: (change: Partial<Sections>) => Promise<Partial<Sections>>
  message: (error: unknown) => string
}) {
  const read = useLoad(store.load, store.message)
  const setSections = read.setData
  const stored = React.useRef<Sections | null>(null)
  React.useEffect(() => {
    if (read.data && !stored.current) stored.current = read.data
  }, [read.data])
  const queue = React.useRef<Promise<void>>(Promise.resolve())
  const latest = React.useRef(store)
  React.useEffect(() => {
    latest.current = store
  })
  const change = React.useCallback(
    (values: Partial<Sections>) => {
      setSections((current) => (current ? { ...current, ...values } : current))
      queue.current = queue.current.then(async () => {
        try {
          const saved = await latest.current.save(values)
          if (stored.current) stored.current = { ...stored.current, ...saved }
        } catch (error) {
          setSections(stored.current)
          showErrorToast(latest.current.message(error))
        }
      })
    },
    [setSections]
  )
  return { sections: read.data, change }
}
