import { Loader2Icon, PinIcon, PlusIcon } from "lucide-react"

import { holdMark } from "@/components/shared/hold-rows"
import { NoteRowsMenu } from "@/components/travel/note-menu"
import { STAR_ON } from "@/components/travel/stars"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { SideRows } from "@/components/shared/notes/side-rows"
import { Button } from "@/components/ui/button"
import { newTripNote } from "@/lib/api/travel/trip-notes"
import { formatLongDate, todayIn } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { noteFirstLine as firstLine } from "@/lib/travel/notes"

/**
 * The trip's notes, in the Notes block (Travel features 6, part 2), in the
 * rows every block draws: each note's first line with the day it last changed
 * on the right, pinned ones first (Travel features 4, part 7), then newest
 * first. Five of them, then "Show all 12", and New note under them. A click
 * opens the note in the left panel, and a right-click has its menu
 * (`note-menu.tsx`).
 */
export function TripNotesList() {
  const { page, refreshTrip, readOnly, openTripNote } = useTrip()
  const [run, busy] = useTripAction(getTravelErrorMessage)

  async function create() {
    let id = ""
    const ok = await run(async () => {
      id = (await newTripNote(page.trip.id)).id
      await refreshTrip()
    })
    if (ok) openTripNote(id, { fresh: true })
  }

  return (
    <NoteRowsMenu>
      <SideRows
        empty="No notes yet."
        rows={page.notes.map((note) => ({
          key: note.id,
          name: (
            <span {...holdMark(note.id)} className="flex min-w-0 items-center gap-1.5">
              {note.pinned ? <PinIcon className={`size-3.5 shrink-0 ${STAR_ON}`} aria-label="Pinned" role="img" /> : null}
              <span className="truncate">{firstLine(note.body)}</span>
            </span>
          ),
          // The reader's own day. The block is only ever drawn in the browser, so no server page can differ.
          value: formatLongDate(todayIn(null, new Date(note.updatedAt))),
          onPress: () => openTripNote(note.id),
        }))}
        after={
          readOnly ? null : (
            <div className="p-1.5">
              <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void create()}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
                New note
              </Button>
            </div>
          )
        }
      />
    </NoteRowsMenu>
  )
}
