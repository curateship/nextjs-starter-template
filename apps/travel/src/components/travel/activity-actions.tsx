import { BookmarkCheckIcon, BookmarkPlusIcon, CheckIcon, CopyIcon, SparklesIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import type { RecordAction } from "@/components/shared/record-footer"
import { addToAnotherTripAction } from "@/components/travel/add-to-trip"
import { useBoardActions } from "@/components/travel/board-actions"
import { goingCard } from "@/components/travel/place-actions"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import type { Activity } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"

/** Mark done, or Mark not done, on an activity and on a repeat's day. */
export const doneAction = (done: boolean, act: () => void): RecordAction => ({
  tick: "done",
  label: done ? "Mark not done" : "Mark done",
  short: done ? "Not done" : "Done",
  icon: done ? Undo2Icon : CheckIcon,
  primary: true,
  act,
})

/**
 * What can be done to an activity. Its panel's footer and its right-click both
 * ask here, so neither has something the other lacks (Travel trips 4, part 6).
 * Delete moves it to the trip's Bin, where Put back returns it, so it doesn't
 * ask first. Nothing with no signal, when none of it could be saved.
 */
export function useActivityActions() {
  const { page, yours, readOnly } = useTrip()
  const actions = useBoardActions()
  /** `tick` is the open panel's own, which has changed before the save ends. */
  return (activity: Activity, tick?: { done: boolean; press: () => void }): RecordAction[] => {
    if (readOnly) return []
    const saved = page.savedIds.includes(activity.id)
    return [
      doneAction(tick?.done ?? activity.done, tick?.press ?? (() => void actions.setField(activity, { done: !activity.done }))),
      { tick: "copy", label: "Duplicate", short: "Copy", icon: CopyIcon, act: () => void actions.duplicate(activity) },
      {
        tick: "save",
        label: saved ? "Saved" : "Save to Places",
        short: saved ? "Saved" : "Save",
        icon: saved ? BookmarkCheckIcon : BookmarkPlusIcon,
        refusal: saved ? "This is already in Places." : null,
        act: () => void actions.savePlaces([activity.id]),
      },
      ...(yours?.otherTrips ? [addToAnotherTripAction(page.trip.id, goingCard(activity))] : []),
      { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => void actions.remove([activity.id]) },
    ]
  }
}

/** A record's buttons with Add tips among them. Delete stays last (Tyler, 1 Jan 2027: "delete always bottom"). */
export function withTips(actions: readonly RecordAction[], busy: boolean, act: () => void): RecordAction[] {
  const tips: RecordAction = { tick: "tips", label: busy ? "Writing tips…" : "Add tips", short: "Tips", icon: SparklesIcon, busy, act }
  return [...actions.filter((action) => !action.destructive), tips, ...actions.filter((action) => action.destructive)]
}

/** Tips by AI, which go at the end of the notes (More Travel features part 5: "Into the card's notes"). */
export function useAddTips(add: () => Promise<unknown>) {
  const { refreshTrip } = useTrip()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const write = () =>
    run(async () => {
      await add()
      await refreshTrip()
    })
  return [write, busy] as const
}
