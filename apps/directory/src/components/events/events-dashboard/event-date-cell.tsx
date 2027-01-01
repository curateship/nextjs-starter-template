import * as React from "react"

import { EventMoveQuestion, type EventStart } from "@/components/events/event-move-question"
import { sayKeptDates } from "@/components/events/events-dashboard/kept-dates"
import { FormCell, OpenCell } from "@/components/shared/table-cells"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { type EventInList, saveEvent } from "@/lib/api/events/events"
import { describeRepeat } from "@/lib/events/event-repeat"
import { wallClockWithYear } from "@/lib/events/event-time"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"

const DAY = 86_400_000

/** The end day, moved by as many days as the start was, so a three-day event stays three days. */
export function movedEnd(event: Pick<EventInList, "startDate" | "endDate">, startDate: string): string | null {
  if (!event.endDate) return null
  const moved = Date.parse(startDate) - Date.parse(event.startDate)
  return new Date(Date.parse(event.endDate) + Math.round(moved / DAY) * DAY).toISOString().slice(0, 10)
}

/**
 * When an event is next on, and a click changes its own start (Tyler, 1 Jan
 * 2027: "All tables col value should be editable"). One with people on its
 * list asks before it moves, in the same question its record asks.
 */
export function EventDateCell({
  event,
  today,
  timeZone,
  onSave,
}: {
  event: EventInList
  today: string
  timeZone: string
  onSave: (job: () => Promise<unknown>) => Promise<unknown>
}) {
  const start: EventStart = { date: event.startDate, time: event.startTime }
  const [moving, setMoving] = React.useState<EventStart | null>(null)
  const label = `Date of ${event.title}`
  const repeats = Boolean(event.repeat)

  const move = ({ date, time }: EventStart, tell: boolean) =>
    onSave(async () => {
      sayKeptDates(
        await saveEvent({
          id: event.id,
          when: { startDate: date, startTime: time, endDate: movedEnd(event, date), endTime: event.endTime },
          ...(tell ? { tellMovedTo: { startDate: date, startTime: time } } : {}),
        })
      )
    })

  // A repeat's start remakes its later dates, and the ones people signed up for stay, so it never asks.
  if (event.onTheList && event.scheduleStatus === "scheduled" && !repeats) {
    return (
      <>
        <OpenCell label={label} className="text-muted-foreground" onOpen={() => setMoving(start)}>
          {wallClockWithYear(event.nextStart, today)}
        </OpenCell>
        <EventMoveQuestion
          open={moving !== null}
          title={event.title}
          from={start}
          to={moving ?? start}
          timeZone={timeZone}
          people={event.onTheList}
          onChange={setMoving}
          onCancel={() => setMoving(null)}
          onConfirm={(tell) => {
            setMoving(null)
            if (moving && (moving.date !== start.date || moving.time !== start.time)) void move(moving, tell)
          }}
        />
      </>
    )
  }
  return (
    <FormCell<EventStart>
      label={label}
      value={start}
      problem={({ date, time }) => (date ? (time ? null : "Pick the time it starts.") : "Pick the day it starts.")}
      onSave={(next) => move(next, false)}
      box={(draft, update) => (
        <>
          <div className="grid gap-2">
            <FieldLabel htmlFor="event-cell-day">{repeats ? "First day" : "Day"}</FieldLabel>
            <DatePicker id="event-cell-day" value={dayForPicker(draft.date)} onChange={(date) => update({ date: dayFromPicker(date) })} />
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor="event-cell-time">Start time</FieldLabel>
            <Input id="event-cell-time" type="time" value={draft.time} onChange={(typed) => update({ time: typed.target.value })} />
          </div>
          {event.repeat ? (
            <p className="text-sm text-muted-foreground">It repeats: {describeRepeat(event.repeat)}. Its later dates follow this one.</p>
          ) : null}
        </>
      )}
    >
      {({ date, time }) => (
        <span className="text-muted-foreground">
          {wallClockWithYear(date === start.date && time === start.time ? event.nextStart : `${date}T${time}`, today)}
        </span>
      )}
    </FormCell>
  )
}
