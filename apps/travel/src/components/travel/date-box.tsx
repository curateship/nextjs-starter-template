import type * as React from "react"

import { DatePicker } from "@/components/ui/date-picker"
import { isoToLocalDate, localDateToIso } from "@/lib/travel/dates"

/**
 * The shell's date box with Travel's dates: "4 Jan 2027", and Monday first.
 * Days are "YYYY-MM-DD" both ways, and `from` and `to` are the first and last
 * that can be picked.
 */
export function DateBox({
  value,
  from = null,
  to = null,
  placeholder = "None",
  onPick,
  ...box
}: {
  value: string | null
  from?: string | null
  to?: string | null
  /** Null when the picked day was clicked again, which takes it away. */
  onPick: (day: string | null) => void
} & Pick<React.ComponentProps<typeof DatePicker>, "id" | "placeholder" | "disabled" | "className" | "defaultOpen" | "onOpenChange" | "aria-invalid">) {
  const day = isoToLocalDate(value)
  const first = isoToLocalDate(from)
  return (
    <DatePicker
      {...box}
      dayFirst
      weekStartsOn={1}
      value={day}
      from={first}
      to={isoToLocalDate(to)}
      month={day ?? first}
      placeholder={placeholder}
      onChange={(date) => onPick(localDateToIso(date))}
    />
  )
}
