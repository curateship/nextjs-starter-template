import * as React from "react"

import { DayFinder } from "@/components/travel/day-finder"
import { RemoveDaysDialog, type LostCards } from "@/components/travel/remove-days-dialog"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useTripAction } from "@/components/travel/use-trip-action"
import { SelectedMenuRow, type SelectedMenuControls } from "@/components/shared/mass-select"
import { copyTripDays, moveTripDays, removeTripDays } from "@/lib/api/travel/days"
import { todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { copyPlaces, movePlaces, orderAfterMove } from "@/lib/travel/trip-days"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The days ticked under Select, and what "N selected" does with them: Move to,
 * Copy to and Remove (Travel features 9, part 149). A ticked day isn't its
 * cards ticked. The ticks are by number, so they go once the trip has more days
 * or fewer, and `clear` is for when days trade places. `showing` are the days
 * on screen: a ticked day a filter hides is left alone.
 */
export function useSelectedDays(showing: readonly number[]) {
  const { page, refreshTrip } = useTrip()
  const { trip } = page
  const dayLabel = useDayLabel()
  const today = todaysDay(trip)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const [removing, setRemoving] = React.useState(false)
  const [state, setState] = React.useState<{ of: number; ticked: ReadonlySet<number> }>({ of: trip.days, ticked: new Set() })
  const ticked = state.of === trip.days ? state.ticked : NO_DAYS
  const days = showing.filter((day) => ticked.has(day))
  const clear = React.useCallback(() => setState({ of: trip.days, ticked: new Set() }), [trip.days])

  function toggle(day: number) {
    const next = new Set(ticked)
    if (!next.delete(day)) next.add(day)
    setState({ of: trip.days, ticked: next })
  }

  async function save(change: () => Promise<unknown>, saved?: () => void) {
    const ok = await run(async () => {
      await change()
      await refreshTrip()
    })
    if (ok) clear()
    if (ok) saved?.()
    return ok
  }

  const remove = (cards: LostCards) => save(() => removeTripDays(trip.id, days, cards))

  const cards = page.activities.filter((activity) => activity.day !== null && days.includes(activity.day)).length
  const all = days.length === trip.days
  const what = days.length === 1 ? "day" : "days"
  const moveTo = days.length ? movePlaces(trip.days, days) : []
  const copyTo = days.length ? copyPlaces(trip.days, days) : []
  const moveName = (after: number | null) => (after === null ? AT_THE_START : `After ${dayLabel(after, trip.startDate, today)}`)
  // Several land on as many days in a row, from the one picked.
  const copyName = (first: number) =>
    days.length === 1 ? dayLabel(first, trip.startDate, today) : `${dayLabel(first, trip.startDate, today)} to Day ${first + days.length - 1}`

  return {
    /** The ticked days that show, in order. */
    days,
    busy,
    toggle,
    clear,
    rows: (menu: SelectedMenuControls) => {
      const orSay = (why: string | false, action: () => void) => () => (why ? showErrorToast(why) : action())
      return days.length ? (
        <>
          <SelectedMenuRow
            page="move-days"
            onClick={orSay(!moveTo.length && "Every day is ticked, so there is nowhere to move them.", () => menu.step("move-days"))}
          >
            Move {what} to
          </SelectedMenuRow>
          <SelectedMenuRow
            page="copy-days"
            onClick={orSay(
              (cards === 0 && `${days.length === 1 ? "That day has" : "Those days have"} no activities to copy.`) ||
                (!copyTo.length && "The trip has no other days for them in a row. Add days first."),
              () => menu.step("copy-days")
            )}
          >
            Copy {what} to
          </SelectedMenuRow>
          <SelectedMenuRow
            className="text-destructive"
            onClick={orSay(all && TRAVEL_ERRORS.lastDay, () => {
              menu.close()
              if (cards === 0) void remove("ideas")
              else setRemoving(true)
            })}
          >
            Remove {what}
          </SelectedMenuRow>
        </>
      ) : null
    },
    /** Where they can go. `onShow` goes to the first of them once they are there. */
    pages: (onShow: (day: number) => void) => ({
      "move-days": {
        title: `Move ${what} to`,
        content: (menu: SelectedMenuControls) => {
          const pick = (after: number | null) => {
            menu.close()
            const first = orderAfterMove(trip.days, days, after ?? 0).indexOf(days[0]) + 1
            void save(() => moveTripDays(trip.id, days, after ?? 0), () => onShow(first))
          }
          return (
            <DayFinder first={moveTo.includes(0) ? AT_THE_START : undefined} days={moveTo.filter((after) => after > 0)} startDate={trip.startDate} onPick={pick}>
              {(after) => <SelectedMenuRow onClick={() => pick(after)}>{moveName(after)}</SelectedMenuRow>}
            </DayFinder>
          )
        },
      },
      "copy-days": {
        title: `Copy ${what} to`,
        content: (menu: SelectedMenuControls) => {
          const pick = (first: number | null) => {
            menu.close()
            const copies = days.map((from, index) => ({ from, to: first! + index }))
            void save(() => copyTripDays(trip.id, copies), () => onShow(first!))
          }
          return (
            <DayFinder days={copyTo} startDate={trip.startDate} onPick={pick}>
              {(first) => <SelectedMenuRow onClick={() => pick(first)}>{copyName(first!)}</SelectedMenuRow>}
            </DayFinder>
          )
        },
      },
    }),
    /** Asks once where the cards on the days that go end up, as Remove this day does. */
    window: (
      <RemoveDaysDialog
        open={removing}
        title={days.length === 1 ? `Remove Day ${days[0]}?` : `Remove ${days.length} days?`}
        count={cards}
        description={`${days.length === 1 ? "It has" : "They have"} ${cards === 1 ? "1 activity" : `${cards} activities`}. Later days move back${trip.startDate ? `, and the trip ends ${days.length === 1 ? "a day" : `${days.length} days`} sooner` : ""}.`}
        onRemove={remove}
        onClose={() => setRemoving(false)}
      />
    ),
  }
}

/** What the Board and the List need of them. */
export type TickedDays = Pick<ReturnType<typeof useSelectedDays>, "days" | "toggle" | "clear">

const NO_DAYS: ReadonlySet<number> = new Set()
const AT_THE_START = "At the start"
