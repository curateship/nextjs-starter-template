import * as React from "react"

import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { columnKey } from "@/lib/travel/board"
import type { PartOfDay } from "@/lib/travel/day-parts"
import type { LandOn } from "@/lib/travel/landing"
import { foldedDaysKey, foldedPartsKey, hiddenIdeasKey, hiddenPastKey, hiddenTimesKey, otherTimesKey, pinnedIdeasKey } from "@/lib/travel/panel-keys"
import { DAY_PARTS, type DayPart } from "@/lib/travel/rules"

/** The words for folding every day at once, or opening them all, in the header's ⋮ and at the Board's bottom right. */
export const foldAllLabel = (allFolded: boolean) => (allFolded ? "Unfold all days" : "Fold all days")

function readList(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]")
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : []
  } catch {
    return []
  }
}

const NOTHING: ReadonlySet<string> = new Set()

/** A set with one thing put in or taken out. */
function toggled(was: ReadonlySet<string>, item: string) {
  const next = new Set(was)
  if (!next.delete(item)) next.add(item)
  return next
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
 * (task part 12: every day at once, or one by itself), and whether the Ideas
 * column is hidden behind its eye (task "Misc") or pinned to the Board's left edge
 * (Travel polish 8, part 3), and whether the days that have passed are hidden
 * (Tyler, 27 Dec 2026), which the List follows too, and whether the days list
 * their half-hour times, which they do until it is turned off (Travel features
 * 9, part 1; Tyler: "Showing"), on one day too (part 91), and which parts of
 * the day are folded (parts 87 and 88). It also carries Jump to a
 * day from the header to the board (Travel features 3, part 7), and where a card just added
 * or put back went (Travel polish 7, parts 1 and 2).
 */
export function useBoardLayout(tripId: string, days: number, today: number | null, landOn: LandOn) {
  const foldKey = foldedDaysKey(tripId)
  const ideasKey = hiddenIdeasKey(tripId)
  const pinKey = pinnedIdeasKey(tripId)
  const pastKey = hiddenPastKey(tripId)
  const timesKey = hiddenTimesKey(tripId)
  const otherKey = otherTimesKey(tripId)
  const partsKey = foldedPartsKey(tripId)
  const [folded, setFolded] = React.useState<ReadonlySet<string>>(new Set())
  const [ideasHidden, setIdeasHiddenState] = React.useState(false)
  const [ideasPinned, setIdeasPinnedState] = React.useState(false)
  const [pastHidden, setPastHiddenState] = React.useState(false)
  const [timesHidden, setTimesHiddenState] = React.useState(false)
  // Each day in it does the other thing than `timesHidden`.
  const [otherTimes, setOtherTimes] = React.useState(NOTHING)
  // "morning" for every day, and "3|morning" for a day that does the other thing.
  const [parts, setParts] = React.useState(NOTHING)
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
    setTimesHiddenState(localStorage.getItem(timesKey) === "hidden")
    setOtherTimes(new Set(readList(otherKey)))
    setParts(new Set(readList(partsKey)))
    setReadFor(tripId)
  }, [foldKey, ideasKey, openedOnPast, otherKey, partsKey, pastKey, pinKey, timesKey, tripId])

  const store = React.useCallback(
    (next: ReadonlySet<string>) => {
      write(foldKey, JSON.stringify([...next]))
      return next
    },
    [foldKey]
  )

  const unfold = (column: string) => setFolded((was) => (was.has(column) ? store(toggled(was, column)) : was))
  const toggleFolded = (column: string) => setFolded((was) => store(toggled(was, column)))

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

  const saveOtherTimes = (next: ReadonlySet<string>) => {
    write(otherKey, JSON.stringify([...next]))
    setOtherTimes(next)
  }
  /** For every day, the ones set by themselves too. */
  const setTimesHidden = (hidden: boolean) => {
    write(timesKey, hidden ? "hidden" : "shown")
    setTimesHiddenState(hidden)
    saveOtherTimes(NOTHING)
  }
  // The same one until a choice changes, since the Board works out every day's free times by it.
  const showsTimes = React.useCallback((day: number) => timesHidden === otherTimes.has(String(day)), [otherTimes, timesHidden])
  const toggleTimes = (day: number) => saveOtherTimes(toggled(otherTimes, String(day)))

  const saveParts = (next: ReadonlySet<string>) => {
    write(partsKey, JSON.stringify([...next]))
    setParts(next)
  }
  const isPartFolded = (day: number, part: DayPart) => parts.has(part) !== parts.has(`${day}|${part}`)
  const togglePart = (day: number, part: DayPart) => saveParts(toggled(parts, `${day}|${part}`))
  /** Folds or opens one part on every day, one added later too. */
  const foldEveryPart = (part: DayPart, fold: boolean) => {
    const rest = [...parts].filter((each) => each !== part && !each.endsWith(`|${part}`))
    saveParts(new Set(fold ? [...rest, part] : rest))
  }
  /** Whether every part of every day is folded except `open`. */
  const isOnlyPartOpen = (open: PartOfDay | null) =>
    dayKeys.every((_, index) => DAY_PARTS.every((part) => isPartFolded(index + 1, part) !== (index + 1 === open?.day && part === open.part)))
  /** Folds every part of every day except `open`, on a day added later too, or opens them all when that is how they are. */
  const toggleAllPartsBut = (open: PartOfDay | null) =>
    saveParts(isOnlyPartOpen(open) ? NOTHING : new Set([...DAY_PARTS, ...(open ? [`${open.day}|${open.part}`] : [])]))

  /** Brings a day back, or Ideas when `day` is null, if it was hidden, since something there is about to be shown. */
  const unhide = (day: number | null) => {
    if (day === null) setIdeasHidden(false)
    else if (pastHidden && isPast(day)) setPastHidden(false)
  }

  // The day the header's Jump to a day asked for, and when, so asking for the same day again scrolls again.
  // `onlyIfCut` leaves the board where it is when the column is already in view, and `atOnce` doesn't glide there.
  // `asItIs` keeps a folded day folded, for passing by it (Travel features 9, part 94).
  const [jump, setJump] = React.useState<{ key: string; at: number; onlyIfCut?: boolean; atOnce?: boolean } | null>(null)
  /** Moves the board to a day's column, or to Ideas when `day` is null. */
  const jumpTo = (day: number | null, { onlyIfCut = false, atOnce = false, asItIs = false } = {}) => {
    unhide(day)
    const key = columnKey(day)
    // A folded day opens, so there's something to see once it's reached.
    if (!asItIs) unfold(key)
    setJump({ key, at: Date.now(), onlyIfCut, atOnce })
  }
  // Leaving the Board, so coming back opens it on the day `landing.ts` says rather than on an old jump.
  const forgetJump = () => setJump(null)

  return {
    /** True until the choices below have been read: the columns aren't at their real widths and places yet. */
    reading: readFor !== tripId,
    folded,
    toggleFolded,
    allFolded,
    toggleFoldAll,
    ideasHidden,
    setIdeasHidden,
    ideasPinned,
    setIdeasPinned,
    pastHidden,
    setPastHidden,
    timesHidden,
    setTimesHidden,
    showsTimes,
    toggleTimes,
    isPartFolded,
    togglePart,
    foldEveryPart,
    isOnlyPartOpen,
    toggleAllPartsBut,
    unhide,
    jump,
    jumpTo,
    forgetJump,
  }
}

export type BoardLayout = ReturnType<typeof useBoardLayout>
