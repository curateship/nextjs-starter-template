import * as React from "react"

import { SavingDocument } from "@/components/travel/saving-document"
import { takeClickedOpen, useTrip } from "@/components/travel/trip-context"
import { useSaveActivity } from "@/components/travel/use-save-activity"
import type { Activity } from "@/lib/api/travel/trips"

/**
 * The activity's notes, always open to write in, as a task's notes are in
 * Project's right panel. Clicking a card open puts the blinking cursor in
 * them, under "Write something" (task "Misc").
 */
export function ActivityNotes({ activity }: { activity: Activity }) {
  const [save] = useSaveActivity(activity.id)
  const { page, readOnly } = useTrip()
  const [focus] = React.useState(() => takeClickedOpen(activity.id))
  return (
    <SavingDocument
      // Under the photos or the Been here line, the panel's own space between rows is enough.
      className="[&:not(:first-child)_.page-rte_.tiptap]:!pt-1"
      name={`${page.trip.id} ${activity.id}`}
      value={activity.notes}
      focus={focus && !readOnly}
      readOnly={readOnly}
      photoWords={page.trip.destination || page.trip.name}
      onSave={(notes) => save({ notes })}
    />
  )
}
