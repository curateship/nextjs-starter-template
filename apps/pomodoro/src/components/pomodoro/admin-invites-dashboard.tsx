import { CalendarClockIcon, CircleDotIcon, DoorOpenIcon, MailIcon, MailXIcon, TriangleAlertIcon } from "lucide-react"

import { deletesOf, FlowflyList, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { cancelPomodoroInvites, getRoomsAdminErrorMessage, type AdminInviteRow } from "@/lib/api/pomodoro/admin-rooms"
import { formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { INVITE_STATUS_LABELS, type InviteSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

const statusOf = (row: AdminInviteRow) => INVITE_STATUS_LABELS[row.status] ?? row.status
const TONES: Record<string, StatusTone> = { queued: "coming", sent: "live", failed: "wrong" }
const toneOf = (row: AdminInviteRow): StatusTone => TONES[row.status] ?? "quiet"

/**
 * Rooms → Invites: every room invite (admin task 04), who it went to, for
 * which room, and where it has got to. One still waiting to go out can be
 * cancelled, and its link then says it is no longer valid. See
 * `workspace/docs/rooms-admin.md`.
 */
export function AdminInvitesDashboard({ data }: { data: FlowflyDataOf<"invites"> }) {
  const rows = data.list.rows
  const state = useFlowflyList<AdminInviteRow>({
    noun: { one: "invite", many: "invites" },
    rows,
    nameOf: (row) => row.email,
    read: (id) => loadFlowflyRow("invites", id),
    // Only one waiting to send can be cancelled.
    tickable: rows.filter((row) => row.status === "queued").map((row) => row.id),
    describeError: getRoomsAdminErrorMessage,
  })
  const cancels = deletesOf(state, {
    tick: "cancel",
    run: cancelPomodoroInvites,
    label: "Cancel invite",
    icon: MailXIcon,
    ask: (names, count) => (count === 1 ? `Cancel the invite to ${names}?` : `Cancel ${names}?`),
    kept: "it was already sent, failed or cancelled",
    describe: (_rows, count) =>
      `${plural(count, "It", "They")} will not be sent. The room itself is not touched, and anybody already holding the link can still join while the room is open.`,
  })
  const actionsOf = (row: AdminInviteRow) => (row.status === "queued" ? [cancels.one(row)] : [])

  return (
    <FlowflyList<AdminInviteRow, InviteSortColumn>
      state={state}
      title="Invite"
      icon={MailIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search invites by address, room or host"
      filters={[
        {
          key: "status",
          label: "Status",
          options: Object.entries(INVITE_STATUS_LABELS).map(([value, label]) => ({ value, label })),
        },
      ]}
      words={["email", "room", "status"]}
      main={{ key: "email", label: "Invited", cell: (row) => ({ name: row.email, line: row.failureReason || undefined }) }}
      columns={[
        {
          key: "room",
          label: "Room",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <span className="block max-w-56 truncate">{row.roomName}</span>,
        },
        { key: "status", label: "Status", cell: (row) => <StatusLabel tone={toneOf(row)}>{statusOf(row)}</StatusLabel> },
        { key: "created", label: "Created", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{ actions: [cancels.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="invite"
          noun="invite"
          avatar={<MailIcon aria-hidden />}
          title={row.email}
          line={row.roomName}
          status={{ label: statusOf(row), dot: STATUS_DOT[toneOf(row)] }}
          defaults={["cancel"]}
          actions={actionsOf(row)}
        >
          <Fact icon={<CircleDotIcon />} label="Status" value={<StatusLabel tone={toneOf(row)}>{statusOf(row)}</StatusLabel>} />
          {row.failureReason ? <Fact icon={<TriangleAlertIcon />} label="Why it failed" value={row.failureReason} /> : null}
          <Fact icon={<DoorOpenIcon />} label="Room" value={row.roomName} />
          <PersonFact label="Host" id={row.hostUserId} name={row.hostName} />
          <Fact icon={<CalendarClockIcon />} label="Room starts" value={row.roomStartsAt ? formatDateTime(row.roomStartsAt) : "Already open"} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No invites yet."
    />
  )
}
