import { CalendarClockIcon, CalendarIcon, CheckIcon, CircleDotIcon, CircleIcon, FolderIcon, ListChecksIcon, TagIcon, TimerIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact, RecordRows } from "@/components/pomodoro/flowfly/flowfly-record"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyChip } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { deletePomodoroTasks, getPomodoroAdminErrorMessage, type AdminTaskRow } from "@/lib/api/pomodoro/admin"
import { getFlowflyErrorMessage, loadFlowflyTask } from "@/lib/api/pomodoro/flowfly"
import { formatDateTime, formatUtcDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { SESSION_MODE_LABELS, TASK_STATUS_LABELS, type TaskSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"

const toneOf = (status: string): StatusTone => (status === "active" ? "live" : "quiet")
const statusOf = (status: string) => TASK_STATUS_LABELS[status] ?? status

/**
 * Tasks → Tasks: every member's tasks. Read only, since a member's plan for
 * their day is theirs to word: an admin can delete one. See
 * `workspace/docs/admin-sections.md`.
 */
export function AdminTasksDashboard({ data }: { data: FlowflyDataOf<"tasks"> }) {
  const go = useFlowflyGo()
  const state = useFlowflyList<AdminTaskRow>({
    noun: { one: "task", many: "tasks" },
    rows: data.list.rows,
    nameOf: (row) => row.title,
    read: (id) => loadFlowflyRow("tasks", id),
    describeError: getPomodoroAdminErrorMessage,
  })
  const { search } = state
  const deletes = deletesOf(state, { run: deletePomodoroTasks, describe: describeTaskDeletion })
  const actionsOf = (row: AdminTaskRow): RecordAction[] => [
    { tick: "sessions", label: "Their sessions", short: "Sessions", icon: TimerIcon, act: () => go("sessions", { user: row.userId }) },
    deletes.one(row),
  ]

  return (
    <FlowflyList<AdminTaskRow, TaskSortColumn>
      state={state}
      title="Task"
      icon={ListChecksIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search tasks by name, member or email"
      filters={[
        {
          key: "status",
          label: "Status",
          options: Object.entries(TASK_STATUS_LABELS).map(([value, label]) => ({ value, label })),
        },
      ]}
      narrowed={
        search.project
          ? { words: "Only one project's tasks", clear: { project: undefined } }
          : onlyPerson(search.user, state.rows[0]?.userName)
      }
      words={["title", "person", "status"]}
      main={{ key: "title", label: "Task", cell: (row) => ({ name: row.title }) }}
      columns={[
        {
          key: "person",
          label: "Member",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => <MemberName id={row.userId} name={row.userName} email={row.userEmail} />,
        },
        { key: "date", label: "Planned for", className: "hidden md:hidden @4xl:table-cell", cell: (row) => formatUtcDate(row.plannedDate) },
        { key: "status", label: "Status", cell: (row) => <StatusLabel tone={toneOf(row.status)}>{statusOf(row.status)}</StatusLabel> },
        {
          key: "pomodoros",
          label: "Sessions",
          className: "hidden md:hidden @5xl:table-cell",
          cell: (row) => row.pomodoroCount.toLocaleString(),
        },
        { key: "created", label: "Created", className: "hidden md:hidden @6xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      rowIcons={["sessions"]}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => <TaskRecord key={row.id} row={row} actions={actionsOf(row)} />}
      empty="No tasks yet."
    />
  )
}

function describeTaskDeletion(rows: readonly AdminTaskRow[], count: number) {
  const done = rows.filter((row) => row.status === "completed").length
  return [
    `${count === 1 ? "Its" : "Their"} steps and tags go with ${plural(count, "it", "them")}. Focus time spent on ${plural(count, "it", "them")} stays in each person's history, without the task's name.`,
    done
      ? `${done.toLocaleString()} ${plural(done, "was", "were")} ticked off, so "tasks done" drops by ${done.toLocaleString()} on ${plural(done, "that day", "those days")}.`
      : "",
    "This can't be undone.",
  ]
    .filter(Boolean)
    .join(" ")
}

/** One task: who it belongs to and when it is planned, then its steps, its tags and the timer runs counted on it. */
function TaskRecord({ row, actions }: { row: AdminTaskRow; actions: RecordAction[] }) {
  const read = useLoad(
    async () => {
      const task = await loadFlowflyTask(row.id)
      if (!task) throw new Error("TASK_GONE")
      return task
    },
    getFlowflyErrorMessage,
    { keys: [row.id] }
  )
  const detail = read.data
  return (
    <FlowflyRecord
      kind="task"
      noun="task"
      avatar={<ListChecksIcon aria-hidden />}
      title={row.title}
      line={row.userName}
      status={{ label: statusOf(row.status), dot: STATUS_DOT[toneOf(row.status)] }}
      defaults={["sessions"]}
      actions={actions}
      cards={
        read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : !detail ? (
          <LoadingRow label="Loading the task…" />
        ) : (
          <>
            <PanelCard
              storageId="pomodoro-flowfly-task-steps"
              icon={<ListChecksIcon />}
              title="Steps"
              meta={detail.steps.length ? `${detail.steps.filter((step) => step.done).length} of ${detail.steps.length} done` : undefined}
            >
              {detail.steps.length ? (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
                  {detail.steps.map((step) => (
                    <li key={step.id} className="flex min-w-0 items-center gap-2 text-sm">
                      {step.done ? (
                        <CheckIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Done" />
                      ) : (
                        <CircleIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Not done" />
                      )}
                      <span className={step.done ? "truncate text-muted-foreground line-through" : "truncate"}>{step.title}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No steps yet.</p>
              )}
            </PanelCard>
            <PanelCard storageId="pomodoro-flowfly-task-runs" icon={<TimerIcon />} title="Sessions" meta={detail.runs.length ? "Newest 20" : undefined}>
              <RecordRows
                empty="No sessions yet."
                rows={detail.runs.map((run) => ({
                  id: run.id,
                  tab: "sessions",
                  main: `${SESSION_MODE_LABELS[run.mode] ?? run.mode} · ${formatFocusTime(run.seconds)}`,
                  meta: formatDateTime(run.createdAt),
                }))}
              />
            </PanelCard>
          </>
        )
      }
    >
      <Fact icon={<CircleDotIcon />} label="Status" value={<StatusLabel tone={toneOf(row.status)}>{statusOf(row.status)}</StatusLabel>} />
      <PersonFact label="Member" id={row.userId} name={row.userName} email={row.userEmail} />
      <Fact icon={<CalendarIcon />} label="Planned for" value={formatUtcDate(row.plannedDate)} />
      <Fact icon={<CalendarClockIcon />} label="Due" value={detail?.dueDate ? formatUtcDate(detail.dueDate) : null} />
      <Fact icon={<FolderIcon />} label="Project" value={detail?.project} />
      <Fact
        icon={<TagIcon />}
        label="Tags"
        value={
          detail?.tags.length ? (
            <span className="flex min-w-0 flex-wrap gap-1">
              {detail.tags.map((tag) => (
                <PropertyChip key={tag} small className="bg-muted text-muted-foreground">
                  {tag}
                </PropertyChip>
              ))}
            </span>
          ) : null
        }
      />
      <Fact icon={<TimerIcon />} label="Sessions" value={row.pomodoroCount.toLocaleString()} />
      <DateFact value={row.createdAt} />
    </FlowflyRecord>
  )
}
