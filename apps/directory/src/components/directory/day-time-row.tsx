import type * as React from "react"

import { BoxProblem } from "@/components/shared/box-problem"
import { PropertyBoxRow, PropertyDate, type PropertyTone } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { FieldLabel, InfoTip } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { formatEventClock } from "@/lib/events/event-time"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"

/** The line's value: "Dec 14, 2026, 9:00 AM", the half that is known, or null for neither. */
export function dayTimeValue(date: string, time: string): React.ReactNode {
  if (!date) return time ? formatEventClock(time) : null
  const day = dayForPicker(date)!
  // The two are a clock on a wall, so they are put together on this computer's
  // own calendar, which is the one `PropertyDate` prints.
  if (time) day.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)))
  return <PropertyDate value={day} time={Boolean(time)} />
}

/** A month and a time under it: what the line's box holds, and a table's cell. */
export function DayTimeBox({
  id,
  label,
  tip,
  date,
  time,
  problem,
  clearLabel,
  timeTip,
  onDate,
  onTime,
  onLeaveTime,
}: {
  /** Names the time's box: `${id}-time`. */
  id: string
  label: string
  tip?: string
  date: string
  time: string
  problem?: string
  clearLabel?: string
  timeTip?: string
  onDate: (date: string) => void
  onTime: (time: string) => void
  onLeaveTime?: () => void
}) {
  const picked = dayForPicker(date)
  const timeId = `${id}-time`
  return (
    <>
      <div className="grid justify-items-center gap-1">
        <span className="flex w-full items-center gap-1.5 text-sm font-medium">
          {label}
          {tip ? <InfoTip about={label} tip={tip} /> : null}
        </span>
        <Calendar mode="single" selected={picked} defaultMonth={picked} onSelect={(next) => next && onDate(dayFromPicker(next))} />
        {clearLabel && date ? (
          <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => onDate("")}>
            {clearLabel}
          </Button>
        ) : null}
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={timeId} hint={timeTip}>
          Time
        </FieldLabel>
        <Input
          id={timeId}
          type="time"
          autoFocus
          value={time}
          aria-invalid={Boolean(problem) || undefined}
          aria-describedby={problem ? `${timeId}-problem` : undefined}
          onChange={(event) => onTime(event.target.value)}
          onBlur={onLeaveTime}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            // Leaving can ask a question, and the same key press would then
            // answer the button its cursor starts on.
            event.preventDefault()
            event.currentTarget.blur()
          }}
        />
        <BoxProblem id={timeId} words={problem} />
      </div>
    </>
  )
}

/**
 * A day and its time as one line of Details: "Opens, Dec 14, 2026, 9:00 AM"
 * (Tyler's polish picks, 31 Dec 2026). Its box holds the month, then the time.
 * The time counts once its box is left: typing 10:30 over 20:00 passes
 * through 01:00.
 */
export function DayTimeRow({
  id,
  label,
  tip,
  date,
  time,
  empty,
  tone,
  problem,
  clearLabel,
  timeTip,
  onDate,
  onTime,
  onLeaveTime,
  ...row
}: {
  /** Names the time's box: `${id}-time`. */
  id: string
  icon: React.ReactNode
  label: string
  /** Behind an "i" at the top of the box. */
  tip?: string
  /** "2026-12-14", or empty for none. */
  date: string
  /** "09:00", or empty for none. */
  time: string
  /** What the line says with neither. */
  empty: string
  tone: PropertyTone
  /** Why it can't be saved, under the time. */
  problem?: string
  /** Offers the way back to no day. */
  clearLabel?: string
  timeTip?: string
  onDate: (date: string) => void
  onTime: (time: string) => void
  onLeaveTime?: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <PropertyBoxRow {...row} label={label} value={dayTimeValue(date, time) ?? empty} tone={tone}>
      <DayTimeBox
        id={id}
        label={label}
        tip={tip}
        date={date}
        time={time}
        problem={problem}
        clearLabel={clearLabel}
        timeTip={timeTip}
        onDate={onDate}
        onTime={onTime}
        onLeaveTime={onLeaveTime}
      />
    </PropertyBoxRow>
  )
}
