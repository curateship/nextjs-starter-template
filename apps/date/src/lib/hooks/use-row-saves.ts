import * as React from "react"

/**
 * Saves for a table whose server takes the whole row, so two quick changes to
 * one row never undo each other. They go one after another, and each is sent
 * with what the earlier ones saved, which the row on screen may not have yet.
 * One that failed is not carried on.
 */
export function useRowSaves<Fields extends object>() {
  const rows = React.useRef(
    new Map<string, { saved: Partial<Fields>; last: Promise<unknown>; waiting: number }>()
  )
  return React.useCallback(
    (rowId: string, changed: Partial<Fields>, send: (changed: Partial<Fields>) => Promise<unknown>) => {
      const row = rows.current.get(rowId) ?? { saved: {}, last: Promise.resolve(), waiting: 0 }
      rows.current.set(rowId, row)
      row.waiting += 1
      const work = row.last
        .then(async () => {
          const all = { ...row.saved, ...changed }
          await send(all)
          row.saved = all
        })
        .finally(() => {
          row.waiting -= 1
          if (row.waiting === 0) rows.current.delete(rowId)
        })
      row.last = work.catch(() => undefined)
      return work
    },
    []
  )
}
