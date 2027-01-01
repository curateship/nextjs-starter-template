import * as React from "react"
import { CopyIcon, PinIcon, PinOffIcon, Trash2Icon } from "lucide-react"

import { HoldRows } from "@/components/travel/hold-rows"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { CrmRowMenu } from "@/components/crm/crm-row"
import { copyNote, pinNote, removeNote } from "@/lib/api/travel/trip-notes"
import { getTravelErrorMessage } from "@/lib/travel/errors"

/**
 * Right-click a note's row, or press and hold it on a phone, for Pin,
 * Duplicate and Delete (Tyler, 3 Nov 2026: "add right click feature to delete
 * and duplicate note in the notes list"). Delete puts the note in the trip's
 * Bin, so it doesn't ask first (part 6: "Same Bin as cards"). Wraps the rows,
 * in the Notes block and on the picked trip, and does nothing with no signal.
 */
export function NoteRowsMenu({ children }: { children: React.ReactNode }) {
  const { page, refreshTrip, readOnly } = useTrip()
  const [clicked, setClicked] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [run] = useTripAction(getTravelErrorMessage)
  const note = clicked ? page.notes.find((each) => each.id === clicked.id) : undefined
  const change = (work: () => Promise<unknown>) => () =>
    void run(async () => {
      await work()
      await refreshTrip()
    })
  if (readOnly) return children
  return (
    <>
      <HoldRows rightClick onHold={setClicked}>
        {children}
      </HoldRows>
      {clicked && note ? (
        <CrmRowMenu
          key={`${clicked.id}-${clicked.x}-${clicked.y}`}
          at={clicked}
          massSelect={null}
          items={[
            {
              label: note.pinned ? "Unpin" : "Pin",
              icon: note.pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />,
              onSelect: change(() => pinNote(note.id, !note.pinned)),
            },
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: change(() => copyNote(note.id)) },
            { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: change(() => removeNote(note.id)) },
          ]}
          onClose={() => setClicked(null)}
        />
      ) : null}
    </>
  )
}
