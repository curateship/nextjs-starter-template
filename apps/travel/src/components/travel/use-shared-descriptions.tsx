import * as React from "react"

import { DescriptionDialog, type DescriptionQuestion } from "@/components/travel/description-dialog"
import { useTrip } from "@/components/travel/trip-context"
import type { useDropped } from "@/components/travel/use-dropped"
import { useTripAction } from "@/components/travel/use-trip-action"
import { saveDayInfo, shareDayInfo } from "@/lib/api/travel/trips"
import { dayOfColumn } from "@/lib/travel/board"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { followPointer } from "@/lib/travel/follow-pointer"
import type { DayInfo } from "@/lib/travel/rules"
import { describeDays, replacedBy, sharedDays, stretchDescription } from "@/lib/travel/trip-days"

/** How near the board's edge a pulled description scrolls it, and by how much each time it is drawn. */
const EDGE = 48
const EDGE_SPEED = 12

/** A day's description, as its column writes, clears and stretches it. */
export type DayDescriptions = {
  tripDays: number
  /** The days the same description is on, from the first. */
  daysOf: (day: number) => number[]
  /** Saves what was typed, on every day that shares it. */
  write: (day: number, note: string) => Promise<boolean>
  /** Shows a day's description on every day to `last`, or on fewer when that is sooner. */
  stretch: (day: number, last: number) => void
  /** Pulls the end of a shared description over the days beside it. */
  grab: (event: React.PointerEvent, day: number) => void
}

/**
 * One description over several days on the Board (Travel features 9, parts 104
 * and 105). Writing on one of them writes on all. Clearing it asks whether that
 * is for this day or all of them, and stretching it over a day that has its own
 * asks before that goes. `info` is the days as they would be while one is
 * pulled.
 */
export function useSharedDescriptions(dayInfo: DayInfo[], hold: ReturnType<typeof useDropped>["hold"]) {
  const { page, refreshTrip } = useTrip()
  const tripId = page.trip.id
  const [run] = useTripAction(getTravelErrorMessage)
  const [question, setQuestion] = React.useState<DescriptionQuestion | null>(null)
  const [asking, setAsking] = React.useState(false)
  const [pulled, setPulled] = React.useState<{ day: number; last: number } | null>(null)

  /** Drawn at once by the rule the server saves with, and back as it was if the save is refused. */
  const save = (next: DayInfo[], work: () => Promise<unknown>) =>
    new Promise<boolean>((resolve) =>
      hold({ cards: new Map(), dayInfo: next }, async () =>
        resolve(
          await run(async () => {
            await work()
            await refreshTrip()
          })
        )
      )
    )
  const ask = (next: DescriptionQuestion) => {
    setQuestion(next)
    setAsking(true)
  }
  const clear = (day: number, only: boolean) => save(describeDays(dayInfo, day, "", only), () => saveDayInfo({ tripId, day, note: "", only }))

  function stretch(day: number, last: number) {
    const days = sharedDays(dayInfo, day)
    if (last === days.at(-1)) return
    const share = () => save(stretchDescription(dayInfo, day, last, "held"), () => shareDayInfo({ tripId, day, last }))
    const lost = replacedBy(dayInfo, day, last)
    if (!lost.length) void share()
    else ask({ kind: "replace", note: dayInfo[day - 1].note, lost: lost.map((each) => ({ day: each, note: dayInfo[each - 1].note })), onReplace: share })
  }

  const descriptions: DayDescriptions = {
    tripDays: page.trip.days,
    daysOf: (day) => sharedDays(dayInfo, day),
    write: (day, note) => {
      const days = sharedDays(dayInfo, day)
      if (note || days.length === 1) {
        // The box it was typed in waits for the save, so nothing is drawn ahead of it.
        return run(async () => {
          await saveDayInfo({ tripId, day, note })
          await refreshTrip()
        })
      }
      ask({ kind: "clear", day, days, note: dayInfo[day - 1].note, onClear: (only) => clear(day, only) })
      return Promise.resolve(true)
    },
    stretch,
    grab: (event, day) => {
      const board = event.currentTarget.closest<HTMLElement>("[data-radix-scroll-area-viewport]")
      if (event.button !== 0 || event.pointerType === "touch" || !board) return
      // The board under it would be dragged sideways, or the day by its heading.
      event.stopPropagation()
      event.preventDefault()
      const [first] = sharedDays(dayInfo, day)
      let x = event.clientX
      let last = day
      const look = () => {
        const columns = [...board.querySelectorAll<HTMLElement>('[data-day-column^="day-"]')]
        const under = columns.filter((column) => column.getBoundingClientRect().left <= x).at(-1) ?? columns[0]
        last = Math.max(first, dayOfColumn(under.dataset.dayColumn!)!)
        setPulled((was) => (was?.last === last ? was : { day, last }))
      }
      // Held at the edge, the board goes on by itself.
      let frame = 0
      const scroll = () => {
        const { left, right } = board.getBoundingClientRect()
        const by = x > right - EDGE ? EDGE_SPEED : x < left + EDGE ? -EDGE_SPEED : 0
        if (by) {
          board.scrollLeft += by
          look()
        }
        frame = requestAnimationFrame(scroll)
      }
      frame = requestAnimationFrame(scroll)
      followPointer(
        (moved) => {
          x = moved.clientX
          look()
        },
        (letGo) => {
          cancelAnimationFrame(frame)
          setPulled(null)
          if (letGo) stretch(day, last)
        }
      )
    },
  }

  return {
    info: pulled ? stretchDescription(dayInfo, pulled.day, pulled.last, "held") : dayInfo,
    descriptions,
    dialog: question ? <DescriptionDialog question={question} open={asking} onClose={() => setAsking(false)} /> : null,
  }
}
