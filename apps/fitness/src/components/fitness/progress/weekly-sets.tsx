import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { Meter } from "@/components/ui/meter"
import type { MuscleWeek } from "@/lib/api/fitness/progress"
import { weekStart, type Day } from "@/lib/fitness/dates"
import { MUSCLE_LABELS, type Muscle } from "@/lib/fitness/exercise-catalog"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** A muscle's or an exercise's sets: this week, last week, and in a typical week. */
function counts(weeks: readonly MuscleWeek[], usual: readonly MuscleWeek[], setsIn: (week: MuscleWeek) => number) {
  const total = usual.reduce((sum, week) => sum + setsIn(week), 0)
  return {
    thisWeek: weeks.length ? setsIn(weeks[weeks.length - 1]) : 0,
    lastWeek: weeks.length > 1 ? setsIn(weeks[weeks.length - 2]) : 0,
    typical: Math.round(total / Math.max(1, usual.length)),
    total,
  }
}

const NUMBER = "px-4 py-2.5 text-right tabular-nums"

/**
 * Working sets per muscle: this week, last week, and the typical week of the
 * time chosen in the header. A set counts once, for its lift's main muscle, so
 * a bench press set is a chest set. A click on a muscle lists the exercises
 * behind its number (Tyler, 1 Jan 2027, pick 74). A table rather than a chart,
 * because fourteen muscles are fourteen categories and no set of colours tells
 * that many apart.
 */
export function WeeklySets({ weeks, since }: { weeks: readonly MuscleWeek[]; since: Day | null }) {
  const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set())
  const usual = since ? weeks.filter((week) => week.week >= weekStart(since)) : weeks
  const shown = [...new Set([...usual, ...weeks.slice(-2)])]
  const rows = ([...new Set(shown.flatMap((week) => Object.keys(week.sets)))] as Muscle[])
    .map((muscle) => ({ muscle, ...counts(weeks, usual, (week) => week.sets[muscle] ?? 0) }))
    .sort((a, b) => b.total - a.total)
  const most = Math.max(1, ...rows.map((row) => Math.max(row.thisWeek, row.typical)))
  const head = "px-4 py-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground"

  if (rows.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">Finish a workout and its sets show here, by muscle.</p>
  }

  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Working sets per muscle, this week against last week and a typical week</caption>
      <thead>
        <tr className="border-b">
          <th scope="col" className={cn(head, "text-left")}>Muscle</th>
          <th scope="col" className={cn(head, "text-right")}>This week</th>
          <th scope="col" className={cn(head, "hidden text-right sm:table-cell")}>Last week</th>
          <th scope="col" className={cn(head, "text-right")}>Typical</th>
        </tr>
      </thead>
      {rows.map((row) => {
        const label = MUSCLE_LABELS[row.muscle] ?? row.muscle
        const unfolded = open.has(row.muscle)
        const names = new Map(shown.flatMap((week) => week.lifts.filter((lift) => lift.muscle === row.muscle).map((lift) => [lift.exerciseId, lift.name])))
        const lifts = unfolded
          ? [...names]
              .map(([id, name]) => ({ id, name, ...counts(weeks, usual, (week) => week.lifts.find((lift) => lift.exerciseId === id)?.sets ?? 0) }))
              .sort((a, b) => b.total - a.total)
          : []
        return (
          <tbody key={row.muscle} className="border-b last:border-b-0">
            <tr
              className="cursor-pointer hover:bg-muted/60"
              onClick={() =>
                setOpen((was) => {
                  const next = new Set(was)
                  if (!next.delete(row.muscle)) next.add(row.muscle)
                  return next
                })
              }
            >
              <th scope="row" className="w-1/2 px-4 py-3 text-left font-normal">
                <span className="grid gap-1.5">
                  {/* Its click is the row's. */}
                  <button type="button" aria-expanded={unfolded} className={cn("flex w-fit cursor-pointer items-center gap-1 rounded-sm", focusRing)}>
                    {label}
                    <ChevronDownIcon className={cn("size-3.5 text-muted-foreground transition-transform motion-reduce:transition-none", !unfolded && "-rotate-90")} aria-hidden />
                  </button>
                  <Meter value={row.thisWeek} max={most} size="sm" label={`${label} sets this week`} valueText={`${row.thisWeek} sets`} />
                </span>
              </th>
              <td className={cn(NUMBER, "font-medium")}>{row.thisWeek}</td>
              <td className={cn(NUMBER, "hidden text-muted-foreground sm:table-cell")}>{row.lastWeek}</td>
              <td className={cn(NUMBER, "text-muted-foreground")}>{row.typical}</td>
            </tr>
            {lifts.map((lift) => (
              <tr key={lift.id} className="text-[13px] text-muted-foreground">
                <th scope="row" className="px-4 py-1.5 pl-8 text-left font-normal">{lift.name}</th>
                <td className={cn(NUMBER, "py-1.5")}>{lift.thisWeek}</td>
                <td className={cn(NUMBER, "hidden py-1.5 sm:table-cell")}>{lift.lastWeek}</td>
                <td className={cn(NUMBER, "py-1.5")}>{lift.typical}</td>
              </tr>
            ))}
          </tbody>
        )
      })}
    </table>
  )
}
