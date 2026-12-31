import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { deleteRepeat, joinIntoRepeat, makeDayItsOwnCard, saveRepeat, saveRepeatDays, setRepeatOn, skipRepeats, turnIntoRepeat } from "@/lib/api/travel/repeats"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { boardColumns } from "@/lib/travel/board"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { readRunId, repeatsOf, runId, type RepeatCard } from "@/lib/travel/repeat-cards"
import type { OwnTime } from "@/lib/travel/repeat-rules"
import type { RepeatCardInput, RepeatDayPatch, UpdateRepeatInput } from "@/lib/travel/repeat-schemas"
import { hasDaysBefore, seriesOf, type Repeat } from "@/lib/travel/repeats"

type DayAndTime = { day: number; slot: number }

/** Takes a repeat of so many times a week off a day it was put on: nothing of that day is left (Travel features 9, part 117). */
export const NOT_THAT_DAY = {
  added: false, shown: false, skip: null, ownTime: null, done: false, notes: "", ticks: null, overlapOk: null,
} satisfies RepeatDayPatch

/** Every change to a repeat, in one place, as `useBoardActions` is for cards (Travel features 9, stage 2). */
export function useRepeatActions() {
  const { page, refreshTrip, openActivity, openActivityId } = useTrip()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const apply = React.useCallback(
    (change: () => Promise<unknown>) =>
      run(async () => {
        await change()
        await refreshTrip()
      }),
    [refreshTrip, run]
  )
  /** Makes a change that swaps cards and repeats, and keeps what was open in the right panel open as what it is now. */
  async function swap(gone: readonly string[], change: () => Promise<string>) {
    const openNow = openActivityId && gone.includes(readRunId(openActivityId)?.repeatId ?? openActivityId)
    let next = ""
    const ok = await apply(async () => {
      next = await change()
    })
    if (ok && openNow) await openActivity(next)
    return ok
  }
  return {
    busy,
    save: (input: UpdateRepeatInput) => apply(() => saveRepeat(input)),
    /** Off from today on, or on again (part 119). */
    switchOn: (repeatId: string, on: boolean) => apply(() => setRepeatOn(repeatId, on)),
    /** One day of it becomes a card, which opens in its place when that day was open (part 110). */
    toCard: async (repeatId: string, { day, slot }: DayAndTime) => {
      const wasOpen = openActivityId === runId(repeatId, day, slot)
      let id = ""
      const ok = await apply(async () => {
        id = (await makeDayItsOwnCard({ repeatId, day, slot })).id
      })
      if (ok && wasOpen) await openActivity(id)
      return ok
    },
    /** A card becomes a repeat (part 108). */
    fromCard: (input: RepeatCardInput, day: number | null) =>
      swap([input.activityId], async () => {
        const { id } = await turnIntoRepeat(input)
        return day === null ? id : runId(id, day, 0)
      }),
    /** Copies of one card become a repeat on their days (part 109). */
    join: (ids: string[], first: DayAndTime) => swap(ids, async () => runId((await joinIntoRepeat(ids)).id, first.day, first.slot)),
    /** One change to one of its days, or the same to several. */
    setDays: (repeatId: string, days: DayAndTime[], patch: RepeatDayPatch) => apply(() => saveRepeatDays({ repeatId, days, patch })),
    /** Puts a repeat of so many times a week on a day, at its own time or another (part 117). */
    addTo: (repeat: Repeat, day: number, startTime: string | null) => {
      const slots = seriesOf(repeatsOf(page), repeat).flatMap((half) => half.days.flatMap((row) => (row.day === day ? row.slot : [])))
      const [usual] = repeat.rule.times
      const ownTime = startTime === null || startTime === usual.startTime ? null : { startTime, durationMinutes: usual.durationMinutes }
      return apply(() => saveRepeatDays({ repeatId: repeat.id, days: [{ day, slot: Math.max(-1, ...slots) + 1 }], patch: { added: true, ownTime } }))
    },
    /** No repeats on this day, or back on it. */
    skipAll: (day: number, skip: boolean) => apply(() => skipRepeats(page.trip.id, day, skip)),
    /** To the trip's Bin, off every day or from a day on. The first card from that day opens in its place. */
    remove: async (repeat: Repeat, fromDay: number | null, day: number | null) => {
      const gone = new Set(seriesOf(repeatsOf(page), repeat).map((half) => half.id))
      const ok = await apply(() => deleteRepeat(repeat.id, fromDay))
      if (!ok || !openActivityId || !gone.has(openActivityId.split("~")[0])) return ok
      const cards = [...boardColumns(page.trip.days, page.activities).values()].flat()
      const next =
        cards.find((card) => card.day !== null && card.day >= (day ?? 1)) ?? cards[0] ?? repeatsOf(page).find((each) => !gone.has(each.id))
      if (next) await openActivity(next.id)
      return ok
    },
  }
}

type RepeatActions = ReturnType<typeof useRepeatActions>

/** A repeat dragged to another time of its day (part 13) keeps that time on screen while the save and the reload run. */
export function useMovedRepeat({ setDays }: RepeatActions) {
  const [moved, setMoved] = React.useState<{ id: string; time: OwnTime } | null>(null)
  const asMoved = React.useCallback((card: RepeatCard) => (card.id === moved?.id ? { ...card, ...moved.time } : card), [moved])
  function move(card: RepeatCard, time: OwnTime) {
    if (!card.run || (time.startTime === card.startTime && time.durationMinutes === card.durationMinutes)) return
    setMoved({ id: card.id, time })
    const letGo = () => React.startTransition(() => setMoved(null))
    void setDays(card.repeat.id, [card.run], { ownTime: time }).then(letGo, letGo)
  }
  return { asMoved, move }
}

/** Delete asks first: a repeat is on many days at once (Travel features 9, parts 11 and 14). */
export function useDeleteRepeat() {
  const { page } = useTrip()
  const actions = useRepeatActions()
  const [asked, setAsked] = React.useState<{ repeat: Repeat; day: number | null } | null>(null)
  const [going, setGoing] = React.useState<"all" | "from" | null>(null)
  const shown = useLastValue(asked)
  const day = shown?.day ?? null
  const halves = shown ? seriesOf(repeatsOf(page), shown.repeat) : []
  const from = day !== null && halves.some((half) => hasDaysBefore(half, day, page.trip.startDate)) ? day : null
  async function remove(kind: "all" | "from") {
    if (!asked) return
    setGoing(kind)
    const ok = await actions.remove(asked.repeat, kind === "from" ? asked.day : null, asked.day)
    setGoing(null)
    if (ok) setAsked(null)
  }
  const spinner = <Loader2Icon className="size-4 animate-spin" />
  return {
    ask: ({ repeat, day: on }: Pick<RepeatCard, "repeat" | "day">) => setAsked({ repeat, day: on }),
    question: (
      <Dialog open={asked !== null} onOpenChange={(open) => (open || going ? undefined : setAsked(null))}>
        <DialogContent variant="admin" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {shown?.repeat.title}?</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <DialogDescription>
              It goes to the trip's Bin with its Done ticks, and Put back returns it.
              {from === null ? " It leaves every day." : ` Delete it from every day, or keep the days before Day ${from}.`}
            </DialogDescription>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={going !== null} onClick={() => setAsked(null)}>
              Cancel
            </Button>
            {from === null ? null : (
              <Button type="button" variant="outline" disabled={going !== null} onClick={() => void remove("from")}>
                {going === "from" ? spinner : null}
                From Day {from} on
              </Button>
            )}
            <Button type="button" variant="destructive" disabled={going !== null} onClick={() => void remove("all")}>
              {going === "all" ? spinner : null}
              {from === null ? "Delete repeat" : "Every day"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  }
}
