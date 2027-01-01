import * as React from "react"
import { useDraggable } from "@dnd-kit/core"
import { ChevronsLeftRightIcon, ChevronsRightLeftIcon } from "lucide-react"

import { ActionsMenu } from "@/components/fitness/actions-menu"
import { columnKey, type ColumnDay } from "@/components/fitness/board/board-layout"
import { IconButton } from "@/components/fitness/icon-button"
import { TodayChip } from "@/components/fitness/today-chip"
import type { RecordAction } from "@/components/shared/record-footer"
import { Meter } from "@/components/ui/meter"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatWeekDate, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { cn } from "@/lib/utils"

/** What a day's drag is called, so it is never taken for a card. */
const DAY_DRAG = "drag-day|"
export const readDayDrag = (id: string) => (id.startsWith(DAY_DRAG) ? Number(id.slice(DAY_DRAG.length)) : null)

/** The grey of a day gone by and of Ideas. The heading has it too as it stays in view over the cards, so it lets nothing through. */
const GREY = "bg-(--column) [--column:color-mix(in_oklab,var(--muted)_40%,var(--card))]"
/** Today and the days to come are white in light, with cards a faint grey so they aren't lost on it. */
const WHITE = "not-dark:[--column:var(--card)] not-dark:[--day-card:color-mix(in_oklab,var(--foreground)_1.5%,var(--card))]"
/** Today sits 4px off the board. In dark a shadow barely shows, so it is a lighter grey too. */
const RAISED = "-translate-y-1 shadow-lg dark:shadow-black/50 dark:[--column:var(--muted)]"

/**
 * One column of the Board: "Push · Mon, Jan 4", or a green Today chip in place
 * of today's date, with its buttons, a bar that fills green with the sets
 * done, a line for anything odd this week, its note, then its cards. The
 * heading stays at the top as a long day is scrolled, and dragging it onto
 * another day swaps the two. Folded, it is a thin strip.
 */
export function BoardColumn({
  day,
  name,
  date,
  isToday,
  past,
  folded,
  wide,
  over,
  movable,
  sets,
  odd,
  heading,
  add,
  buttons,
  actions,
  busy,
  onFold,
  note,
  children,
}: {
  /** A weekday, or null for Ideas. */
  day: ColumnDay
  /** The workout's name, "Rest day" or "Ideas". */
  name: string
  date: string | null
  isToday: boolean
  past: boolean
  folded: boolean
  /** A phone shows one day at a time, as wide as the screen. */
  wide: boolean
  /** Something dragged is over it. */
  over: boolean
  /** It holds a workout that can be swapped with another day. */
  movable: boolean
  /** This week's sets, done and planned. Null on a rest day and on Ideas. */
  sets: { done: number; planned: number } | null
  /** "Light week", "Moved to Thu, Jan 7": what this week has that the plan doesn't say. */
  odd: readonly string[]
  /** In place of the name, while it is being typed. */
  heading?: React.ReactNode
  add?: React.ReactNode
  /** Ideas' pin. */
  buttons?: React.ReactNode
  actions: RecordAction[]
  busy?: boolean
  onFold: () => void
  note?: React.ReactNode
  children: React.ReactNode
}) {
  const id = `board-column-${columnKey(day)}`
  const { setNodeRef, listeners } = useDraggable({ id: DAY_DRAG + day, disabled: !movable })
  const label = day === null ? "Ideas" : WEEKDAY_NAMES[day]
  const look = cn(GREY, day !== null && !past && WHITE, isToday && RAISED, over && "ring-2 ring-ring")

  if (folded) {
    return (
      <section aria-labelledby={id} data-day-column={columnKey(day)} className={cn("flex min-h-56 w-10 shrink-0 flex-col items-center gap-2 rounded-lg border py-2", look)}>
        <IconButton label={`Unfold ${label}`} size="icon-sm" onClick={onFold}>
          <ChevronsLeftRightIcon />
        </IconButton>
        <h3 id={id} className="flex items-center gap-1.5 text-sm font-medium whitespace-nowrap [writing-mode:vertical-rl]">
          {name}
          {isToday ? (
            // On its side with the words, so its height and width swap over.
            <TodayChip className="h-fit w-5" />
          ) : date ? (
            <span className="text-xs font-normal text-muted-foreground">{formatWeekDate(date)}</span>
          ) : null}
        </h3>
      </section>
    )
  }

  return (
    <section
      aria-labelledby={id}
      data-day-column={columnKey(day)}
      className={cn("group/column flex min-h-56 shrink-0 flex-col rounded-lg border p-2", wide ? "w-full" : "w-64", look)}
    >
      <div className={cn("sticky z-[2] -mx-2 -mt-2 grid gap-1.5 rounded-t-lg bg-(--column) px-2 pt-2 pb-2", isToday ? "top-1" : "top-0")}>
        <div className="flex min-h-7 items-start gap-0.5">
          <div
            ref={setNodeRef}
            data-drag-day={movable ? "" : undefined}
            className={cn("min-w-0 flex-1 px-1 pt-1 select-none", movable && !heading && "cursor-grab touch-manipulation active:cursor-grabbing")}
            {...(heading ? {} : listeners)}
          >
            <h3 id={id} className={cn("min-w-0 text-sm font-medium", !heading && "overflow-hidden")}>
              {/* Each part brings its own room, and the "·" sits in the date's. On a
                  second line that room is past the heading's edge, so no "·" is left over. */}
              <span className="-ml-3 flex flex-wrap items-center gap-y-0.5 *:ml-3">
                {heading ?? <span className={cn("min-w-0 wrap-break-word", date && !sets && "text-muted-foreground")}>{name}</span>}
                {isToday ? (
                  <TodayChip />
                ) : date ? (
                  <span className="relative text-xs font-normal whitespace-nowrap text-muted-foreground before:absolute before:-left-2 before:content-['·']">
                    {formatWeekDate(date)}
                  </span>
                ) : null}
              </span>
            </h3>
          </div>
          {day === null || wide ? null : (
            <IconButton
              label={`Fold ${label}`}
              size="icon-sm"
              className="opacity-0 group-hover/column:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
              onClick={onFold}
            >
              <ChevronsRightLeftIcon />
            </IconButton>
          )}
          {buttons}
          {add}
          <ActionsMenu label={`More for ${day === null ? "Ideas" : `${name}, ${label}`}`} size="icon-sm" actions={actions} busy={busy} />
        </div>
        {sets ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="px-1" tabIndex={-1}>
                <Meter value={sets.done} max={sets.planned} size="sm" tone="positive" label={`Sets done on ${label}`} valueText={`${sets.done} of ${sets.planned}`} />
              </div>
            </TooltipTrigger>
            <TooltipContent>
              {sets.done} of {sets.planned} sets done
            </TooltipContent>
          </Tooltip>
        ) : null}
        {odd.length ? <p className="px-1 text-xs text-muted-foreground">{odd.join(" · ")}</p> : null}
      </div>
      {note}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">{children}</div>
    </section>
  )
}
