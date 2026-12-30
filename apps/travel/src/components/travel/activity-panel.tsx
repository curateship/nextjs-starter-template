import * as React from "react"
import { Link } from "@tanstack/react-router"
import { CheckIcon, CircleCheckIcon, CircleIcon, HistoryIcon, SquareMousePointerIcon } from "lucide-react"

import { ActivityDetails, ActivityTitle } from "@/components/travel/activity-details"
import { ActivityMenu } from "@/components/travel/activity-menu"
import { ActivityNotes } from "@/components/travel/activity-notes"
import { useBoardActions } from "@/components/travel/board-actions"
import { ActivityPhotosRow } from "@/components/travel/activity-photos-row"
import { InPlacesQuestion } from "@/components/travel/copy-question"
import { BlendedBanner } from "@/components/travel/panel-bits"
import { RepeatPanel } from "@/components/travel/repeat-panel"
import { PhotoCreditLine } from "@/components/travel/unsplash-picker"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { useTripAction } from "@/components/travel/use-trip-action"
import { DashboardCardHeader, DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Activity } from "@/lib/api/travel/trips"
import { beenHereText } from "@/lib/travel/been-here"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { linesTop, PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/travel/panel-gutter"
import { repeatsOf } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

/**
 * The open activity, in the right panel: its name written in place in the
 * header, its details one per line (task "Misc 3": "Move all these out of the 2 dot
 * dropdown into the right panel", then "revamp ui"), its row of photos, then
 * its notes in the shell's editor with its toolbar over selected words, as a
 * task's notes do in Project. Add tips, Duplicate and
 * Delete are in the ⋮ in the header, and Done is in the footer.
 *
 * It has no ×: the first activity opens on arrival and another opens when
 * its card is clicked (UI standard, "The right panel has no × and is never
 * emptied by hand").
 */
export function ActivityPanel({ activityId }: { activityId: string | undefined }) {
  const { page } = useTrip()
  const activity = activityId ? page.activities.find((item) => item.id === activityId) : undefined
  if (!activity && activityId && repeatsOf(page).some((repeat) => activityId.startsWith(repeat.id))) return <RepeatPanel id={activityId} />
  if (!activity) {
    return (
      <>
        <DashboardCardHeader>
          <h2 className="text-sm font-medium">Activity</h2>
        </DashboardCardHeader>
        <div className="grid flex-1 content-center justify-items-center gap-2 p-6 text-center">
          <SquareMousePointerIcon className="size-5 text-muted-foreground" aria-hidden />
          <p className="max-w-56 text-sm text-muted-foreground">
            {page.activities.length === 0
              ? "Add an activity with + Add, then click it to see its details here."
              : "Click an activity to see its details here."}
          </p>
        </div>
      </>
    )
  }
  return <OpenActivity activity={activity} />
}

function OpenActivity({ activity }: { activity: Activity }) {
  const { typesById, readOnly } = useTrip()
  // A picture whose address no longer loads is left out rather than drawn broken.
  const [broken, setBroken] = React.useState<string | null>(null)
  // Bumped when the notes change from outside the editor, such as AI tips, so the editor reads them again.
  const [notesRound, setNotesRound] = React.useState(0)
  const banner = activity.photoUrl && activity.photoUrl !== broken ? activity.photoUrl : null
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* The picture lies behind the top of the panel, as the trip's cover does on the left (task "Misc"). */}
      {banner ? <BlendedBanner url={banner} onBroken={() => setBroken(banner)} /> : null}
      <DashboardCardTitleHeader
        className={cn("relative", banner && "border-b-transparent")}
        icon={<ActivityTypeIcon type={typeOf(activity, typesById)} />}
        title={<ActivityTitle key={activity.id} activity={activity} />}
        action={readOnly ? undefined : <ActivityMenu activity={activity} onNotesChanged={() => setNotesRound((was) => was + 1)} />}
      />
      <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
        <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, linesTop(banner !== null))}>
          {/* Task "Misc 3": the details as lines above the notes (Tyler, 20 Dec 2026: "Above the notes"), then the
              row of photos at their foot, where the Picture line was. The name is written in place in the header. */}
          {readOnly ? null : <PlaceCopyQuestion activityId={activity.id} />}
          <BeenHereLine activityId={activity.id} />
          {/* A change shows before its save ends, so each activity has its own, never the last one opened's. */}
          <ActivityDetails key={`details:${activity.id}`} activity={activity} />
          <ActivityPhotosRow key={`photos:${activity.id}`} activity={activity} />
          <ActivityNotes key={`${activity.id}:${notesRound}`} activity={activity} />
          {/* A credited picture says whose it is wherever it shows, as its licence asks. */}
          {banner && activity.photoCredit ? <PhotoCreditLine credit={activity.photoCredit} /> : null}
        </div>
      </ScrollArea>
      {readOnly ? null : <ActivityFooter key={activity.id} activity={activity} />}
    </div>
  )
}

/** The question after a detail that Places has too was changed. It stands clear of the lines, as a card does. */
function PlaceCopyQuestion({ activityId }: { activityId: string }) {
  const { refresh } = useTrip()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  return (
    <InPlacesQuestion
      activityId={activityId}
      busy={busy}
      run={(change) =>
        run(async () => {
          await change()
          await refresh()
        })
      }
    />
  )
}

/**
 * The open activity's footer, pinned to the panel's bottom with a line above
 * it, as Project's task footer is (the Admin 3 panel design, 6 Nov 2026): the
 * activity's state on the left, and the one way to change it on the right.
 * Done is the only state an activity has, since bookings went on 2 Nov 2026.
 */
function ActivityFooter({ activity }: { activity: Activity }) {
  const actions = useBoardActions()
  // It changes on the click, as the List's tick does (Travel polish 5, part 1).
  const { done, press } = useDoneTick(activity.done, () => actions.setField(activity, { done: !activity.done }))
  return (
    <div className={cn("flex shrink-0 flex-wrap items-center gap-2 border-t", PANEL_FOOTER_PADDING)}>
      <span className={cn("flex items-center gap-1.5 text-sm", !done && "text-muted-foreground")}>
        {done ? <CircleCheckIcon className="size-4" aria-hidden /> : <CircleIcon className="size-4" aria-hidden />}
        {done ? "Done" : "Not done yet"}
      </span>
      <Button
        type="button"
        variant={done ? "outline" : "default"}
        className="ml-auto"
        onClick={press}
      >
        {done ? null : <CheckIcon className="size-4" />}
        {done ? "Mark not done" : "Mark done"}
      </Button>
    </div>
  )
}

/**
 * "Been here: Kyoto, March 2026, you gave it 2 of 5" (Travel features 3, part
 * 10), when this card's place was done on another trip. The trip's name opens
 * that visit.
 */
function BeenHereLine({ activityId }: { activityId: string }) {
  const { page } = useTrip()
  const visit = page.beenHere.find((each) => each.activityId === activityId)
  if (!visit) return null
  const [, rest] = beenHereText(visit).split(`Been here: ${visit.tripName}`)
  return (
    // Words, so they are as far from the header as from the panel's sides.
    <p className="flex items-start gap-2 pt-2 text-sm text-muted-foreground">
      <HistoryIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        Been here:{" "}
        <Link
          to="/trips/$tripId"
          params={{ tripId: visit.tripId }}
          search={{ open: visit.visitId }}
          className="underline underline-offset-2 hover:text-foreground"
        >
          {visit.tripName}
        </Link>
        {rest}
      </span>
    </p>
  )
}
