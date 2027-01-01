import { CalendarIcon, CircleDotIcon, DoorOpenIcon, HourglassIcon, ListChecksIcon, ShapesIcon, TimerIcon } from "lucide-react"

import { deletesOf, FlowflyList, onlyPerson, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { deletePomodoroSessions, getPomodoroAdminErrorMessage, type AdminSessionRow } from "@/lib/api/pomodoro/admin"
import { formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { SESSION_MODE_LABELS, SESSION_STATUS_LABELS, type SessionSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"

const kindOf = (row: AdminSessionRow) => SESSION_MODE_LABELS[row.mode] ?? row.mode
const statusOf = (row: AdminSessionRow) => SESSION_STATUS_LABELS[row.status] ?? row.status
const toneOf = (row: AdminSessionRow): StatusTone => (row.status === "running" ? "live" : "quiet")
const optionsOf = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))

/**
 * Tasks → Sessions: every timer run, newest first. A session's note never
 * shows: it is private to the person who wrote it
 * (`workspace/docs/session-notes.md`).
 */
export function AdminSessionsDashboard({ data }: { data: FlowflyDataOf<"sessions"> }) {
  const go = useFlowflyGo()
  const state = useFlowflyList<AdminSessionRow>({
    noun: { one: "session", many: "sessions" },
    rows: data.list.rows,
    nameOf: (row) => `${row.userName}'s ${kindOf(row).toLowerCase()}`,
    read: (id) => loadFlowflyRow("sessions", id),
    describeError: getPomodoroAdminErrorMessage,
  })
  const { search } = state
  const deletes = deletesOf(state, { run: deletePomodoroSessions, describe: describeSessionDeletion })
  const actionsOf = (row: AdminSessionRow): RecordAction[] => [
    { tick: "tasks", label: "Their tasks", short: "Tasks", icon: ListChecksIcon, act: () => go("tasks", { user: row.userId }) },
    deletes.one(row),
  ]

  return (
    <FlowflyList<AdminSessionRow, SessionSortColumn>
      state={state}
      title="Session"
      icon={TimerIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search sessions by member or email"
      filters={[
        { key: "mode", label: "Kind", options: optionsOf(SESSION_MODE_LABELS) },
        { key: "status", label: "Status", options: optionsOf(SESSION_STATUS_LABELS) },
      ]}
      // Every row belongs to the one person asked for.
      narrowed={onlyPerson(search.user, state.rows[0]?.userName)}
      words={["person", "mode", "status"]}
      main={{
        key: "person",
        label: "Member",
        cell: (row) => ({
          avatar: { name: row.userName, email: row.userEmail },
          name: row.userName,
          // What the run was for, when there was something.
          line: [row.taskTitle, row.roomName && `in ${row.roomName}`].filter(Boolean).join(" · ") || undefined,
        }),
      }}
      columns={[
        { key: "mode", label: "Kind", className: "hidden md:hidden @2xl:table-cell", cell: kindOf },
        { key: "status", label: "Status", cell: (row) => <StatusLabel tone={toneOf(row)}>{statusOf(row)}</StatusLabel> },
        {
          key: "length",
          label: "Ran for",
          className: "hidden md:hidden @4xl:table-cell",
          cell: (row) => `${formatFocusTime(row.accumulatedSeconds)} of ${formatFocusTime(row.plannedSeconds)}`,
        },
        { key: "started", label: "Started", className: "hidden md:hidden @5xl:table-cell", cell: (row) => formatDateTime(row.createdAt) },
      ]}
      actions={actionsOf}
      rowIcons={["tasks"]}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="session"
          noun="session"
          avatar={<TimerIcon aria-hidden />}
          title={`${kindOf(row)}, ${formatFocusTime(row.accumulatedSeconds)}`}
          line={row.userName}
          status={{ label: statusOf(row), dot: STATUS_DOT[toneOf(row)] }}
          defaults={["tasks"]}
          actions={actionsOf(row)}
        >
          <Fact icon={<CircleDotIcon />} label="Status" value={<StatusLabel tone={toneOf(row)}>{statusOf(row)}</StatusLabel>} />
          <PersonFact label="Member" id={row.userId} name={row.userName} email={row.userEmail} />
          <Fact icon={<ShapesIcon />} label="Kind" value={kindOf(row)} />
          <Fact icon={<ListChecksIcon />} label="Task" value={row.taskTitle} />
          <Fact icon={<DoorOpenIcon />} label="Room" value={row.roomName} />
          <Fact icon={<TimerIcon />} label="Ran for" value={formatFocusTime(row.accumulatedSeconds)} />
          <Fact icon={<HourglassIcon />} label="Planned" value={formatFocusTime(row.plannedSeconds)} />
          <DateFact icon={<CalendarIcon />} label="Started" value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No sessions yet."
    />
  )
}

/** What a delete takes out of people's history: only a finished focus ever counted towards anyone's totals. */
function describeSessionDeletion(rows: readonly AdminSessionRow[], count: number) {
  const counted = rows.filter((row) => row.mode === "focus" && row.status === "completed")
  const live = rows.filter((row) => row.status === "running" || row.status === "paused").length
  const people = [...new Set(counted.map((row) => row.userName))]
  const seconds = counted.reduce((sum, row) => sum + row.accumulatedSeconds, 0)
  return [
    counted.length
      ? `${formatFocusTime(seconds)} of finished focus comes off ${people.length === 1 ? `${people[0]}'s` : `${people.length} people's`} history, and their streak and leaderboard figures drop to match. Badges already earned stay.`
      : rows.length === count
        ? `${count === 1 ? "It never" : "None of them"} counted towards anyone's focus totals, so no figures change.`
        : "Any finished focus among them comes off that person's history.",
    live ? `${live.toLocaleString()} ${plural(live, "timer is", "timers are")} still running and will be left alone.` : "",
    "This can't be undone.",
  ]
    .filter(Boolean)
    .join(" ")
}
