import * as React from "react"

import { SavingDocument } from "@/components/travel/saving-document"
import { takeClickedOpen, useTrip } from "@/components/travel/trip-context"
import type { DayTicks } from "@/components/travel/use-day-ticks"
import { useSaveActivity } from "@/components/travel/use-save-activity"
import { isRepeatCard, type DrawnCard } from "@/lib/travel/repeat-cards"

/**
 * The activity's notes, always open to write in, as a task's notes are in
 * Project's right panel. Clicking a card open puts the blinking cursor in
 * them, under "Write something" (task "Misc").
 */
export function ActivityNotes({
  activity,
  readOnly: locked = false,
  ticks,
}: {
  activity: DrawnCard
  readOnly?: boolean
  /** A repeat's checklist is ticked for one day, whichever days its words are written for. */
  ticks?: DayTicks
}) {
  const [save] = useSaveActivity(activity.id)
  const { page, readOnly: noSignal } = useTrip()
  const [clicked] = React.useState(() => takeClickedOpen(activity.id))
  // A repeat's notes come after its days, so the cursor in them would scroll its lines out of sight.
  const focus = clicked && !isRepeatCard(activity)
  return (
    <SavingDocument
      // The card has its own space over the notes (`RecordNotes`).
      className="[&_.page-rte_.tiptap]:!pt-0"
      // A repeat's notes are the same on every day, so words that failed to save on one are kept for all.
      name={`${page.trip.id} ${isRepeatCard(activity) ? activity.repeat.id : activity.id}`}
      value={activity.notes}
      placeholder={isRepeatCard(activity) ? "Write something for every day" : undefined}
      focus={focus && !noSignal && !locked}
      readOnly={noSignal}
      locked={locked}
      ticks={ticks}
      photoWords={page.trip.destination || page.trip.name}
      onSave={(notes) => save({ notes })}
    />
  )
}
