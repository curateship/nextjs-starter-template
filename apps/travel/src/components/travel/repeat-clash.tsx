import * as React from "react"

import { useTrip } from "@/components/travel/trip-context"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { clashingRuns, moveClashes, skipClashes } from "@/lib/travel/repeat-clash"
import type { ClashDays } from "@/lib/travel/repeat-schemas"
import { dayNumbers } from "@/lib/travel/repeat-words"
import { planRepeats, type Repeat } from "@/lib/travel/repeats"

/** The days a repeat clashes on, and the three answers to it. */
export type Clash = { title: string; days: number[]; skip: ClashDays; move: ClashDays; noRoom: number }

/**
 * Works out where a repeat would clash before it is saved, or null when it doesn't (Travel features 9, part 19).
 * `but` is the day of the card it is made from, which is on that day already.
 */
export function useFindClash() {
  const { repeats } = useTrip()
  const plan = useDayPlan()
  return (repeat: Repeat, but: number | null = null): Clash | null => {
    const { runs } = planRepeats([repeat], repeats.facts).get(repeat.id)!
    const taken = (day: number) => plan.taken(day, repeat.seriesId)
    const clashing = clashingRuns(runs, taken, repeats.facts.firstOpenDay).filter((run) => run.day !== but)
    if (!clashing.length) return null
    const move = moveClashes(clashing, runs, taken, plan.hoursOn)
    return {
      title: repeat.title,
      days: [...new Set(clashing.map((run) => run.day))],
      skip: skipClashes(clashing),
      move,
      noRoom: move.filter((day) => day.skip).length,
    }
  }
}

/** "Clashes on Days 9, 12 and 30." and what to do about it: Tyler, 27 Dec 2026: "Ask me once". */
export function ClashChoices({ clash, busy, onPick }: { clash: Clash; busy: boolean; onPick: (days: ClashDays) => void }) {
  const { noRoom } = clash
  return (
    <div className="grid gap-2">
      <Button type="button" variant="outline" disabled={busy} onClick={() => onPick(clash.skip)}>
        {clash.days.length === 1 ? "Skip that day" : "Skip those days"}
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => onPick(clash.move)}>
        Move to the next free time
      </Button>
      {noRoom ? (
        <p className="text-xs text-muted-foreground">
          {noRoom === 1 ? "1 day has no room and is skipped." : `${noRoom} days have no room and are skipped.`}
        </p>
      ) : null}
      <Button type="button" variant="outline" disabled={busy} onClick={() => onPick([])}>
        Let them overlap
      </Button>
    </div>
  )
}

export const clashLine = (clash: Clash) => `Clashes on ${dayNumbers(clash.days)}.`

/** The same question over the page, for a new time on every day of a repeat already made. Closing it changes nothing. */
export function useClashQuestion() {
  const [asked, setAsked] = React.useState<{ clash: Clash; answer: (days: ClashDays | null) => void } | null>(null)
  const settle = (days: ClashDays | null) => {
    asked?.answer(days)
    setAsked(null)
  }
  return {
    ask: (clash: Clash) => new Promise<ClashDays | null>((answer) => setAsked({ clash, answer })),
    question: (
      <Dialog open={asked !== null} onOpenChange={(open) => (open ? undefined : settle(null))}>
        <DialogContent variant="admin" className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{asked?.clash.title}</DialogTitle>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <DialogDescription>{asked ? clashLine(asked.clash) : null}</DialogDescription>
            {asked ? <ClashChoices clash={asked.clash} busy={false} onPick={settle} /> : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => settle(null)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  }
}
