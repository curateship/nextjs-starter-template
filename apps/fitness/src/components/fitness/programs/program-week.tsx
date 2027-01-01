import * as React from "react"

import { SCHEDULE_STATUS } from "@/components/fitness/program/calendar-actions"
import { StatusDot } from "@/components/fitness/status-dot"
import { TodayChip } from "@/components/fitness/today-chip"
import type { CalendarDay, loadProgram } from "@/lib/api/fitness/programs"
import { measureOf } from "@/lib/fitness/calisthenics"
import { addDays, formatDay, WEEKDAY_LABELS, weekdayOf, weekStart } from "@/lib/fitness/dates"
import { planWords } from "@/lib/fitness/words"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

type ProgramPage = Awaited<ReturnType<typeof loadProgram>>

/**
 * A program's week on the Programs list (Tyler, 1 Jan 2027, pick 83): Monday
 * to Sunday in a row, each with its dot, and the picked day's exercises under
 * it. An exercise opens the program on it. The look is the Itinerary's in
 * Travel.
 */
export function ProgramWeek({
  page,
  days,
  onOpen,
}: {
  page: ProgramPage
  /** This week's calendar dates. */
  days: readonly CalendarDay[]
  /** Opens the program on this weekday, and on one of its exercises. */
  onOpen: (weekday: number, exerciseRowId?: string) => void
}) {
  const monday = weekStart(page.today)
  const [picked, setPicked] = React.useState(page.today)
  const weekday = weekdayOf(picked)
  const planned = days.find((entry) => entry.day === picked)
  const day = page.week.find((entry) => entry.weekday === weekday)
  // An extra or a moved workout is on the date, not on the weekday.
  const shown = planned && planned.dayId !== day?.id ? page.week.find((entry) => entry.id === planned.dayId) : day
  const name = planned?.dayName ?? shown?.name ?? "Rest day"
  return (
    <div className="@container/week grid grid-cols-[minmax(0,1fr)] gap-3">
      <div role="group" aria-label="This week" className="grid grid-cols-7">
        {Array.from({ length: 7 }, (_, index) => addDays(monday, index)).map((date) => {
          const entry = days.find((each) => each.day === date)
          const on = date === picked
          const isToday = date === page.today
          const label = WEEKDAY_LABELS[weekdayOf(date)]
          return (
            <button
              key={date}
              type="button"
              aria-pressed={on}
              aria-label={`${formatDay(date)}, ${entry ? `${entry.dayName}, ${SCHEDULE_STATUS[entry.status].label.toLowerCase()}` : "rest day"}`}
              className={cn(
                "flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg",
                on ? "bg-sky-700 text-white dark:bg-sky-600" : "hover:bg-muted",
                focusRing
              )}
              onClick={() => setPicked(date)}
            >
              {/* One letter where three don't fit, at the panel's narrowest. */}
              <span className={cn("text-[0.625rem]", !on && "text-muted-foreground")}>
                <span className="@[11rem]/week:hidden">{label.slice(0, 1)}</span>
                <span className="hidden @[11rem]/week:inline">{label}</span>
              </span>
              {/* Seven dates run into each other there, and the letter says enough. */}
              <span className={cn("hidden text-sm leading-none font-semibold @[11rem]/week:inline", isToday && !on && "text-sky-700 dark:text-sky-300")}>{Number(date.slice(8))}</span>
              <span className="flex h-2 items-center">
                {entry ? <StatusDot kind={entry.status} className={cn("size-1.5", on && "border-white ring-1 ring-white/70")} /> : null}
              </span>
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span className="min-w-0 truncate">{name}</span>
          {picked === page.today ? <TodayChip /> : <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">{formatDay(picked)}</span>}
        </h3>
        {shown?.exercises.length ? (
          // The rows' grey reaches 8px past their words, which stay in line with the name.
          <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)]" aria-label={`${name}'s exercises`}>
            {shown.exercises.map((row) => {
              const exercise = page.exercises.find((each) => each.id === row.exerciseId)
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    className={cn("flex min-h-8 w-full min-w-0 cursor-pointer items-center gap-3 rounded-md px-2 py-1 text-left text-sm hover:bg-muted", focusRing)}
                    onClick={() => onOpen(shown.weekday, row.id)}
                  >
                    <span className="min-w-0 flex-1 truncate">{exercise?.name ?? "Exercise"}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {planWords(row, page.preferences.unit, exercise?.isBodyweight, measureOf(exercise))}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="flex min-h-8 items-center text-sm text-muted-foreground">{shown || planned ? "No exercises yet" : "Nothing planned"}</p>
        )}
      </div>
    </div>
  )
}
