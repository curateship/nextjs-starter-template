import * as React from "react"

import { useBrowserChoice } from "@/lib/travel/browser-choice"
import { dayLabel } from "@/lib/travel/dates"
import { DATE_FIRST_KEY } from "@/lib/travel/panel-keys"

/** Whether days are called by their date before their number, on every trip (Travel features 9, part 101). */
export const useDateFirst = () => useBrowserChoice(DATE_FIRST_KEY) === "on"

/** `dayLabel` with the date first when the ⋮ says so: every list of days, and every line that names one. */
export function useDayLabel() {
  const dateFirst = useDateFirst()
  return React.useCallback(
    (day: number, startDate: string | null, today: number | null = null) => dayLabel(day, startDate, today, dateFirst),
    [dateFirst]
  )
}
