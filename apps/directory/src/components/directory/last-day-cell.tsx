import type * as React from "react"

import { PropertyDayRow } from "@/components/shared/property-rows"
import { StatusLabel } from "@/components/shared/status-label"
import { DayCell } from "@/components/shared/table-cells"
import { endsWithinAWeek } from "@/lib/directory/last-day"
import { dayFromPicker } from "@/lib/events/picker-day"
import { DAY_MS, formatDate } from "@/lib/format/format-time"

/**
 * The day a job closes or a property ends, picked from a month in the table
 * and in Details (Tyler's polish picks, 1 Jan 2027). It is orange in its last
 * week, as a featured spot's is.
 */

/** A day after today. `atLeast` is one it can't go back from, such as days that were paid for. */
function pickable(at: Date, atLeast?: boolean) {
  const tomorrow = new Date(Date.now() + DAY_MS)
  return { from: atLeast && at > tomorrow ? at : tomorrow }
}

const startOfDay = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate())

type LastDay = {
  at: Date | string
  note: string
  atLeast?: boolean
  /** "2027-01-14". */
  onPick: (day: string) => Promise<unknown> | void
}

export function LastDayCell({ label, at, note, atLeast, onPick }: LastDay & { label: string }) {
  const end = new Date(at)
  return (
    <DayCell label={label} day={startOfDay(end)} days={pickable(end, atLeast)} note={note} onPick={(day) => (day ? onPick(dayFromPicker(day)) : undefined)}>
      {(day) =>
        endsWithinAWeek(day && day.getTime() === startOfDay(end).getTime() ? end : day) ? (
          <StatusLabel tone="waiting">{formatDate(day)}</StatusLabel>
        ) : (
          formatDate(day)
        )
      }
    </DayCell>
  )
}

export function LastDayRow({ icon, label, at, note, atLeast, onPick }: LastDay & { icon: React.ReactNode; label: string }) {
  const end = new Date(at)
  return (
    <PropertyDayRow
      icon={icon}
      label={label}
      value={formatDate(end)}
      tone={endsWithinAWeek(end) ? "missing" : "plain"}
      day={startOfDay(end)}
      days={pickable(end, atLeast)}
      note={note}
      onPick={(day) => day && void onPick(dayFromPicker(day))}
    />
  )
}
