import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { MessageCircleIcon, PlusIcon } from "lucide-react"

import { PointAnchor } from "@/components/crm/point-anchor"
import { ProjectActivity } from "@/components/project/project-activity"
import { ProjectChat } from "@/components/project/project-chat"
import { ProjectFiles } from "@/components/project/project-files"
import { NOBODY, type NewTaskStart, QuickNewTask } from "@/components/project/quick-new-task"
import { SaveViewDialog, SavedViewsControls } from "@/components/project/saved-views"
import { ALL_LANE, NOBODY_LANE, TaskBoard, type BoardLane } from "@/components/project/task-board"
import { TaskCalendar } from "@/components/project/task-calendar"
import { TaskFilterPopover } from "@/components/project/task-filter-popover"
import { TaskSearchBox, TaskSelectButton } from "@/components/project/task-header-controls"
import { TaskList } from "@/components/project/task-list"
import { TaskRenameArea } from "@/components/project/task-rename"
import { StuckView } from "@/components/project/task-questions"
import { useTaskRowMenu } from "@/components/project/task-row-menu"
import { TaskTimeline } from "@/components/project/task-timeline"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { arrangedKeys } from "@/components/shared/table-columns"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { MoreTabs } from "@/components/shared/three-panel/more-tabs"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { loadProjectChatUnread } from "@/lib/api/project/chat"
import { saveStatusOrder, type ProjectPage } from "@/lib/api/project/projects"
import { saveTaskOrder } from "@/lib/api/project/sorting"
import {
  assignProjectTask,
  saveTask,
  setStatus,
  type NewTaskProject,
  type TaskCard,
} from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { rememberProject } from "@/lib/project/new-task-project"
import { BOARD_GROUP_KEY, PROJECT_TASK_VIEW_KEY, shownDatesKey, taskFoldsKey, taskGroupingKey, taskSortKey } from "@/lib/project/panel-keys"
import { todayKey } from "@/lib/project/dates"
import { addDays } from "@/lib/project/days"
import type { ListDrop } from "@/lib/project/list-drop"
import { dropChange } from "@/lib/project/my-task-order"
import { runsTheTeam, type TaskPriority, type TaskStatus } from "@/lib/project/rules"
import { filterTasks, hasTaskFilters, NO_TASK_FILTERS, type TaskFilters } from "@/lib/project/task-filters"
import { byPosition } from "@/lib/project/task-order"
import { overDoingLimit } from "@/lib/project/doing-limit"
import { TASK_GROUPINGS, canMoveInGroup, groupTasks, type TaskGrouping } from "@/lib/project/task-groups"
import { placesAfterReorder } from "@/lib/project/task-order"
import { useProjectLive } from "@/lib/project/use-project-live"
import { useTaskChange } from "@/lib/project/use-task-change"
import { viewHasFilters } from "@/lib/project/saved-views"
import { useShownTasks } from "@/lib/project/shown-changes"
import type { RightClickTarget } from "@/lib/project/right-click"
import { TASK_HEADER_BUTTONS, TASK_HEADER_EARLY, TASK_HEADER_NEW } from "@/lib/project/task-header-look"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const VIEWS = ["list", "board", "calendar", "timeline", "activity", "files", "chat"] as const
type View = (typeof VIEWS)[number]

const VIEW_LABEL: Record<View, string> = {
  list: "List",
  board: "Board",
  calendar: "Calendar",
  timeline: "Timeline",
  activity: "Activity",
  files: "Files",
  chat: "Chat",
}
/** How many of them are tabs when there is room. The rest are in the ⋮ after them. */
const SHOWN_VIEWS = 4
/**
 * The tabs' order is one for the whole site (Shell look, part 26). It is kept
 * with the site's look among its tables' arranged columns, where only an admin
 * can save, so it needs no setting of its own. Never renamed.
 */
const VIEW_ORDER_NAME = "project-task-tabs"

/** The header's New task, as opposed to a Board column's "+". */
const HEADER_NEW_TASK = "header"
/** The New task opened by right-clicking empty space, at the mouse. */
const POINTER_NEW_TASK = "pointer"

const GROUPS = ["status", "person"] as const
/** The Board's Group row: its status columns alone, or a row of them per person. */
const BOARD_GROUPINGS = ["none", "assignee"] as const satisfies readonly TaskGrouping[]
const noGroups = () => []

/**
 * The task a List heading's "+" starts: one that lands under that heading
 * (Tyler, 19 Oct 2026: "a '+' icon for me to add a task that will slot into
 * that sort"). Only Today, Tomorrow and No due date can be started in by
 * date; a new task can't be made Overdue or Earlier, and This week or Later
 * name no one day, so those headings have no "+".
 */
function startInGroup(grouping: TaskGrouping, key: string): NewTaskStart | null {
  const none = key === "none"
  switch (grouping) {
    case "status":
      return { status: key as TaskStatus }
    case "priority":
      return { priority: key as TaskPriority }
    case "assignee":
      return { assignee: none ? NOBODY : key }
    case "due":
      if (key === "today") return { due: todayKey() }
      if (key === "tomorrow") return { due: addDays(todayKey(), 1) }
      return none ? { due: null } : null
    default:
      return null
  }
}
type Group = (typeof GROUPS)[number]

/** A Board row's person for a new task: on a person's row it is theirs; "Nobody assigned" makes it nobody's. */
function laneAssignee(laneId: string | undefined) {
  return laneId === NOBODY_LANE ? NOBODY : laneId === ALL_LANE ? undefined : laneId
}

/** A Board drop in another person's row, waiting for "Hand it over?". */
type PendingHandOver = {
  task: TaskCard
  person: { id: string; name: string } | null
  status: TaskStatus
  order: string[]
}

/**
 * The project's tasks, as a Board (one column per status, or a row per person
 * when grouped), a List under Filter's Group row (status, due date and so on), a Calendar of
 * due dates or a Timeline of start and due dates, its Activity, every file in it, and its own Chat. The tab last
 * used is remembered in this browser; the search and filters live in the
 * address. A status change or a new order shows at once and is put back if
 * the server refuses it. A "Just me" list has no Files or Chat, since
 * nobody else can read it.
 *
 * The header, as Tyler drew it on 14 Oct 2026: underlined tabs (List first
 * since 19 Oct 2026) and the ⋮ that holds and orders them all, then search, Filter (which holds the due date since
 * 19 Oct 2026, and who a task is for since 1 Jan 2027), Views and New task. New task, and the "+" on each Board column,
 * open a dropdown rather than a window. A card's "..." duplicates or deletes it.
 */
export function ProjectTasksPanel({
  page,
  filters,
  onFilters,
  onOpenTask,
  openTaskId,
  openChat,
  onChatOpened,
  onRows,
}: {
  page: ProjectPage
  filters: TaskFilters
  onFilters: (patch: Partial<TaskFilters>) => void
  onOpenTask: (taskId: string) => void
  /** The task open in the right panel, outlined on the Board and List. */
  openTaskId?: string
  /** A chat notice's link asked for the Chat tab. */
  openChat: boolean
  onChatOpened: () => void
  /**
   * Told the tasks in the order they show, first first: the List's rows, or
   * on the other tabs the project's own order, so the right panel can open
   * the first task on arrival.
   */
  onRows: (ids: string[]) => void
}) {
  const router = useRouter()
  const { changeOf } = useTaskChange()
  // List first, and where a new browser starts (Tyler, 19 Oct 2026).
  const [chosenView, setView] = useRememberedChoice<View>(PROJECT_TASK_VIEW_KEY, "list", VIEWS)
  // A "Just me" list has no Chat and no Files tab, since nobody else shares it.
  const hasChat = !page.project.personal
  const view = (chosenView === "chat" || chosenView === "files") && !hasChat ? "list" : chosenView

  React.useEffect(() => {
    if (!openChat) return
    if (hasChat) setView("chat")
    onChatOpened()
  }, [openChat, hasChat, setView, onChatOpened])
  const [draft, setTasks] = useSyncedDraft(page.tasks)
  const tasks = useShownTasks(draft)
  const [statusOrder, setStatusOrder] = useSyncedDraft(page.project.statusOrder)
  // "3 new" on the Chat tab. Opening the chat reads it, so nothing shows there
  // and nothing is left once I move on; elsewhere it follows new messages.
  const [chatUnread, setChatUnread] = useSyncedDraft(page.chatUnread)
  useProjectLive(
    hasChat ? page.project.id : undefined,
    (change) => change === "chat",
    () => {
      if (view === "chat") return
      loadProjectChatUnread(page.project.id).then(setChatUnread, () => undefined)
    }
  )
  // Which New task dropdown is open: the header's, or a Board column's by its key.
  const [quickOpen, setQuickOpen] = React.useState<string | null>(null)
  // Where the last right-click on empty space opened New task.
  const [pointNew, setPointNew] = React.useState<{ x: number; y: number; start: NewTaskStart } | null>(null)
  const [savingView, setSavingView] = React.useState(false)
  // The task waiting for its Stuck reason, and where the Board dropped it.
  const [stuck, setStuck] = React.useState<{ task: TaskCard; order?: string[] } | null>(null)
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const readOnly = page.project.archived
  const [massSelectOn, setMassSelectOn] = React.useState(false)
  // The row whose right-click turned Mass select on, ticked as it starts.
  const [tickOnStart, setTickOnStart] = React.useState<string | null>(null)
  // A "Just me" list has one person, so there is nothing to group by.
  const [chosenGroup, setGroup] = useRememberedChoice<Group>(BOARD_GROUP_KEY, "status", GROUPS)
  const byPerson = chosenGroup === "person" && !page.project.personal
  const [handingOver, setHandingOver] = React.useState<PendingHandOver | null>(null)

  const filtered = filterTasks(tasks, filters)
  // Off the List, the first task is the first in the project's own order.
  const orderedIds = view === "list" ? null : [...filtered].sort(byPosition).map((task) => task.id).join(",")
  React.useEffect(() => {
    if (orderedIds !== null) onRows(orderedIds ? orderedIds.split(",") : [])
  }, [orderedIds, onRows])
  // Who a task can go to: the members, and the site admin, who can take tasks themselves.
  const assignees = page.siteAdminMe ? [...page.members, page.siteAdminMe] : page.members
  const people = assignees.map((m) => ({ id: m.userId, name: m.name, avatarUrl: m.avatarUrl }))
  const lanes = React.useMemo<BoardLane[]>(() => {
    const members = page.members.map((m) => ({ id: m.userId, name: m.name, avatarUrl: m.avatarUrl }))
    // Someone assigned who has since come off the project still gets a row, so no task goes missing.
    const others = new Map<string, BoardLane>()
    for (const task of tasks) {
      if (task.assignee && !members.some((m) => m.id === task.assignee?.id)) {
        others.set(task.assignee.id, { id: task.assignee.id, name: task.assignee.name, avatarUrl: task.assignee.avatarUrl })
      }
    }
    return [...members, ...others.values(), { id: NOBODY_LANE, name: "Nobody assigned" }]
  }, [page.members, tasks])
  // The List and Timeline's Group row, kept per project in this browser (Tyler, 19 Oct 2026).
  const [grouping, setGrouping] = useRememberedChoice<TaskGrouping>(
    taskGroupingKey(page.project.id),
    "none",
    TASK_GROUPINGS
  )
  const grouped = groupTasks(filtered, grouping)

  async function reorder(taskIds: string[]) {
    const before = draft
    const places = placesAfterReorder(tasks, taskIds)
    setTasks((current) =>
      current.map((t) => (places.has(t.id) ? { ...t, position: places.get(t.id)! } : t))
    )
    const ok = await run(() => saveTaskOrder(page.project.id, taskIds))
    if (!ok) setTasks(before)
    else await router.invalidate()
  }

  /**
   * A List row let go: a new order inside its heading, or under another
   * heading a change to what it is grouped by, then its place there (Tyler,
   * 24 Oct 2026). Each change is the same save as the task's own picker, so
   * Stuck asks why and a new person is asked "Hand it over?" first.
   */
  function dropRow(drop: ListDrop) {
    const task = tasks.find((t) => t.id === drop.taskId)
    if (!task) return
    if (drop.from === drop.to) return void reorder(drop.taskIds)
    const order = drop.taskIds
    const none = drop.to === "none"
    switch (grouping) {
      case "status":
        return requestStatus(task, drop.to as TaskStatus, order)
      case "assignee": {
        const person = none ? null : people.find((p) => p.id === drop.to)
        // Someone no longer on the project: nobody to hand it to, so the drop is ignored rather than unassigning.
        if (person === undefined) return
        return setHandingOver({ task, person: person && { id: person.id, name: person.name }, status: task.status, order })
      }
      case "priority": {
        const priority = drop.to as TaskPriority
        return void moveTask(task, { priority }, () => saveTask({ taskId: task.id, priority }), order)
      }
      case "due": {
        const change = dropChange(drop.to, todayKey())
        if (!change || !("dueDate" in change)) return
        const { dueDate } = change
        return void moveTask(task, { dueDate, dueAt: null }, () => saveTask({ taskId: task.id, dueDate }), order)
      }
    }
  }

  /** One change from a List drop and the task's place under its new heading: shown at once, put back if refused. */
  async function moveTask(task: TaskCard, patch: Partial<TaskCard>, save: () => Promise<unknown>, order: string[]) {
    const before = draft
    const places = placesAfterReorder(tasks, order)
    setTasks((current) =>
      current.map((t) => ({
        ...t,
        ...(t.id === task.id ? patch : null),
        ...(places.has(t.id) ? { position: places.get(t.id)! } : null),
      }))
    )
    const ok = await run(async () => {
      await save()
      await saveTaskOrder(page.project.id, order)
    })
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  /** A new status, and with `order` (the new column's tasks, from the Board) its place there too. */
  async function changeStatus(
    task: TaskCard,
    status: TaskStatus,
    order?: string[]
  ) {
    if (task.status === status) return
    const before = draft
    const places = order ? placesAfterReorder(tasks, order) : new Map<string, number>()
    setTasks((current) =>
      current.map((t) => ({
        ...t,
        ...(t.id === task.id ? { status, stuckReason: null } : null),
        ...(places.has(t.id) ? { position: places.get(t.id)! } : null),
      }))
    )
    const ok = await run(async () => {
      await setStatus({ taskId: task.id, status, stuckReason: null })
      if (order) await saveTaskOrder(page.project.id, order)
    })
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  /** A Board column dropped in a new place: shown at once, saved for everyone on the project, put back if refused. */
  async function changeStatusOrder(next: TaskStatus[]) {
    const before = statusOrder
    setStatusOrder(next)
    const ok = await run(() => saveStatusOrder({ projectId: page.project.id, statusOrder: next }))
    if (!ok) setStatusOrder(before)
    else await router.invalidate()
  }

  /** A day dropped on the Calendar: the same save as picking the date on the task. */
  async function changeDueDate(task: TaskCard, dueDate: string | null) {
    const before = draft
    setTasks((current) => current.map((t) => (t.id === task.id ? { ...t, dueDate } : t)))
    const ok = await run(() => saveTask({ taskId: task.id, dueDate }))
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  /** A bar moved or stretched on the Timeline: the same save as picking the dates on the task. */
  async function changeDates(task: TaskCard, dates: { startDate?: string | null; dueDate?: string | null }) {
    const before = draft
    setTasks((current) => current.map((t) => (t.id === task.id ? { ...t, ...dates } : t)))
    const ok = await run(() => saveTask({ taskId: task.id, ...dates }))
    if (!ok) setTasks(before)
    await router.invalidate()
  }

  /**
   * After "Hand it over?": the same hand-over as the task's person picker,
   * which tells them and waits for them to accept, then the column it was
   * dropped in and its place there.
   */
  async function handOver({ task, person, status, order }: PendingHandOver) {
    const ok = await run(
      async () => {
        await assignProjectTask({ taskId: task.id, assigneeUserId: person?.id ?? null, note: null })
        if (status !== task.status) {
          // Never Stuck here: a drop into another row's Stuck is refused before asking.
          await setStatus({ taskId: task.id, status, stuckReason: null })
        }
        await saveTaskOrder(page.project.id, order)
      }
    )
    if (ok) setHandingOver(null)
    await router.invalidate()
  }

  function pickView(next: View) {
    if (view === "chat") setChatUnread(0)
    setView(next)
    // Mass select belongs to the List; leaving it turns it off.
    setMassSelectOn(false)
  }

  function requestStatus(task: TaskCard, status: TaskStatus, order?: string[]) {
    // Stuck needs its reason first; every other move goes straight through.
    if (status === "stuck") setStuck({ task, order })
    else void changeStatus(task, status, order)
  }

  const runtime = useOptionalShellRuntime()
  const offered = VIEWS.filter((key) => hasChat || (key !== "files" && key !== "chat"))
  const orderTabs = (order: View[]) =>
    runtime?.onConfigChange({
      ...runtime.config,
      styling: {
        ...runtime.config.styling,
        tableColumns: { ...runtime.config.styling.tableColumns, [VIEW_ORDER_NAME]: { order, hidden: [] } },
      },
    })
  const tabs = arrangedKeys(offered, runtime?.config.styling.tableColumns?.[VIEW_ORDER_NAME]?.order) as View[]
  const newMessages = view === "chat" ? 0 : chatUnread

  const here = { screen: page.viewScreen, people, groups: TASK_GROUPINGS }
  const taskTab = view !== "activity" && view !== "files" && view !== "chat"

  const thisProject: NewTaskProject = {
    id: page.project.id,
    name: page.project.name,
    color: page.project.color,
    members: assignees,
  }

  /** A New task dropdown, opened by `children`. `key` says which one is open. */
  function quickNewTask(
    key: string,
    children: React.ReactNode,
    start?: NewTaskStart,
    tooltip?: string
  ) {
    return (
      <QuickNewTask
        projects={[thisProject]}
        initialProjectId={page.project.id}
        start={start}
        tooltip={tooltip}
        align={key === HEADER_NEW_TASK ? "end" : "start"}
        open={quickOpen === key}
        onOpenChange={(open) => setQuickOpen(open ? key : null)}
        onCreated={(projectId, taskId) => {
          rememberProject(projectId)
          if (taskId) onOpenTask(taskId)
        }}
      >
        {children}
      </QuickNewTask>
    )
  }

  /** What a right-click on empty space starts on: the Board column, Calendar day or List heading under the mouse. */
  function startAt(target: Extract<RightClickTarget, { kind: "new" }>): NewTaskStart {
    return {
      ...(target.group ? startInGroup(grouping, target.group) : null),
      ...(target.status ? { status: target.status, assignee: laneAssignee(target.lane) } : null),
      ...(target.due ? { due: target.due } : null),
    }
  }

  const [fileWords, setFileWords] = React.useState("")
  const [selectedSlot, setSelectedSlot] = React.useState<HTMLDivElement | null>(null)
  // A task is deleted by whoever made it, or by the site admin.
  const canDelete = (task: TaskCard) => task.createdByUserId === page.myUserId || runsTheTeam(page.myRole)

  const toggleMassSelect = (taskId: string | null) => {
    setTickOnStart(massSelectOn ? null : taskId)
    setMassSelectOn(!massSelectOn)
  }
  const rowMenu = useTaskRowMenu({
    taskOf: (taskId) => tasks.find((task) => task.id === taskId),
    readOnly,
    canDelete,
    massSelect: view === "list" && !readOnly ? { on: massSelectOn, onToggle: toggleMassSelect } : null,
    onEmpty: (target, at) => {
      setPointNew({ ...at, start: startAt(target) })
      setQuickOpen(POINTER_NEW_TASK)
    },
  })

  // What the Group row shows on this tab, which a saved view keeps with the filters.
  const viewGroup: TaskGrouping | undefined =
    view === "board" ? (byPerson ? "assignee" : undefined) : view === "list" || view === "timeline" ? grouping : undefined
  const viewToSave = { ...filters, group: viewGroup }

  function saveView() {
    if (!viewHasFilters(viewToSave)) {
      showErrorToast("Search, pick a filter or choose a group first, then save it as a view.")
      return
    }
    setSavingView(true)
  }

  /** A saved view's group: the List and Timeline take it, and the Board's rows follow. */
  function openGroup(next: TaskGrouping) {
    setGrouping(next)
    if (!page.project.personal) setGroup(next === "assignee" ? "person" : "status")
  }

  return (
    <>
      {/* Its own stronger line, so the tabs part from the List's grey header (Tyler, 19 Oct 2026:
          "revert to the way it was but make that header divider appear"). Every other line keeps
          Settings > Styling's Divider lines, which is too faint to show against that grey. */}
      <DashboardCardHeader className="@container border-b-muted-foreground/10">
        <PanelReopenButton side="left" label="Show the project page" />
        <MoreTabs
          id="project-task-tabs"
          value={view}
          tabs={tabs.map((key) => ({ key, label: VIEW_LABEL[key] }))}
          shown={SHOWN_VIEWS}
          menuLabel="More for this project's tasks"
          onPick={pickView}
          onReorder={runtime && hasChat && runsTheTeam(page.myRole) ? orderTabs : undefined}
        />
        {/* In the header itself, since Chat may be one of the lists that are not tabs. */}
        {newMessages ? (
          <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={() => pickView("chat")}>
            <MessageCircleIcon className="size-4" />
            {newMessages} new<span className="sr-only"> {newMessages === 1 ? "message" : "messages"} in Chat</span>
          </Button>
        ) : null}
        {/* Search and Select sit in the header itself, not in a ⋮ (Tyler, 16 Nov 2026:
            "move the mass select and search outside"), as on My dashboard. */}
        <div className={cn("ml-auto", TASK_HEADER_BUTTONS, TASK_HEADER_EARLY)}>
          {view === "files" ? <TaskSearchBox narrow="early" what="files" value={fileWords} onChange={setFileWords} /> : null}
          {taskTab ? (
            <>
              {/* The List's "3 selected" button lands here, left of the search. */}
              {view === "list" ? <div ref={setSelectedSlot} className="contents" /> : null}
              <TaskSearchBox narrow="early" value={filters.q ?? ""} onChange={(q) => onFilters({ q: q || undefined })} />
              {/* Mass select is the List's, so only the List offers it. */}
              {view === "list" && !readOnly ? (
                <TaskSelectButton narrow="early" on={massSelectOn} onToggle={() => toggleMassSelect(null)} />
              ) : null}
              <TaskFilterPopover
                filters={filters}
                onChange={onFilters}
                buttonVariant="ghost"
                // A "Just me" list has one person, so there is nobody to pick.
                people={page.project.personal ? undefined : people}
                group={
                  view === "board"
                    ? // The Board keeps its status columns; Group only adds a row per person.
                      page.project.personal
                      ? undefined
                      : {
                          value: byPerson ? "assignee" : "none",
                          options: BOARD_GROUPINGS,
                          onChange: (next) => setGroup(next === "assignee" ? "person" : "status"),
                        }
                    : view === "list" || view === "timeline"
                      ? { value: grouping, options: TASK_GROUPINGS, onChange: (next) => setGrouping(next as TaskGrouping) }
                      : undefined
                }
                onSaveView={saveView}
              />
              <SavedViewsControls
                views={page.views}
                filters={viewToSave}
                onChange={onFilters}
                onGroup={openGroup}
                here={here}
                saveButton={false}
                buttonVariant="ghost"
              />
            </>
          ) : null}
          {readOnly
            ? null
            : quickNewTask(
                HEADER_NEW_TASK,
                // Words where there is room; an icon with its name in a narrow panel.
                <Button type="button" className={TASK_HEADER_NEW.early.button} aria-label="New task">
                  <PlusIcon className="size-4" />
                  <span className={TASK_HEADER_NEW.early.word}>New task</span>
                </Button>
              )}
        </div>
        <PanelReopenButton side="right" label="Show the task" />
      </DashboardCardHeader>
      {view === "chat" ? (
        <ProjectChat page={page} />
      ) : view === "activity" ? (
        <ProjectActivity projectId={page.project.id} onOpenTask={onOpenTask} />
      ) : view === "files" ? (
        <ProjectFiles
          key={page.project.id}
          projectId={page.project.id}
          words={fileWords}
          onClearWords={() => setFileWords("")}
          openTaskId={openTaskId}
          onOpenTask={onOpenTask}
          onOpenChat={() => setView("chat")}
        />
      ) : (
        // List, Board, Calendar and Timeline, and the empty space under them, take a right-click.
        <TaskRenameArea readOnly={readOnly} className="flex min-h-0 flex-1 flex-col" {...rowMenu.area}>
          {hasTaskFilters(filters) && filtered.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              <NoMatches
                words={filters.q ?? ""}
                noun="tasks"
                onClear={() => onFilters(NO_TASK_FILTERS)}
              />
            </div>
          ) : view === "calendar" ? (
            <TaskCalendar
              datesKey={shownDatesKey(page.project.id)}
              tasks={filtered}
              milestones={page.milestones}
              openTaskId={openTaskId}
              readOnly={readOnly || busy}
              onOpenTask={onOpenTask}
              onDueDate={(task, dueDate) => void changeDueDate(task, dueDate)}
            />
          ) : view === "timeline" ? (
            <TaskTimeline
              datesKey={shownDatesKey(page.project.id)}
              tasks={filtered}
              groups={grouped?.groups}
              groupsOf={grouped?.groupsOf ?? noGroups}
              openTaskId={openTaskId}
              readOnly={readOnly || busy}
              onOpenTask={onOpenTask}
              onDates={(task, dates) => void changeDates(task, dates)}
            />
          ) : view === "board" ? (
            <TaskBoard
              tasks={filtered}
              openTaskId={openTaskId}
              readOnly={readOnly || busy}
              onOpenTask={onOpenTask}
              onMove={requestStatus}
              onReorder={(taskIds) => void reorder(taskIds)}
              lanes={byPerson ? lanes : undefined}
              statusOrder={statusOrder}
              onStatusOrder={(next) => void changeStatusOrder(next)}
              addTask={
                readOnly
                  ? undefined
                  : (key, status, laneId, button, label) =>
                      quickNewTask(key, button, { status, assignee: laneAssignee(laneId) }, label)
              }
              onMenu={rowMenu.openAt}
              onHandOver={(task, personId, status, order) => {
                // A move to Stuck in another row still needs its reason, so it is refused here.
                if (status === "stuck" && task.status !== "stuck") {
                  showErrorToast("Hand it over first, then mark it Stuck from its own row.")
                  return
                }
                const person = personId ? (lanes.find((lane) => lane.id === personId) ?? null) : null
                setHandingOver({ task, person: person && { id: person.id, name: person.name }, status, order })
              }}
              // Counted from every task, so a filter never hides who is over the limit.
              doingWarnings={overDoingLimit(tasks, page.project.doingLimit)}
            />
          ) : (
            <TaskList
              name="project-tasks"
              sortKey={taskSortKey(page.project.id)}
              tasks={filtered}
              readOnly={readOnly}
              busy={busy}
              onOpenTask={(task) => onOpenTask(task.id)}
              openTaskId={openTaskId}
              onRows={onRows}
              groups={grouped?.groups}
              foldsKey={taskFoldsKey(page.project.id, grouping)}
              groupsOf={grouped?.groupsOf}
              ordered={!readOnly}
              onDrop={readOnly ? undefined : dropRow}
              canMove={(_from, to) => canMoveInGroup(grouping, to)}
              bulk={{ people, projects: page.otherProjects }}
              selectedSlot={selectedSlot}
              massSelect={{ on: massSelectOn, tick: tickOnStart }}
              onDelete={rowMenu.remove}
              canDelete={canDelete}
              myUserId={page.myUserId}
              addTask={
                readOnly
                  ? undefined
                  : (groupKey, button) => {
                      const start = startInGroup(grouping, groupKey)
                      return start ? quickNewTask(`group:${grouping}:${groupKey}`, button, start) : null
                    }
              }
            />
          )}
        </TaskRenameArea>
      )}
      {rowMenu.drawn}
      {pointNew && !readOnly
        ? quickNewTask(POINTER_NEW_TASK, <PointAnchor x={pointNew.x} y={pointNew.y} />, pointNew.start)
        : null}
      <SaveViewDialog open={savingView} filters={viewToSave} here={here} onClose={() => setSavingView(false)} />
      <ConfirmDialog
        open={Boolean(handingOver)}
        onOpenChange={(open) => (open || busy ? undefined : setHandingOver(null))}
        destructive={false}
        title={handingOver?.person ? `Hand this task to ${handingOver.person.name}?` : "Take everyone off this task?"}
        description={
          handingOver
            ? handingOver.person
              ? `"${handingOver.task.title}" goes to ${handingOver.person.name}, who is told and has to accept it.`
              : `"${handingOver.task.title}" is left with nobody assigned.`
            : ""
        }
        confirmLabel={handingOver?.person ? "Hand over" : "Unassign"}
        loading={busy}
        onConfirm={() => (handingOver ? void handOver(handingOver) : undefined)}
      />
      {stuck ? (
        <ViewDropdown
          label="Why is it stuck?"
          onClose={() => setStuck(null)}
          view={(dropdown) => (
            <StuckView
              {...dropdown}
              task={stuck.task}
              // Dropped in a place of the Stuck column, it is saved there too.
              change={(work, patch, asked) =>
                changeOf(stuck.task.id)(
                  async () => {
                    await work()
                    if (stuck.order) await saveTaskOrder(page.project.id, stuck.order)
                  },
                  patch,
                  asked
                )
              }
            />
          )}
        />
      ) : null}
    </>
  )
}
