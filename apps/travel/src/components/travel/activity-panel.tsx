import { SquareMousePointerIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { RecordFooter } from "@/components/shared/record-footer"
import { useActivityActions, useAddTips, withTips } from "@/components/travel/activity-actions"
import { ActivityDetails } from "@/components/travel/activity-details"
import { ActivityNotes } from "@/components/travel/activity-notes"
import { useBoardActions } from "@/components/travel/board-actions"
import { InPlacesQuestion, NameSpot } from "@/components/travel/copy-question"
import { OwnCover } from "@/components/travel/own-cover"
import { RecordNotes } from "@/components/travel/place-details"
import { doneStatus } from "@/components/travel/record-lines"
import { RepeatPanel } from "@/components/travel/repeat-panel"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { useRename } from "@/components/travel/use-save-activity"
import { useTripAction } from "@/components/travel/use-trip-action"
import { addTips } from "@/lib/api/travel/place-tips"
import type { Activity } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { repeatsOf } from "@/lib/travel/repeat-cards"

/**
 * The open activity, in the right panel, as every record is drawn
 * (`RecordFrame`, Travel trips 4, part 6): its name, renamed in place, with a
 * dot for whether it is done, its Details with a Contact tab, its notes, and
 * what can be done to it in the footer, Add tips too.
 *
 * The first activity opens on arrival and another opens when its card is
 * clicked, so the panel is never emptied by hand.
 */
export function ActivityPanel({ activityId }: { activityId: string | undefined }) {
  const { page } = useTrip()
  const activity = activityId ? page.activities.find((item) => item.id === activityId) : undefined
  if (!activity && activityId && repeatsOf(page).some((repeat) => activityId.startsWith(repeat.id))) return <RepeatPanel id={activityId} />
  if (!activity) {
    return (
      <EmptyRecord
        title="Activity"
        icon={<SquareMousePointerIcon />}
        line={page.activities.length === 0 ? "This trip has no activities yet." : "No activity is open."}
        hideLabel="Hide the activity"
      />
    )
  }
  // A change shows before its save ends, so each activity has its own, never the last one opened's.
  return <OpenActivity key={activity.id} activity={activity} />
}

function OpenActivity({ activity }: { activity: Activity }) {
  const { typesById, readOnly } = useTrip()
  const actions = useBoardActions()
  const actionsOf = useActivityActions()
  const rename = useRename(activity.id)
  const [writeTips, writingTips] = useAddTips(() => addTips(activity.id))
  // It changes on the click, as the List's tick does (Travel polish 5, part 1).
  const tick = useDoneTick(activity.done, () => actions.setField(activity, { done: !activity.done }))
  return (
    <OwnCover url={activity.photoUrl}>
      <RecordFrame
        avatar={<ActivityTypeIcon type={typeOf(activity, typesById)} />}
        title={activity.title}
        titleEnd={<NameSpot />}
        status={doneStatus(tick.done)}
        hideLabel="Hide the activity"
        onRename={readOnly ? undefined : rename}
        body={
          <>
            {readOnly ? null : <PlaceCopyQuestion activityId={activity.id} />}
            <ActivityDetails activity={activity} done={tick.done} onDone={tick.press} />
            <RecordNotes writing={writingTips}>
              <ActivityNotes activity={activity} />
            </RecordNotes>
          </>
        }
        footer={
          readOnly ? undefined : (
            <RecordFooter
              kind="travel-activity"
              defaults={["done", "tips"]}
              label="More for this activity"
              actions={withTips(actionsOf(activity, tick), writingTips, () => void writeTips())}
            />
          )
        }
      />
    </OwnCover>
  )
}

/** The question after a detail that Places has too was changed. It hangs from the line that was changed. */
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
