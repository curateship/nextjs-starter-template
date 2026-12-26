import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { columnKey } from "@/lib/travel/board"
import { foldedDaysKey, hiddenIdeasKey } from "@/lib/travel/panel-keys"

function readList(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]")
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : []
  } catch {
    return []
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage may be blocked; the choice still holds for this visit.
  }
}

/**
 * How a trip's board is laid out in this browser: which day columns are folded
 * (task part 12, and "Misc": a double-click on a day's heading folds it, and a
 * header button folds or unfolds every day), and whether the Ideas column is
 * hidden behind its eye (task "Misc"). It also carries Jump to a day from the
 * header to the board (Travel features 3, part 7), and where a card just added
 * or put back went (Travel polish 7, parts 1 and 2).
 */
export function useBoardLayout(tripId: string, days: number) {
  const foldKey = foldedDaysKey(tripId)
  const ideasKey = hiddenIdeasKey(tripId)
  const [folded, setFolded] = React.useState<ReadonlySet<string>>(new Set())
  const [ideasHidden, setIdeasHiddenState] = React.useState(false)
  useEffectBeforePaint(() => {
    setFolded(new Set(readList(foldKey)))
    setIdeasHiddenState(localStorage.getItem(ideasKey) === "hidden")
  }, [foldKey, ideasKey])

  const store = React.useCallback(
    (next: ReadonlySet<string>) => {
      write(foldKey, JSON.stringify([...next]))
      return next
    },
    [foldKey]
  )

  const toggleFold = React.useCallback(
    (column: string) =>
      setFolded((was) => {
        const next = new Set(was)
        if (next.has(column)) next.delete(column)
        else next.add(column)
        return store(next)
      }),
    [store]
  )

  const dayKeys = Array.from({ length: days }, (_, index) => `day-${index + 1}`)
  const allFolded = dayKeys.every((key) => folded.has(key))
  const toggleFoldAll = () => setFolded(store(allFolded ? new Set() : new Set(dayKeys)))

  const setIdeasHidden = (hidden: boolean) => {
    write(ideasKey, hidden ? "hidden" : "shown")
    setIdeasHiddenState(hidden)
  }

  // The day the header's Jump to a day asked for, and when, so asking for the same day again scrolls again.
  // `onlyIfCut` leaves the board where it is when the column is already in view.
  const [jump, setJump] = React.useState<{ key: string; at: number; onlyIfCut?: boolean } | null>(null)
  /** Moves the board to a day's column, or to Ideas when `day` is null. */
  const jumpTo = (day: number | null, { onlyIfCut = false } = {}) => {
    const key = columnKey(day)
    // A folded day opens, so there's something to see once it's reached.
    setFolded((was) => {
      if (!was.has(key)) return was
      const next = new Set(was)
      next.delete(key)
      return store(next)
    })
    setJump({ key, at: Date.now(), onlyIfCut })
  }
  // Leaving the Board, so coming back opens it on the day `landing.ts` says rather than on an old jump.
  const forgetJump = () => setJump(null)

  return { folded, toggleFold, allFolded, toggleFoldAll, ideasHidden, setIdeasHidden, jump, jumpTo, forgetJump }
}

export type BoardLayout = ReturnType<typeof useBoardLayout>
