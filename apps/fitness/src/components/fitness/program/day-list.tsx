import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  type CollisionDetection,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVerticalIcon, Link2Icon, PlusIcon, TriangleAlertIcon } from "lucide-react"

import { ActionButton, useActionsAt } from "@/components/fitness/actions-menu"
import { BodyPartIcon } from "@/components/fitness/body-part-icon"
import { useLibrary } from "@/components/fitness/board/board-data"
import { PanelBody } from "@/components/fitness/dashboard/panel-parts"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { NameInPlace } from "@/components/fitness/name-in-place"
import { rowMark, stepRows } from "@/components/fitness/open-rows"
import { dayLine, groupByBodyPart, groupedIds, type DayGroup } from "@/components/fitness/program/day-groups"
import { newExerciseAction } from "@/components/fitness/program/add-menu"
import { NoteInPlace } from "@/components/fitness/note-in-place"
import { useExerciseActions } from "@/components/fitness/program/exercise-actions"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { useLongPress } from "@/components/fitness/use-long-press"
import { SlideBar } from "@/components/shared/notes/side-rows"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Exercise } from "@/lib/api/fitness/exercises"
import { changeBoard, changeWeek, type DayExercise, type WeekDay } from "@/lib/api/fitness/programs"
import { BODY_PART_LABELS } from "@/lib/fitness/exercise-catalog"
import { reportFitnessError } from "@/lib/fitness/report-error"
import { measureOf, rangeWords } from "@/lib/fitness/calisthenics"
import type { WeightUnit } from "@/lib/fitness/weights"
import { NONE, restWords, setWords } from "@/lib/fitness/words"
import { cn } from "@/lib/utils"

/**
 * The day's heading across the top of the middle panel: its name large and the
 * quiet line under it. With `onRename` a click on the name renames it there.
 */
export function DayHeading({
  title,
  line,
  note,
  onRename,
}: {
  title: string
  line: string
  note?: React.ReactNode
  onRename?: (name: string) => Promise<boolean>
}) {
  return (
    <div className="grid min-w-0 gap-1 border-b px-5 pt-5 pb-4">
      <h2 className="flex min-w-0 text-3xl font-bold tracking-tight">
        {onRename ? (
          <NameInPlace value={title} maxLength={60} readOnly={false} className="-ml-1.5 h-10" onSave={onRename} />
        ) : (
          <span className="truncate">{title}</span>
        )}
      </h2>
      <p className="truncate text-sm text-muted-foreground">{line}</p>
      {note}
    </div>
  )
}

/**
 * The Day view's list, as Tyler drew it on 20 Oct 2026: the day's exercises
 * edge to edge under grey body part headings ("Chest · 2"), each row with its
 * drag handle, its number, a small bar when it is open on the right, its name,
 * "Rest 3 min · Last: 60 kg × 8" and the sets ticked this week, "0/4 sets".
 * A Calisthenics move leads with its range and has no weight: "8 to 12 reps ·
 * Rest 2 min · Last: 10 reps".
 *
 * Pointing at a body part's heading shows a "+" that adds a lift of that body
 * part (Tyler: "Add a '+' icon on hover over to add an exercise to that body
 * part"). A row drags within its body part only, because its body part comes
 * from its main muscle, not from where it sits. The order saved is the order
 * shown, so the workout runs top to bottom.
 */
export function DayExercises({
  page,
  go,
  day,
  pickedId,
  canChange,
  onHeld,
}: Pick<ProgramViewProps, "page" | "go"> & {
  day: WeekDay
  pickedId: string | undefined
  canChange: boolean
  /** A row was picked up or let go. */
  onHeld: (held: boolean) => void
}) {
  const router = useRouter()
  const library = useLibrary(page)
  const [groups, setGroups] = React.useState(() => groupByBodyPart(day.exercises, library))
  const [shown, setShown] = React.useState(day.exercises)
  if (shown !== day.exercises) {
    setShown(day.exercises)
    setGroups(groupByBodyPart(day.exercises, library))
  }
  const [act] = useProgramAction()
  const [writing, setWriting] = React.useState(false)
  const exerciseActions = useExerciseActions({ page, go })
  const { openAt, menu } = useActionsAt((id) => {
    const row = day.exercises.find((entry) => entry.id === id)
    return row ? exerciseActions(day, row) : []
  })
  const unit = page.preferences.unit
  const dndId = React.useId()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const ordered = groups.flatMap((group) => group.rows)

  async function onDragEnd(event: DragEndEvent) {
    onHeld(false)
    const group = groups.find((entry) => entry.rows.some((row) => row.id === event.active.id))
    if (!group) return
    const from = group.rows.findIndex((row) => row.id === event.active.id)
    const to = group.rows.findIndex((row) => row.id === event.over?.id)
    if (from < 0 || to < 0 || from === to) return
    const before = groups
    const next = groups.map((entry) => (entry === group ? { ...entry, rows: arrayMove(entry.rows, from, to) } : entry))
    setGroups(next)
    try {
      await changeWeek({ action: "reorderExercises", dayId: day.id, ids: groupedIds(next) })
      await router.invalidate()
    } catch (error) {
      setGroups(before)
      reportFitnessError(error)
    }
  }

  return (
    <PanelBody padded={false}>
      <DayHeading
        title={day.name}
        line={dayLine(page, day.weekday, day)}
        onRename={
          canChange
            ? (name) => act(() => changeWeek({ action: "setDay", programId: page.program.id, weekday: day.weekday, name }))
            : undefined
        }
        note={
          day.note || writing ? (
            <NoteInPlace
              label={`Note on ${day.name}`}
              note={day.note}
              writing={writing}
              onWriting={setWriting}
              onSave={canChange ? (text) => act(() => changeBoard({ action: "dayNote", dayId: day.id, note: text })) : undefined}
            />
          ) : canChange ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-2.5 justify-self-start text-muted-foreground"
              onClick={() => setWriting(true)}
            >
              Add a note
            </Button>
          ) : null
        }
      />
      {ordered.length === 0 ? (
        <p className="m-5 rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          {canChange ? "No exercises yet. Click Add to put the first one in." : "No exercises yet."}
        </p>
      ) : (
        <div onKeyDown={stepRows}>
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={withinBodyPart}
          onDragStart={() => onHeld(true)}
          onDragCancel={() => onHeld(false)}
          onDragEnd={(event) => void onDragEnd(event)}
        >
          {groups.map((group) => (
            <BodyPartSection
              key={group.part}
              group={group}
              page={page}
              go={go}
              day={day}
              canChange={canChange}
            >
              {group.rows.map((row) => {
                const index = ordered.indexOf(row)
                const inSuperset =
                  row.groupKey !== null &&
                  (ordered[index - 1]?.groupKey === row.groupKey || ordered[index + 1]?.groupKey === row.groupKey)
                return (
                  <ExerciseRow
                    key={row.id}
                    row={row}
                    position={index + 1}
                    exercise={library.get(row.exerciseId)}
                    last={page.lastTimes[row.exerciseId]}
                    done={page.weekSets[row.id] ?? 0}
                    unit={unit}
                    picked={row.id === pickedId}
                    inSuperset={inSuperset}
                    canChange={canChange}
                    onPick={() => go({ open: row.id })}
                    onMenu={(at) => openAt({ id: row.id, ...at })}
                  />
                )
              })}
            </BodyPartSection>
          ))}
        </DndContext>
        </div>
      )}
      {menu}
    </PanelBody>
  )
}

/**
 * A row only ever lands among its own body part's rows, so dragging over
 * another body part leaves the row where it would drop rather than snapping
 * back, and the arrow keys stop at the body part's ends.
 */
const withinBodyPart: CollisionDetection = (args) => {
  const container = args.active.data.current?.sortable?.containerId
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter(
      (droppable) => droppable.data.current?.sortable?.containerId === container
    ),
  })
}

/** One body part: its grey heading with the count and the "+" that shows on hover, then its rows. */
function BodyPartSection({
  group,
  page,
  go,
  day,
  canChange,
  children,
}: Pick<ProgramViewProps, "page" | "go"> & {
  group: DayGroup
  day: WeekDay
  canChange: boolean
  children: React.ReactNode
}) {
  const label = BODY_PART_LABELS[group.part]
  return (
    <section aria-label={label}>
      <div className="group/part flex min-h-11 items-center gap-1.5 border-b bg-muted/40 px-5 py-1.5">
        <BodyPartIcon part={group.part} />
        <h3 className="text-[13px] font-semibold">{label}</h3>
        <span className="text-[13px] text-muted-foreground">· {group.rows.length}</span>
        {canChange ? (
          <ActionButton
            action={newExerciseAction({ page, go, place: day.weekday, bodyPart: group.part, label: `Add a ${label.toLowerCase()} exercise` })}
            variant="ghost"
            size="icon-sm"
            className="ml-1 text-muted-foreground opacity-0 transition-opacity group-hover/part:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <PlusIcon />
          </ActionButton>
        ) : null}
      </div>
      <SortableContext id={group.part} items={group.rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
        <ol aria-label={`${label} exercises`}>{children}</ol>
      </SortableContext>
    </section>
  )
}

function ExerciseRow({
  row,
  position,
  exercise,
  last,
  done,
  unit,
  picked,
  inSuperset,
  canChange,
  onPick,
  onMenu,
}: {
  row: DayExercise
  position: number
  exercise: Exercise | undefined
  last: { weightKg: number; reps: number } | undefined
  /** Working sets ticked in this week's workout for the day. */
  done: number
  unit: WeightUnit
  picked: boolean
  inSuperset: boolean
  canChange: boolean
  onPick: () => void
  onMenu: (at: { x: number; y: number }) => void
}) {
  const hold = useLongPress(onMenu)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: row.id,
    disabled: !canChange,
  })
  const name = exercise?.name ?? "Exercise"
  const measure = measureOf(exercise)
  const lastWords = `Last: ${last ? setWords(last, unit, exercise?.isBodyweight, measure) : NONE}`
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative flex items-center gap-2 border-b bg-card py-3 pr-5 pl-2", isDragging && "z-10 opacity-80 shadow-sm")}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu({ x: event.clientX, y: event.clientY })
      }}
    >
      {canChange ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={setActivatorNodeRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Drag ${name} to reorder`}
              className="cursor-grab touch-none text-muted-foreground/60"
              {...attributes}
              {...listeners}
            >
              <GripVerticalIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Drag to reorder within its body part</TooltipContent>
        </Tooltip>
      ) : (
        <span className="w-7" />
      )}
      <button
        type="button"
        {...rowMark}
        {...hold}
        aria-current={picked ? "true" : undefined}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={onPick}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border text-sm tabular-nums">{position}</span>
        <span className="grid min-w-0 flex-1">
          <span className="flex min-w-0 items-center text-[15px] font-medium">
            <SlideBar on={picked} />
            <span className="truncate">{name}</span>
            {exercise?.avoided ? <TriangleAlertIcon aria-label="Painful" className="ml-1.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" /> : null}
          </span>
          <span className="flex min-w-0 items-center gap-1 truncate text-[13px] text-muted-foreground">
            {inSuperset ? (
              <>
                <Link2Icon className="size-3.5 shrink-0" aria-hidden />
                Superset ·{" "}
              </>
            ) : null}
            {row.repsMin !== null && row.repsMax !== null ? `${rangeWords(row.repsMin, row.repsMax, measure)} · ` : ""}
            Rest {restWords(row.restSeconds)} · {lastWords}
          </span>
        </span>
        <span className="shrink-0 rounded-lg border px-2.5 py-1 text-[13px] text-muted-foreground tabular-nums">
          {done}/{row.sets} sets
        </span>
      </button>
    </li>
  )
}
