import { PlusIcon, Trash2Icon } from "lucide-react"

import { TimeFields } from "@/components/travel/activity-details"
import { TickRow } from "@/components/travel/place-choices"
import { withTime } from "@/components/travel/repeat-saving"
import { useTrip } from "@/components/travel/trip-context"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { useCardSaving, type ActivityPatch } from "@/components/travel/use-save-activity"
import { useShownValue } from "@/components/travel/use-shown-value"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatTime, minutesOf } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { nextFreeTime, takenSpan } from "@/lib/travel/day-times"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { repeatsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import { MAX_REPEAT_TIMES, type OwnTime, type RepeatRule } from "@/lib/travel/repeat-rules"
import { WEEK } from "@/lib/travel/repeat-words"
import { seriesOf } from "@/lib/travel/repeats"

/** Whether each picked weekday has a time of its own (Travel features 9, part 114). */
const differs = ({ kind, byWeekday }: RepeatRule) => kind === "weekdays" && byWeekday.length > 0

/** The picked weekdays, Monday first, each with its time. One ticked since has the repeat's own until it is given another. */
const weekdayTimes = ({ weekdays, byWeekday, times: [first] }: RepeatRule) =>
  WEEK.filter((each) => weekdays.includes(each.value)).map((each) => ({ ...each, time: byWeekday.find((own) => own.weekday === each.value) ?? first }))

/** "9:00 AM and 9:00 PM", or "Mon 1:00 PM, Wed 3:00 PM", for a repeat with more than one time. Null for one. */
export function timesLine(rule: RepeatRule) {
  const clock = ({ startTime }: OwnTime) => (startTime ? formatTime(startTime) : "No time")
  const [, ...others] = rule.times
  if (!differs(rule)) return others.length ? rule.times.map(clock).join(", ") : null
  return [...weekdayTimes(rule).map(({ short, time }) => `${short} ${clock(time)}`), ...others.map(clock)].join(", ")
}

/**
 * Every time a repeat has, for all its days (Travel features 9, parts 113 and
 * 114): up to four a day, each with its own Done tick, and a different first one
 * for each weekday when it runs on some.
 */
export function RepeatTimes({ card }: { card: RepeatCard }) {
  const { page, refreshTrip } = useTrip()
  const { repeat } = card
  const { rule } = repeat
  const { saveRule, calledOff } = useCardSaving(card.id)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const plan = useDayPlan()
  const saveNow = (patch: Partial<RepeatRule>) =>
    run(async () => {
      await saveRule?.(patch)
      await refreshTrip()
    })
  const byDay = differs(rule)
  const [first, ...others] = rule.times

  const different = useShownValue(byDay, (on) =>
    saveNow({
      byWeekday: on ? rule.weekdays.map((weekday) => ({ weekday, startTime: first.startTime, durationMinutes: first.durationMinutes })) : [],
    })
  )

  /** The fields of one time. `key` starts them again once a change was called off. */
  const fields = (name: string, time: OwnTime, save: (patch: ActivityPatch) => Promise<boolean>) => (
    <TimeFields
      key={calledOff}
      activity={{ ...card, id: `${card.id}-${name}`, startTime: time.startTime, durationMinutes: time.durationMinutes }}
      save={save}
    />
  )

  function addTime() {
    // A number no time has had, or an old day's Done tick would land on the new one.
    const used = seriesOf(repeatsOf(page), repeat).flatMap((half) => [...half.rule.times, ...half.days].map((each) => each.slot))
    const last = rule.times.at(-1)!
    const day = card.day ?? 1
    const times = byDay ? [...rule.times, ...weekdayTimes(rule).map(({ time }) => time)] : rule.times
    // One that can be booked over leaves its own times free, and a second mustn't start inside the first.
    const taken = [...plan.taken(day), ...times.flatMap((each) => takenSpan(each) ?? [])]
    const next = (from?: number) => nextFreeTime(taken, plan.hoursOn(day), last.durationMinutes, from)
    const free = last.startTime === null ? null : (next(minutesOf(last.startTime)) ?? next())
    const startTime = free === null ? null : timeOfMinutes(free)
    void saveNow({ times: [...rule.times, { slot: Math.max(...used) + 1, startTime, durationMinutes: last.durationMinutes }] })
  }

  return (
    <>
      {byDay
        ? weekdayTimes(rule).map(({ value, long, time }) => (
            <div key={value} role="group" aria-label={long} className="grid gap-3">
              <p className="text-sm font-medium">{long}</p>
              {fields(`weekday-${value}`, time, (patch) =>
                saveNow({
                  byWeekday: [
                    ...rule.byWeekday.filter((each) => each.weekday !== value),
                    { startTime: time.startTime, durationMinutes: time.durationMinutes, ...timeOf(patch), weekday: value },
                  ],
                })
              )}
            </div>
          ))
        : fields(String(first.slot), first, (patch) => saveNow(withTime(rule, first.slot, patch)))}
      {others.map((time, index) => (
        <div key={time.slot} role="group" aria-label={`Time ${index + 2}`} className="grid gap-3 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Time {index + 2}</p>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove time ${index + 2}`}
                  disabled={busy}
                  onClick={() => void saveNow({ times: rule.times.filter((each) => each.slot !== time.slot) })}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Remove this time</TooltipContent>
            </Tooltip>
          </div>
          {fields(String(time.slot), time, (patch) => saveNow(withTime(rule, time.slot, patch)))}
        </div>
      ))}
      {rule.kind === "weekdays" && rule.weekdays.length > 1 ? (
        <TickRow label="Different times" checked={different.value} onChange={different.set} />
      ) : null}
      {/* Days put there one by one take the time they are dropped on, so they have no second. */}
      {rule.times.length < MAX_REPEAT_TIMES && rule.kind !== "weekly" && rule.kind !== "days" ? (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={busy} onClick={addTime}>
          <PlusIcon className="size-4" />
          Add a time
        </Button>
      ) : null}
    </>
  )
}

/** Only the time in a change, without the keys that weren't changed. */
const timeOf = ({ startTime, durationMinutes }: ActivityPatch) => ({
  ...(startTime === undefined ? {} : { startTime }),
  ...(durationMinutes === undefined ? {} : { durationMinutes }),
})
