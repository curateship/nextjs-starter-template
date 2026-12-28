import { BookmarkPlusIcon, CheckIcon, Loader2Icon, StarIcon } from "lucide-react"

import { STAR_ON } from "@/components/travel/stars"
import { useSaveActivity } from "@/components/travel/use-save-activity"
import { useShownValue } from "@/components/travel/use-shown-value"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { saveAsPlace } from "@/lib/api/travel/saved-places"
import { dayHasPassed } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { isRepeatCard, type DrawnCard } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

/** Whether an activity can be rated yet: it's marked Done, or its day is over (task part 26). */
export function canRate(activity: DrawnCard, trip: { startDate: string | null; timeZone: string | null }) {
  return activity.done || (activity.day !== null && dayHasPassed(trip, activity.day))
}

/**
 * Stars and "Would go again" for an activity that's done (task part 26), and
 * a one-press "Save to saved places" (task part 41) so a good one can come
 * on the next trip. The button reads "Saved" while the place is in Saved
 * places, and pressing it then adds nothing (Travel polish 3, part 22). Pressing the star already set clears the rating.
 */
export function ActivityRatingFields({ activity }: { activity: DrawnCard }) {
  const [save] = useSaveActivity(activity.id)
  // Both change on the click (Travel polish 5, part 1).
  const rating = useShownValue(activity.rating, (next) => save({ rating: next }))
  const goAgain = useShownValue(activity.goAgain, (next) => save({ goAgain: next }))
  const { page, refresh } = useTrip()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const idBase = `activity-${activity.id}`
  const saved = page.savedIds.includes(activity.id)

  return (
      <div className="grid gap-3">
        <div className="flex items-center gap-0.5" role="group" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((stars) => (
            <Button
              key={stars}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`${stars} of 5`}
              aria-pressed={rating.value === stars}
              onClick={() => rating.set(rating.value === stars ? null : stars)}
            >
              <StarIcon
                className={cn(
                  "size-5",
                  rating.value !== null && stars <= rating.value
                    ? STAR_ON
                    : "text-muted-foreground"
                )}
              />
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${idBase}-again`}
            checked={goAgain.value}
            onCheckedChange={(checked) => goAgain.set(checked === true)}
          />
          <Label htmlFor={`${idBase}-again`}>Would go again</Label>
        </div>
        {isRepeatCard(activity) ? null : <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            aria-disabled={saved || undefined}
            onClick={() => {
              if (saved) return
              void run(async () => {
                await saveAsPlace(activity.id)
                await refresh()
              })
            }}
          >
            {busy ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : saved ? (
              <CheckIcon className="size-4" />
            ) : (
              <BookmarkPlusIcon className="size-4" />
            )}
            {saved ? "Saved" : "Save to saved places"}
          </Button>
        </div>}
      </div>
  )
}
