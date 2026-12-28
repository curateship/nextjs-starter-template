import * as React from "react"

import type { OpenWith } from "@/components/travel/new-activity"
import { useLongPress } from "@/components/travel/use-long-press"
import { timeOfMinutes } from "@/lib/travel/day-hours"

/** Marks one of a day's times, holding its minutes after the day's midnight. */
export const TIME_ROW = "data-time"
/** Marks the "1h 30m free" between two cards, holding the minutes it starts (Travel features 9, part 41). */
export const GAP_ROW = "data-gap"

/** Marks a folded part's heading, holding the time a card let go on it gets (part 87). */
export const DROP_TIME = "data-drop-time"

/** Marks the bar over a day's first time, and the one under its last, which are pulled to change its hours (part 81). */
export const DAY_EDGE = "data-day-edge"

export type DayTime = { day: number; minutes: number }

/** The time New activity hangs from, and where it was on the screen. */
export type PickedTimeRow = DayTime & { row: HTMLElement; box: DOMRect }

/** The time of a day a click or a key landed on, or the free line between two cards. */
export function timeRowOf(target: EventTarget | null) {
  const row = target instanceof Element ? target.closest<HTMLElement>(`button[${TIME_ROW}], button[${GAP_ROW}]`) : null
  const column = row?.closest<HTMLElement>("[data-day-column]")
  if (!row || !column) return null
  const time = row.getAttribute(TIME_ROW)
  return {
    row,
    column,
    listed: time !== null,
    day: Number(column.dataset.dayColumn!.slice("day-".length)),
    minutes: Number(time ?? row.getAttribute(GAP_ROW)),
  }
}

const boxKey = ({ day, minutes }: DayTime) => `${day}-${minutes}`

/**
 * The clicks and the arrow keys on every time of the Board, heard once for all
 * of them. Clicking a time puts a box to type in on its line (Travel features
 * 9, part 42), and its right-click has a menu. `onForm` opens New activity on
 * a time instead: from the box's More, from the menu and from a free line.
 */
export function useDayTimes(onForm: (day: number, startTime: string, more?: OpenWith) => void) {
  const [picked, setPicked] = React.useState<PickedTimeRow | null>(null)
  // The times with a box on them. One with words in it stays until they are used.
  const [boxes, setBoxes] = React.useState<readonly DayTime[]>([])
  const [menu, setMenu] = React.useState<(PickedTimeRow & { at: { x: number; y: number } }) | null>(null)
  // The words in each box, kept while its day is folded or drawn far off.
  const words = React.useRef(new Map<string, string>())
  const pressed = React.useRef<EventTarget | null>(null)

  function openMenu(target: EventTarget | null, at: { x: number; y: number }) {
    const found = timeRowOf(target)
    if (!found?.listed) return false
    const { day, minutes, row } = found
    setMenu({ day, minutes, row, box: row.getBoundingClientRect(), at })
    return true
  }
  const { onTouchStart, ...hold } = useLongPress((at) => void openMenu(pressed.current, at))

  const form = React.useCallback(
    (time: PickedTimeRow, more?: OpenWith) => {
      setPicked(time)
      onForm(time.day, timeOfMinutes(time.minutes), more)
    },
    [onForm]
  )
  const close = React.useCallback((time: DayTime) => {
    words.current.delete(boxKey(time))
    setBoxes((was) => was.filter((box) => boxKey(box) !== boxKey(time)))
  }, [])

  return {
    picked,
    boxes,
    words: {
      of: (time: DayTime) => words.current.get(boxKey(time)) ?? "",
      type: (time: DayTime, text: string) => void words.current.set(boxKey(time), text),
    },
    close,
    /** The whole form, from the box's More, with what was typed. */
    more: (time: DayTime, box: HTMLElement) => {
      const title = words.current.get(boxKey(time)) ?? ""
      form({ ...time, row: box, box: box.getBoundingClientRect() }, { title })
      close(time)
    },
    menu,
    closeMenu: () => setMenu(null),
    form,
    boardProps: {
      onClick: (event: React.MouseEvent) => {
        const found = timeRowOf(event.target)
        if (!found) return
        const { day, minutes, row, listed } = found
        if (listed) setBoxes((was) => [...was.filter((box) => boxKey(box) !== boxKey(found)), { day, minutes }])
        else form({ day, minutes, row, box: row.getBoundingClientRect() })
      },
      onContextMenu: (event: React.MouseEvent) => {
        if (openMenu(event.target, { x: event.clientX, y: event.clientY })) event.preventDefault()
      },
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
        const found = timeRowOf(event.target)
        if (!found?.listed) return
        event.preventDefault()
        focusTimeBeside(found, event.key === "ArrowDown" ? 1 : -1)
      },
      ...hold,
      onTouchStart: (event: React.TouchEvent) => {
        // Only on a time: a card, a button or a gap has its own answer to being held.
        if (!timeRowOf(event.target)?.listed) return
        pressed.current = event.target
        onTouchStart(event)
      },
    },
  }
}

export type DayTimes = ReturnType<typeof useDayTimes>

function focusTimeBeside({ row, column }: { row: HTMLElement; column: HTMLElement }, by: 1 | -1) {
  const rows = [...column.querySelectorAll<HTMLElement>(`button[${TIME_ROW}]`)]
  rows[rows.indexOf(row) + by]?.focus()
}

/** The free time to put the keyboard on once an activity was made at a time: the next one of that day. */
export function focusTimeAfter({ day, minutes }: DayTime) {
  const rows = [...document.querySelectorAll<HTMLElement>(`[data-day-column="day-${day}"] button[${TIME_ROW}]`)]
  rows.find((row) => Number(row.getAttribute(TIME_ROW)) > minutes)?.focus()
}

/** The time itself, once its box or the form over it has closed. */
export function focusTime({ day, minutes }: DayTime) {
  document.querySelector<HTMLElement>(`[data-day-column="day-${day}"] button[${TIME_ROW}="${minutes}"]`)?.focus({ preventScroll: true })
}

/** The free time a held card is over on a day's column, or null between two cards and off the column. */
export function timeUnder(column: Element | null | undefined, { x, y }: { x: number; y: number }): number | null {
  if (!column) return null
  const inside = (box: DOMRect) => y >= box.top && y < box.bottom && x >= box.left && x < box.right
  if (!inside(column.getBoundingClientRect())) return null
  const row = [...column.querySelectorAll(`[${TIME_ROW}], [${DROP_TIME}]`)].find((each) => inside(each.getBoundingClientRect()))
  return row ? Number(row.getAttribute(TIME_ROW) ?? row.getAttribute(DROP_TIME)) : null
}
