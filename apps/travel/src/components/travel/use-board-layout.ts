import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { columnKey } from "@/lib/travel/board"
import type { LandOn } from "@/lib/travel/landing"
import { foldedDaysKey, hiddenIdeasKey, hiddenPastKey, pinnedIdeasKey } from "@/lib/travel/panel-keys"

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
 * hidden behind its eye (task "Misc") or pinned to the Board's left edge
 * (Travel polish 8, part 3), and whether the days that have passed are hidden
 * (Tyler, 27 Dec 2026), which the List follows too. It also carries Jump to a
 * day from the header to the board (Travel features 3, part 7), and where a card just added
 * or put back went (Travel polish 7, parts 1 and 2).
 */
export function useBoardLayout(tripId: string, days: number, today: number | null, landOn: LandOn) {
  const foldKey = foldedDaysKey(tripId)
  const ideasKey = hiddenIdeasKey(tripId)
  const pinKey = pinnedIdeasKey(tripId)
  const pastKey = hiddenPastKey(tripId)
  const [folded, setFolded] = React.useState<ReadonlySet<string>>(new Set())
  const [ideasHidden, setIdeasHiddenState] = React.useState(false)
  const [ideasPinned, setIdeasPinnedState] = React.useState(false)
  const [pastHidden, setPastHiddenState] = React.useState(false)
  // Open day plan on a day that has passed shows the past days for this visit, or there would be no day to open on.
  const isPast = (day: number) => today !== null && day < today
  const [openedOnPast] = React.useState(landOn !== null && "day" in landOn && isPast(landOn.day))
  // The trip whose layout has been read from this browser.
  const [readFor, setReadFor] = React.useState<string | null>(null)
  useEffectBeforePaint(() => {
    setFolded(new Set(readList(foldKey)))
    setIdeasHiddenState(localStorage.getItem(ideasKey) === "hidden")
    setIdeasPinnedState(localStorage.getItem(pinKey) === "pinned")
    setPastHiddenState(localStorage.getItem(pastKey) === "hidden" && !openedOnPast)
    setReadFor(tripId)
  }, [foldKey, ideasKey, openedOnPast, pastKey, pinKey, tripId])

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

  const setIdeasPinned = (pinned: boolean) => {
    write(pinKey, pinned ? "pinned" : "loose")
    setIdeasPinnedState(pinned)
  }

  const setPastHidden = (hidden: boolean) => {
    write(pastKey, hidden ? "hidden" : "shown")
    setPastHiddenState(hidden)
  }

  /** Brings a day back, or Ideas when `day` is null, if it was hidden, since something there is about to be shown. */
  const unhide = (day: number | null) => {
    if (day === null) setIdeasHidden(false)
    else if (pastHidden && isPast(day)) setPastHidden(false)
  }

  // The day the header's Jump to a day asked for, and when, so asking for the same day again scrolls again.
  // `onlyIfCut` leaves the board where it is when the column is already in view, and `atOnce` doesn't glide there.
  const [jump, setJump] = React.useState<{ key: string; at: number; onlyIfCut?: boolean; atOnce?: boolean } | null>(null)
  /** Moves the board to a day's column, or to Ideas when `day` is null. */
  const jumpTo = (day: number | null, { onlyIfCut = false, atOnce = false } = {}) => {
    unhide(day)
    const key = columnKey(day)
    // A folded day opens, so there's something to see once it's reached.
    setFolded((was) => {
      if (!was.has(key)) return was
      const next = new Set(was)
      next.delete(key)
      return store(next)
    })
    setJump({ key, at: Date.now(), onlyIfCut, atOnce })
  }
  // Leaving the Board, so coming back opens it on the day `landing.ts` says rather than on an old jump.
  const forgetJump = () => setJump(null)

  return {
    /** True until the choices below have been read: the columns aren't at their real widths and places yet. */
    reading: readFor !== tripId,
    folded,
    toggleFold,
    allFolded,
    toggleFoldAll,
    ideasHidden,
    setIdeasHidden,
    ideasPinned,
    setIdeasPinned,
    pastHidden,
    setPastHidden,
    unhide,
    jump,
    jumpTo,
    forgetJump,
  }
}

export type BoardLayout = ReturnType<typeof useBoardLayout>
