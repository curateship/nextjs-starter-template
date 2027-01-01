import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { AlarmClockIcon, CheckCheckIcon, Loader2Icon, PlusIcon } from "lucide-react"

import { PointAnchor } from "@/components/crm/point-anchor"
import { CatchUp } from "@/components/project/catch-up"
import { NeedsYou } from "@/components/project/needs-you"
import { NewTaskWithProjectPicker, type NewTaskFrom } from "@/components/project/new-task-header"
import { SaveViewDialog, SavedViewsControls } from "@/components/project/saved-views"
import { TaskBoard } from "@/components/project/task-board"
import { TaskCalendar } from "@/components/project/task-calendar"
import { TaskFilterPopover, type FilterProject } from "@/components/project/task-filter-popover"
import { TaskList, type ProjectColumn } from "@/components/project/task-list"
import { TaskRenameArea } from "@/components/project/task-rename"
import { StuckView } from "@/components/project/task-questions"
import { useTaskRowMenu } from "@/components/project/task-row-menu"
import { TaskSearchBox, TaskSelectButton } from "@/components/project/task-header-controls"
import { TASK_HEADER_BUTTONS, TASK_HEADER_EARLY, TASK_HEADER_NEW } from "@/lib/project/task-header-look"
import { TaskTimeline } from "@/components/project/task-timeline"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { Button } from "@/components/ui/button"
import type { AdminAttention } from "@/lib/api/project/admin-dashboard"
import type { SavedView } from "@/lib/api/project/finding"
import {
  saveMyTaskOrder,
  saveTask,
  setStatus,
  type TaskCard,
} from "@/lib/api/project/tasks"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { acceptEach } from "@/lib/project/accept-tasks"
import { clientChoices } from "@/lib/project/clients"
import { newTaskProjectId } from "@/lib/project/admin-projects"
import { getProjectErrorMessage } from "@/lib/project/errors"
import type { ListDrop } from "@/lib/project/list-drop"
import { canMove, dropChange, inMyOrder, isMyHeading, takesDrops, type MyPlace } from "@/lib/project/my-task-order"
import { MY_ATTENTION_FOLDS_KEY, MY_TASK_FOLDS_KEY, MY_TASK_GROUPING_KEY, MY_TASK_VIEW_KEY, shownDatesKey } from "@/lib/project/panel-keys"
import {
  isOpenStatus,
  isTaskPriority,
  isTaskStatus,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/project/rules"
import type { RightClickTarget } from "@/lib/project/right-click"
import { viewHasFilters } from "@/lib/project/saved-views"
import { useShownTasks } from "@/lib/project/shown-changes"
import { useTaskChange } from "@/lib/project/use-task-change"
import { MY_GROUPINGS, MY_GROUPING_LABEL, canMoveInGroup, groupMyTasks, type MyGrouping, type TaskGrouping } from "@/lib/project/task-groups"
import {
  DUE_GROUPS,
  dueGroupOf,
  filterTasks,
  hasTaskFilters,
  NO_TASK_FILTERS,
  type TaskFilters,
} from "@/lib/project/task-filters"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const MY_VIEWS = ["list", "attention", "board", "calendar", "timeline"] as const
type MyView = (typeof MY_VIEWS)[number]

/**
 * What My tasks draws: an employee's own My dashboard, or the site admin's.
 * The site admin has no check-in, so no picks for today and nothing to order.
 */
export type MyTasksSource = {
  tasks: TaskCard[]
  /** Today's picks from the check-in, in my own order, and how a drag saves that order. */
  picks: TaskCard[]
  orderPicks: ((taskIds: string[]) => Promise<unknown>) | null
  /** My own order on the List, per heading, which a drag saves. */
  myOrder: MyPlace[]
  /** My own day, so "Today" and a snooze's day mean the same as in the check-in. */
  today: string
  /** Who the bulk menu's Hand to offers. */
  people: { id: string; name: string; avatarUrl?: string }[]
  views: SavedView[]
  /** The shell's key those views are kept under. */
  viewScreen: string
  statusOrder: TaskStatus[]
  saveStatusOrder: (statusOrder: TaskStatus[]) => Promise<unknown>
  /** Me, and which tasks I may delete: the ones I made, or every one for the site admin. */
  myUserId: string
  canDelete: (task: TaskCard) => boolean
  /** The Project column's chip, which moves the task for the site admin and only names the project for an employee. */
  projectColumn: ProjectColumn
  /** The site admin's projects, for Filter's Project row, which their Projects blocks set too. */
  projects?: FilterProject[]
  /** The site admin's Needs you tab: every task across every team that waits on them. */
  attention?: AdminAttention
  /** Each project's team, whose people Hand to on that tab asks about. */
  projectTeams?: Record<string, string>
}

/**
 * My tasks, the middle of My dashboard: List, Board, Calendar and Timeline,
 * with search, Filter, Views and New task, as the project page's header.
 */
export function MyTasksPanel({
  source,
  openTaskId,
  filters,
  onFilters,
  onOpenTask,
  onRows,
}: {
  source: MyTasksSource
  /** The task open in the right panel, whose row is marked. */
  openTaskId: string | undefined
  filters: TaskFilters
  onFilters: (patch: Partial<TaskFilters>) => void
  onOpenTask: (taskId: string) => void
  /** The List's rows in order, so the first one can open on arrival. */
  onRows: (ids: string[]) => void
}) {
  const router = useRouter()
  const { changeOf } = useTaskChange()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  // A status or date changed on the Board, Calendar or Timeline shows at once
  // and is put back if the server refuses it.
  const [draft, setTasks] = useSyncedDraft(source.tasks)
  const tasks = useShownTasks(draft)
  // Today's picks can include a carried-over task since handed to someone else,
  // so they are read from the check-in rather than from my own tasks. They come
  // in my own order; a drag shows at once and goes back if the save fails.
  const { orderPicks } = source
  const picks = useShownTasks(source.picks)
  const savedOrder = picks.map((task) => task.id).join(",")
  const [order, setOrder] = React.useState<{ from: string; ids: string[] } | null>(null)
  const ids = order && order.from === savedOrder ? order.ids : picks.map((task) => task.id)
  const today = ids.flatMap((id, position) => {
    const task = picks.find((pick) => pick.id === id)
    return task ? [{ ...task, position }] : []
  })
  const myDay = source.today
  const [myOrder, setMyOrder] = useSyncedDraft(source.myOrder)
  const [selectedSlot, setSelectedSlot] = React.useState<HTMLDivElement | null>(null)
  const notDone = tasks.filter((task) => isOpenStatus(task.status))
  // A snoozed task stays out of Open until the morning of its day.
  const open = notDone.filter((task) => !task.snoozedUntil || task.snoozedUntil <= myDay)
  const snoozed = notDone.length - open.length
  const done = tasks.filter((task) => task.status === "done")
  const [rememberedView, setView] = useRememberedChoice<MyView>(MY_TASK_VIEW_KEY, "list", MY_VIEWS)
  // Only the site admin has Needs you; anyone else remembered on it lands on the List.
  const view: MyView = rememberedView === "attention" && !source.attention ? "list" : rememberedView
  // Both tables have Select after the header's search box and the "3 selected" button before it.
  const tableView = view === "list" || view === "attention"
  const [massSelectOn, setMassSelectOn] = React.useState(false)
  // The row whose right-click turned Mass select on, ticked as it starts.
  const [tickOnStart, setTickOnStart] = React.useState<string | null>(null)
  const [grouping, setGrouping] = useRememberedChoice<MyGrouping>(MY_TASK_GROUPING_KEY, "mine", MY_GROUPINGS)
  const [statusOrder, setStatusOrder] = useSyncedDraft(source.statusOrder)
  // The task waiting for its Stuck reason, from a Board drop.
  const [stuck, setStuck] = React.useState<TaskCard | null>(null)
  // New task opened at the mouse.
  const [pointNew, setPointNew] = React.useState<{ x: number; y: number; from: NewTaskFrom } | null>(null)
  const waitingTasks = open.filter((task) => task.waiting)
  const waiting = waitingTasks.length
  // The same tasks as the List's Overdue group, by my own day.
  const overdueTasks = open.filter((task) => dueGroupOf({ ...task, waiting: false }, myDay) === "overdue")
  const overdue = overdueTasks.length
  const [catchingUp, setCatchingUp] = React.useState(false)
  const [savingView, setSavingView] = React.useState(false)
  const bulk = { people: source.people, projects: [] }
  const clients = clientChoices([...open, ...done].map((task) => task.projectClient))
  const here = {
    screen: source.viewScreen,
    clients,
    projects: source.projects,
  }

  async function reorder(save: (taskIds: string[]) => Promise<unknown>, next: string[]) {
    setOrder({ from: savedOrder, ids: next })
    const ok = await run(() => save(next))
    if (!ok) setOrder(null)
    else await router.invalidate()
  }

  /**
   * A row let go on the List. Inside its heading it takes a new place in my
   * order (today's picks keep their own, from the check-in). Under another
   * heading it takes that heading's date, or Done, then its place there. Both
   * show at once and go back if the server refuses.
   */
  async function dropRow(drop: ListDrop) {
    const moved = drop.from !== drop.to
    if (!moved && drop.to === PICKED_GROUP) {
      if (orderPicks) await reorder(orderPicks, drop.taskIds)
      return
    }
    const heading = drop.to
    const change = moved ? dropChange(heading, myDay) : null
    if (!isMyHeading(heading) || (moved && !change)) return
    const beforeTasks = draft
    const beforeOrder = myOrder
    if (change) {
      setTasks((current) =>
        current.map((t) => {
          if (t.id !== drop.taskId) return t
          // A new date drops the "Due by" time, as the server does.
          return "status" in change ? { ...t, status: change.status } : { ...t, dueDate: change.dueDate, dueAt: null }
        })
      )
    }
    setMyOrder((current) => [
      ...current.filter((place) => !drop.taskIds.includes(place.taskId) && place.heading !== heading),
      ...drop.taskIds.map((taskId, position) => ({ taskId, heading, position })),
    ])
    const ok = await run(async () => {
      if (change) {
        await ("status" in change
          ? setStatus({ taskId: drop.taskId, status: change.status, stuckReason: null })
          : saveTask({ taskId: drop.taskId, dueDate: change.dueDate }))
      }
      await saveMyTaskOrder(heading, drop.taskIds)
    })
    if (!ok) {
      setTasks(beforeTasks)
      setMyOrder(beforeOrder)
    }
    await router.invalidate()
  }

  /**
   * A row let go under another heading while the List is grouped by Status,
   * Priority or Due date (Tyler, 6 Nov 2026: "mass select does not have
   * draggability", grouped by Priority). It takes that heading's value, as on
   * a project's List: a status (Stuck asks why first), a priority or a due
   * date. These groupings
   * keep no order of their own, so a drop inside its own heading does nothing.
   * Shows at once and goes back if the server refuses.
   */
  async function dropGrouped(drop: ListDrop) {
    const task = tasks.find((t) => t.id === drop.taskId)
    if (!task || drop.from === drop.to) return
    async function moveField(patch: Partial<TaskCard>, save: () => Promise<unknown>) {
      const before = draft
      setTasks((current) => current.map((t) => (t.id === task!.id ? { ...t, ...patch } : t)))
      const ok = await run(save)
      if (!ok) setTasks(before)
      await router.invalidate()
    }
    switch (grouping) {
      case "status": {
        const status = drop.to as TaskStatus
        if (status === "stuck") return setStuck(task)
        return void changeStatus(task, status)
      }
      case "priority": {
        const priority = drop.to as TaskPriority
        return moveField({ priority }, () => saveTask({ taskId: task.id, priority }))
      }
      case "due": {
        const change = dropChange(drop.to, myDay)
        if (!change || !("dueDate" in change)) return
        return moveField({ dueDate: change.dueDate, dueAt: null }, () => saveTask({ taskId: task.id, dueDate: change.dueDate }))
      }
    }
  }

  async function acceptAll() {
    if (await acceptEach(run, waitingTasks)) await router.invalidate()
  }

  /** A Board drop in another column: the same status change as on the task. */
  async function changeStatus(task: TaskCard, status: TaskStatus) {
    if (task.status === status) return
    const before = draft
    setTasks((current) => current.map((t) => (t.id === task.id ? { ...t, status, stuckReason: null } : t)))
    const ok = await run(() => setStatus({ taskId: task.id, status, stuckReason: null }))
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  /**
   * A heading's "+", as on a project's List (Tyler, 24 Oct 2026: "My dashboard
   * is missing the "+" icon in the section like project dashboard"). The new
   * task starts as a drop under that heading would leave it: Today due today,
   * Tomorrow tomorrow, This week the day after, Later eight days on, No date
   * with none, Done done.
   * Overdue, Waiting and today's picks can't be started in, so have no "+".
   * Under another grouping every heading has one (Tyler, 31 Oct 2026: "still
   * no + icon", on Status's Doing): Due date's start as My headings' do, a
   * status's in that status, a project's in that project, a priority's at that
   * priority ("If I click on + in high priority then high priority should be
   * selected"), and the rest as a plain new task.
   */
  // New task names "Just me" by a stand-in id, so a heading's or the filter's project is turned into it.
  const newTaskProjectOf = (projectId: string | undefined) => newTaskProjectId(projectId, tasks, source.projects)
  const newTaskProject = newTaskProjectOf(filters.project)

  function startUnder(heading: string): NewTaskFrom | null {
    if (grouping === "mine" || grouping === "due") {
      const change = dropChange(heading, myDay)
      if (!change) return null
      return {
        start: "status" in change ? { status: change.status } : { due: change.dueDate },
        projectId: newTaskProject,
      }
    }
    return {
      start:
        grouping === "status" && isTaskStatus(heading) && heading !== "archived"
          ? { status: heading }
          : grouping === "priority" && isTaskPriority(heading)
            ? { priority: heading }
            : undefined,
      projectId: grouping === "project" ? newTaskProjectOf(heading) : newTaskProject,
    }
  }

  function addUnder(heading: string, button: React.ReactNode) {
    const from = startUnder(heading)
    return from ? (
      <NewTaskWithProjectPicker align="start" {...from}>
        {() => button}
      </NewTaskWithProjectPicker>
    ) : null
  }

  /**
   * What a right-click on empty space starts on, as on a project page: the
   * Board column's status, the Calendar day, or what the List heading's "+"
   * starts with. The Needs you tab's headings start nothing.
   */
  function startAt(target: Extract<RightClickTarget, { kind: "new" }>): NewTaskFrom {
    const under = view === "list" && target.group ? startUnder(target.group) : null
    if (under) return under
    return {
      start: target.status ? { status: target.status } : target.due ? { due: target.due } : undefined,
      projectId: newTaskProject,
    }
  }

  /** A Board column dropped in a new place: my own order, shown at once, put back if refused. */
  async function changeStatusOrder(next: TaskStatus[]) {
    const before = statusOrder
    setStatusOrder(next)
    const ok = await run(() => source.saveStatusOrder(next))
    if (!ok) setStatusOrder(before)
    else await router.invalidate()
  }

  /** A day dropped on the Calendar, or a bar moved on the Timeline: the same save as on the task. */
  async function changeDates(task: TaskCard, dates: { startDate?: string | null; dueDate?: string | null }) {
    const before = draft
    setTasks((current) => current.map((t) => (t.id === task.id ? { ...t, ...dates } : t)))
    const ok = await run(() => saveTask({ taskId: task.id, ...dates }))
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  function saveView() {
    if (!viewHasFilters(filters)) {
      showErrorToast("Search or pick a filter first, then save it as a view.")
      return
    }
    setSavingView(true)
  }

  const filtered = hasTaskFilters(filters)
  const noMatch = <NoMatches words={filters.q ?? ""} noun="tasks" onClear={() => onFilters(NO_TASK_FILTERS)} />
  // The List: today's picks first, in my own order, then my open tasks under
  // when they are due, then Done. Under each heading the tasks I placed come
  // in my order and the rest after them by due date. A pick is listed once,
  // under the picks.
  const picked = new Set(today.map((task) => task.id))
  const headingOf = (task: TaskCard) =>
    picked.has(task.id) ? PICKED_GROUP : task.status === "done" ? "done" : dueGroupOf(task, myDay)
  const unpicked = [...open.filter((task) => !picked.has(task.id)).sort(byDueDate), ...done]
  const listRows = filterTasks(
    LIST_GROUPS.flatMap((group) =>
      group.key === PICKED_GROUP
        ? today
        : inMyOrder(
            unpicked.filter((task) => headingOf(task) === group.key),
            group.key,
            myOrder
          )
    ),
    filters
  )
  // Any other grouping puts the same rows under its own headings. My order and
  // a heading's date belong to My headings, so there rows don't drag and
  // headings have no "+".
  const regrouped = grouping === "mine" ? null : groupMyTasks(listRows, grouping)
  const listGroups = regrouped?.groups
  const listGroupsOf = regrouped?.groupsOf
  // Dragging is off while a search or filter hides rows, and while a change saves.
  // Grouped by Assignee or Project a drop would hand the task over or move it to
  // another project, so those groupings don't drag.
  const groupDrags = grouping === "status" || grouping === "priority" || grouping === "due"
  const onDrop =
    filtered || (regrouped && !groupDrags)
      ? undefined
      : regrouped
        ? (drop: ListDrop) => void dropGrouped(drop)
        : (drop: ListDrop) => void dropRow(drop)
  const canMoveHere = regrouped
    ? (from: string, to: string) => from !== to && canMoveInGroup(grouping as TaskGrouping, to)
    : canMove
  // The tables say their rows in the order they show; the other tabs open the List's first.
  const rowIds = tableView ? null : listRows.map((task) => task.id).join(",")
  React.useEffect(() => {
    if (rowIds !== null) onRows(rowIds ? rowIds.split(",") : [])
  }, [rowIds, onRows])
  // The Board, Calendar and Timeline: every task of mine they can show, snoozed ones still hidden.
  const shown = filterTasks([...open, ...done], filters)
  const projects = [...new Map(shown.map((task) => [task.projectId, task.projectName])).entries()].map(
    ([key, label]) => ({ key, label })
  )

  const massSelect = { on: massSelectOn, tick: tickOnStart }
  const toggleMassSelect = (taskId: string | null) => {
    setTickOnStart(massSelectOn ? null : taskId)
    setMassSelectOn(!massSelectOn)
  }
  const rowMenu = useTaskRowMenu({
    // Needs you lists mostly other people's tasks.
    taskOf: (taskId) => (view === "attention" ? (source.attention?.tasks ?? []) : tasks).find((task) => task.id === taskId),
    canDelete: source.canDelete,
    massSelect: tableView ? { on: massSelectOn, onToggle: toggleMassSelect } : null,
    onEmpty: (target, at) => setPointNew({ ...at, from: startAt(target) }),
  })
  const tableProps = {
    bulk,
    projectColumn: source.projectColumn,
    myUserId: source.myUserId,
    onOpenTask: (task: TaskCard) => onOpenTask(task.id),
    openTaskId,
    onRows,
    onDelete: rowMenu.remove,
    canDelete: source.canDelete,
    massSelect,
    selectedSlot,
  }

  return (
    <>
      {/* The project page's header, copied here (Tyler, 14 Oct 2026): underlined tabs,
          then search, Filter, Views and New task. No members
          dropdown, since every task here is mine. */}
      <DashboardCardHeader className="@container">
        <PanelReopenButton side="left" label="Show my page" />
        <DashboardTabs
          value={view}
          onValueChange={(value) => {
            setView(value as MyView)
            // Mass select belongs to a table; changing tab turns it off.
            setMassSelectOn(false)
          }}
          tabs={[
            { value: "list", label: "List" },
            ...(source.attention
              ? [
                  {
                    value: "attention",
                    label: "Needs you",
                    count: source.attention.tasks.length,
                    ariaLabel: `Needs you, ${source.attention.tasks.length}`,
                  },
                ]
              : []),
            { value: "board", label: "Board" },
            { value: "calendar", label: "Calendar" },
            { value: "timeline", label: "Timeline" },
          ]}
        />
        {/* Search and Select sit in the header itself, not in a ⋮ (Tyler, 16 Nov 2026:
            "move the mass select and search outside"), as on the CRM's header. */}
        <div className={cn("ml-auto", TASK_HEADER_BUTTONS, TASK_HEADER_EARLY)}>
          {/* A table's "3 selected" button lands here, left of the search. */}
          {tableView ? <div ref={setSelectedSlot} className="contents" /> : null}
          <TaskSearchBox narrow="early" value={filters.q ?? ""} onChange={(q) => onFilters({ q: q || undefined })} />
          {tableView ? (
            <TaskSelectButton narrow="early" on={massSelectOn} onToggle={() => toggleMassSelect(null)} />
          ) : null}
          <TaskFilterPopover
            filters={filters}
            onChange={onFilters}
            buttonVariant="ghost"
            group={
              view === "list"
                ? {
                    value: grouping,
                    options: MY_GROUPINGS,
                    labels: MY_GROUPING_LABEL,
                    onChange: (next) => setGrouping(next as MyGrouping),
                  }
                : undefined
            }
            onSaveView={saveView}
            clients={clients}
            projects={source.projects}
          />
          <SavedViewsControls
            views={source.views}
            filters={filters}
            onChange={onFilters}
            here={here}
            saveButton={false}
            buttonVariant="ghost"
          />
          {/* Filtered to one project, as from a card on the site admin's Projects, New
              task starts on that project, not on the last one used (Tyler, 31 Oct
              2026: "The task should automatically select that project and not
              select "just me""). The headings' "+" and a right-click do the same. */}
          <NewTaskWithProjectPicker align="end" projectId={newTaskProject}>
            {(loading) => (
              // Words where there is room; an icon with its name in a narrow panel.
              <Button
                type="button"
                className={TASK_HEADER_NEW.early.button}
                aria-label="New task"
                disabled={loading}
              >
                {loading ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
                <span className={TASK_HEADER_NEW.early.word}>New task</span>
              </Button>
            )}
          </NewTaskWithProjectPicker>
        </div>
        <PanelReopenButton side="right" label="Show the task" />
      </DashboardCardHeader>
      {/* An employee has no Needs you, so what waits on them is said here (Shell look, part 33). */}
      {overdue && !filtered && !source.attention ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-destructive/10 px-4 py-2 text-destructive">
          <p className="flex items-center gap-2 text-sm">
            <AlarmClockIcon className="size-4 shrink-0" aria-hidden />
            {overdue === 1 ? "1 task is overdue." : `${overdue} tasks are overdue.`}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-background text-destructive hover:text-destructive"
            onClick={() => setCatchingUp(true)}
          >
            Catch up
          </Button>
        </div>
      ) : null}
      {waiting && !filtered && !source.attention ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2">
          <p className="text-sm">
            {waiting === 1
              ? "1 task is waiting for you to accept it or hand it back."
              : `${waiting} tasks are waiting for you to accept them or hand them back.`}
          </p>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void acceptAll()}>
            <CheckCheckIcon className="size-4" />
            Accept all {waiting} {plural(waiting, "task")}
          </Button>
        </div>
      ) : null}
      <CatchUp open={catchingUp} tasks={overdueTasks} onClose={() => setCatchingUp(false)} />
      <SaveViewDialog open={savingView} filters={filters} here={here} onClose={() => setSavingView(false)} />
      {snoozed ? (
        <p className="border-b px-4 py-2 text-sm text-muted-foreground">
          {snoozed === 1
            ? "1 snoozed task is hidden until its day."
            : `${snoozed} snoozed tasks are hidden until their day.`}
        </p>
      ) : null}
      <TaskRenameArea readOnly={false} className="flex min-h-0 flex-1 flex-col" {...rowMenu.area}>
        {!tableView && filtered && shown.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">{noMatch}</div>
        ) : view === "board" ? (
          <TaskBoard
            tasks={shown}
            openTaskId={openTaskId}
            readOnly={busy}
            onOpenTask={onOpenTask}
            onMove={(task, status) => (status === "stuck" ? setStuck(task) : void changeStatus(task, status))}
            onReorder={() => undefined}
            cardOrder="due"
            showProject
            // As on a project's Board, with a project to pick, since the cards come from several.
            addTask={(_key, status, _lane, button, label) => (
              <NewTaskWithProjectPicker align="start" start={{ status }} projectId={newTaskProject} tooltip={label}>
                {() => button}
              </NewTaskWithProjectPicker>
            )}
            onMenu={rowMenu.openAt}
            // Archived tasks never come to My dashboard, so neither does their column.
            statusOrder={statusOrder.filter((status) => status !== "archived")}
            onStatusOrder={(next) => void changeStatusOrder([...next, "archived"])}
          />
        ) : view === "calendar" ? (
          <TaskCalendar
            datesKey={shownDatesKey("mine")}
            tasks={shown}
            openTaskId={openTaskId}
            readOnly={busy}
            onOpenTask={onOpenTask}
            onDueDate={(task, dueDate) => void changeDates(task, { dueDate })}
          />
        ) : view === "attention" && source.attention ? (
          <NeedsYou
            {...tableProps}
            attention={source.attention}
            filters={filters}
            onClearFilters={() => onFilters(NO_TASK_FILTERS)}
            teamOf={(projectId) => source.projectTeams?.[projectId]}
            catchUp={overdueTasks}
            foldsKey={MY_ATTENTION_FOLDS_KEY}
          />
        ) : view === "timeline" ? (
          <TaskTimeline
            datesKey={shownDatesKey("mine")}
            tasks={shown}
            groups={projects.length > 1 ? projects : undefined}
            groupsOf={(task) => [task.projectId]}
            openTaskId={openTaskId}
            readOnly={busy}
            onOpenTask={onOpenTask}
            onDates={(task, dates) => void changeDates(task, dates)}
          />
        ) : (
          <TaskList
            {...tableProps}
            name="project-my-tasks"
            // The table's own order is the List's: my order under each heading.
            tasks={listRows.map((task, position) => ({ ...task, position }))}
            readOnly={false}
            busy={busy}
            ordered
            onDrop={onDrop}
            canMove={canMoveHere}
            showsEmpty={takesDrops}
            foldsKey={regrouped ? `${MY_TASK_FOLDS_KEY}-${grouping}` : MY_TASK_FOLDS_KEY}
            groups={listGroups ?? LIST_GROUPS}
            groupsOf={listGroupsOf ?? ((task) => [headingOf(task)])}
            showProject
            addTask={addUnder}
            emptyText={filtered ? noMatch : "Nothing assigned to you right now."}
          />
        )}
      </TaskRenameArea>
      {rowMenu.drawn}
      {pointNew ? (
        <NewTaskWithProjectPicker
          key={`${pointNew.x}:${pointNew.y}`}
          align="start"
          {...pointNew.from}
          openAtOnce
          onClosed={() => setPointNew(null)}
        >
          {() => <PointAnchor x={pointNew.x} y={pointNew.y} />}
        </NewTaskWithProjectPicker>
      ) : null}
      {stuck ? (
        <ViewDropdown
          label="Why is it stuck?"
          onClose={() => setStuck(null)}
          view={(dropdown) => <StuckView {...dropdown} task={stuck} change={changeOf(stuck.id)} />}
        />
      ) : null}
    </>
  )
}

const PICKED_GROUP = "picked"

/** The List's groups: today's picks, then when the rest are due, then Done. */
const LIST_GROUPS = [{ key: PICKED_GROUP, label: "Picked for today" }, ...DUE_GROUPS, { key: "done", label: "Done" }]
/** Soonest first; tasks with no date last, then by title. */
function byDueDate(a: TaskCard, b: TaskCard) {
  return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.title.localeCompare(b.title)
}
