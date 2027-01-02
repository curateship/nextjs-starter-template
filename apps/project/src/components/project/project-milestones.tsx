import * as React from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { CalendarIcon, FlagIcon, ListTodoIcon, Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { Chip, Dot } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { useBlankSpaceMenu } from "@/components/project/blank-space-menu"
import { DayChoices } from "@/components/project/due-day-picker"
import { NewMilestone, NewMilestoneAt } from "@/components/project/new-milestone"
import { DayLine } from "@/components/project/record-lines"
import { RenameArea, RowNameField } from "@/components/project/rename-area"
import { StatusDot } from "@/components/project/task-bits"
import { DayCellMenu, StatusCellMenu } from "@/components/project/task-cell-menus"
import { FilterRow } from "@/components/project/task-filter-popover"
import { DropdownView } from "@/components/shared/dropdown-view"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PanelCard, PanelCardFooter } from "@/components/shared/panel-card"
import { PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches, PrefetchMark } from "@/components/shared/three-panel/list-parts"
import { duplicateAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type ListColumn, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Meter } from "@/components/ui/meter"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { addMilestone, removeMilestone, saveMilestone, saveTaskMilestone, type Milestone } from "@/lib/api/project/projects"
import { createProjectTask, type TaskCard } from "@/lib/api/project/tasks"
import { changeOneAtATime } from "@/lib/bulk-change"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { todayKey } from "@/lib/project/dates"
import { dayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { MILESTONE_STANDING_LABEL, MILESTONE_STANDINGS, type MilestoneStanding, milestoneStanding } from "@/lib/project/milestones"
import { projectOpenMilestoneKey } from "@/lib/project/panel-keys"
import type { SectionFrame, SectionSearch } from "@/lib/project/project-sections"
import { BIN_DAYS, LIMITS, TASK_STATUS_LABEL } from "@/lib/project/rules"
import { byPosition } from "@/lib/project/task-order"
import { useKeptRow } from "@/lib/project/use-kept-row"
import { useListPage } from "@/lib/project/use-list-page"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type MilestoneSort = "date" | "name" | "status" | "progress"
const SORTS = ["date", "name", "status", "progress"] as const
const USUAL = { sort: "date", direction: "asc" } as const

/** Soonest first and the ones with no date last, as the server lists them. */
function compareMilestones(sort: MilestoneSort, a: Milestone, b: Milestone, today: string) {
  if (sort === "name") return a.name.localeCompare(b.name)
  if (sort === "status") {
    return MILESTONE_STANDINGS.indexOf(milestoneStanding(a, today)) - MILESTONE_STANDINGS.indexOf(milestoneStanding(b, today))
  }
  if (sort === "progress") return (a.total ? a.done / a.total : -1) - (b.total ? b.done / b.total : -1)
  if (a.dueDate === b.dueDate) return 0
  if (!a.dueDate) return 1
  if (!b.dueDate) return -1
  return a.dueDate.localeCompare(b.dueDate)
}

const STANDING_DOT: Record<MilestoneStanding, string> = {
  overdue: "bg-red-500",
  open: "bg-amber-500",
  empty: "bg-muted-foreground/40",
  done: "bg-green-600",
}

/**
 * A project's milestones, the Milestones dashboard on its page (Tyler, 16 Nov
 * 2026: "remove the notes and milestone block and instead create a dashboards
 * for it"): the list in the middle, soonest first, and the open milestone on
 * the right with its date, its tasks and its footer, drawn with the shell's
 * own list and record since 1 Jan 2027. See `workspace/docs/milestones.md`.
 *
 * Each says how many of its tasks are done and turns red with "Overdue" once
 * its date passes with tasks open. Finished ones are hidden until Filter shows
 * them. Anyone on the project may add, change or delete one, until it's
 * archived.
 */
export function ProjectMilestonesSection({
  projectId,
  milestones,
  tasks,
  readOnly,
  newTaskAssignee,
  search,
  frame,
}: {
  projectId: string
  milestones: Milestone[]
  /** The project's tasks; the open milestone's own are picked out here. */
  tasks: TaskCard[]
  readOnly: boolean
  /** Who a task made here is handed to: me when I'm on the project, as New task does. */
  newTaskAssignee: string | null
  search: SectionSearch
  frame: SectionFrame
}) {
  const router = useRouter()
  const setListSearch = useListSearchNavigate()
  const today = todayKey()
  const sort: MilestoneSort = SORTS.find((column) => column === search.sort) ?? USUAL.sort
  const direction = search.direction ?? "asc"
  const toggleSort = useListSort<MilestoneSort>({ sort, direction })
  const q = search.q ?? ""
  const { standing } = search

  const found = React.useMemo(() => {
    const words = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return milestones
      .filter((milestone) => {
        if (words && !milestone.name.toLowerCase().includes(words)) return false
        const stands = milestoneStanding(milestone, today)
        return standing === "all" || (standing ? stands === standing : stands !== "done")
      })
      .sort((a, b) => sign * compareMilestones(sort, a, b, today))
  }, [milestones, q, standing, sort, direction, today])
  const { rows, pager } = useListPage(found, search)

  const allIds = React.useMemo(() => milestones.map((milestone) => milestone.id), [milestones])
  const { openId, settled } = useKeptRow(projectOpenMilestoneKey(projectId), search.open, allIds)
  const open = milestones.find((milestone) => milestone.id === openId)
  const work = useRecordWork({ describeError: getProjectErrorMessage, refresh: () => router.invalidate() })
  const filterKey = `${q}|${standing}`
  const list = useRecordsList({
    noun: { one: "milestone", many: "milestones" },
    rows,
    shownIds: settled ? undefined : [],
    openId,
    filterKey,
    listKey: `${filterKey}|${sort}|${direction}|${pager?.page}`,
    work,
    describeError: getProjectErrorMessage,
  })

  const [deleting, setDeleting] = React.useState<Milestone[]>([])
  const [newOpen, setNewOpen] = React.useState(false)
  const [pointNew, setPointNew] = React.useState<{ at: { x: number; y: number }; open: boolean } | null>(null)
  const blank = useBlankSpaceMenu(
    readOnly ? null : { label: "New milestone", icon: <PlusIcon className="size-4" />, onSelect: (at) => setPointNew({ at, open: true }) }
  )

  const save = (milestone: Milestone, change: Partial<Pick<Milestone, "name" | "dueDate">>) =>
    work.saves(milestone.id, () => saveMilestone({ milestoneId: milestone.id, name: milestone.name, dueDate: milestone.dueDate, ...change }))

  /**
   * A new milestone named "<name> (copy)" on the same date. Its tasks stay with
   * the first, since a task counts toward one milestone at most.
   */
  const copyOf = (milestone: Milestone) => {
    const suffix = " (copy)"
    const name = milestone.name.slice(0, LIMITS.milestoneName - suffix.length) + suffix
    return addMilestone({ projectId, name, dueDate: milestone.dueDate })
  }

  /** Everything that can be done to a milestone: its row, its right-click and its footer all read this. */
  const actionsOf = (milestone: Milestone): RecordAction[] =>
    readOnly
      ? []
      : [
          duplicateAction(
            () =>
              void work.run(async () => {
                const { id } = await copyOf(milestone)
                await work.refresh()
                list.open(id)
              })
          ),
          { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => setDeleting([milestone]) },
        ]

  const ticked = list.ticked.flatMap((id) => milestones.find((milestone) => milestone.id === id) ?? [])
  const tickedOf = (id: string) => ticked.find((milestone) => milestone.id === id)!
  const clearFilters = () => setListSearch({ q: undefined, standing: "all", page: undefined })
  const hiddenDone = !standing && milestones.some((milestone) => milestoneStanding(milestone, today) === "done")

  const columns: ListColumn<Milestone, MilestoneSort>[] = [
    {
      key: "status",
      label: "Status",
      column: "preview",
      cell: (milestone) => {
        const stands = milestoneStanding(milestone, today)
        return (
          <Chip muted className={cn(stands === "overdue" && "text-destructive")}>
            {MILESTONE_STANDING_LABEL[stands]}
          </Chip>
        )
      },
    },
    {
      key: "progress",
      label: "Tasks done",
      column: "preview",
      className: "hidden md:hidden @xl:table-cell",
      cell: (milestone) => (
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted">
            <span
              className={cn("block h-full rounded-full", milestoneStanding(milestone, today) === "overdue" ? "bg-red-500" : "bg-green-600")}
              style={{ width: `${milestone.total ? Math.round((milestone.done / milestone.total) * 100) : 0}%` }}
            />
          </span>
          <span className="tabular-nums">{milestone.total ? `${milestone.done} of ${milestone.total}` : "None yet"}</span>
        </span>
      ),
    },
    {
      key: "date",
      label: "Date",
      cell: (milestone) => {
        const day = milestone.dueDate ? (
          <span className={cn(milestoneStanding(milestone, today) === "overdue" && "text-destructive")}>{dayLabel(milestone.dueDate)}</span>
        ) : (
          <NoneCell />
        )
        return readOnly ? (
          day
        ) : (
          <DayCellMenu
            label={`Date of ${milestone.name}: ${milestone.dueDate ? dayLabel(milestone.dueDate) : "none"}. Change it`}
            day={milestone.dueDate}
            clearLabel="Clear the milestone's date"
            disabled={work.busy}
            onPick={(dueDate) => void save(milestone, { dueDate })}
          >
            {day}
          </DayCellMenu>
        )
      },
    },
  ]

  const middle = (
    <RenameArea
      readOnly={readOnly}
      noun="milestone"
      className="flex min-h-0 flex-1 flex-col"
      onContextMenu={blank.onContextMenu}
      onSave={(id, name) => save(milestones.find((milestone) => milestone.id === id)!, { name })}
    >
      <RecordsList<Milestone, MilestoneSort>
        name="project-milestones"
        list={list}
        rows={rows}
        heading={{ icon: FlagIcon, label: "Milestones" }}
        search={{ value: q, label: "Search milestones by name" }}
        filter={
          <FilterPopover
            contentClassName="w-72"
            // The finished ones it hides at first count too, so the button never looks empty while rows are missing.
            count={standing === "all" ? 0 : standing || hiddenDone ? 1 : 0}
            onClear={() => setListSearch({ standing: "all", page: undefined })}
            save={null}
          >
            <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3">
              <FilterRow id="milestones-filter-status" label="Status">
                <Select
                  value={standing ?? "unfinished"}
                  onValueChange={(value) => setListSearch({ standing: value === "unfinished" ? undefined : value, page: undefined })}
                >
                  <SelectTrigger id="milestones-filter-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unfinished">Not done</SelectItem>
                    <SelectItem value="all">All milestones</SelectItem>
                    {(["open", "overdue", "empty", "done"] as const).map((value) => (
                      <SelectItem key={value} value={value}>
                        {MILESTONE_STANDING_LABEL[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterRow>
            </div>
          </FilterPopover>
        }
        primary={readOnly ? null : <NewMilestone projectId={projectId} onCreated={list.open} open={newOpen} onOpenChange={setNewOpen} />}
        main={{
          label: "Milestone",
          key: "name",
          cell: (milestone) => {
            const stands = milestoneStanding(milestone, today)
            return {
              name: milestone.name,
              lead: <Dot className={STANDING_DOT[stands]} label={MILESTONE_STANDING_LABEL[stands]} />,
              children: (
                <>
                  <RowNameField id={milestone.id} name={milestone.name} maxLength={LIMITS.milestoneName} />
                  <PrefetchMark id={milestone.id} />
                </>
              ),
            }
          },
        }}
        columns={columns}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={USUAL}
        actions={actionsOf}
        bulk={
          readOnly
            ? null
            : {
                picks: [
                  {
                    tick: "date",
                    label: "Change date",
                    icon: CalendarIcon,
                    view: ({ back, onLeave, onClose }) => (
                      <DropdownView title="Change date" back={back} onLeave={onLeave} flush>
                        <DayChoices
                          value={null}
                          onPick={(dueDate) => {
                            onClose()
                            list.change(() =>
                              changeOneAtATime(
                                list.ticked,
                                (id) => saveMilestone({ milestoneId: id, name: tickedOf(id).name, dueDate }),
                                getProjectErrorMessage
                              )
                            )
                          }}
                        />
                      </DropdownView>
                    ),
                  },
                ],
                actions: [
                  duplicateAction(() => list.change(() => changeOneAtATime(list.ticked, (id) => copyOf(tickedOf(id)), getProjectErrorMessage))),
                  { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => setDeleting(ticked) },
                ],
              }
        }
        empty={
          milestones.length ? (
            <NoMatches words={q} noun="milestones" onClear={clearFilters} />
          ) : (
            "No milestones. Add one for each date a set of tasks must be finished by."
          )
        }
        pager={pager}
      />
      {blank.drawn}
      {pointNew ? (
        <NewMilestoneAt
          at={pointNew.at}
          projectId={projectId}
          onCreated={list.open}
          open={pointNew.open}
          onOpenChange={(next) => setPointNew({ ...pointNew, open: next })}
        />
      ) : null}
      <DeleteMilestones
        milestones={deleting}
        busy={work.busy}
        onCancel={() => setDeleting([])}
        onDelete={async () => {
          const ids = deleting.map((milestone) => milestone.id)
          const ok = await work.run(() =>
            list.changeMany(ids, () => changeOneAtATime(ids, removeMilestone, getProjectErrorMessage), {
              leave: true,
              could: "could not be deleted",
            })
          )
          if (ok) setDeleting([])
        }}
      />
    </RenameArea>
  )

  return frame({
    middle,
    showRightFor: list.showRightFor,
    right: open ? (
      <OpenMilestone
        key={open.id}
        projectId={projectId}
        milestone={open}
        milestones={milestones}
        tasks={tasks}
        readOnly={readOnly}
        newTaskAssignee={newTaskAssignee}
        actions={actionsOf(open)}
        onSave={(change) => save(open, change)}
      />
    ) : (
      <EmptyRecord
        title="Milestone"
        icon={<FlagIcon />}
        hideLabel="Hide the milestone"
        line={
          milestones.length
            ? NO_MATCH_LINE
            : readOnly
              ? "This project has no milestones."
              : "No milestones yet. Click New milestone for each date a set of tasks must be finished by."
        }
      />
    ),
  })
}

/** Delete, asked first, for one milestone or the ticked ones. */
function DeleteMilestones({
  milestones,
  busy,
  onCancel,
  onDelete,
}: {
  milestones: Milestone[]
  busy: boolean
  onCancel: () => void
  onDelete: () => Promise<void>
}) {
  const one = milestones.length === 1 ? milestones[0] : null
  return (
    <ConfirmDialog
      open={milestones.length > 0}
      onOpenChange={(open) => (open ? undefined : onCancel())}
      title={one ? `Delete "${one.name}"?` : `Delete ${milestones.length} milestones?`}
      description={
        one
          ? `It waits in the project's Bin for ${BIN_DAYS} days and comes back with its tasks. Until then they count toward no milestone.`
          : `They wait in the project's Bin for ${BIN_DAYS} days and come back with their tasks. Until then those count toward no milestone.`
      }
      confirmLabel={one ? "Delete milestone" : `Delete ${milestones.length} milestones`}
      destructive
      loading={busy}
      onConfirm={() => void onDelete()}
    />
  )
}

/**
 * The open milestone: its date in Details, then its tasks, each opening on the
 * Tasks dashboard, with Add task (Tyler, 16 Nov 2026: "there should be an "Add
 * task" button to add tasks to this milestone or connect an existing task to
 * it"). Where it stands is the table's Status column (same day: "put the
 * status on the table instead"); the dot after the name says only that it is
 * overdue. A click on the name renames it.
 */
function OpenMilestone({
  projectId,
  milestone,
  milestones,
  tasks,
  readOnly,
  newTaskAssignee,
  actions,
  onSave,
}: {
  projectId: string
  milestone: Milestone
  /** All of the project's, so a task in another one can say which. */
  milestones: Milestone[]
  tasks: TaskCard[]
  readOnly: boolean
  newTaskAssignee: string | null
  actions: RecordAction[]
  onSave: (change: Partial<Pick<Milestone, "name" | "dueDate">>) => Promise<boolean>
}) {
  const overdue = milestoneStanding(milestone) === "overdue"
  const own = tasks.filter((task) => task.milestoneId === milestone.id).sort(byPosition)
  return (
    <RecordFrame
      avatar={<FlagIcon />}
      title={milestone.name}
      hideLabel="Hide the milestone"
      onRename={
        readOnly
          ? undefined
          : async (name) => {
              if (name.length > LIMITS.milestoneName) {
                showErrorToast(`A milestone's name can be ${LIMITS.milestoneName} letters at most.`)
                throw new Error("too long")
              }
              if (!(await onSave({ name }))) throw new Error("refused")
            }
      }
      body={
        <>
          {overdue ? (
            <RecordNotice>
              Overdue. It was due {dayLabel(milestone.dueDate!)}, and {milestone.total - milestone.done} of its tasks{" "}
              {milestone.total - milestone.done === 1 ? "is" : "are"} still open.
            </RecordNotice>
          ) : null}
          <RecordDetails storageId="project-milestone-details">
            <PropertyRows>
              <DayLine
                icon={<CalendarIcon />}
                label="Date"
                day={milestone.dueDate}
                tone={overdue ? "wrong" : undefined}
                clearLabel="Clear the milestone's date"
                readOnly={readOnly}
                onPick={(dueDate) => void onSave({ dueDate })}
              />
            </PropertyRows>
          </RecordDetails>
          <PanelCard
            icon={<ListTodoIcon />}
            storageId="project-milestone-tasks"
            title="Tasks"
            meta={milestone.total ? `${milestone.done} of ${milestone.total} done` : String(own.length)}
          >
            <Meter
              value={milestone.done}
              max={milestone.total}
              size="sm"
              tone={overdue ? "critical" : "positive"}
              label={`${milestone.name}: tasks done`}
              valueText={`${milestone.done} of ${milestone.total} tasks done`}
            />
            {own.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tasks yet. Add one, or connect one the project already has.</p>
            ) : (
              <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)] gap-0.5" aria-label={`Tasks in ${milestone.name}`}>
                {own.map((task) => (
                  <li key={task.id} className="flex min-w-0 items-center gap-1 rounded-md pr-1 hover:bg-muted">
                    {/* The title opens the task on the Tasks dashboard, beside the list. */}
                    <Link
                      to="/projects/$projectId"
                      params={{ projectId }}
                      search={{ task: task.id }}
                      className={cn(TASK_ROW, focusRingInset, "hover:bg-transparent")}
                    >
                      <StatusDot status={task.status} />
                      <span className={cn("min-w-0 flex-1 truncate", task.status === "done" && "text-muted-foreground line-through")}>
                        {task.title}
                      </span>
                    </Link>
                    {/* The status changes here, as in the List's Status column (Tyler, 16 Nov 2026:
                        "this should be a dropdown to change status"); Stuck asks why first. */}
                    <span className="shrink-0 text-xs">
                      {readOnly ? (
                        <span className="text-muted-foreground">{TASK_STATUS_LABEL[task.status]}</span>
                      ) : (
                        <StatusCellMenu task={task} look="badge" />
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {readOnly ? null : (
              <PanelCardFooter>
                <AddTaskButton
                  projectId={projectId}
                  milestone={milestone}
                  milestones={milestones}
                  allTasks={tasks}
                  assignee={newTaskAssignee}
                />
              </PanelCardFooter>
            )}
          </PanelCard>
        </>
      }
      footer={
        actions.length ? <RecordFooter kind="project-milestone" defaults={[]} label="More for this milestone" actions={actions} /> : undefined
      }
    />
  )
}

/** A task in the milestone's Tasks card, or in Add task's list: its dot, title and status. */
const TASK_ROW = "flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"

/**
 * Add task, at the foot of the Tasks card. It opens a box of two plain parts: New task, whose title makes the task in the
 * project counted toward this milestone, and Connect a task, the project's
 * other tasks found by title, one click moving a task here. A task in another
 * milestone names it, since a task counts toward one at most.
 */
function AddTaskButton({
  projectId,
  milestone,
  milestones,
  allTasks,
  assignee,
}: {
  projectId: string
  milestone: Milestone
  milestones: Milestone[]
  allTasks: TaskCard[]
  assignee: string | null
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [untitled, setUntitled] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const nameOf = new Map(milestones.map((other) => [other.id, other.name]))
  const others = allTasks.filter((task) => task.milestoneId !== milestone.id)
  const words = query.trim().toLowerCase()
  const found = (words ? others.filter((task) => task.title.toLowerCase().includes(words)) : others)
    // Open tasks first, then the rest, each in the project's order.
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || byPosition(a, b))
    .slice(0, 50)

  async function addNew() {
    if (!title.trim()) {
      setUntitled(true)
      return
    }
    const ok = await run(() =>
      createProjectTask({ projectId, title: title.trim(), assigneeUserId: assignee, handoverNote: null, milestoneId: milestone.id })
    )
    if (!ok) return
    setTitle("")
    await router.invalidate()
  }

  async function connect(task: TaskCard) {
    if (!(await run(() => saveTaskMilestone(task.id, milestone.id)))) return
    await router.invalidate()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <PlusIcon className="size-4" />
          Add task
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} collisionPadding={16} className="grid w-[min(20.4rem,calc(100vw-2rem))] gap-4">
        {/* Plain, no grey box behind either part (Tyler, 16 Nov 2026: "remove bg"). */}
        <section className="grid gap-2" aria-label="New task">
          <h3 className="px-0.5 text-sm font-medium text-muted-foreground">New task</h3>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void addNew()
            }}
          >
            <Input
              aria-label="New task's title"
              value={title}
              maxLength={LIMITS.taskTitle}
              placeholder="Task title"
              aria-invalid={untitled || undefined}
              onChange={(event) => {
                setTitle(event.target.value)
                setUntitled(false)
              }}
            />
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Add
            </Button>
          </form>
          {untitled ? (
            <p role="alert" className="text-sm text-destructive">
              Give the task a title.
            </p>
          ) : null}
        </section>
        <section className="grid min-w-0 gap-2" aria-label="Connect a task">
          <h3 className="px-0.5 text-sm font-medium text-muted-foreground">Connect a task</h3>
          <Input
            aria-label="Search the project's tasks"
            value={query}
            placeholder="Search the project's tasks"
            onChange={(event) => setQuery(event.target.value)}
          />
          {found.length === 0 ? (
            <p className="px-0.5 text-sm text-muted-foreground">
              {others.length === 0 ? "Every task in the project is already in this milestone." : "No task has those words."}
            </p>
          ) : (
            <ScrollArea className="-mx-2 max-h-56" viewportClassName="max-h-56">
              <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5 px-2">
                {found.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void connect(task)}
                    className={cn(TASK_ROW, focusRingInset, "disabled:opacity-60")}
                  >
                    <StatusDot status={task.status} />
                    <span className="min-w-0 flex-1 truncate">{task.title}</span>
                    {task.milestoneId ? (
                      <span className="max-w-[35%] shrink-0 truncate text-xs text-muted-foreground">
                        In {nameOf.get(task.milestoneId) ?? "another"}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </ScrollArea>
          )}
        </section>
      </PopoverContent>
    </Popover>
  )
}
