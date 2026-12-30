import * as React from "react"
import { BookmarkCheckIcon, BookmarkPlusIcon, CalendarPlusIcon, CopyIcon, Loader2Icon, SparklesIcon, Trash2Icon } from "lucide-react"

import { FoldingMenu, MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { AddToAnotherTrip } from "@/components/travel/add-to-trip"
import { useBoardActions } from "@/components/travel/board-actions"
import { goingCard } from "@/components/travel/place-actions"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { addTips } from "@/lib/api/travel/place-tips"
import type { Activity } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"

/**
 * The open activity's ⋮: its actions alone, as wide as its longest row. Add
 * tips, Duplicate activity, Save to Places ("Saved" once it is there, as on a
 * card's right-click) and Add to another trip, then Delete activity in red under a line (task
 * "Misc 3": "Add delete actvitiy button here"). The activity's details moved
 * out of it into the right panel on 20 Dec 2026 ("Move all these out of the 2
 * dot dropdown into the right panel"; `activity-details.tsx`). With the
 * details in it, the menu was taller than the screen and Delete sat below its
 * scroll.
 */
export function ActivityMenu({ activity, onNotesChanged }: { activity: Activity; onNotesChanged: () => void }) {
  const { page, yours, refresh } = useTrip()
  const placeSaved = page.savedIds.includes(activity.id)
  const [open, setOpen] = React.useState(false)
  const spot = React.useRef<HTMLDivElement>(null)
  // Where Add to another trip's box stands, while it is open.
  const [sendingAt, setSendingAt] = React.useState<{ x: number; y: number } | null>(null)
  const actions = useBoardActions()
  const [runTips, writingTips] = useTripAction(getTravelErrorMessage)

  // AI tips go at the end of the notes (More Travel features part 5: "Into the card's notes"). The menu stays
  // open while the AI writes, then the notes show them.
  async function tips() {
    const ok = await runTips(async () => {
      await addTips(activity.id)
      await refresh()
    })
    if (ok) {
      setOpen(false)
      onNotesChanged()
    }
  }

  return (
    <div ref={spot}>
      <FoldingMenu
        label="More for this activity"
        fit
        busy={writingTips}
        open={open}
        onOpenChange={setOpen}
        // Focus going back to the ⋮ would close the box that has just opened.
        onCloseAutoFocus={(event) => (sendingAt ? event.preventDefault() : undefined)}
      >
        <MenuAction
          icon={writingTips ? <Loader2Icon className="size-4 animate-spin" /> : <SparklesIcon className="size-4" />}
          disabled={writingTips}
          onClick={() => void tips()}
        >
          {writingTips ? "Writing tips…" : "Add tips"}
        </MenuAction>
        <MenuAction
          icon={<CopyIcon className="size-4" />}
          disabled={actions.busy}
          onClick={() => {
            setOpen(false)
            void actions.duplicate(activity)
          }}
        >
          Duplicate activity
        </MenuAction>
        <MenuAction
          icon={placeSaved ? <BookmarkCheckIcon className="size-4" /> : <BookmarkPlusIcon className="size-4" />}
          disabled={actions.busy || placeSaved}
          onClick={() => {
            setOpen(false)
            void actions.savePlaces([activity.id])
          }}
        >
          {placeSaved ? "Saved" : "Save to Places"}
        </MenuAction>
        {yours?.otherTrips ? (
          <MenuAction
            icon={<CalendarPlusIcon className="size-4" />}
            onClick={() => {
              const dots = spot.current!.getBoundingClientRect()
              setSendingAt({ x: dots.left, y: dots.bottom })
              setOpen(false)
            }}
          >
            Add to another trip
          </MenuAction>
        ) : null}
        <MenuLine />
        {/* Delete moves it to the trip's bin, where Put back returns it, so it doesn't ask first. */}
        <MenuAction
          icon={<Trash2Icon className="size-4" />}
          destructive
          disabled={actions.busy}
          onClick={() => {
            setOpen(false)
            void actions.remove([activity.id])
          }}
        >
          Delete activity
        </MenuAction>
      </FoldingMenu>
      {sendingAt ? <AddToAnotherTrip at={sendingAt} tripId={page.trip.id} place={goingCard(activity)} onClose={() => setSendingAt(null)} /> : null}
    </div>
  )
}
