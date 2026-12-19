import { ArrowLeftIcon } from "lucide-react"

import { SavingDocument } from "@/components/travel/saving-document"
import { useTrip } from "@/components/travel/trip-context"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { saveNote } from "@/lib/api/travel/trip-notes"
import type { TripNote } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { PANEL_GUTTER } from "@/lib/travel/panel-gutter"
import { cn } from "@/lib/utils"

/**
 * One of the trip's notes, filling the left panel under the trip's header in
 * place of the description. It is the shell's editor, saving itself, with the
 * way back right under it (Tyler, 3 Nov 2026: "add a link here that says Back
 * to notes"). A trip with no Notes block has no list to go back to, so it
 * reads Back to description there.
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
  const { refresh, readOnly } = useTrip()
  const [runSave] = useAsyncAction(getTravelErrorMessage)
  return (
    <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
      <div data-side-panel-body="" className={cn(PANEL_GUTTER, "grid grid-cols-[minmax(0,1fr)] gap-1")}>
        <SavingDocument
          value={note.body}
          readOnly={readOnly}
          focus={fresh}
          onSave={(text) =>
            runSave(async () => {
              await saveNote(note.id, text)
              await refresh()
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
  )
}
