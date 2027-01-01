import * as React from "react"
import { CalendarOffIcon, SquareStackIcon, Trash2Icon } from "lucide-react"

import { QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { doneAction } from "@/components/travel/activity-actions"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { deleteRepeat, joinIntoRepeat, makeDayItsOwnCard, saveRepeat, saveRepeatDays, setRepeatOn, skipRepeats, turnIntoRepeat } from "@/lib/api/travel/repeats"
import { boardColumns } from "@/lib/travel/board"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { readRunId, repeatsOf, runId, type RepeatCard } from "@/lib/travel/repeat-cards"
import { picksDays, type OwnTime } from "@/lib/travel/repeat-rules"
import type { RepeatCardInput, RepeatDayPatch, UpdateRepeatInput } from "@/lib/travel/repeat-schemas"
import { hasDaysBefore, seriesOf, type Repeat } from "@/lib/travel/repeats"

type DayAndTime = { day: number; slot: number }

/** Takes a repeat of so many times a week off a day it was put on: nothing of that day is left (Travel features 9, part 117). */
const NOT_THAT_DAY = {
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

/**
 * What can be done to a repeat on the day it is open on, for its panel's footer
 * and its right-click (Travel features 9, parts 11 and 15). On no day, such as
 * from Trip settings, it can only be deleted. `tick` is the open panel's own,
 * which has changed before the save ends.
 */
export function useRepeatCardActions() {
  const { readOnly } = useTrip()
  const { setDays, toCard } = useRepeatActions()
  return ({ repeat, run, done }: RepeatCard, tick?: { done: boolean; press: () => void }): RecordAction[] => {
    if (readOnly) return []
    const byHand = picksDays(repeat.rule)
    return [
      ...(run
        ? [
            doneAction(tick?.done ?? done, tick?.press ?? (() => void setDays(repeat.id, [run], { done: !done }))),
            {
              tick: "skip",
              label: byHand ? "Remove from this day" : "Skip this day",
              short: byHand ? "Remove" : "Skip",
              icon: CalendarOffIcon,
              act: () => void setDays(repeat.id, [run], byHand ? NOT_THAT_DAY : { skip: "hand" }),
            },
            {
              tick: "own",
              label: "Make this day its own activity",
              short: "Its own",
              icon: SquareStackIcon,
              act: () => void toCard(repeat.id, run),
            },
          ]
        : []),
      {
        tick: "delete",
        label: "Delete",
        icon: Trash2Icon,
        destructive: true,
        view: (dropdown) => <DeleteRepeat repeat={repeat} day={run?.day ?? null} dropdown={dropdown} />,
      },
    ]
  }
}

/** Delete asks first: a repeat is on many days at once (Travel features 9, parts 11 and 14). */
function DeleteRepeat({ repeat, day, dropdown }: { repeat: Repeat; day: number | null; dropdown: ActionView }) {
  const { page } = useTrip()
  const actions = useRepeatActions()
  const id = React.useId()
  const halves = seriesOf(repeatsOf(page), repeat)
  const from = day !== null && halves.some((half) => hasDaysBefore(half, day, page.trip.startDate)) ? day : null
  const [which, setWhich] = React.useState<"all" | "from">("all")
  return (
    <QuestionView
      back={dropdown.back}
      title={`Delete ${repeat.title}?`}
      description="It goes to the trip's Bin with its Done ticks, and Put back returns it."
      confirmLabel="Delete"
      busy={actions.busy}
      onLeave={dropdown.onLeave}
      onConfirm={async () => {
        if (await actions.remove(repeat, which === "from" ? from : null, day)) dropdown.onClose()
      }}
    >
      {from === null ? null : (
        <div className="grid gap-2">
          <Label htmlFor={id}>From</Label>
          <Select value={which} onValueChange={(next) => setWhich(next as typeof which)}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Every day</SelectItem>
              <SelectItem value="from">Day {from} on</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
    </QuestionView>
  )
}
