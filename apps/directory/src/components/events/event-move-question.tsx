import * as React from "react"

import { WrappedTitle } from "@/components/directory/wrapped-title"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { eventHasStarted, formatEventClock, formatEventShortDay } from "@/lib/events/event-time"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useLastValue } from "@/lib/hooks/use-last-value"

export type EventStart = { date: string; time: string }

/** "Fri, Jun 5, 7:00 PM". */
const startWords = (start: EventStart) => `${formatEventShortDay(start.date)}, ${formatEventClock(start.time)}`

/**
 * The tick that emails everybody on an event's list about its new time, for
 * the two places an event can be moved: its record, and an owner's change
 * being approved (task polish/38, Part 4).
 */
export function TellPeopleTick({
  id,
  people,
  from,
  checked,
  disabled,
  onCheckedChange,
}: {
  id: string
  /** "12 people signed up", from `peopleOnTheList`. */
  people: string
  /** The start it has now. */
  from: EventStart
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(next) => onCheckedChange(next === true)} />
        <FieldLabel htmlFor={id}>Email the {people}</FieldLabel>
      </div>
      <p className="text-sm text-muted-foreground">
        {checked
          ? `They get the new time within a minute or two, and the event's page says "Rescheduled from ${startWords(from)}".`
          : "Nobody is told that it moved."}
      </p>
    </div>
  )
}

/**
 * Asked before an event with people on its list moves. It holds both the day
 * and the start time, so changing the two sends one email. Cancel puts the
 * old ones back.
 */
export function EventMoveQuestion({
  open,
  title,
  from: fromNow,
  to,
  timeZone,
  people,
  onChange,
  onCancel,
  onConfirm,
}: {
  open: boolean
  title: string
  from: EventStart
  to: EventStart
  timeZone: string
  people: string
  onChange: (to: EventStart) => void
  onCancel: () => void
  onConfirm: (tell: boolean) => void
}) {
  const [tell, setTell] = React.useState(true)
  const [tried, setTried] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setTell(true)
      setTried(false)
    }
  }
  // The old start stays in the words while the window closes on "Move it".
  const from = useLastValue(open ? fromNow : null) ?? fromNow
  const whole = Boolean(to.date && to.time)
  const gone = whole && eventHasStarted({ startDate: to.date, startTime: to.time }, timeZone, new Date())
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel()
      }}
      title={<WrappedTitle>Move {title}?</WrappedTitle>}
      description={`It was ${startWords(from)}. Everybody on its list keeps their place.`}
      confirmLabel="Move it"
      destructive={false}
      onConfirm={() => {
        if (whole) return onConfirm(tell && !gone)
        setTried(true)
        document.getElementById(to.date ? "event-move-time" : "event-move-day")?.focus()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <FieldLabel htmlFor="event-move-day">Day</FieldLabel>
          <DatePicker
            id="event-move-day"
            value={dayForPicker(to.date)}
            aria-invalid={tried && !to.date ? true : undefined}
            onChange={(date) => onChange({ ...to, date: dayFromPicker(date) })}
          />
        </div>
        <div className="grid content-start gap-2">
          <FieldLabel htmlFor="event-move-time">Start time</FieldLabel>
          <Input
            id="event-move-time"
            type="time"
            value={to.time}
            aria-invalid={tried && !to.time ? true : undefined}
            onChange={(event) => onChange({ ...to, time: event.target.value })}
          />
        </div>
        {tried && !whole ? (
          <p role="alert" className="text-xs text-destructive sm:col-span-2">
            {to.date ? "Pick the start time." : "Pick the day."}
          </p>
        ) : null}
      </div>
      {gone ? (
        <p className="text-sm text-muted-foreground">That time has already gone, so nobody is emailed.</p>
      ) : (
        <TellPeopleTick id="event-move-tell" people={people} from={from} checked={tell} onCheckedChange={setTell} />
      )}
    </ConfirmDialog>
  )
}
