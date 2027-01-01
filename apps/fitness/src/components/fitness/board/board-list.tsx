import * as React from "react"
import { ChevronDownIcon, Link2Icon, PlusIcon, StickyNoteIcon, TriangleAlertIcon } from "lucide-react"

import { CrmTable, CrmTableRow, CrmWideRow, MainCell } from "@/components/crm/crm-table"
import { ActionButton, ActionsMenu, useActionsAt } from "@/components/fitness/actions-menu"
import { findOnBoard, isFiltered, useLibrary } from "@/components/fitness/board/board-data"
import { useBoardLayout } from "@/components/fitness/board/board-layout"
import { useRowPicks } from "@/components/fitness/row-picks"
import { SearchLine } from "@/components/fitness/board/more-in-exercises"
import { BodyPartIcon } from "@/components/fitness/body-part-icon"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { HoldRows, holdMark } from "@/components/fitness/hold-rows"
import { newExerciseAction } from "@/components/fitness/program/add-menu"
import { useDayActions } from "@/components/fitness/program/day-actions"
import { dateThisWeek, groupByBodyPart } from "@/components/fitness/program/day-groups"
import { NoteInPlace } from "@/components/fitness/note-in-place"
import { useExerciseActions } from "@/components/fitness/program/exercise-actions"
import { oddWords } from "@/components/fitness/program/odd-words"
import { planFields } from "@/components/fitness/program/plan-rows"
import { useThisWeek } from "@/components/fitness/program/this-week"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { useRowChange } from "@/components/fitness/program/use-row-change"
import { TodayChip } from "@/components/fitness/today-chip"
import type { RecordAction } from "@/components/shared/record-footer"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { BoxCell, ChoiceCell, NoneCell } from "@/components/shared/table-cells"
import { Button } from "@/components/ui/button"
import { TableCell, TableGroupRow } from "@/components/ui/table"
import type { Exercise } from "@/lib/api/fitness/exercises"
import { changeBoard, type DayExercise } from "@/lib/api/fitness/programs"
import { cardFits } from "@/lib/fitness/board"
import { measureOf } from "@/lib/fitness/calisthenics"
import { formatWeekDate, WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { bodyPartOf } from "@/lib/fitness/exercise-catalog"
import { lightWeekWeight } from "@/lib/fitness/light-week"
import { formatWeight } from "@/lib/fitness/weights"
import { setWords } from "@/lib/fitness/words"
import { cn } from "@/lib/utils"

/** What its columns are saved under. Never renamed. */
const TABLE = "fitness-week"
const AT = { weight: "hidden md:hidden @xl:table-cell", rest: "hidden md:hidden @2xl:table-cell", last: "hidden md:hidden @4xl:table-cell" }

/** The plan's own order is the only one: a workout runs top to bottom, so no heading sorts. */
const columnsFor = (weighted: boolean): TableHeaderColumn<"plan">[] => [
  { key: "name", label: "Exercise", sortable: false, column: "main", className: "min-w-40" },
  { key: "sets", label: "Sets", sortable: false, column: "preview", className: "table-cell" },
  { key: "reps", label: "Reps", sortable: false, column: "preview", className: "table-cell" },
  ...(weighted ? [{ key: "weight", label: "Weight", sortable: false as const, column: "preview" as const, className: AT.weight }] : []),
  { key: "rest", label: "Rest", sortable: false, column: "preview", className: AT.rest },
  { key: "done", label: "This week", sortable: false, column: "meta", className: AT.weight },
  { key: "last", label: "Last time", sortable: false, column: "meta", className: AT.last },
]

/**
 * The whole week in one table (Tyler, 1 Jan 2027, pick 23): a heading for each
 * day with the Board's ⋮, and every exercise under it with its sets, reps,
 * weight and rest changing in their cells. The rest of a row opens it on the
 * right. It shares the Board's search, Filter, ticks and folded days.
 */
export function ListMiddle(props: ProgramViewProps) {
  const { page, search, go } = props
  const programId = page.program.id
  const readOnly = page.program.archived
  const weighted = page.program.routineType !== "calisthenics"
  const library = useLibrary(page)
  const layout = useBoardLayout(programId)
  const picks = useRowPicks("exercises")
  const { byWeekday, movedFrom } = useThisWeek(programId, page.today)
  const dayActions = useDayActions({ page, go, byWeekday })
  const exerciseActions = useExerciseActions({ page, go })
  const [act] = useProgramAction()
  const [writing, setWriting] = React.useState<number | null>(null)
  const { openAt, menu } = useActionsAt((id) => {
    const found = findOnBoard(page, id)
    return found && !("idea" in found) ? exerciseActions(found.day, found.row) : []
  })
  const columns = React.useMemo(() => columnsFor(weighted), [weighted])
  const filtered = isFiltered(search)
  const days = WEEK_MONDAY_FIRST.filter((weekday) => !layout.pastHidden || dateThisWeek(page.today, weekday) >= page.today).flatMap((weekday) => {
    const day = page.week.find((entry) => entry.weekday === weekday) ?? null
    const rows = day
      ? groupByBodyPart(day.exercises, library)
          .flatMap((group) => group.rows)
          .filter((row) => cardFits({ sets: row.sets, done: page.weekSets[row.id] ?? 0 }, library.get(row.exerciseId), search))
      : []
    // A search leaves only the days it found something on.
    return filtered && rows.length === 0 ? [] : [{ weekday, day, rows, folded: !filtered && layout.isFolded(weekday) }]
  })
  const shownIds = days.flatMap(({ rows, folded }) => (folded ? [] : rows.map((row) => row.id)))
  const ticked = shownIds.filter((id) => picks.ids.has(id)).length

  return (
    // The container its columns measure, to show more of them as it widens.
    <div className="@container flex min-h-0 flex-1 flex-col">
      <SearchLine {...props} none={filtered && days.length === 0} />
      <HoldRows onHold={openAt}>
        <CrmTable
          name={TABLE}
          columns={columns}
          sort="plan"
          direction="asc"
          onSort={() => undefined}
          listKey={`${programId} ${search.find ?? ""} ${search.part ?? ""} ${search.sets ?? ""}`}
          actions={false}
          select={
            picks.on
              ? {
                  noun: "exercises",
                  checked: ticked === 0 ? false : ticked === shownIds.length ? true : "indeterminate",
                  disabled: shownIds.length === 0,
                  onToggle: () => picks.toggleAll(shownIds),
                }
              : null
          }
        >
          {days.map(({ weekday, day, rows, folded }) => {
            const date = dateThisWeek(page.today, weekday)
            const odd = oddWords(page, weekday, day, byWeekday.get(weekday), movedFrom)
            const note: RecordAction = {
              tick: "note",
              label: day?.note ? "Change the note" : "Add a note",
              icon: StickyNoteIcon,
              act: () => setWriting(weekday),
            }
            return (
              <React.Fragment key={weekday}>
                <TableGroupRow
                  colSpan={columns.length + 2}
                  inset="1rem"
                  label={day?.name ?? "Rest day"}
                  className={cn(day && "cursor-pointer select-none")}
                  onClick={day ? () => layout.toggleFolded(weekday) : undefined}
                >
                  {date === page.today ? <TodayChip /> : <span className="font-normal text-muted-foreground">{formatWeekDate(date)}</span>}
                  {odd.length ? <span className="font-normal text-muted-foreground">{odd.join(" · ")}</span> : null}
                  {/* A click here is never the heading's own, which folds the day. */}
                  <span className="flex items-center" onClick={(event) => event.stopPropagation()}>
                    {day ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`${folded ? "Unfold" : "Fold"} ${WEEKDAY_NAMES[weekday]}`}
                        aria-expanded={!folded}
                        onClick={() => layout.toggleFolded(weekday)}
                      >
                        <ChevronDownIcon className={cn("size-3.5 transition-transform motion-reduce:transition-none", folded && "-rotate-90")} />
                      </Button>
                    ) : null}
                    {readOnly ? null : (
                      <ActionButton
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Add an exercise to ${WEEKDAY_NAMES[weekday]}`}
                        action={newExerciseAction({ page, go, place: weekday })}
                      >
                        <PlusIcon />
                      </ActionButton>
                    )}
                    {day && !readOnly ? (
                      <ActionsMenu
                        label={`More for ${day.name}, ${WEEKDAY_NAMES[weekday]}`}
                        size="icon-sm"
                        actions={[note, ...dayActions.actionsOf(day)]}
                        busy={dayActions.busy}
                      />
                    ) : null}
                  </span>
                </TableGroupRow>
                {day && !folded && (day.note || writing === weekday) ? (
                  <CrmWideRow>
                    <NoteInPlace
                      label={`Note on ${day.name}`}
                      note={day.note}
                      writing={writing === weekday}
                      onWriting={(on) => setWriting(on ? weekday : null)}
                      onSave={readOnly ? undefined : (text) => act(() => changeBoard({ action: "dayNote", dayId: day.id, note: text }))}
                    />
                  </CrmWideRow>
                ) : null}
                {folded
                  ? null
                  : rows.map((row) => (
                      <Row
                        key={row.id}
                        {...props}
                        row={row}
                        exercise={library.get(row.exerciseId)}
                        weighted={weighted}
                        tick={picks.on ? { shown: true, ticked: picks.ids.has(row.id), onToggle: () => picks.toggle(row.id) } : null}
                        onOpen={() => go({ day: weekday, open: row.id })}
                        onMenu={(x, y) => openAt({ id: row.id, x, y })}
                      />
                    ))}
              </React.Fragment>
            )
          })}
        </CrmTable>
      </HoldRows>
      {menu}
    </div>
  )
}

/** One exercise, its numbers changing in their cells. */
function Row({
  page,
  search,
  row: saved,
  exercise,
  weighted,
  tick,
  onOpen,
  onMenu,
}: ProgramViewProps & {
  row: DayExercise
  exercise: Exercise | undefined
  weighted: boolean
  tick: React.ComponentProps<typeof CrmTableRow>["tick"]
  onOpen: () => void
  onMenu: (x: number, y: number) => void
}) {
  const { row, change } = useRowChange(saved)
  const readOnly = page.program.archived
  const { unit } = page.preferences
  const name = exercise?.name ?? "Exercise"
  const light = lightWeekWeight(page, row.weightKg, exercise?.isBodyweight ?? false)
  const { sets, reps, weight, rest } = planFields({
    row,
    exercise,
    page,
    weekLine: light === null ? null : `${formatWeight(light, unit)} this week`,
    onChange: change,
  })
  const done = page.weekSets[row.id] ?? 0
  const last = page.lastTimes[row.exerciseId]
  const cell = ({ label, value, box }: { label: string; value: string; box: React.ReactNode }) =>
    readOnly ? (
      value
    ) : (
      <BoxCell label={`${label} of ${name}`} box={box}>
        {value}
      </BoxCell>
    )
  return (
    <CrmTableRow open={search.open === row.id} label={name} tick={tick} onOpen={onOpen} onRightClick={onMenu}>
      <MainCell name={name} lead={<BodyPartIcon part={bodyPartOf(exercise?.muscles ?? [])} className="size-6" />}>
        <span {...holdMark(row.id)} className="flex shrink-0 items-center gap-1.5">
          {exercise?.avoided ? <TriangleAlertIcon aria-label="Painful" className="size-3.5 text-amber-600 dark:text-amber-400" /> : null}
          {row.groupKey ? <Link2Icon aria-label="Superset" className="size-3.5 text-muted-foreground" /> : null}
        </span>
      </MainCell>
      <TableCell column="preview" className="table-cell tabular-nums">{cell(sets)}</TableCell>
      <TableCell column="preview" className="table-cell tabular-nums">{cell(reps)}</TableCell>
      {weighted && weight ? (
        <TableCell column="preview" className={cn(AT.weight, "tabular-nums", weight.empty && "text-muted-foreground")}>{cell(weight)}</TableCell>
      ) : null}
      <TableCell column="preview" className={cn(AT.rest, "tabular-nums")}>
        {readOnly ? (
          rest.value
        ) : (
          <ChoiceCell label={`Rest after ${name}`} value={rest.selected} options={rest.options} onPick={rest.onPick}>
            {() => rest.value}
          </ChoiceCell>
        )}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(AT.weight, "tabular-nums", done >= row.sets && "text-emerald-700 dark:text-emerald-400")}>
        {done}/{row.sets} sets
      </TableCell>
      <TableCell column="mutedMeta" className={cn(AT.last, "tabular-nums")}>
        {last ? setWords(last, unit, exercise?.isBodyweight, measureOf(exercise)) : <NoneCell />}
      </TableCell>
    </CrmTableRow>
  )
}
