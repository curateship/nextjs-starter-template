import * as React from "react"

/**
 * Row selection for a dashboard table: a set of ids, a per-row toggle, and a
 * header checkbox that works on the rows currently on screen.
 *
 * Pass the header checkbox only the ids that may actually be selected — a
 * dashboard that keeps some rows out of select-all (your own account, the
 * default plan) filters them out before calling `toggleVisible` and
 * `selectAllState`, and nothing else changes.
 */
export function useSelection() {
  const [selected, setSelected] = React.useState<Set<string>>(new Set())

  /** The row ticked last, where a Shift tick starts from. */
  const last = React.useRef<string | null>(null)

  /**
   * Ticks a row, or takes its tick off. `among`, the rows on screen, is given
   * when Shift was held: every row from the one ticked last to this one is
   * then ticked.
   */
  const toggle = React.useCallback((id: string, among?: string[]) => {
    const from = among && last.current ? among.indexOf(last.current) : -1
    const to = among ? among.indexOf(id) : -1
    last.current = id
    setSelected((current) => {
      const next = new Set(current)
      if (among && from >= 0 && to >= 0) {
        among.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((each) => next.add(each))
      } else if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  /** The header checkbox: everything visible on, or everything visible off. */
  const toggleVisible = React.useCallback((visibleIds: string[]) => {
    setSelected((current) => {
      const next = new Set(current)
      if (visibleIds.length && visibleIds.every((id) => next.has(id))) {
        visibleIds.forEach((id) => next.delete(id))
      } else {
        visibleIds.forEach((id) => next.add(id))
      }
      return next
    })
  }, [])

  const clear = React.useCallback(() => {
    last.current = null
    setSelected(new Set())
  }, [])

  /** What the header checkbox shows for the rows on screen. */
  const selectAllState = React.useCallback(
    (visibleIds: string[]): boolean | "indeterminate" => {
      if (visibleIds.length && visibleIds.every((id) => selected.has(id))) {
        return true
      }
      return visibleIds.some((id) => selected.has(id)) ? "indeterminate" : false
    },
    [selected]
  )

  return { selected, setSelected, toggle, toggleVisible, clear, selectAllState }
}
