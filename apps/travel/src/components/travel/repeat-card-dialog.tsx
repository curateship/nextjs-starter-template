import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { useRepeatActions } from "@/components/travel/repeat-actions"
import { ClashChoices, clashLine, useFindClash, type Clash } from "@/components/travel/repeat-clash"
import { EVERY_DAY, RepeatFields, type RepeatDays } from "@/components/travel/repeat-fields"
import { useTrip } from "@/components/travel/trip-context"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { Activity } from "@/lib/api/travel/trips"
import { newRule, picksDays } from "@/lib/travel/repeat-rules"
import type { ClashDays } from "@/lib/travel/repeat-schemas"
import { NEW_REPEAT, planRepeats, type Repeat } from "@/lib/travel/repeats"
import { DAY_PART_LABEL } from "@/lib/travel/rules"

/**
 * Repeat on a card's right-click (Travel features 9, part 108): which days,
 * then the clash question. The card itself becomes its own day of the repeat,
 * with everything it has.
 */
export function RepeatCardDialog({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const { page, repeats } = useTrip()
  const actions = useRepeatActions()
  const findClash = useFindClash()
  const { day, startTime, durationMinutes, mustDo, dayPart } = activity
  // A repeat has neither, so it says so of a card that does.
  const lost = [mustDo ? "Must do" : null, dayPart && !startTime ? DAY_PART_LABEL[dayPart] : null].filter(Boolean).join(" or ")
  const [picked, setPicked] = React.useState<RepeatDays>(EVERY_DAY)
  const [clash, setClash] = React.useState<Clash | null>(null)

  async function make(answer?: ClashDays) {
    const rule = newRule({ startTime, durationMinutes }, picked)
    const draft: Repeat = { ...NEW_REPEAT, ...activity, seriesId: activity.id, rule, photos: [], days: [] }
    if (!answer) {
      const found = findClash(draft, day)
      if (found) {
        setClash(found)
        return
      }
    }
    const { runs, leftOut } = planRepeats([draft], repeats.facts).get(draft.id)!
    const shown = day !== null && !picksDays(rule) && (leftOut.some((each) => each.day === day) || !runs.some((run) => run.day === day))
    const { kind, weekdays, everyOther, every, perWeek, from, to, after } = rule
    const ok = await actions.fromCard({ activityId: activity.id, rule: { kind, weekdays, everyOther, every, perWeek, from, to, after }, shown, days: answer }, day)
    if (ok) onClose()
    else setClash(null)
  }

  return (
    <Dialog open onOpenChange={(open) => (open || actions.busy ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Repeat {activity.title}</DialogTitle>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <DialogDescription>
            {clash ? clashLine(clash) : [`It keeps everything it has${day === null ? "" : ` and stays on Day ${day}`}.`, lost && `${lost} doesn't repeat.`].filter(Boolean).join(" ")}
          </DialogDescription>
          {clash ? (
            <ClashChoices clash={clash} busy={actions.busy} onPick={(days) => void make(days)} />
          ) : (
            <RepeatFields id="repeat-card" value={picked} trip={page.trip} startDay={day ?? 1} onChange={(next) => next && setPicked(next)} />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant={clash ? "ghost" : "outline"} disabled={actions.busy} onClick={clash ? () => setClash(null) : onClose}>
            {clash ? "Back" : "Cancel"}
          </Button>
          {clash ? null : (
            <Button type="button" disabled={actions.busy} onClick={() => void make()}>
              {actions.busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Repeat
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
