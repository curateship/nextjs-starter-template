import * as React from "react"
import { StarIcon } from "lucide-react"

import { canRate } from "@/components/travel/activity-rating-fields"
import { STAR_ON } from "@/components/travel/stars"
import { CoverImage } from "@/components/travel/cover-image"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { saveRepeat } from "@/lib/api/travel/repeats"
import { saveAsPlace, unsaveAsPlace } from "@/lib/api/travel/saved-places"
import { saveActivity, type Activity } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { boardColumns } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { eachRepeat, isRepeatCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { kindWords } from "@/lib/travel/repeat-words"
import { cn } from "@/lib/utils"

/**
 * Rate the trip, from the trip's ⋮ menu only (Travel features 3, part 11;
 * Tyler, 5 Nov 2026: "Only from the menu"). It walks through every card that
 * can be rated, marked Done or with its day over, and has no rating yet
 * (Travel polish 8, part 13), one at a time, in the board's order:
 * stars, Would go again, Save to Places, then Next, Skip or Back. Each pick saves at once,
 * and Next, Skip and Back wait for it (Travel polish 2, part 5).
 * The cards are the ones unrated when it opened, so a card just rated stays
 * in the walk to come back to. A repeat comes up once, last, when one of its
 * days is Done or over, and its rating is for the whole of it (Travel features
 * 9, part 31). Save to Places is ticked while the place is in Places, and
 * unticking moves it to Places' Bin (Travel features 11, part 34). A repeat has
 * none, as in the right panel.
 */
export function RateTripDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dayLabel = useDayLabel()
  const { page, repeats, typesById, refresh, refreshTrip } = useTrip()
  const { trip } = page
  const [ids, setIds] = React.useState<string[]>([])
  const [at, setAt] = React.useState(0)
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const [wasOpen, setWasOpen] = React.useState(false)
  // Every one that can be rated now, whether or not it has a rating.
  const rateable = () => {
    const columns = [...boardColumns(trip.days, page.activities).entries()]
    const runs = repeats.cards.filter((card) => canRate(card, trip)).map((card) => card.repeat.seriesId)
    return [
      ...[...columns.slice(1), columns[0]].flatMap(([, cards]) => cards).filter((card) => canRate(card, trip)),
      ...eachRepeat(page).filter((card) => runs.includes(card.repeat.seriesId)),
    ]
  }
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setIds(rateable().flatMap((card) => (card.rating === null ? card.id : [])))
      setAt(0)
    }
  }

  const all: (Activity | RepeatCard)[] = [...page.activities, ...eachRepeat(page)]
  const card = all.find((each) => each.id === ids[at])
  const finished = at >= ids.length
  const rated = all.filter((activity) => ids.includes(activity.id) && activity.rating !== null).length
  const skipped = ids.length - rated

  function save(patch: { rating?: number | null; goAgain?: boolean }) {
    if (!card) return
    void run(async () => {
      if (isRepeatCard(card)) await saveRepeat({ repeatId: card.id, fromDay: null, patch })
      else await saveActivity({ activityId: card.id, ...patch })
      await refreshTrip()
    })
  }

  function keep(on: boolean) {
    if (!card) return
    void run(async () => {
      await (on ? saveAsPlace(card.id) : unsaveAsPlace(card.id))
      await refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rate the trip</DialogTitle>
          <DialogDescription>
            {ids.length === 0
              ? rateable().length
                ? "Every activity that can be rated has a rating."
                : "Nothing to rate yet. Mark an activity Done, or come back once its day is over."
              : finished
                ? skipped === 0
                  ? `${ids.length > 1 ? "All " : ""}${ids.length} rated`
                  : `${rated} rated, ${skipped} skipped`
                : `Card ${at + 1} of ${ids.length} with no rating.`}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {card && !finished ? (
            <div className="grid gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <CoverImage
                  url={card.photoUrl}
                  small
                  className="size-16 shrink-0 rounded-md object-cover"
                  fallback={
                    <span className="flex size-16 shrink-0 items-center justify-center rounded-md bg-muted">
                      <ActivityTypeIcon type={typeOf(card, typesById)} />
                    </span>
                  }
                />
                <span className="grid min-w-0">
                  <span className="truncate font-medium">{card.title}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {isRepeatCard(card) ? kindWords(card.repeat.rule) : card.day === null || card.day > trip.days ? "Ideas" : dayLabel(card.day, trip.startDate, todaysDay(trip))}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-0.5" role="group" aria-label={`Rating for ${card.title}`}>
                {[1, 2, 3, 4, 5].map((stars) => (
                  <Button
                    key={stars}
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${stars} of 5`}
                    aria-pressed={card.rating === stars}
                    disabled={busy}
                    onClick={() => save({ rating: card.rating === stars ? null : stars })}
                  >
                    <StarIcon
                      className={cn(
                        "size-6",
                        card.rating !== null && stars <= card.rating ? STAR_ON : "text-muted-foreground"
                      )}
                    />
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`rate-trip-again-${card.id}`}
                  checked={card.goAgain}
                  disabled={busy}
                  onCheckedChange={(checked) => save({ goAgain: checked === true })}
                />
                <Label htmlFor={`rate-trip-again-${card.id}`}>Would go again</Label>
              </div>
              {isRepeatCard(card) ? null : (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`rate-trip-save-${card.id}`}
                    checked={page.savedIds.includes(card.id)}
                    disabled={busy}
                    onCheckedChange={(checked) => keep(checked === true)}
                  />
                  <Label htmlFor={`rate-trip-save-${card.id}`}>Save to Places</Label>
                </div>
              )}
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          {/* Back stays on the last step too, to change a rating or give one skipped (Travel polish 5, part 9). */}
          {at > 0 && (card || finished) ? (
            <Button type="button" variant="outline" className="sm:mr-auto" disabled={busy} onClick={() => setAt(at - 1)}>
              Back
            </Button>
          ) : null}
          {card && !finished ? (
            <Button type="button" variant="outline" disabled={busy} onClick={() => setAt(at + 1)}>
              {card.rating ? "Next" : "Skip"}
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
