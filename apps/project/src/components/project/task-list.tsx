import * as React from "react"
import { createPortal } from "react-dom"
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { GripVerticalIcon } from "lucide-react"

import { CrmTable, CrmTableRow, MainCell, OpenBar } from "@/components/crm/crm-table"
import { SelectedTasksMenu, type BulkTargets } from "@/components/project/selected-tasks-menu"
import {
  DueChip,
  DueMovesMark,
  HeldTaskGhost,
  PersonChip,
  PickedDaysBadge,
  PriorityChip,
  ProjectChip,
  ReviewBadge,
  SnoozedBadge,
  StatusBadge,
  StatusDot,
  UnreadBadge,
  WaitingBadge,
  WaitingOnBadge,
} from "@/components/project/task-bits"
import {
  AssigneeCellMenu,
  DueCellMenu,
  PriorityCellMenu,
  ProjectCellMenu,
  StatusCellMenu,
  type ProjectChoice,
} from "@/components/project/task-cell-menus"
import { HeadingAddButton, HeadingFoldButton } from "@/components/project/task-list-heading"
import { useIsRenaming } from "@/components/project/rename-area"
import { TaskNameField } from "@/components/project/task-rename"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { useTableColumns } from "@/components/shared/table-columns"
import { PrefetchMark, prefetchHandlers } from "@/components/shared/three-panel/list-parts"
import { TableCell, TableGroupRow } from "@/components/ui/table"
import type { TaskCard } from "@/lib/api/project/tasks"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { todayKey } from "@/lib/project/dates"
import { FOLDING_HEADING_CLASS, foldOnHeadingClick } from "@/lib/project/heading-fold"
import { HEADING_DROP, type ListDrop } from "@/lib/project/list-drop"
import { prefetchTask } from "@/lib/project/opened-tasks"
import { TASK_STATUSES, priorityRank, type ProjectColor } from "@/lib/project/rules"
import type { TaskGroup } from "@/lib/project/task-groups"
import { byPosition } from "@/lib/project/task-order"
import { useFoldedHeadings } from "@/lib/project/use-folded-headings"
import { useKeptSort } from "@/lib/project/use-kept-sort"
import { useListDrop } from "@/lib/project/use-list-drop"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** "order" is the project's own order, set by dragging; the rest are columns. */
const TASK_SORTS = ["order", "title", "project", "status", "priority", "assignee", "due"] as const
type TaskSort = (typeof TASK_SORTS)[number]
type TaskColumn = TaskSort | "answer"

const BY_ORDER = { sort: "order", direction: "asc" } as const
const BY_DUE = { sort: "due", direction: "asc" } as const
const BY_STATUS = { sort: "status", direction: "asc" } as const

/**
 * How wide the middle has to be for a column, from the one that stays longest.
 * Due goes last, then Assigned to, Project and Priority, and Task and Status
 * always show (Shell look, part 22). The shell's own "preview" column shows by
 * the window's width, which says nothing about the middle's.
 */
const ROOM = [
  "hidden md:hidden @md:table-cell",
  "hidden md:hidden @xl:table-cell",
  "hidden md:hidden @3xl:table-cell",
  "hidden md:hidden @4xl:table-cell",
]

/** The Project column's chip for a task, and the projects it can move to. */
export type ProjectColumn = {
  of: (task: TaskCard) => { name: string; color: ProjectColor }
  choices?: (task: TaskCard) => ProjectChoice[]
}

const STATUS_ORDER = Object.fromEntries(TASK_STATUSES.map((s, i) => [s, i]))
const NO_TARGETS: BulkTargets = { people: [], projects: [] }

/** Whether a task has nothing to sort by in a column, which puts it last whichever way the column is sorted. */
function isBlank(task: TaskCard, column: TaskSort) {
  return column === "due" ? !task.dueDate : column === "assignee" ? !task.assignee : false
}

function compare(
  a: TaskCard,
  b: TaskCard,
  column: TaskSort,
  projectOf: (task: TaskCard) => string
) {
  switch (column) {
    case "project":
      return projectOf(a).localeCompare(projectOf(b))
    case "status":
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    case "priority":
      // High first when sorted up.
      return priorityRank(a.priority) - priorityRank(b.priority)
    case "assignee":
      return (a.assignee?.name ?? "").localeCompare(b.assignee?.name ?? "")
    case "due":
      return (a.dueDate ?? "").localeCompare(b.dueDate ?? "")
    case "order":
      return byPosition(a, b)
    default:
      return a.title.localeCompare(b.title)
  }
}

/**
 * Tasks as rows of the shell's table (`crm-table.tsx`): the project page's List
 * tab, My dashboard's List and Needs you, and the Team dashboard's Tasks tab.
 * The columns are hidden and moved from the ⋮ in the headings, the arrow keys
 * and Enter work, and a task starts loading while the mouse is on its row
 * (Shell look, parts 7, 8 and 24).
 *
 * `groupsOf` puts the rows under headings, in `groups` order, from Filter's
 * Group row (`lib/project/task-groups.ts`). With `onDrop` rows drag up or down
 * inside their heading to change the order, or under another heading that
 * `canMove` allows: on a project page that changes what the row is grouped by,
 * on My dashboard its date. A sorted list has no grips; the × on the sorted
 * heading brings the list's own order back, and the grips with it.
 *
 * The tick boxes and grips stay hidden until Select turns them on (Tyler,
 * 19 Oct 2026, and again 24 Oct 2026). "N selected" goes in `selectedSlot`,
 * left of the search (Tyler, 5 Nov 2026: "Move the mass select button to here").
 *
 * Unless `readOnly`, a status dot before each title and the Status, Priority,
 * Assigned to and Due cells each open a dropdown that changes that one thing
 * (Tyler, 19 Oct 2026), from `task-cell-menus.tsx`.
 */
export function TaskList({
  name,
  sortKey = `${name}-sort`,
  tasks,
  readOnly,
  busy = false,
  onOpenTask,
  showProject = false,
  showAssignee = !showProject,
  emptyText = "No tasks yet.",
  listKey,
  groups,
  groupsOf,
  onRows,
  ordered = false,
  onDrop,
  canMove = sameHeading,
  showsEmpty,
  foldsKey,
  bulk = NO_TARGETS,
  selectedSlot,
  onDelete,
  canDelete,
  myUserId,
  addTask,
  headingAction,
  projectColumn,
  massSelect,
  answer,
  openTaskId,
}: {
  /** What its columns are saved under. Never renamed. */
  name: "project-my-tasks" | "project-tasks" | "project-team-tasks" | "project-needs-you"
  /** Where this browser keeps the column it is sorted by, when one table stands for several lists. */
  sortKey?: string
  tasks: TaskCard[]
  readOnly: boolean
  /** A reorder or status change is saving: rows wait to be dragged, so two drags save in order. */
  busy?: boolean
  onOpenTask: (task: TaskCard) => void
  showProject?: boolean
  /**
   * The Assigned to column. Left out, it shows only without the Project
   * column; the Team dashboard's Tasks tab shows both (Tyler, 7 Nov 2026).
   */
  showAssignee?: boolean
  emptyText?: React.ReactNode
  /** The search and filters the rows answer to. New ones start at the first row. */
  listKey?: string
  groups?: readonly TaskGroup[]
  groupsOf?: (task: TaskCard) => string[]
  /**
   * Told the tasks' ids in the order the rows show, headings and sort
   * included, each once, so a page can open the first row on arrival.
   */
  onRows?: (ids: string[]) => void
  /** The rows come in an order of their own, in `position`, which the list has until it is sorted. */
  ordered?: boolean
  /** A row let go inside its heading or under another (`lib/project/list-drop.ts`). Left out, rows don't drag. */
  onDrop?: (drop: ListDrop) => void
  /** Whether a task may be dropped under another heading; left out, rows only reorder. */
  canMove?: (from: string, to: string, task: TaskCard) => boolean
  /** Headings that show even with no rows while rows can be dragged, so a row can be dropped there. */
  showsEmpty?: (key: string) => boolean
  /** Where this browser keeps the headings folded shut; left out, folds last only while the screen is open. */
  foldsKey?: string
  /** The people and projects that Hand to and Move to project offer for ticked rows. */
  bulk?: BulkTargets
  /** Where the "3 selected" button goes, in the header. */
  selectedSlot?: HTMLElement | null
  /** A bin at the end of each row, on the tasks `canDelete` allows; the caller asks first. */
  onDelete?: (task: TaskCard) => void
  canDelete?: (task: TaskCard) => boolean
  /** Taking a task myself from Assigned to needs no note. */
  myUserId?: string
  /**
   * A heading's "+", shown while the heading is pointed at (Tyler, 19 Oct
   * 2026): wraps `button` in a New task dropdown that starts in that group,
   * or null where a group can't be started in, such as Overdue.
   */
  addTask?: (groupKey: string, button: React.ReactNode) => React.ReactNode
  /** A button at a heading's end that answers every row under it: Accept all, or Catch up. */
  headingAction?: (groupKey: string) => React.ReactNode
  /**
   * With `showProject`, what the Project column's chip shows, and where it
   * moves the task when picked; without it, the project's name in a plain chip.
   */
  projectColumn?: ProjectColumn
  /**
   * Mass select, switched by the header's Select button (Tyler, 16 Nov 2026:
   * "move the mass select and search outside"). `tick` is the row it was
   * turned on from, which starts ticked.
   */
  massSelect?: { on: boolean; tick?: string | null }
  /** A Why column, for what a row in Needs you waits on: Yes and No, Hand to, or how long it has been so. */
  answer?: (task: TaskCard) => React.ReactNode
  /** The task open on the right, whose row shows open. */
  openTaskId?: string
}) {
  const usual = ordered ? BY_ORDER : showProject ? BY_DUE : BY_STATUS
  const { sort, direction, toggleSort, usualSort, resetSort } = useKeptSort<TaskSort>(sortKey, TASK_SORTS, usual)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, tasks.map((t) => t.id).join(","))
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const dndId = React.useId()
  const editing = Boolean(massSelect?.on)
  // Turned off, the ticks go.
  const [seenEditing, setSeenEditing] = React.useState(editing)
  if (seenEditing !== editing) {
    setSeenEditing(editing)
    selection.setSelected(new Set(editing && massSelect?.tick ? [massSelect.tick] : []))
  }
  const canEdit = editing && !readOnly
  const canDrag = canEdit && Boolean(onDrop) && sort === usual.sort && direction === usual.direction

  const asksWhy = Boolean(answer)
  const columns = React.useMemo(() => {
    const room = [...ROOM]
    const due = room.shift()
    const assignee = showAssignee ? room.shift() : undefined
    const project = showProject ? room.shift() : undefined
    const priority = room.shift()
    const all: (TableHeaderColumn<TaskColumn> | null)[] = [
      // The preset 320px is for a full page; this table also sits in a panel.
      { key: "title", label: "Task", column: "main", className: "min-w-40" },
      project ? { key: "project", label: "Project", column: "preview", className: project } : null,
      { key: "status", label: "Status", column: "preview", className: "table-cell" },
      { key: "priority", label: "Priority", column: "preview", className: priority },
      assignee ? { key: "assignee", label: "Assigned to", column: "preview", className: assignee } : null,
      { key: "due", label: "Due", column: "preview", className: due },
      asksWhy ? { key: "answer", label: "Why", sortable: false, column: "meta" } : null,
    ]
    return all.filter((column) => column !== null)
  }, [showAssignee, showProject, asksWhy])
  const classOf = (key: TaskColumn) => columns.find((column) => column.key === key)?.className

  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    return [...tasks].sort(
      (a, b) =>
        Number(isBlank(a, sort)) - Number(isBlank(b, sort)) ||
        compare(a, b, sort, (task) => projectColumn?.of(task).name ?? task.projectName) * sign ||
        a.title.localeCompare(b.title)
    )
  }, [direction, projectColumn, sort, tasks])
  // Each row drags by its heading and task together.
  const grouped = React.useMemo(() => {
    const under = (key: string, tasks: TaskCard[]) => tasks.map((task) => ({ id: `${key}|${task.id}`, task }))
    if (!groups || !groupsOf) return [{ key: "all", label: null, rows: under("all", rows) }]
    return groups
      .map((group) => ({
        key: group.key,
        label: group.label as string | null,
        rows: under(group.key, rows.filter((row) => groupsOf(row).includes(group.key))),
      }))
      .filter((group) => group.rows.length > 0)
  }, [groupsOf, groups, rows])
  const drop = useListDrop(grouped, {
    groups,
    onDrop,
    canMove: (from, to, row) => canMove(from, to, row.task),
    // Empty headings only matter as somewhere to drop, so they show only with Select on.
    showsEmpty: canDrag ? showsEmpty : undefined,
    taskIdOf: (row) => row.task.id,
  })
  const sections = drop.sections
  const folds = useFoldedHeadings(foldsKey)
  const ids = rows.map((row) => row.id)
  // Ticking them all, or with Shift every one in between, takes only the tasks in view, never
  // those under a folded heading. A section row's id is its heading and task together, so the
  // task's own id is taken.
  const shownIds = [
    ...new Set(sections.flatMap((group) => (folds.folded(group.key) ? [] : group.rows.map((row) => row.task.id)))),
  ]
  const rowOrder = shownIds.join(",")
  React.useEffect(() => {
    onRows?.(rowOrder ? rowOrder.split(",") : [])
  }, [rowOrder, onRows])
  const selectedIds = ids.filter((id) => selection.selected.has(id))
  // The shell hands a heading's width only to its own headings, which have no "+" and take no drop.
  const colSpan = useTableColumns(name, columns).shown.length + (canEdit ? 2 : 1)

  return (
    // The list's own container, so its columns go by the middle's width. A
    // low-priority name is a little fainter, until it is pointed at or open.
    <div
      className="@container flex min-h-0 flex-1 flex-col [&_tr:not(:hover):not([aria-current]):has([data-low])_[data-row-name]]:opacity-70"
      {...prefetchHandlers(prefetchTask)}
    >
      {canEdit && selectedIds.length && selectedSlot
        ? createPortal(<SelectedTasksMenu taskIds={selectedIds} targets={bulk} onDone={selection.clear} />, selectedSlot)
        : null}
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} {...drop.context}>
        <CrmTable
          name={name}
          columns={columns}
          sort={sort}
          direction={direction}
          onSort={(column) => (column === "answer" ? undefined : toggleSort(column))}
          usualSort={usualSort}
          onSortReset={resetSort}
          listKey={`${sort}:${direction}:${listKey ?? ""}`}
          select={
            canEdit
              ? {
                  noun: "tasks",
                  checked: selection.selectAllState(shownIds),
                  disabled: rows.length === 0,
                  onToggle: () => selection.toggleVisible(shownIds),
                }
              : null
          }
          empty={rows.length === 0 ? emptyText : null}
        >
          {sections.map((group) => (
            <React.Fragment key={group.key}>
              {group.label !== null ? (
                <GroupHeading
                  groupKey={group.key}
                  label={group.label}
                  colSpan={colSpan}
                  dropZone={Boolean(drop.held)}
                  onToggle={() => folds.toggle(group.key)}
                >
                  <span className="text-muted-foreground">{group.rows.length}</span>
                  {readOnly ? null : addTask?.(group.key, <HeadingAddButton label={group.label} />)}
                  <HeadingFoldButton
                    label={group.label}
                    folded={folds.folded(group.key)}
                    onClick={() => folds.toggle(group.key)}
                  />
                  {headingAction?.(group.key)}
                </GroupHeading>
              ) : null}
              <SortableContext items={group.rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
                {(folds.folded(group.key) ? [] : group.rows).map(({ id, task }) => (
                  <TaskRow
                    key={id}
                    dragId={id}
                    task={task}
                    drags={canDrag ? { locked: busy } : null}
                    editable={!readOnly}
                    open={task.id === openTaskId}
                    tick={{
                      shown: canEdit,
                      ticked: selection.selected.has(task.id),
                      onToggle: (shift) => selection.toggle(task.id, shift ? shownIds : undefined),
                    }}
                    onOpen={() => onOpenTask(task)}
                    onDelete={onDelete && !readOnly && (canDelete?.(task) ?? true) ? () => onDelete(task) : undefined}
                  >
                    {showProject ? (
                      <TableCell column="preview" className={classOf("project")}>
                        <ProjectCell task={task} column={projectColumn} editable={!readOnly} />
                      </TableCell>
                    ) : null}
                    <TableCell column="preview" className={classOf("status")}>
                      {readOnly ? <StatusBadge status={task.status} /> : <StatusCellMenu task={task} look="badge" />}
                    </TableCell>
                    <TableCell column="preview" className={classOf("priority")}>
                      {readOnly ? <PriorityChip priority={task.priority} /> : <PriorityCellMenu task={task} />}
                    </TableCell>
                    {showAssignee ? (
                      <TableCell column="preview" className={classOf("assignee")}>
                        {readOnly ? (
                          <PersonChip person={task.assignee} />
                        ) : (
                          <AssigneeCellMenu task={task} people={bulk.people} myUserId={myUserId} />
                        )}
                      </TableCell>
                    ) : null}
                    <TableCell column="preview" className={classOf("due")}>
                      {readOnly ? (
                        <DueChip dueDate={task.dueDate} dueAt={task.dueAt} status={task.status} />
                      ) : (
                        <DueCellMenu task={task} />
                      )}
                    </TableCell>
                    {answer ? (
                      <TableCell column="actions">
                        <span className="flex items-center gap-1">{answer(task)}</span>
                      </TableCell>
                    ) : null}
                  </TaskRow>
                ))}
              </SortableContext>
            </React.Fragment>
          ))}
        </CrmTable>
        {onDrop ? (
          <DragOverlay dropAnimation={null}>{drop.held ? <HeldTaskGhost task={drop.held.task} /> : null}</DragOverlay>
        ) : null}
      </DndContext>
    </div>
  )
}

/** One task: its name's cell, then the cells of whatever columns its list has. */
function TaskRow({
  dragId,
  task,
  drags,
  editable,
  open,
  tick,
  onOpen,
  onDelete,
  children,
}: {
  /** The row's heading and task together. */
  dragId: string
  task: TaskCard
  /** The row has a grip, which waits while a change is being saved. */
  drags: { locked: boolean } | null
  /** Each cell opens a dropdown to change it. */
  editable: boolean
  open: boolean
  tick: NonNullable<React.ComponentProps<typeof CrmTableRow>["tick"]>
  onOpen: () => void
  onDelete?: () => void
  children: React.ReactNode
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: dragId,
    disabled: !drags || drags.locked,
  })
  const style: React.CSSProperties = {
    ...(transform ? { transform: `translate3d(0, ${transform.y}px, 0)`, transition } : null),
    // Its place shows dimmed in the gap while a copy follows the pointer.
    ...(isDragging ? { opacity: 0.4 } : null),
  }
  const renaming = useIsRenaming(task.id)
  const grip = drags ? (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...listeners}
      {...attributes}
      aria-label={`Drag ${task.title} to change the order`}
      className={cn("-ml-1 flex size-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:text-foreground", focusRing)}
    >
      <GripVerticalIcon className="size-4" aria-hidden />
    </button>
  ) : null
  const lead = (
    <>
      {grip}
      {editable ? <StatusCellMenu task={task} look="dot" /> : <StatusDot status={task.status} className="size-2.5" />}
    </>
  )
  const marks = (
    <>
      <PrefetchMark id={task.id} />
      {task.priority === "low" ? <span hidden data-low="" /> : null}
    </>
  )

  return (
    <CrmTableRow
      drag={{ ref: setNodeRef, style, moving: false, grip }}
      open={open}
      label={task.title}
      tick={tick}
      onOpen={onOpen}
      onDelete={onDelete}
    >
      {renaming ? (
        <TableCell column="main" className="min-w-40">
          <span className="flex min-w-48 items-center gap-2">
            <OpenBar />
            {lead}
            <TaskNameField task={task} className="flex-1" />
            {marks}
          </span>
        </TableCell>
      ) : (
        <MainCell lead={lead} name={task.title}>
          {marks}
          <UnreadBadge count={task.unread} />
          {task.waiting ? <WaitingBadge /> : null}
          <ReviewBadge review={task.review} />
          <PickedDaysBadge pickedDays={task.pickedDays} status={task.status} />
          {/* With the task's other chips: the Due column is 176px, too narrow for a date and this too. */}
          <DueMovesMark moves={task.dueMoves} status={task.status} />
          <WaitingOnBadge waitingOn={task.waitingOn} />
          <SnoozedBadge until={task.snoozedUntil} today={todayKey()} />
        </MainCell>
      )}
      {children}
    </CrmTableRow>
  )
}

function ProjectCell({ task, column, editable }: { task: TaskCard; column: ProjectColumn | undefined; editable: boolean }) {
  const project = column?.of(task) ?? { name: task.projectName, color: "slate" as const }
  const choices = editable ? column?.choices?.(task) : undefined
  return choices ? (
    <ProjectCellMenu task={task} project={project} choices={choices} />
  ) : (
    <ProjectChip name={project.name} color={project.color} />
  )
}

/**
 * The shell's group heading, its label 16px in like the List's first column.
 * While a row is held, a heading that takes drops is a drop zone too, so an
 * empty one can take it.
 */
function GroupHeading({
  groupKey,
  label,
  colSpan,
  dropZone,
  onToggle,
  children,
}: {
  groupKey: string
  label: string
  colSpan: number
  dropZone: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  const { setNodeRef } = useDroppable({ id: `${HEADING_DROP}${groupKey}`, disabled: !dropZone })
  return (
    <TableGroupRow
      ref={setNodeRef}
      colSpan={colSpan}
      inset="1rem"
      label={label}
      data-new-group={groupKey}
      className={FOLDING_HEADING_CLASS}
      onClick={foldOnHeadingClick(onToggle)}
    >
      {children}
    </TableGroupRow>
  )
}

/** Without its own rule, a row only moves inside its heading. */
function sameHeading() {
  return false
}
