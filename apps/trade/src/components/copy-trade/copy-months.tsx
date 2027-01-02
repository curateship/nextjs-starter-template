import * as React from "react"
import { CalendarDaysIcon } from "lucide-react"

import { PnlMonthGrid } from "@/components/pnl/pnl-month-grid"
import { PanelCard } from "@/components/shared/panel-card"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import type { DayResult } from "@/lib/trade/pnl/day-buckets"
import { currentMonth, dayStart } from "@/lib/trade/pnl/periods"

/**
 * What a copy banked each day, as a percent of the most it may hold at once. A
 * click on a day lists that day's trades in the middle, and a second click
 * lists them all again, as a trader's own months do.
 */
export function CopyMonths({
  days,
  day: picked,
  onPickDay,
}: {
  days: CopyListRow["days"]
  day: string | undefined
  onPickDay: (day: string | undefined) => void
}) {
  const [now] = React.useState(() => Date.now())
  const [month, setMonth] = React.useState(() => currentMonth(picked ? dayStart(picked) : now))
  const results = React.useMemo(
    () =>
      new Map(
        days.map(({ day, made, trades }): [string, DayResult] => [day, { day, money: made, unpriced: 0, trades }])
      ),
    [days]
  )
  if (days.length === 0) return null
  return (
    <PanelCard
      storageId="copy-trade-copy-months"
      icon={<CalendarDaysIcon />}
      title="Months"
      tip="What the copy's sales made each day after fees, on Toronto time, as a percent of the most at once. Made / lost counts an open trade at the price now. Here it counts only the fee it paid, until it sells. Click a day to list the trades that bought or sold on it."
    >
      <div className="-mx-1">
        <PnlMonthGrid
          inPanel
          unit="percent"
          days={results}
          month={month}
          onMonthChange={setMonth}
          now={now}
          recordsSince={dayStart(days[0].day)}
          picked={picked}
          onPick={(day) => onPickDay(day === picked ? undefined : day)}
        />
      </div>
    </PanelCard>
  )
}
