import * as React from "react"
import { CalendarDaysIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { DayFinder } from "@/components/travel/day-finder"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Calendar } from "@/components/ui/calendar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { dateOfDay, daysBetween, isoToLocalDate, localDateToIso } from "@/lib/travel/dates"
import { dayInView } from "@/lib/travel/landing"
import { tickedRowRef } from "@/lib/travel/ticked-row"

/** Today's row in the list: it opens with today in its middle (Travel polish 7, part 6). */
const showToday = tickedRowRef('[data-slot="scroll-area-viewport"]')

/**
 * Jump to a day (Travel features 3, part 7; Tyler, 5 Nov 2026: "Day and date
 * only"): every day as "Day 3 · Wed 12 Mar", or "Day 3" on a trip with no
 * dates, with a box to type one in. Picking one scrolls the board to it and
 * opens it if it was folded; on a phone it switches to that day. List and
 * Calendar have it too, each moving its own box (Travel polish 6, part 31).
 * Over the list is a month to pick from, which opens on the month of the day
 * in view (Travel features 9, part 96).
 */
export function JumpToDay({
  days,
  startDate,
  today,
  onJump,
}: {
  /** The days to list: every one, or the ones showing while empty days are hidden. */
  days: readonly number[]
  startDate: string | null
  today: number | null
  onJump: (day: number) => void
}) {
  const dayLabel = useDayLabel()
  const [open, setOpen] = React.useState(false)
  const jump = (day: number) => {
    setOpen(false)
    onJump(day)
  }
  return (
    // The tooltip and the menu both hang from the one button.
    <Tooltip>
      <FoldingMenu
        label="Jump to a day"
        fit
        open={open}
        onOpenChange={setOpen}
        trigger={
          <TooltipTrigger asChild>
            <DashboardToolbarButton type="button" variant="ghost" aria-label="Jump to a day">
              <CalendarDaysIcon className="size-4" />
            </DashboardToolbarButton>
          </TooltipTrigger>
        }
      >
        {startDate ? <MonthOfDays days={days} startDate={startDate} today={today} onPick={jump} /> : null}
        <DayFinder
          days={days}
          startDate={startDate}
          onPick={(day) => jump(day!)}
          // What is left of the menu under the month, which keeps still.
          viewportClassName={startDate ? "max-h-[clamp(6rem,calc(75vh-24rem),13rem)]" : undefined}
        >
          {(day) => (
            <MenuAction icon={null} onClick={() => jump(day!)}>
              <span ref={day === today ? showToday : undefined}>{dayLabel(day!, startDate, today)}</span>
            </MenuAction>
          )}
        </DayFinder>
      </FoldingMenu>
      <TooltipContent>Jump to a day</TooltipContent>
    </Tooltip>
  )
}

function MonthOfDays({ days, startDate, today, onPick }: { days: readonly number[]; startDate: string; today: number | null; onPick: (day: number) => void }) {
  const [month] = React.useState(() => isoToLocalDate(dateOfDay(startDate, dayInView(startDate) ?? today ?? days[0] ?? 1)))
  const dayOf = (date: Date) => daysBetween(startDate, localDateToIso(date)!) + 1
  const listed = new Set(days)
  return (
    <Calendar
      mode="single"
      // The list under it stays where it is from one month to the next.
      fixedWeeks
      weekStartsOn={1}
      defaultMonth={month}
      today={isoToLocalDate(today === null ? null : dateOfDay(startDate, today))}
      disabled={(date) => !listed.has(dayOf(date))}
      onSelect={(date) => (date ? onPick(dayOf(date)) : undefined)}
      className="mx-auto w-fit pb-2"
    />
  )
}
