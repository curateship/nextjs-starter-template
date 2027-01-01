import type * as React from "react"
import { ArrowLeftIcon } from "lucide-react"

import { SavingDocument } from "@/components/travel/saving-document"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { copyNote, pinNote, removeNote, saveNote } from "@/lib/api/travel/trip-notes"
import type { TripNote } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"

/**
 * One of the trip's notes, filling the left panel under the trip's header in
 * place of the description. It is the shell's editor, saving itself, with the
 * way back right under it (Tyler, 3 Nov 2026: "add a link here that says Back
 * to notes"). A trip with no Notes block has no list to go back to, so it
 * reads Back to description there.
 *
 * Pin, Duplicate and Delete are words in a light grey footer that stays in
 * view, the same three a right-click on the note's row gives (Travel polish 4,
 * part 13; Travel trips 4, part 12). There is no ⋮, since there is no more. Pin
 * stays on the note, Duplicate opens the copy, and Delete sends the note to
 * the trip's bin and goes back. With no signal they are hidden.
 */
export function OpenTripNote({
  note,
  fresh,
  hasList,
  onBack,
}: {
  note: TripNote
  /** Just made, so the cursor starts in it. */
  fresh: boolean
  /** The description holds the Notes block. */
  hasList: boolean
  onBack: () => void
}) {
  const { page, refreshTrip, readOnly, openTripNote } = useTrip()
  const [runSave] = useTripAction(getTravelErrorMessage)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  /** A refused change says why in the error toast and leaves the note open. */
  const change = (work: () => Promise<unknown>, then?: () => void) =>
    void run(async () => {
      await work()
      await refreshTrip()
    }).then((ok) => (ok ? then?.() : undefined))
  function duplicate() {
    let copy = ""
    change(
      async () => {
        copy = (await copyNote(note.id)).id
      },
      () => openTripNote(copy)
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
        <div data-side-panel-body="" className={cn(PANEL_GUTTER, "grid grid-cols-[minmax(0,1fr)] gap-1")}>
          <SavingDocument
            name={`${page.trip.id} ${note.id}`}
            value={note.body}
            readOnly={readOnly}
            focus={fresh}
            photoWords={page.trip.destination || page.trip.name}
            onSave={(text) =>
              runSave(async () => {
                await saveNote(note.id, text)
                await refreshTrip()
              })
            }
          />
          <div>
            <Button type="button" variant="link" size="sm" className="px-0" onClick={onBack}>
              <ArrowLeftIcon className="size-4" />
              {hasList ? "Back to notes" : "Back to description"}
            </Button>
          </div>
        </div>
      </ScrollArea>
      {readOnly ? null : (
        <div className={cn("flex shrink-0 gap-2 border-t bg-muted/50", PANEL_FOOTER_PADDING)}>
          <FootButton disabled={busy} onClick={() => change(() => pinNote(note.id, !note.pinned))}>
            {note.pinned ? "Unpin" : "Pin"}
          </FootButton>
          <FootButton disabled={busy} onClick={duplicate}>
            Duplicate
          </FootButton>
          <FootButton
            disabled={busy}
            className="text-destructive hover:text-destructive"
            onClick={() => change(() => removeNote(note.id), onBack)}
          >
            Delete
          </FootButton>
        </div>
      )}
    </div>
  )
}

/** As tight as an open record's footer buttons, so three words fit the panel at its narrowest. */
const FootButton = ({ className, ...props }: React.ComponentProps<typeof Button>) => (
  <Button type="button" variant="outline" className={cn("min-w-0 flex-auto px-2", className)} {...props} />
)
