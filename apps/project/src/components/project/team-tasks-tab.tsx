import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { PointAnchor } from "@/components/crm/point-anchor"
import { NeedsYou } from "@/components/project/needs-you"
import { NewTaskWithProjectPicker, type NewTaskFrom } from "@/components/project/new-task-header"
import { SaveViewDialog, SavedViewsControls } from "@/components/project/saved-views"
import { TaskFilterPopover, type FilterProject } from "@/components/project/task-filter-popover"
import { TaskSearchBox, TaskSelectButton } from "@/components/project/task-header-controls"
import { TASK_HEADER_BUTTONS } from "@/lib/project/task-header-look"
import { TaskList, type ProjectColumn } from "@/components/project/task-list"
import { TaskRenameArea } from "@/components/project/task-rename"
import { StuckView } from "@/components/project/task-questions"
import { useTaskRowMenu } from "@/components/project/task-row-menu"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { saveTask, setStatus, type TaskCard } from "@/lib/api/project/tasks"
import type { TeamTasks } from "@/lib/api/project/teams"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { clientChoices } from "@/lib/project/clients"
import { getProjectErrorMessage } from "@/lib/project/errors"
import type { ListDrop } from "@/lib/project/list-drop"
import { dropChange } from "@/lib/project/my-task-order"
import { TEAM_NEEDS_YOU_FOLDS_KEY, TEAM_TASK_FOLDS_KEY, TEAM_TASK_GROUPING_KEY } from "@/lib/project/panel-keys"
import { isTaskPriority, isTaskStatus, type TaskPriority, type TaskStatus } from "@/lib/project/rules"
import { viewHasFilters } from "@/lib/project/saved-views"
import { useShownTasks } from "@/lib/project/shown-changes"
import type { useNeedsYou } from "@/lib/project/use-needs-you"
import { useTaskChange } from "@/lib/project/use-task-change"
import { MY_GROUPING_LABEL, TASK_GROUPING_LABEL, canMoveInGroup, groupMyTasks, groupTasks } from "@/lib/project/task-groups"
import { filterTasks, hasTaskFilters, NO_TASK_FILTERS, type TaskFilters } from "@/lib/project/task-filters"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Filter's Group row on the Tasks tab: Status first (Tyler, 7 Nov 2026, "grouped
 * by status"), then the project List's groupings, Project, since the tasks come
 * from every project of the team, and None.
 */
const TEAM_GROUPINGS = ["status", "priority", "due", "assignee", "project", "none"] as const
type TeamGrouping = (typeof TEAM_GROUPINGS)[number]
const TEAM_GROUPING_LABEL: Record<TeamGrouping, string> = {
  status: MY_GROUPING_LABEL.status,
  priority: MY_GROUPING_LABEL.priority,
  due: MY_GROUPING_LABEL.due,
  assignee: MY_GROUPING_LABEL.assignee,
  project: MY_GROUPING_LABEL.project,
  none: TASK_GROUPING_LABEL.none,
}

/**
 * The Team dashboard's Tasks tab, first in its middle panel (task "Team
 * dashboard/admin-3-panel-design", Tyler, 7 Nov 2026: "Middle panel should
 * now show all the tasks from the team. So tasks, calender, activity"): the
 * project page's table of every task the viewer can see in the team's shared
 * projects, with a Project and an Assigned to column, under Status headings.
 * The header has, left to right: the panel's tabs, the "N selected" slot,
 * the search box, Select (Mass select), Filter, Views and New (Tyler,
 * 16 Nov 2026: "move the mass select and search outside"). With Mass
 * select on, a row dragged under another status, priority or due date takes
 * it; a drop that would hand the task over or move it to another project
 * isn't offered. The site admin's Needs you tab is the same header over the
 * tasks that wait on them (`needs-you.tsx`).
 */
export function TeamTasksTab({
  source,
  needsYou,
  tabs,
  newButton,
  below,
  today,
  teamId,
  myUserId,
  canRun,
  people,
  filters,
  onFilters,
  onOpenTask,
  openTaskId,
  onRows,
}: {
  source: TeamTasks
  /** What the Needs you tab lists, while that tab is the one showing. */
  needsYou: ReturnType<typeof useNeedsYou> | null
  /** The panel's Tasks, Calendar and Activity tabs, first in the header. */
  tabs: React.ReactNode
  /** The New button every tab ends with. */
  newButton: React.ReactNode
  /** What sits under the header on every tab, the announcement. */
  below: React.ReactNode
  /** The team's own today, which a drop under Today or Tomorrow dates from. */
  today: string
  teamId: string | undefined
  myUserId: string
  /** The site admin, who may delete any task. */
  canRun: boolean
  /** Who Assigned to and the bulk menu's Hand to offer. */
  people: { id: string; name: string; avatarUrl?: string }[]
  filters: TaskFilters
  onFilters: (patch: Partial<TaskFilters>) => void
  onOpenTask: (taskId: string) => void
  /** The task open on the right, whose row shows open. */
  openTaskId?: string
  /** The rows in order, so the first one can open on arrival. */
  onRows: (ids: string[]) => void
}) {
  const router = useRouter()
  const { changeOf } = useTaskChange()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  // A change shows at once and is put back if the server refuses it.
  const [draft, setTasks] = useSyncedDraft(source.tasks)
  const tasks = useShownTasks(draft)
  const [grouping, setGrouping] = useRememberedChoice<TeamGrouping>(TEAM_TASK_GROUPING_KEY, "status", TEAM_GROUPINGS)
  const [selectedSlot, setSelectedSlot] = React.useState<HTMLDivElement | null>(null)
  const [massSelectOn, setMassSelectOn] = React.useState(false)
  // The row whose right-click turned Mass select on, ticked as it starts.
  const [tickOnStart, setTickOnStart] = React.useState<string | null>(null)
  const [stuck, setStuck] = React.useState<TaskCard | null>(null)
  const [pointNew, setPointNew] = React.useState<{ x: number; y: number; from: NewTaskFrom } | null>(null)
  const [savingView, setSavingView] = React.useState(false)

  // A task is deleted by whoever made it, or by the site admin, as on a project's List.
  const canDelete = (task: TaskCard) => canRun || task.createdByUserId === myUserId
  const color = React.useMemo(() => new Map(source.projects.map((project) => [project.id, project.color])), [source.projects])
  const projectColumn = React.useMemo<ProjectColumn>(
    () => ({ of: (task) => ({ name: task.projectName, color: color.get(task.projectId) ?? "slate" }) }),
    [color]
  )
  const filterProjects = React.useMemo<FilterProject[]>(
    () => source.projects.map((project) => ({ id: project.id, name: project.name, color: project.color })),
    [source.projects]
  )
  const clients = clientChoices(tasks.map((task) => task.projectClient))
  const here = { screen: source.viewScreen, people, clients, projects: filterProjects }
  const bulk = { people, projects: [] }

  const filtered = hasTaskFilters(filters)
  const rows = filterTasks(tasks, filters)
  const grouped =
    grouping === "none" ? null : grouping === "project" ? groupMyTasks(rows, "project") : groupTasks(rows, grouping)
  // Only where a drop changes the task itself; Assigned to and Project would hand it over or move it.
  const drags = grouping === "status" || grouping === "priority" || grouping === "due"
  const onDrop = filtered || !grouped || !drags ? undefined : (drop: ListDrop) => void dropRow(drop)

  async function moveField(task: TaskCard, patch: Partial<TaskCard>, save: () => Promise<unknown>) {
    const before = draft
    setTasks((current) => current.map((t) => (t.id === task.id ? { ...t, ...patch } : t)))
    const ok = await run(save)
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  async function changeStatus(task: TaskCard, status: TaskStatus) {
    if (task.status === status) return
    const before = draft
    setTasks((current) => current.map((t) => (t.id === task.id ? { ...t, status, stuckReason: null } : t)))
    const ok = await run(() => setStatus({ taskId: task.id, status, stuckReason: null }))
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  /** A row let go under another heading takes that heading's status, priority or due date. */
  async function dropRow(drop: ListDrop) {
    const task = tasks.find((t) => t.id === drop.taskId)
    if (!task || drop.from === drop.to) return
    if (grouping === "status" && isTaskStatus(drop.to)) {
      if (drop.to === "stuck") return setStuck(task)
      return void changeStatus(task, drop.to)
    }
    if (grouping === "priority" && isTaskPriority(drop.to)) {
      const priority: TaskPriority = drop.to
      return moveField(task, { priority }, () => saveTask({ taskId: task.id, priority }))
    }
    if (grouping === "due") {
      const change = dropChange(drop.to, today)
      if (!change || !("dueDate" in change)) return
      return moveField(task, { dueDate: change.dueDate, dueAt: null }, () => saveTask({ taskId: task.id, dueDate: change.dueDate }))
    }
  }

  /** What a heading's "+", and a right-click on it, start with: its status, priority or project. */
  function startUnder(heading: string | undefined): NewTaskFrom {
    return {
      start:
        grouping === "status" && isTaskStatus(heading) && heading !== "archived"
          ? { status: heading }
          : grouping === "priority" && isTaskPriority(heading)
            ? { priority: heading }
            : undefined,
      projectId: grouping === "project" && heading ? heading : filters.project,
    }
  }

  function addUnder(heading: string, button: React.ReactNode) {
    return (
      <NewTaskWithProjectPicker align="start" teamId={teamId} {...startUnder(heading)}>
        {() => button}
      </NewTaskWithProjectPicker>
    )
  }

  function saveView() {
    if (!viewHasFilters(filters)) {
      showErrorToast("Search or pick a filter first, then save it as a view.")
      return
    }
    setSavingView(true)
  }

  const toggleMassSelect = (taskId: string | null) => {
    setTickOnStart(massSelectOn ? null : taskId)
    setMassSelectOn(!massSelectOn)
  }
  const clearFilters = () => onFilters(NO_TASK_FILTERS)
  const waiting = needsYou?.loaded.state === "ready" ? needsYou.loaded.value : null
  const rowMenu = useTaskRowMenu({
    taskOf: (taskId) => (waiting?.tasks ?? tasks).find((task) => task.id === taskId),
    canDelete,
    massSelect: { on: massSelectOn, onToggle: toggleMassSelect },
    onEmpty: (target, at) => setPointNew({ ...at, from: startUnder(needsYou ? undefined : target.group) }),
  })
  const tableProps = {
    bulk,
    showAssignee: true,
    projectColumn,
    myUserId,
    onOpenTask: (task: TaskCard) => onOpenTask(task.id),
    openTaskId,
    // The rows as the table shows them, sort and headings applied, so the first one opens on arrival.
    onRows,
    onDelete: rowMenu.remove,
    canDelete,
    massSelect: { on: massSelectOn, tick: tickOnStart },
    selectedSlot,
  }

  return (
    <>
      <DashboardCardHeader className="@container">
        <PanelReopenButton side="left" label="Show the team page" />
        {tabs}
        {/* The buttons sit at the header's right end, as on My dashboard and the Calendar tab. */}
        <span className="flex-1" />
        <div className={TASK_HEADER_BUTTONS}>
          <div ref={setSelectedSlot} className="contents" />
          <TaskSearchBox value={filters.q ?? ""} onChange={(q) => onFilters({ q: q || undefined })} />
          <TaskSelectButton on={massSelectOn} onToggle={() => toggleMassSelect(null)} />
          <TaskFilterPopover
            filters={filters}
            onChange={onFilters}
            buttonVariant="ghost"
            group={
              needsYou
                ? undefined
                : {
                    value: grouping,
                    options: TEAM_GROUPINGS,
                    labels: TEAM_GROUPING_LABEL,
                    onChange: (next) => setGrouping(next as TeamGrouping),
                  }
            }
            onSaveView={saveView}
            clients={clients}
            projects={filterProjects}
            people={people}
          />
          <SavedViewsControls
            views={source.views}
            filters={filters}
            onChange={onFilters}
            here={here}
            saveButton={false}
            buttonVariant="ghost"
          />
          {newButton}
        </div>
        <PanelReopenButton side="right" label="Show the task" />
      </DashboardCardHeader>
      {below}
      <SaveViewDialog open={savingView} filters={filters} here={here} onClose={() => setSavingView(false)} />
      <TaskRenameArea readOnly={false} className="flex min-h-0 flex-1 flex-col" {...rowMenu.area}>
        {waiting ? (
          <NeedsYou
            {...tableProps}
            attention={waiting}
            filters={filters}
            onClearFilters={clearFilters}
            teamOf={() => teamId}
            foldsKey={TEAM_NEEDS_YOU_FOLDS_KEY}
          />
        ) : needsYou ? (
          needsYou.loaded.state === "error" ? (
            <ErrorRow message={needsYou.loaded.message} onRetry={needsYou.retry} />
          ) : (
            <LoadingRow label="Loading what needs you…" />
          )
        ) : (
          <TaskList
            {...tableProps}
            name="project-team-tasks"
            tasks={rows}
            readOnly={false}
            busy={busy}
            showProject
            groups={grouped?.groups}
            groupsOf={grouped?.groupsOf}
            onDrop={onDrop}
            canMove={(from, to) => from !== to && grouping !== "none" && grouping !== "project" && canMoveInGroup(grouping, to)}
            foldsKey={`${TEAM_TASK_FOLDS_KEY}-${grouping}`}
            addTask={grouped ? addUnder : undefined}
            emptyText={
              filtered ? (
                <NoMatches words={filters.q ?? ""} noun="tasks" onClear={clearFilters} />
              ) : (
                "No tasks in the team's projects yet."
              )
            }
          />
        )}
      </TaskRenameArea>
      {rowMenu.drawn}
      {pointNew ? (
        <NewTaskWithProjectPicker
          key={`${pointNew.x}:${pointNew.y}`}
          align="start"
          teamId={teamId}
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
