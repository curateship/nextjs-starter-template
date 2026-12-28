import * as React from "react"
import { createPortal } from "react-dom"

import { DAY_EDGE, focusTime, TIME_ROW, type PickedTimeRow } from "@/components/travel/use-day-times"
import { formatTime } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import type { DayEdge } from "@/lib/travel/day-times"
import { cn } from "@/lib/utils"

const ROW = "flex h-6 w-full items-center rounded-md px-1 text-xs text-muted-foreground tabular-nums [@media(hover:none)]:h-8"
/** The height of one of a day's lines above, as `--time-line`, for a card as tall as the times it takes. */
export const TIME_LINE_HEIGHT = "[--time-line:1.5rem] [@media(hover:none)]:[--time-line:2rem]"
/** A line among a day's times that opens or folds some of them. */
export const TIME_LINE = `${ROW} cursor-pointer hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`

/**
 * A run of a day's free times on the Board, one line each (Travel features 9,
 * part 1). Clicking one puts a box to type in there. The Board hears the clicks and
 * the arrow keys itself (`useDayTimes`), so a 60-day trip's 1,440 lines hold no
 * handler of their own, and a drag redraws none of them. With no signal they
 * are plain words.
 */
export const TimeRun = React.memo(function TimeRun({
  day,
  times,
  readOnly,
  tabStop,
  hidden,
  under = null,
  pulled = null,
  shut = "",
  boxes = "",
  beside = "",
  box,
}: {
  day: number
  /** The run's minutes with commas between, so the same run is never drawn again. */
  times: string
  readOnly: boolean
  /** The day's first run: the Tab key stops on its first time, and the arrow keys reach the rest. */
  tabStop: boolean
  /** Its room is there but not its words, until this browser has said whether the times show. */
  hidden: boolean
  /** The time a held card is over, which letting go would give it. */
  under?: number | null
  /** How far the mouse is being pulled down from one of the run's times, as "780-900" (Travel features 9, part 53). */
  pulled?: string | null
  /** The times the place of the card held is shut, with commas between, which are faint (part 51). */
  shut?: string
  /** The run's times with a box on them, with commas between. */
  boxes?: string
  /** What can be booked over at some of the times, as "780 Focus work" a line (Travel features 9, part 129). */
  beside?: string
  /** Draws the box, for a run that has one. */
  box?: (minutes: number) => React.ReactNode
}) {
  const typedOn = boxes.split(",")
  const shutAt = shut.split(",")
  const [pulledFrom, pulledTo] = pulled?.split("-").map(Number) ?? []
  const over = new Map(beside.split("\n").map((line) => [line.slice(0, line.indexOf(" ")), line.slice(line.indexOf(" ") + 1)]))
  return (
    <li className={cn(hidden && "invisible")}>
      {times.split(",").map((each, index) => {
        if (box && typedOn.includes(each)) return <React.Fragment key={each}>{box(Number(each))}</React.Fragment>
        const time = formatTime(timeOfMinutes(Number(each)))
        const mark = { [TIME_ROW]: each }
        if (readOnly) {
          return (
            <p key={each} {...mark} className={ROW}>
              {time}
              <BookedOver name={over.get(each)} />
            </p>
          )
        }
        return (
          <button
            key={each}
            {...mark}
            type="button"
            tabIndex={tabStop && index === 0 ? 0 : -1}
            aria-label={`Add an activity to Day ${day} at ${time}${over.has(each) ? `, in place of ${over.get(each)}` : ""}`}
            className={cn(
              ROW,
              shutAt.includes(each) && "opacity-40",
              Number(each) >= pulledFrom && Number(each) < pulledTo && "rounded-none bg-muted text-foreground",
              under === Number(each) && "bg-muted text-foreground ring-2 ring-ring",
              "cursor-pointer after:ml-auto after:hidden after:text-sm after:leading-none after:content-['+'] hover:bg-muted hover:text-foreground hover:after:block focus-visible:bg-muted focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:after:block"
            )}
          >
            {Number(each) === pulledFrom ? `${time} to ${formatTime(timeOfMinutes(pulledTo))}` : time}
            <BookedOver name={over.get(each)} />
          </button>
        )
      })}
    </li>
  )
})

/** The repeat a free time would take the place of. */
const BookedOver = ({ name }: { name?: string }) => (name ? <span className="ml-2 min-w-0 truncate opacity-60">{name}</span> : null)

/**
 * The bar over a day's first time, or under its last, which the mouse pulls to make the day longer or shorter (part 81).
 * Nothing shows until it is pulled, as on a card's edges: the pointer alone turns into an up and down arrow there
 * (Tyler, 28 Dec 2026: "when hover over remove these ui"). Hours in the day's ⋮ is the way without a mouse.
 */
export function DayEdgeGrip({ edge, pulledTo, onGrab }: { edge: DayEdge; pulledTo: string | null; onGrab: (event: React.PointerEvent) => void }) {
  return (
    <div
      aria-hidden
      {...{ [DAY_EDGE]: edge }}
      onPointerDown={onGrab}
      className={cn(
        "absolute inset-x-0 -top-2 z-[1] flex h-2.5 cursor-ns-resize items-center gap-2 text-xs text-foreground tabular-nums [@media(hover:none)]:hidden",
        pulledTo === null && "opacity-0"
      )}
    >
      <span className="h-0.5 flex-1 rounded-full bg-muted-foreground" />
      {pulledTo ? <span>{edge === "start" ? "From" : "Until"} {pulledTo}</span> : null}
    </div>
  )
}

/**
 * What New activity hangs from: an unseen box over the time that was clicked,
 * in the page's body so no scroller shifts it. Closing the dropdown gives the
 * keyboard back to that time, or to the line between two cards.
 */
export const PickedTime = React.forwardRef<HTMLSpanElement, { picked: PickedTimeRow }>(function PickedTime(
  { picked, ...props },
  ref
) {
  const { left, top, width, height } = picked.box
  return createPortal(
    <span
      ref={ref}
      tabIndex={-1}
      {...props}
      onFocus={() => (picked.row.matches("button") && picked.row.isConnected ? picked.row.focus({ preventScroll: true }) : focusTime(picked))}
      className="pointer-events-none fixed"
      style={{ left, top, width, height }}
    />,
    document.body
  )
})
