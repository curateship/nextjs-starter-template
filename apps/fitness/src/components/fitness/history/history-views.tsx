import type * as React from "react"
import { HistoryIcon, MessageSquareIcon, TrophyIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { useActionsAt } from "@/components/fitness/actions-menu"
import { OPEN_CARD_CLASS } from "@/components/fitness/board/board-card"
import { CARD_CLASS } from "@/components/fitness/board/part-cards"
import { PanelBody, PanelEmpty } from "@/components/fitness/dashboard/panel-parts"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { programRows, shownHistory } from "@/components/fitness/dashboard/view-rows"
import { HoldRows, holdMark } from "@/components/fitness/hold-rows"
import { useWorkoutActions } from "@/components/fitness/history/workout-actions"
import { WorkoutDetail } from "@/components/fitness/history/workout-detail"
import { rowMark, stepRows } from "@/components/fitness/open-rows"
import { useRowPicks } from "@/components/fitness/row-picks"
import { StateWords } from "@/components/fitness/state-words"
import { SlideBar } from "@/components/shared/notes/side-rows"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { HistoryRow } from "@/lib/api/fitness/workouts"
import { formatDay } from "@/lib/fitness/dates"
import { groupHistory } from "@/lib/fitness/history-filters"
import { formatWeight, type WeightUnit } from "@/lib/fitness/weights"
import { SHOWS_RECORD } from "@/lib/layout/right-panel-opens"
import { cn } from "@/lib/utils"

const MONTH_SHORT = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" })

/**
 * History in the middle panel: every workout logged in this program, newest
 * first, in groups of this week, last week and then by month, as Tyler drew it
 * on 18 Oct 2026. Each is a card like the Board's, with its date, what was
 * done, how much was lifted, a cup for records broken in it and a mark for a
 * coach's note. A click opens it on the right. The header's search, Filter and
 * Views narrow it (Tyler, 20 Oct 2026, "Add them").
 */
export function HistoryMiddle(props: ProgramViewProps) {
  const { page, search, go } = props
  const picks = useRowPicks("workouts")
  const actionsOf = useWorkoutActions(props)
  const all = programRows(props)
  const rows = shownHistory(props)
  const { openAt, menu } = useActionsAt((id) => {
    const row = all.find((entry) => entry.id === id)
    return row ? actionsOf(row) : []
  })
  if (page.viewData.view !== "history") return null
  const { preferences, records } = page.viewData.history
  const broken = new Map<string, number>()
  for (const record of records) broken.set(record.workoutId, (broken.get(record.workoutId) ?? 0) + 1)

  return (
    <PanelBody>
      {all.length === 0 ? (
        <PanelEmpty>No workouts in this program yet. Start one from a day of the week.</PanelEmpty>
      ) : rows.length === 0 ? (
        <div className="p-3 text-center text-sm text-muted-foreground">
          <NoMatches
            words={search.q ?? ""}
            noun="workouts"
            onClear={() => go({ q: undefined, name: undefined, status: undefined, exercise: undefined, coach: undefined }, { replace: true })}
          />
        </div>
      ) : (
        <HoldRows rightClick onHold={openAt}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4" onKeyDown={stepRows}>
            {groupHistory(rows, page.today, search.group).map((group) => (
              <section key={group.name} className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label={group.name}>
                <h3 className="px-1 text-xs font-medium text-muted-foreground">
                  {group.name} · {group.rows.length}
                </h3>
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {group.rows.map((row) => (
                    <li key={row.id} className="relative">
                      <WorkoutCard
                        row={row}
                        unit={preferences.unit}
                        records={broken.get(row.id) ?? 0}
                        mine={page.program.mine}
                        open={row.id === search.open}
                        ticks={picks.on}
                        onOpen={() => go({ open: row.id })}
                      />
                      {picks.on ? (
                        <Checkbox
                          checked={picks.ids.has(row.id)}
                          aria-label={`Select ${row.name}, ${formatDay(row.day)}`}
                          className="absolute top-1/2 left-3 -translate-y-1/2 bg-card"
                          onCheckedChange={() => picks.toggle(row.id)}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </HoldRows>
      )}
      {menu}
    </PanelBody>
  )
}

function WorkoutCard({
  row,
  unit,
  records,
  mine,
  open,
  ticks,
  onOpen,
}: {
  row: HistoryRow
  unit: WeightUnit
  /** Records broken in it. */
  records: number
  mine: boolean
  open: boolean
  ticks: boolean
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      {...rowMark}
      {...holdMark(row.id)}
      {...SHOWS_RECORD}
      aria-current={open ? "true" : undefined}
      className={cn(
        CARD_CLASS,
        "flex cursor-pointer items-center gap-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        ticks && "pl-10",
        open && OPEN_CARD_CLASS
      )}
      onClick={onOpen}
    >
      <span className="grid w-11 shrink-0 justify-items-center rounded-lg border py-1 leading-none">
        <span className="text-[10px] font-medium text-muted-foreground">{MONTH_SHORT.format(new Date(`${row.day}T00:00:00Z`))}</span>
        <span className="mt-0.5 text-base font-semibold tabular-nums">{Number(row.day.slice(8))}</span>
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="flex min-w-0 items-center">
          <SlideBar on={open} />
          <span className="truncate font-medium">{row.name}</span>
          <span className="ml-2 flex shrink-0 items-center gap-1.5">
            {records ? (
              <Mark words={`${records} ${records === 1 ? "record" : "records"} broken`}>
                <TrophyIcon className="size-3.5 text-amber-600 dark:text-amber-400" />
              </Mark>
            ) : null}
            {row.coachNote ? (
              <Mark words={mine ? "Your coach left a note" : "You left a note"}>
                <MessageSquareIcon className="size-3.5 text-muted-foreground" />
              </Mark>
            ) : null}
            {row.finished ? null : <StateWords state="unfinished" />}
          </span>
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {formatDay(row.day)} · {row.setsDone} {row.setsDone === 1 ? "set" : "sets"}
          {row.exerciseNames.length ? ` · ${row.exerciseNames.join(", ")}` : ""}
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums sm:flex">
        {/* A Calisthenics workout lifts no weight, so it has no total. */}
        {[row.totalKg > 0 ? formatWeight(row.totalKg, unit) : null, row.minutes ? `${row.minutes} min` : null].filter(Boolean).join(" · ")}
      </span>
    </button>
  )
}

/** A small icon whose words show while it is pointed at, and are read out. */
function Mark({ words, children }: { words: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={words}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{words}</TooltipContent>
    </Tooltip>
  )
}

/** The open workout on the right. */
export function HistoryRight({ page, search, go }: ProgramViewProps) {
  if (page.viewData.view !== "history") return null
  if (!search.open) {
    return <EmptyRecord title="Workout" icon={<HistoryIcon />} line="Finish a workout and it shows here." hideLabel="Hide the workout" />
  }
  return <WorkoutDetail key={search.open} workoutId={search.open} page={page} go={go} unit={page.viewData.history.preferences.unit} records={page.viewData.history.records} />
}
