import * as React from "react"
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragStartEvent,
} from "@dnd-kit/core"
import { FoldHorizontalIcon, PinIcon, PinOffIcon, PlusIcon, StickyNoteIcon } from "lucide-react"

import { ActionButton, useActionsAt } from "@/components/fitness/actions-menu"
import { BoardCard, CardWords } from "@/components/fitness/board/board-card"
import { BoardColumn, readDayDrag } from "@/components/fitness/board/board-column"
import { BoardCorner } from "@/components/fitness/board/board-corner"
import { findOnBoard, isFiltered, useDropped, useLibrary } from "@/components/fitness/board/board-data"
import { columnDay, columnKey, useBoardLayout, type ColumnDay } from "@/components/fitness/board/board-layout"
import { useRowPicks } from "@/components/fitness/row-picks"
import { useIdeaActions } from "@/components/fitness/board/idea-panel"
import { CARD_CLASS, PartCards } from "@/components/fitness/board/part-cards"
import { SearchLine } from "@/components/fitness/board/more-in-exercises"
import { boardViewport, onEmptySpace, useBoardPan } from "@/components/fitness/board/use-board-press"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { NameInPlace } from "@/components/fitness/name-in-place"
import { newExerciseAction } from "@/components/fitness/program/add-menu"
import { useDayActions } from "@/components/fitness/program/day-actions"
import { dateThisWeek, groupByBodyPart } from "@/components/fitness/program/day-groups"
import { NoteInPlace } from "@/components/fitness/note-in-place"
import { useExerciseActions } from "@/components/fitness/program/exercise-actions"
import { oddWords } from "@/components/fitness/program/odd-words"
import { StepHeader } from "@/components/fitness/program/phone-days"
import { useThisWeek } from "@/components/fitness/program/this-week"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { IconButton } from "@/components/fitness/icon-button"
import { usePhone } from "@/components/fitness/use-browser-layout"
import { useSwipe } from "@/components/fitness/use-swipe"
import type { RecordAction } from "@/components/shared/record-footer"
import { Badge } from "@/components/ui/badge"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { changeBoard, changeWeek, type DayExercise, type Idea } from "@/lib/api/fitness/programs"
import { cardFits, withCardsAt, withDayAt, withSupersets, type Board } from "@/lib/fitness/board"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES, weekdayOf } from "@/lib/fitness/dates"
import { cn } from "@/lib/utils"

/** The gap between two columns, and the room around them. */
const GAP = 12

type Held =
  | { kind: "cards"; id: string; ids: string[]; over: ColumnDay | undefined; beforeId: string | null }
  | { kind: "day"; weekday: number; over: ColumnDay | undefined }

/**
 * The week as a board (Tyler, 1 Jan 2027): Ideas, then Monday to Sunday, drawn
 * as Travel's trip board is. Cards drag between days, up and down inside one,
 * and into Ideas; a day drags by its heading onto another and the two swap.
 * Every move changes that weekday in every week, and never what was logged.
 * The same moves are in each ⋮, for the keyboard and for a phone, which shows
 * one day at a time.
 */
export function BoardMiddle(props: ProgramViewProps) {
  const { page, search, go } = props
  const programId = page.program.id
  const readOnly = page.program.archived
  const today = weekdayOf(page.today)
  const phone = usePhone()
  const layout = useBoardLayout(programId)
  const picks = useRowPicks("exercises")
  const library = useLibrary(page)
  const musclesOf = (exerciseId: string) => library.get(exerciseId)?.muscles ?? []
  const { board, hold } = useDropped(page)
  const { byWeekday, movedFrom } = useThisWeek(programId, page.today)
  const [act] = useProgramAction()
  const dayActions = useDayActions({ page, go, byWeekday })
  const exerciseActions = useExerciseActions({ page, go })
  const ideaActions = useIdeaActions({ page, go })
  /** The day whose name is being typed, a rest day something was just dropped on. */
  const [naming, setNaming] = React.useState<number | null>(null)
  const [writing, setWriting] = React.useState<number | null>(null)
  const [phoneDay, setPhoneDay] = React.useState<ColumnDay>(today)

  const actionsOf = (id: string): RecordAction[] => {
    const found = findOnBoard(page, id)
    if (!found) return []
    return "idea" in found ? ideaActions(found.idea) : exerciseActions(found.day, found.row)
  }
  const { openAt, menu } = useActionsAt(actionsOf)

  const area = React.useRef<HTMLDivElement>(null)
  const pan = useBoardPan(area)
  const pointer = React.useRef<{ x: number; y: number } | null>(null)
  const dndId = React.useId()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))
  const [held, setHeld] = React.useState<Held | null>(null)
  // Where things are is read off the screen, so a scroll mid-drag can't leave it behind.
  const readPointer = React.useCallback<CollisionDetection>((args) => {
    pointer.current = args.pointerCoordinates
    return []
  }, [])

  const isPast = (weekday: number) => dateThisWeek(page.today, weekday) < page.today
  const days = WEEK_MONDAY_FIRST.filter((weekday) => phone || !layout.pastHidden || !isPast(weekday))
  const allColumns: ColumnDay[] = layout.ideasHidden ? days : [null, ...days]
  const phoneShown = allColumns.includes(phoneDay) ? phoneDay : today
  const phoneAt = allColumns.indexOf(phoneShown)
  const step = (by: -1 | 1) => {
    const next = allColumns[phoneAt + by]
    if (next !== undefined) setPhoneDay(next)
  }
  const swipe = useSwipe(step, held !== null)
  const columns = phone ? [phoneShown] : allColumns

  // It opens on today, once the folds are in and the columns have their widths.
  React.useEffect(() => {
    if (layout.ready && !phone) scrollToColumn(area.current, columnKey(today), "auto")
  }, [layout.ready, phone, programId, today])

  const filtered = isFiltered(search)
  const doneOf = (row: DayExercise) => page.weekSets[row.id] ?? 0
  const fits = (row: DayExercise | Idea, done: number | null) => !filtered || cardFits({ sets: row.sets, done }, library.get(row.exerciseId), search)
  const shownIdeas = board.ideas.filter((idea) => fits(idea, null))
  const none = filtered && shownIdeas.length === 0 && !board.week.some((day) => day.exercises.some((row) => fits(row, doneOf(row))))

  // Where the cards held would end up, drawn as a line beside the card they would land next to.
  const moving = new Set(held?.kind === "cards" ? held.ids : [])
  const line = held?.kind === "cards" && held.over !== undefined ? lineFor(held, held.over) : null
  function lineFor({ ids, beforeId }: Extract<Held, { kind: "cards" }>, over: ColumnDay) {
    const order = cardsIn(withCardsAt(board, ids, { weekday: over, beforeId }, musclesOf), over)
    const at = order.findIndex((id) => moving.has(id))
    const shown = (id: string | undefined) => (id && !moving.has(id) ? id : null)
    const above = shown(order[at - 1])
    const below = shown(order.slice(at).find((id) => !moving.has(id)))
    return above ? { id: above, side: "after" as const } : below ? { id: below, side: "before" as const } : null
  }

  function onDragStart({ active }: DragStartEvent) {
    const id = String(active.id)
    const weekday = readDayDrag(id)
    if (weekday !== null) return setHeld({ kind: "day", weekday, over: undefined })
    const ids = picks.on && picks.ids.has(id) ? [...picks.ids] : [id]
    const withRest = withSupersets(board.week, ids)
    setHeld({ kind: "cards", id, ids: withRest.length ? withRest : ids, over: undefined, beforeId: null })
  }

  function onDragMove() {
    const at = pointer.current
    if (!held || !at) return
    const over = columnUnder(area.current, at.x)
    const key = held.kind === "day" && over === null ? undefined : over
    const beforeId = held.kind === "cards" && key !== undefined ? cardUnder(area.current, key, at.y, moving) : null
    if (key === held.over && (held.kind === "day" || beforeId === held.beforeId)) return
    setHeld(held.kind === "day" ? { ...held, over: key } : { ...held, over: key, beforeId })
  }

  function onDragEnd() {
    const drop = held
    setHeld(null)
    if (!drop || drop.over === undefined) return
    const { over } = drop
    if (drop.kind === "day") {
      const day = board.week.find((entry) => entry.weekday === drop.weekday)
      if (!day || over === null || over === drop.weekday) return
      const from = drop.weekday
      return hold(
        (now) => withDayAt(now, day.id, over),
        () => act(() => changeBoard({ action: "swapDays", programId, from, to: over }))
      )
    }
    const { id, ids, beforeId } = drop
    const move = (now: Board) => withCardsAt(now, ids, { weekday: over, beforeId }, musclesOf)
    if (sameOrder(board, move(board))) return
    const isIdea = board.ideas.some((idea) => idea.id === id)
    hold(move, () =>
      act(async () => {
        const answer = await changeBoard(
          isIdea
            ? { action: "moveIdeas", ids, weekday: over, beforeId }
            : over === null
              ? { action: "toIdeas", ids, beforeId }
              : { action: "move", ids, weekday: over, beforeId }
        )
        if (answer.madeDay && over !== null) setNaming(over)
        // Into Ideas or out of it, a card starts again under a new id.
        if ((isIdea || over === null) && search.open && ids.includes(search.open)) go({ open: answer.ids?.[0] }, { replace: true })
      })
    )
  }

  const card = (row: DayExercise | Idea, day: ColumnDay, superset = false) => {
    const exercise = library.get(row.exerciseId)
    return (
      <BoardCard
        key={row.id}
        id={row.id}
        name={exercise?.name ?? "Exercise"}
        open={search.open === row.id}
        still={readOnly}
        moving={moving.has(row.id)}
        line={line?.id === row.id ? line.side : undefined}
        ticked={picks.on && day !== null ? picks.ids.has(row.id) : undefined}
        onTick={() => picks.toggle(row.id)}
        onOpen={() => go(day === null ? { open: row.id } : { day, open: row.id })}
        onMenu={(at) => openAt({ id: row.id, ...at })}
      >
        <CardWords row={row} exercise={exercise} page={page} done={day === null ? null : doneOf(row as DayExercise)} superset={superset} />
      </BoardCard>
    )
  }

  function column(weekday: ColumnDay) {
    const over = held?.over === weekday
    const isToday = weekday === today
    const folded = !phone && weekday !== null && layout.isFolded(weekday)
    const day = weekday === null ? null : board.week.find((entry) => entry.weekday === weekday)
    const date = weekday === null ? null : dateThisWeek(page.today, weekday)
    // A day that is only on screen until its save ends has nothing to act on yet.
    const saved = page.week.find((entry) => entry.id === day?.id && entry.weekday === weekday)
    const shown = day?.exercises.filter((row) => fits(row, doneOf(row))) ?? []
    const actions: RecordAction[] = saved && !readOnly ? dayActions.actionsOf(saved) : []
    const fold: RecordAction = { tick: "fold", label: "Fold this day", icon: FoldHorizontalIcon, act: () => layout.toggleFolded(weekday) }
    const note: RecordAction = {
      tick: "note",
      label: saved?.note ? "Change the note" : "Add a note",
      icon: StickyNoteIcon,
      act: () => setWriting(weekday),
    }
    return (
      <BoardColumn
        key={columnKey(weekday)}
        day={weekday}
        name={weekday === null ? "Ideas" : (day?.name ?? "Rest day")}
        date={date}
        isToday={isToday}
        past={weekday !== null && isPast(weekday)}
        folded={folded}
        wide={phone}
        over={over}
        movable={Boolean(saved) && !readOnly && !phone}
        sets={day ? { done: day.exercises.reduce((sum, row) => sum + Math.min(doneOf(row), row.sets), 0), planned: day.exercises.reduce((sum, row) => sum + row.sets, 0) } : null}
        odd={weekday === null ? [] : oddWords(page, weekday, day ?? null, byWeekday.get(weekday), movedFrom)}
        busy={dayActions.busy}
        onFold={() => layout.toggleFolded(weekday)}
        heading={
          saved && naming === weekday ? (
            <span onBlur={() => setNaming(null)}>
              <NameInPlace
                autoFocus
                value={saved.name}
                maxLength={60}
                readOnly={false}
                className="h-7"
                onSave={(name) => act(() => changeWeek({ action: "setDay", programId, weekday: saved.weekday, name }))}
              />
            </span>
          ) : undefined
        }
        buttons={
          weekday === null && !phone ? (
            <IconButton
              label={layout.ideasPinned ? "Unpin Ideas" : "Pin Ideas"}
              size="icon-sm"
              aria-pressed={layout.ideasPinned}
              onClick={() => layout.setIdeasPinned(!layout.ideasPinned)}
            >
              {layout.ideasPinned ? <PinOffIcon /> : <PinIcon />}
            </IconButton>
          ) : null
        }
        add={
          readOnly ? null : (
            <ActionButton
              variant="ghost"
              size="icon-sm"
              aria-label={`Add an exercise to ${weekday === null ? "Ideas" : WEEKDAY_NAMES[weekday]}`}
              action={newExerciseAction({ page, go, place: weekday ?? "ideas" })}
            >
              <PlusIcon />
            </ActionButton>
          )
        }
        actions={saved && !readOnly ? [...(phone ? [] : [fold]), note, ...actions] : []}
        note={
          saved ? (
            <NoteInPlace
              label={`Note on ${saved.name}`}
              note={saved.note}
              writing={writing === weekday}
              onWriting={(on) => setWriting(on ? weekday : null)}
              onSave={readOnly ? undefined : (text) => act(() => changeBoard({ action: "dayNote", dayId: saved.id, note: text }))}
              className="mb-2 px-1 text-xs"
            />
          ) : null
        }
      >
        {weekday === null ? (
          shownIdeas.length ? (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{shownIdeas.map((idea) => card(idea, null))}</ul>
          ) : filtered ? null : (
            <p className="px-1 text-xs text-muted-foreground">Exercises to try that aren&apos;t on a day yet.</p>
          )
        ) : (
          groupByBodyPart(shown, library).map((group) => (
            <PartCards
              key={group.part}
              part={group.part}
              count={group.rows.length}
              // A search or a drag shows what is under a folded heading.
              folded={!filtered && layout.isPartFolded(weekday, group.part)}
              onFold={() => layout.togglePart(weekday, group.part)}
            >
              {group.rows.map((row, index) =>
                card(row, weekday, row.groupKey !== null && [group.rows[index - 1], group.rows[index + 1]].some((beside) => beside?.groupKey === row.groupKey))
              )}
            </PartCards>
          ))
        )}
      </BoardColumn>
    )
  }

  const heldRow = held?.kind === "cards" ? [...board.week.flatMap((day) => day.exercises), ...board.ideas].find((row) => row.id === held.id) : null
  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={readPointer}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={() => setHeld(null)}
    >
      <SearchLine {...props} none={none} />
      {phone ? (
        <StepHeader
          name={phoneShown === null ? "Ideas" : WEEKDAY_NAMES[phoneShown]}
          back={phoneAt > 0}
          on={phoneAt < allColumns.length - 1}
          onStep={step}
        />
      ) : null}
      <div
        ref={area}
        data-board=""
        className={cn("relative flex min-h-0 flex-1 flex-col", phone ? undefined : pan.panning ? "cursor-grabbing select-none" : "cursor-grab")}
        onPointerDown={phone ? undefined : pan.onPointerDown}
        onDoubleClick={(event) => {
          if (!phone && onEmptySpace(event)) scrollToColumn(area.current, columnKey(today), "smooth")
        }}
      >
        <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full scroll-pt-20">
          <div className={cn("relative isolate flex items-start gap-3 p-3 pb-20", phone ? "w-full" : "w-max min-w-full")} {...(phone ? swipe : {})}>
            {columns.map((weekday) =>
              weekday === null && layout.ideasPinned && !phone ? (
                // Held at the edge, over the days, with the board's own colour behind its gaps.
                <div key="ideas" data-pinned="" className="sticky left-0 z-[3] -my-3 -ml-3 shrink-0 self-stretch bg-card py-3 pr-3 pl-3">
                  {column(null)}
                </div>
              ) : (
                column(weekday)
              )
            )}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
        <BoardCorner allFolded={layout.allFolded} onFoldAll={layout.toggleFoldAll} />
      </div>
      <DragOverlay dropAnimation={null}>
        {held?.kind === "day" ? (
          <div aria-hidden className={cn(CARD_CLASS, "w-fit cursor-grabbing font-medium shadow-lg")}>
            {board.week.find((day) => day.weekday === held.weekday)?.name}
            {held.over !== undefined && held.over !== null && held.over !== held.weekday ? (
              <span className="text-xs font-normal text-muted-foreground">Swap with {WEEKDAY_NAMES[held.over]}</span>
            ) : null}
          </div>
        ) : heldRow ? (
          <div aria-hidden className={cn(CARD_CLASS, "relative w-60 cursor-grabbing overflow-visible shadow-lg")}>
            {held?.kind === "cards" && held.ids.length > 1 ? <Badge className="absolute -top-2 -right-2 tabular-nums">{held.ids.length}</Badge> : null}
            <CardWords row={heldRow} exercise={library.get(heldRow.exerciseId)} page={page} done={null} />
          </div>
        ) : null}
      </DragOverlay>
      {menu}
    </DndContext>
  )
}

/** A column's cards from the top, as ids. */
const cardsIn = (board: Board, day: ColumnDay) =>
  (day === null ? board.ideas : (board.week.find((entry) => entry.weekday === day)?.exercises ?? [])).map((row) => row.id)

const sameOrder = (a: Board, b: Board) =>
  [null, ...WEEK_MONDAY_FIRST].every((day) => cardsIn(a, day).join() === cardsIn(b, day).join())

/** The column at this place across the screen, or the nearest one from the gap between two. A pinned Ideas covers the days under it. */
function columnUnder(area: HTMLElement | null, x: number): ColumnDay | undefined {
  const pinned = area?.querySelector("[data-pinned]")?.getBoundingClientRect()
  if (pinned && x <= pinned.right) return null
  let nearest: { day: ColumnDay; away: number } | undefined
  for (const column of area?.querySelectorAll<HTMLElement>("[data-day-column]") ?? []) {
    const box = column.getBoundingClientRect()
    if (pinned && box.right <= pinned.right) continue
    const away = Math.max(box.left - x, x - box.right, 0)
    if (!nearest || away < nearest.away) nearest = { day: columnDay(column.dataset.dayColumn!), away }
  }
  return nearest?.day
}

/** The first card of a column whose middle is under the pointer, which the dragged ones go before. */
function cardUnder(area: HTMLElement | null, day: ColumnDay, y: number, moving: ReadonlySet<string>): string | null {
  for (const card of area?.querySelectorAll<HTMLElement>(`[data-day-column="${columnKey(day)}"] [data-card]`) ?? []) {
    const box = card.getBoundingClientRect()
    if (!moving.has(card.dataset.card!) && y < box.top + box.height / 2) return card.dataset.card!
  }
  return null
}

/** Scrolls the Board, and only the Board, to a day, beside a pinned Ideas and never under it. */
function scrollToColumn(area: HTMLElement | null, key: string, behavior: ScrollBehavior) {
  const viewport = boardViewport(area)
  const column = viewport?.querySelector<HTMLElement>(`[data-day-column="${key}"]`)
  if (!viewport || !column) return
  const from = viewport.querySelector("[data-pinned]")?.getBoundingClientRect().right ?? viewport.getBoundingClientRect().left + GAP
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  viewport.scrollTo({ left: viewport.scrollLeft + column.getBoundingClientRect().left - from, top: 0, behavior: still ? "auto" : behavior })
}
