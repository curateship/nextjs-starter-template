import * as React from "react"

import { PickMenuRow } from "@/components/shared/notes/pick-rows"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { getEventErrorMessage, setEventSchedule, type SiteEvent } from "@/lib/api/events/events"
import { eventHasStarted, formatEventClock, formatEventShortDay } from "@/lib/events/event-time"
import { peopleOnTheList } from "@/lib/events/people-on-the-list"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { PICK_A_DAY_TO_COME, SCHEDULE_STATUS_LABELS, SCHEDULE_STATUSES, type ScheduleStatus } from "@/lib/events/schedule-status"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"

/**
 * The Schedule row in the event's ⋮ (task events/27): Scheduled, Postponed or
 * Cancelled. Picking one asks first, in the shared confirm window, and says
 * who will be emailed. Only after the confirm does it save, through its own
 * door, so a change never rides along with the record's own save.
 *
 * Going back to Scheduled asks for the day and time it goes ahead on, filled
 * in with the ones it had. A new day or time moves the event, keeping its
 * length, and shows "Rescheduled from" on its page; the same ones put it back
 * on. The main
 * event of a repeat goes back on its own day only, because its day anchors
 * the repeat.
 */
export function EventScheduleRow({
  event,
  status,
  repeats,
  signedUp,
  waiting,
  timeZone,
  onChanged,
}: {
  event: { id: string; title: string; startDate: string; startTime: string }
  status: ScheduleStatus
  /** The main event of a repeat: its day can't be moved from here. */
  repeats: boolean
  /** How many hold a seat, and how many wait for one: who will be emailed. */
  signedUp: number
  waiting: number
  /** The site's own, which says whether a start has passed. */
  timeZone: string
  onChanged: (saved: SiteEvent) => void
}) {
  const [picked, setPicked] = React.useState<ScheduleStatus | null>(null)
  // The words stay as they are while the window closes.
  const asked = useLastValue(picked)
  const [tried, setTried] = React.useState(false)
  const [day, setDay] = React.useState(event.startDate)
  const [time, setTime] = React.useState(event.startTime)
  const [run, busy] = useAsyncAction(getEventErrorMessage)

  const moved = asked === "scheduled" && (day !== event.startDate || time !== event.startTime)
  const name = event.title.trim() || "this event"
  const people = peopleOnTheList(signedUp, waiting)
  const told =
    people === null
      ? "Nobody is signed up, so no email goes out."
      : `The ${people} ${signedUp + waiting === 1 ? "gets" : "get"} an email within a minute or two.`

  const start = repeats ? { startDate: event.startDate, startTime: event.startTime } : { startDate: day, startTime: time }
  /** What is wrong with the day it would go ahead on, in words, or null. */
  const problem =
    asked !== "scheduled"
      ? null
      : !start.startDate || !start.startTime
        ? tried
          ? "Pick the day and the start time it goes ahead on."
          : null
        : eventHasStarted(start, timeZone, new Date())
          ? PICK_A_DAY_TO_COME
          : null

  const words =
    asked === "cancelled"
      ? {
          title: `Cancel ${name}?`,
          description: `The page says it is cancelled, sign-ups close, and Google is told. It stays on the Events page with a Cancelled label. ${told}`,
          confirm: "Cancel the event",
        }
      : asked === "postponed"
        ? {
            title: `Postpone ${name}?`,
            description: `The page says it is postponed with no new date yet, and sign-ups close. ${told} When there is a new date, pick Scheduled here to set it.`,
            confirm: "Postpone",
          }
        : {
            title: status === "postponed" ? "Set the new date" : `Put ${name} back on?`,
            description: `Sign-ups open again.${repeats ? "" : ` A new day or time shows "Rescheduled from ${formatEventShortDay(event.startDate)}, ${formatEventClock(event.startTime)}" on the page.`} ${told}`,
            confirm: moved ? "Reschedule" : "Put it back on",
          }

  return (
    <>
      <PickMenuRow
        label="Schedule"
        value={SCHEDULE_STATUS_LABELS[status]}
        options={SCHEDULE_STATUSES.map((each) => ({ value: each, label: SCHEDULE_STATUS_LABELS[each] }))}
        selected={status}
        onPick={(next) => {
          // Fresh every time it opens, from the day the event has now.
          setDay(event.startDate)
          setTime(event.startTime)
          setTried(false)
          setPicked(next as ScheduleStatus)
        }}
      />
      <ConfirmDialog
        open={picked !== null}
        onOpenChange={(open) => {
          if (!open) setPicked(null)
        }}
        title={words.title}
        description={words.description}
        confirmLabel={words.confirm}
        // Never "Cancel" here: beside Postpone it reads as cancelling the event.
        cancelLabel={asked === "cancelled" ? "Keep it" : "Not now"}
        destructive={asked === "cancelled"}
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!picked) return
            if (problem || (picked === "scheduled" && (!start.startDate || !start.startTime))) {
              setTried(true)
              document.getElementById(day && !time ? "event-schedule-time" : "event-schedule-day")?.focus()
              return
            }
            const saved = await setEventSchedule({
              id: event.id,
              status: picked,
              ...(picked === "scheduled" && !repeats ? { when: { startDate: day, startTime: time } } : {}),
            })
            setPicked(null)
            onChanged(saved)
          })
        }
      >
        {asked === "scheduled" && !repeats ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <FieldLabel htmlFor="event-schedule-day">Day</FieldLabel>
              <DatePicker
                id="event-schedule-day"
                value={dayForPicker(day)}
                aria-invalid={problem !== null && (Boolean(time) || !day)}
                onChange={(date) => setDay(dayFromPicker(date))}
              />
              {problem ? (
                <p role="alert" className="text-xs text-destructive">
                  {problem}
                </p>
              ) : null}
            </div>
            <div className="grid content-start gap-2">
              <FieldLabel htmlFor="event-schedule-time">Start time</FieldLabel>
              <Input
                id="event-schedule-time"
                type="time"
                value={time}
                aria-invalid={(tried && !time) || undefined}
                onChange={(change) => setTime(change.target.value)}
              />
            </div>
          </div>
        ) : asked === "scheduled" && problem ? (
          <p role="alert" className="text-sm text-destructive">
            {formatEventShortDay(event.startDate)}, {formatEventClock(event.startTime)} has passed. Change Start day under When and
            where first, then put it back on.
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  )
}
