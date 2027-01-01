import type * as React from "react"
import { XIcon } from "lucide-react"

import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"

const pad = (n: number) => String(n).padStart(2, "0")
const dayOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** A post's hour as the field keeps it, in the reader's own clock: "2027-01-04T10:00", or "" for none. */
export function toPostAt(value: Date | string | null): string {
  if (!value) return ""
  const date = new Date(value)
  return `${dayOf(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The hour a newly picked day starts on: 10 in the morning, or the next full hour today. */
function firstTime(day: Date, now: Date): string {
  const next = Math.max(now.getHours() + 1, 10)
  if (dayOf(day) !== dayOf(now)) return "10:00"
  return next > 23 ? "23:59" : `${pad(next)}:00`
}

/**
 * The hour a post waits for: the app's calendar and a time beside it (Polish/22
 * Part 62). Empty until a day is picked, which posts it as soon as Post is
 * clicked.
 */
export function PostAtField({
  id,
  hint,
  value,
  disabled,
  invalid,
  onChange,
  children,
}: {
  id: string
  hint: string
  value: string
  disabled: boolean
  invalid?: boolean
  onChange: (value: string) => void
  /** A warning under it. */
  children?: React.ReactNode
}) {
  const [day = "", time = ""] = value.split("T")
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        Post at
      </FieldLabel>
      {/* The time drops under the day where the panel is too narrow for both. */}
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker
          id={id}
          short
          className="w-auto min-w-32 flex-1"
          placeholder="As soon as I click Post"
          disabled={disabled}
          aria-invalid={invalid}
          value={day ? new Date(`${day}T12:00`) : undefined}
          // A click on the day already picked takes the day away, and the hour with it.
          onChange={(date) => onChange(date ? `${dayOf(date)}T${time || firstTime(date, new Date())}` : "")}
        />
        {day ? (
          <Input
            type="time"
            aria-label="Time"
            className="w-auto min-w-24 flex-1"
            value={time}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              if (event.target.value) onChange(`${day}T${event.target.value}`)
            }}
          />
        ) : null}
        {day && !disabled ? (
          <Hint label="Post when Post is clicked instead">
            <Button type="button" size="icon" variant="ghost" aria-label="Clear the time" onClick={() => onChange("")}>
              <XIcon />
            </Button>
          </Hint>
        ) : null}
      </div>
      {children}
    </div>
  )
}
