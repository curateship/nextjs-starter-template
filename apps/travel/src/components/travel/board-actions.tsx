import * as React from "react"

import { useTrip } from "@/components/travel/trip-context"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useTripAction } from "@/components/travel/use-trip-action"
import {
  clearTripDayTimes,
  copyActivityToDays,
  copyTripDays,
  duplicateTripActivity,
  lockTripDayTimes,
  moveManyActivities,
  orderTripDay,
  saveCardTimes,
  splitTripActivity,
} from "@/lib/api/travel/days"
import { saveManyAsPlaces } from "@/lib/api/travel/saved-places"
import { binActivityList, markActivityListDone, placeActivity, saveActivity, type Activity } from "@/lib/api/travel/trips"
import { boardColumns } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { takenSpan } from "@/lib/travel/day-times"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { nextFreeAfter, splitInTwo } from "@/lib/travel/move-times"
import type { OverlapOk } from "@/lib/travel/repeat-rules"
import type { SplitActivityInput } from "@/lib/travel/schemas"

/**
 * Every change to where cards are, in one place. Nothing pops up when one
 * works: the board redraws with the cards where they went (Tyler, 11 Nov 2026:
 * the success toasts go, Undo bars included).
 */
export function useBoardActions() {
  const { page, refresh, openActivity, openActivityId } = useTrip()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const plan = useDayPlan()
  const tripId = page.trip.id

  /** Runs a change to where cards are, then reads the trip again. */
  const apply = React.useCallback(
    (change: () => Promise<unknown>) =>
      run(async () => {
        await change()
        await refresh()
      }),
    [refresh, run]
  )

  /** The card after this one on the board, to open once it goes, so the right panel is never left empty. */
  const nextAfter = React.useCallback(
    (ids: string[]) => {
      const order = [...boardColumns(page.trip.days, page.activities).values()].flat().map((activity) => activity.id)
      const at = Math.max(...ids.map((id) => order.indexOf(id)))
      return order.slice(at + 1).find((id) => !ids.includes(id)) ?? order.find((id) => !ids.includes(id))
    },
    [page.activities, page.trip.days]
  )

  return {
    busy,
    /** `group` is every ticked card dragged with this one (Travel features 6, part 6), and `times` the start times they were dropped on. */
    moveTo: (activity: Activity, day: number | null, order?: string[], group?: string[], times?: ReadonlyMap<string, string | null>) =>
      apply(() =>
        placeActivity({
          activityId: activity.id,
          day,
          order: order ?? [],
          ...(group && group.length > 1 ? { group } : {}),
          ...(times?.size ? { times: asTimes(times) } : {}),
        })
      ),
    /** Start times for several cards in one save (Travel features 9, part 57). */
    setTimes: (times: ReadonlyMap<string, string | null>) => apply(() => saveCardTimes(tripId, asTimes(times))),
    moveMany: (ids: string[], day: number | null) =>
      apply(() => moveManyActivities(ids, day)),
    remove: async (ids: string[]) => {
      const next = openActivityId && ids.includes(openActivityId) ? nextAfter(ids) : undefined
      const ok = await apply(() => binActivityList(ids))
      if (ok && next) openActivity(next)
      return ok
    },
    /** On the next time after the card that it fits in, or at the card's own on a full day (Travel features 9, part 67). */
    duplicate: async (activity: Activity) => {
      const span = takenSpan(activity)
      const free = activity.day === null || !span ? null : nextFreeAfter(span, plan.taken(activity.day), plan.hoursOn(activity.day))
      let id = ""
      const ok = await apply(async () => {
        id = (await duplicateTripActivity(activity.id, free === null ? undefined : timeOfMinutes(free))).id
      })
      if (ok) openActivity(id)
      return ok
    },
    /** What Split in two would make of a card (Travel features 9, part 66). Null for one under an hour, and for a stay. */
    halvesOf: (activity: Activity) => splitInTwo(activity, activity.day === null ? [] : plan.taken(activity.day, activity.id)),
    split: (activity: Activity, halves: Omit<SplitActivityInput, "activityId">) =>
      apply(() => splitTripActivity({ activityId: activity.id, ...halves })),
    copyToDays: (activity: Activity, days: number[]) => apply(() => copyActivityToDays(activity.id, days)),
    /** Lock times, Unlock times and Clear times in a day's ⋮ (Travel features 9, parts 63 and 73). */
    lockDay: (day: number, locked: boolean) => apply(() => lockTripDayTimes(tripId, day, locked)),
    clearDay: (day: number) => apply(() => clearTripDayTimes(tripId, day)),
    /** Copy day to, for every day ticked there (Travel features 9, part 148). */
    copyDay: (from: number, to: number[]) => apply(() => copyTripDays(tripId, to.map((day) => ({ from, to: day })))),
    /** Best order for a day (Travel features part 5). */
    bestOrder: (day: number) => apply(() => orderTripDay(tripId, day)),
    /** Mass select's Mark done or not done: one request, the same as the single tick. */
    markDone: async (ids: string[], done: boolean) => {
      return run(async () => {
        await markActivityListDone(ids, done)
        await refresh()
      })
    },
    /** Save to saved places, for one card or every ticked one (Travel features 6, part 8). */
    savePlaces: (ids: string[]) =>
      run(async () => {
        await saveManyAsPlaces(ids)
        await refresh()
      }),
    /** Done, Must do, the lock, the name and the times are plain field changes, just saved. */
    setField: (
      activity: Activity,
      patch: {
        done?: boolean
        mustDo?: boolean
        title?: string
        startTime?: string | null
        durationMinutes?: number | null
        locked?: boolean
        overlapOk?: OverlapOk
      }
    ) =>
      run(async () => {
        await saveActivity({ activityId: activity.id, ...patch })
        await refresh()
      }),
  }
}

const asTimes = (times: ReadonlyMap<string, string | null>) => [...times].map(([activityId, startTime]) => ({ activityId, startTime }))

export type BoardActions = ReturnType<typeof useBoardActions>
