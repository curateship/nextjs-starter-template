import * as React from "react"

import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { takeNoteRequest, useTrip } from "@/components/travel/trip-context"
import { OpenTripNote } from "@/components/travel/trip-notes-panel"
import { TripMenu } from "@/components/travel/trip-menu"
import { SavingDocument } from "@/components/travel/saving-document"
import { NameInPlace } from "@/components/travel/saving-fields"
import { PhotoCreditLine } from "@/components/travel/unsplash-picker"
import { DashboardCardHeader, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { PageCover } from "@/components/shared/notes/page-cover"
import { SidePanelCollapseButton, useShowLeftPanel } from "@/components/shared/three-panels"
import { ScrollArea } from "@/components/ui/scroll-area"
import { readNotes } from "@/lib/travel/notes"
import { PANEL_GUTTER } from "@/lib/travel/panel-gutter"
import { TRIP_NAME_MAX } from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

/**
 * The trip's left panel. Its header is the Trips page's: the collapse icon,
 * the name and the ⋮, Trip settings (Tyler, 19 Dec 2026: "Replace the arrow in
 * top left panel with collapsible icon"); the way back to Trips is in the
 * middle header. Under it is the trip's description, written in place in the
 * shell's editor (task "Misc": "I want to also inline edit discription with
 * tiptap editor"). The trip's money and its notes are blocks in it, typed in
 * with "/". A note opened from the Notes block, from the Photos tab or from
 * the Trips dashboard takes the description's place until Back.
 */
export function TripDetailsPanel() {
  const { page, readOnly, noteRequest } = useTrip()
  const { trip } = page
  const [shown, setShown] = React.useState(noteRequest)
  const [seenRequest, setSeenRequest] = React.useState(noteRequest)
  if (noteRequest !== seenRequest) {
    setSeenRequest(noteRequest)
    setShown(noteRequest)
  }
  // A note opened from the Photos tab or the Trips dashboard comes forward with its panel, folded away or behind
  // another on a narrow screen (Travel polish 5, part 4). A moment later, once the panels have taken their saved
  // widths, and once per ask, so folding the panel again leaves it folded.
  const showLeft = useShowLeftPanel()
  React.useEffect(() => {
    if (!noteRequest?.noteId) return
    const timer = window.setTimeout(() => {
      if (takeNoteRequest(noteRequest)) showLeft?.()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [noteRequest, showLeft])
  const note = shown?.noteId ? page.notes.find((each) => each.id === shown.noteId) : undefined
  const hasList = React.useMemo(
    () => (readNotes(trip.description).content ?? []).some((block) => block.type === "noteNotes"),
    [trip.description]
  )

  // Written in place, as an activity's name is (Travel polish 6, part 15). Drawn twice, and only one ever shows.
  const save = useSaveTrip()
  const name = (wrap: boolean) => (
    <NameInPlace
      key={trip.id}
      value={trip.name}
      maxLength={TRIP_NAME_MAX}
      readOnly={readOnly}
      wrap={wrap}
      onSave={(next) => save({ name: next })}
    />
  )

  return (
    <div className="@container/trip-left relative flex min-h-0 flex-1 flex-col">
      <PageCover url={trip.coverUrl} />
      <DashboardCardHeader className={cn("relative gap-1", trip.coverUrl && "border-b-transparent")}>
        <SidePanelCollapseButton side="left" label="Hide the trip details" />
        {/* At the panel's narrowest the two icons leave the name no room, so it is typed on its own line under
            them (Travel polish part 7); a screen reader still finds the heading here. */}
        <h2 className={cn("flex min-w-0 flex-1", dashboardCardHeadingClassName)}>
          <span className="sr-only @[14rem]/trip-left:hidden">{trip.name}</span>
          <span className="hidden min-w-0 @[14rem]/trip-left:block">{name(false)}</span>
        </h2>
        {readOnly ? null : <TripMenu />}
      </DashboardCardHeader>
      <div
        className={cn(
          "relative px-2.25 pt-3 text-base leading-snug font-semibold @[14rem]/trip-left:hidden",
          trip.coverUrl && "drop-shadow-sm"
        )}
      >
        {name(true)}
      </div>
      {note ? (
        <OpenTripNote
          key={`${note.id}:${shown!.at}`}
          note={note}
          fresh={shown!.fresh === true}
          hasList={hasList}
          onBack={() => setShown(null)}
        />
      ) : (
        <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
          <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER)}>
            <TripDescription />
          </div>
        </ScrollArea>
      )}
    </div>
  )
}

/** The trip's description in place, and the cover's credit (the card with the name and dates went: task "Misc"). */
function TripDescription() {
  const { page, readOnly } = useTrip()
  const { trip } = page
  const save = useSaveTrip()
  return (
    <div className="grid gap-1">
      {/* Lock blocks in the trip's ⋮ makes it read only; the editor is made again when the lock changes. */}
      <SavingDocument
        key={trip.descriptionLocked ? "locked" : "open"}
        name={trip.id}
        value={trip.description}
        placeholder={trip.descriptionLocked ? "" : "Write something about the trip"}
        readOnly={readOnly}
        locked={trip.descriptionLocked}
        tripNotes
        photoWords={trip.destination || trip.name}
        onSave={(description) => save({ description })}
      />
      {trip.coverCredit ? <PhotoCreditLine credit={trip.coverCredit} /> : null}
    </div>
  )
}
