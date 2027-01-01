import * as React from "react"
import { getRouteApi } from "@tanstack/react-router"
import { ArchiveIcon, ArchiveRestoreIcon, CircleDotIcon, FolderIcon, GaugeIcon, GlobeIcon, ListChecksIcon, TargetIcon, TimerIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { CheckedField, renameAction } from "@/components/pomodoro/flowfly/flowfly-forms"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact, RecordRows } from "@/components/pomodoro/flowfly/flowfly-record"
import { PanelCard } from "@/components/shared/panel-card"
import { BoxDropdown, PropertyButton, PropertyMenuRow } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { ChoiceCell, NoneCell } from "@/components/shared/table-cells"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  deletePomodoroProjects,
  getAdminProjectErrorMessage,
  loadPomodoroAdminProject,
  setPomodoroAdminProjectArchived,
  updatePomodoroAdminProject,
  type AdminProjectRow,
} from "@/lib/api/pomodoro/admin-projects"
import { formatUtcDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { TASK_STATUS_LABELS, type ProjectSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"
import { ADMIN_PROJECT_TONES, projectInitial, projectToneIndex } from "@/lib/pomodoro/project-initial"
import {
  PROJECT_NAME_MAX_LENGTH,
  TARGET_HOURS_MAX,
  targetPeriodLabels,
  targetPeriods,
  targetProgressLabel,
  type ProjectTarget,
  type TargetPeriod,
} from "@/lib/pomodoro/project-targets"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const authenticatedRoute = getRouteApi("/_authenticated")

type State = "live" | "archived"
const STATES: { value: State; label: string }[] = [
  { value: "live", label: "Live" },
  { value: "archived", label: "Archived" },
]
const stateOf = (row: AdminProjectRow): State => (row.archivedAt ? "archived" : "live")
const StateLabel = ({ state }: { state: State }) => (
  <StatusLabel tone={state === "live" ? "live" : "quiet"}>{state === "live" ? "Live" : "Archived"}</StatusLabel>
)

function ProjectSquare({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold", ADMIN_PROJECT_TONES[projectToneIndex(name)])}
    >
      {projectInitial(name)}
    </span>
  )
}

/** "10h a week", or nothing without a goal. Its stored name is a target. */
const goalLabel = (row: AdminProjectRow) =>
  row.targetHours && row.targetPeriod ? `${row.targetHours}h ${targetPeriodLabels[row.targetPeriod]}` : ""

/** "4h of 10h this week", the words under the owner's own bar. */
const progressLabel = (row: AdminProjectRow) =>
  row.targetHours && row.targetPeriod && row.periodSeconds !== null
    ? targetProgressLabel(row.periodSeconds, row.targetHours, row.targetPeriod)
    : ""

const goalOf = (row: AdminProjectRow): ProjectTarget | null =>
  row.targetHours && row.targetPeriod ? { hours: row.targetHours, period: row.targetPeriod } : null

/**
 * Tasks → Projects: every member's projects (admin task 07). The name, the
 * goal and whether it is archived can be changed, with the owner's own rules,
 * and the owner is told about every change, never by whom. See
 * `workspace/docs/admin-sections.md`.
 */
export function AdminProjectsDashboard({ data }: { data: FlowflyDataOf<"projects"> }) {
  const me = authenticatedRoute.useLoaderData().user.id
  const go = useFlowflyGo()
  const state = useFlowflyList<AdminProjectRow>({
    noun: { one: "project", many: "projects" },
    rows: data.list.rows,
    nameOf: (row) => row.name,
    read: (id) => loadFlowflyRow("projects", id),
    describeError: getAdminProjectErrorMessage,
  })
  const { search, work } = state
  const deletes = deletesOf(state, {
    run: deletePomodoroProjects,
    describe: (rows, count) => describeProjectDeletion(rows, count, me),
  })
  const rename = (row: AdminProjectRow, name: string) =>
    work.work(row.id, () => updatePomodoroAdminProject(row.id, name, goalOf(row)))
  const setGoal = (row: AdminProjectRow, goal: ProjectTarget | null) =>
    work.work(row.id, () => updatePomodoroAdminProject(row.id, row.name, goal))
  const setArchived = (row: AdminProjectRow, archived: boolean) =>
    work.saves(row.id, () => setPomodoroAdminProjectArchived(row.id, archived))

  const actionsOf = (row: AdminProjectRow): RecordAction[] => [
    {
      tick: "archive",
      label: row.archivedAt ? "Bring back" : "Archive",
      icon: row.archivedAt ? ArchiveRestoreIcon : ArchiveIcon,
      busy: work.busy,
      act: () => void setArchived(row, !row.archivedAt),
    },
    { tick: "tasks", label: "Its tasks", short: "Tasks", icon: ListChecksIcon, act: () => go("tasks", { project: row.id }) },
    renameAction({
      name: row.name,
      noun: "project",
      max: PROJECT_NAME_MAX_LENGTH,
      save: (name) => rename(row, name),
      describeError: getAdminProjectErrorMessage,
    }),
    deletes.one(row),
  ]

  return (
    <FlowflyList<AdminProjectRow, ProjectSortColumn>
      state={state}
      title="Project"
      icon={FolderIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search projects by name, owner or email"
      filters={[
        { key: "state", label: "Status", options: STATES },
        {
          key: "visibility",
          label: "Public page",
          options: [
            { value: "public", label: "Shown" },
            { value: "private", label: "Private" },
          ],
        },
        {
          key: "target",
          label: "Goal",
          options: [
            { value: "target", label: "Has a goal" },
            { value: "none", label: "No goal" },
          ],
        },
      ]}
      narrowed={onlyPerson(search.user, state.rows[0]?.ownerName)}
      words={["name", "owner", "state"]}
      main={{ key: "name", label: "Project", cell: (row) => ({ name: row.name, lead: <ProjectSquare name={row.name} /> }) }}
      columns={[
        {
          key: "owner",
          label: "Owner",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => <MemberName id={row.ownerId} name={row.ownerName} email={row.ownerEmail} />,
        },
        { key: "tasks", label: "Tasks", className: "hidden md:hidden @4xl:table-cell", cell: (row) => row.taskCount.toLocaleString() },
        { key: "hours", label: "Focused", cell: (row) => formatFocusTime(row.focusSeconds) },
        {
          key: "target",
          label: "Goal",
          className: "hidden md:hidden @5xl:table-cell",
          cell: (row) => (
            <GoalBox
              row={row}
              save={(goal) => setGoal(row, goal)}
              align="start"
              trigger={() => (
                <Button type="button" variant="ghost" size="sm" className="-mx-1.5 h-7 px-1.5 font-normal" aria-label={`Goal of ${row.name}`}>
                  {goalLabel(row) || <NoneCell />}
                </Button>
              )}
            />
          ),
        },
        {
          key: "state",
          label: "Status",
          className: "hidden md:hidden @3xl:table-cell",
          cell: (row) => (
            <ChoiceCell
              label={`Status of ${row.name}`}
              value={stateOf(row)}
              options={STATES}
              onPick={(next) => setArchived(row, next === "archived")}
            >
              {(shown) => <StateLabel state={shown} />}
            </ChoiceCell>
          ),
        },
        {
          key: "public",
          label: "Public page",
          className: "hidden md:hidden @6xl:table-cell",
          cell: (row) => (row.isPublic ? "Shown" : "Private"),
        },
        { key: "created", label: "Created", className: "hidden md:hidden @7xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      rowIcons={["tasks"]}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => (
        <ProjectRecord
          key={`${row.id}-${work.version}`}
          row={row}
          me={me}
          actions={actionsOf(row)}
          onRename={async (name) => {
            try {
              await rename(row, name)
            } catch (error) {
              showErrorToast(getAdminProjectErrorMessage(error))
              throw error
            }
          }}
          onGoal={(goal) => setGoal(row, goal)}
          onState={(next) => void setArchived(row, next === "archived")}
        />
      )}
      empty="No projects yet."
    />
  )
}

/** " Ana is told in the bell.", or nothing when the admin is the owner, who is never told about their own change. */
function toldLine(project: AdminProjectRow, me: string) {
  return project.ownerId === me ? "" : ` ${project.ownerName} is told in the bell.`
}

/** The task count is the one the Tasks column shows, so the question and the row agree. */
function describeProjectDeletion(rows: readonly AdminProjectRow[], count: number, me: string) {
  const known = rows.length === count
  const tasks = rows.reduce((sum, project) => sum + project.taskCount, 0)
  const [project] = rows
  if (count === 1 && project) {
    return `${
      tasks ? `Its ${tasks.toLocaleString()} ${plural(tasks, "task is", "tasks are")} kept with no project, and the` : "It has no tasks. The"
    } focus time stays in ${project.ownerName}'s Stats.${toldLine(project, me)} This can't be undone.`
  }
  const taskLine = !known
    ? "Their tasks are kept with no project"
    : tasks
      ? `Their ${tasks.toLocaleString()} ${plural(tasks, "task is", "tasks are")} kept with no project`
      : "They have no tasks"
  const mine = rows.filter((each) => each.ownerId === me).length
  const told = !known || mine === 0 ? " Each owner is told in the bell." : mine < count ? " Every owner but you is told in the bell." : ""
  return `${taskLine}, and the focus time stays in each person's Stats.${told} This can't be undone.`
}

/**
 * The goal's small box, from a line of Details or the table: whole hours and
 * how often they start again. Shutting it saves. A wrong number keeps it open
 * with the reason under the field.
 */
function GoalBox({
  row,
  save,
  align,
  trigger,
}: {
  row: AdminProjectRow
  save: (goal: ProjectTarget | null) => Promise<unknown>
  align: "start" | "end"
  trigger: (open: boolean) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  const [hours, setHours] = React.useState("")
  const [period, setPeriod] = React.useState<TargetPeriod>("week")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const finish = async () => {
    const words = hours.trim()
    const value = Number(words)
    if (words && !(Number.isInteger(value) && value >= 1 && value <= TARGET_HOURS_MAX))
      return setProblem(`A whole number of hours from 1 to ${TARGET_HOURS_MAX}, or blank for no goal.`)
    const same = words ? value === row.targetHours && period === row.targetPeriod : !row.targetHours
    if (same) return setOpen(false)
    setBusy(true)
    try {
      await save(words ? { hours: value, period } : null)
      setOpen(false)
    } catch (error) {
      setProblem(getAdminProjectErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <BoxDropdown
      label={`Goal of ${row.name}`}
      align={align}
      open={open}
      onOpenChange={(next) => {
        if (!next) return void finish()
        setHours(row.targetHours ? String(row.targetHours) : "")
        setPeriod(row.targetPeriod ?? "week")
        setProblem(null)
        setOpen(true)
      }}
      busy={busy}
      trigger={trigger}
    >
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void finish()
        }}
      >
        <CheckedField label="Goal in hours" hint={`Leave it blank for no goal. Whole hours from 1 to ${TARGET_HOURS_MAX}.`} problem={problem}>
          {(field) => (
            <div className="flex items-center gap-2">
              <Input
                {...field}
                autoFocus
                inputMode="numeric"
                value={hours}
                placeholder="None"
                className="w-24"
                onChange={(event) => {
                  setHours(event.target.value)
                  setProblem(null)
                }}
              />
              <Select value={period} onValueChange={(next) => setPeriod(next as TargetPeriod)}>
                <SelectTrigger aria-label="How often the goal starts again">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {targetPeriods.map((value) => (
                    <SelectItem key={value} value={value}>
                      {targetPeriodLabels[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CheckedField>
      </form>
    </BoxDropdown>
  )
}

/** One project: its figures, then its newest tasks. */
function ProjectRecord({
  row,
  me,
  actions,
  onRename,
  onGoal,
  onState,
}: {
  row: AdminProjectRow
  me: string
  actions: RecordAction[]
  onRename: (name: string) => Promise<void>
  onGoal: (goal: ProjectTarget | null) => Promise<unknown>
  onState: (state: State) => void
}) {
  const go = useFlowflyGo()
  const read = useLoad(() => loadPomodoroAdminProject(row.id), getAdminProjectErrorMessage, { keys: [row.id] })
  const tasks = read.data?.tasks ?? []
  const state = stateOf(row)
  return (
    <FlowflyRecord
      kind="project"
      noun="project"
      avatar={<ProjectSquare name={row.name} />}
      title={row.name}
      line={`Owned by ${row.ownerName}${row.ownerId === me ? " (you)" : ""}`}
      status={{ label: state === "live" ? "Live" : "Archived", dot: STATUS_DOT[state === "live" ? "live" : "quiet"] }}
      defaults={["archive"]}
      actions={actions}
      onRename={onRename}
      cards={
        <PanelCard
          storageId="pomodoro-flowfly-project-tasks"
          icon={<ListChecksIcon />}
          title="Newest tasks"
          meta={tasks.length < row.taskCount && tasks.length ? `The last ${tasks.length} of ${row.taskCount.toLocaleString()}` : undefined}
        >
          {read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : !read.data ? (
            <LoadingRow label="Loading the tasks…" />
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
              <RecordRows
                empty="No tasks yet."
                rows={tasks.map((task) => ({
                  id: task.id,
                  tab: "tasks",
                  main: task.title,
                  meta: `${TASK_STATUS_LABELS[task.status] ?? task.status} · ${formatUtcDate(task.plannedDate)} · ${task.pomodoroCount.toLocaleString()} ${plural(task.pomodoroCount, "session", "sessions")}`,
                }))}
              />
              {tasks.length ? (
                <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => go("tasks", { project: row.id })}>
                  Show all its tasks
                </Button>
              ) : null}
            </div>
          )}
        </PanelCard>
      }
    >
      <PropertyMenuRow
        icon={<CircleDotIcon />}
        label="Status"
        value={<StateLabel state={state} />}
        options={STATES}
        selected={state}
        onPick={(next) => onState(next as State)}
      />
      <PersonFact label="Owner" id={row.ownerId} name={row.ownerName} email={row.ownerEmail} />
      <GoalBox
        row={row}
        save={onGoal}
        align="end"
        trigger={(open) => (
          <PropertyButton icon={<TargetIcon />} label="Goal" value={goalLabel(row) || "None"} tone={row.targetHours ? "plain" : "empty"} open={open} />
        )}
      />
      {row.targetPeriod ? <Fact icon={<GaugeIcon />} label="So far" value={progressLabel(row)} /> : null}
      <Fact icon={<ListChecksIcon />} label="Tasks" value={row.taskCount.toLocaleString()} />
      <Fact icon={<TimerIcon />} label="Focused, all time" value={formatFocusTime(row.focusSeconds)} />
      <Fact icon={<GlobeIcon />} label="Public page" value={row.isPublic ? "Shown" : "Private"} />
      <DateFact value={row.createdAt} />
    </FlowflyRecord>
  )
}
