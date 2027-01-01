import { CalendarClockIcon, CalendarSyncIcon, CircleDotIcon, EyeIcon, Repeat2Icon, StarIcon, StarOffIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { PropertyMenuRow } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { deletePomodoroRoomRepeats, type AdminRoomRepeatRow } from "@/lib/api/pomodoro/admin"
import { featurePomodoroRoomRepeats, getRoomsAdminErrorMessage } from "@/lib/api/pomodoro/admin-rooms"
import { formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import type { RoomRepeatSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { describeRoomRepeat } from "@/lib/pomodoro/room-repeats"

/** The time is the host's own clock, so their timezone is named beside it. */
const when = (row: AdminRoomRepeatRow) => `${describeRoomRepeat(row.weekdays, row.startMinute)} (${row.timezone})`
const shownOf = (row: AdminRoomRepeatRow) => (row.visibility === "public" ? "Listed" : "Invite link only")

/**
 * Rooms → Weekly rooms: every weekly room rule. A rule books an ordinary room
 * a day before each of its days, so deleting that room alone does not stop
 * next week's: the rule is what has to go.
 */
export function AdminRoomRepeatsDashboard({ data }: { data: FlowflyDataOf<"weekly"> }) {
  const state = useFlowflyList<AdminRoomRepeatRow>({
    noun: { one: "weekly room", many: "weekly rooms" },
    rows: data.list.rows,
    nameOf: (row) => row.name,
    read: (id) => loadFlowflyRow("weekly", id),
    describeError: getRoomsAdminErrorMessage,
  })
  const { list, work } = state
  const deletes = deletesOf(state, {
    run: deletePomodoroRoomRepeats,
    describe: (_rows, count) =>
      `No more rooms will be booked from ${plural(count, "this rule", "these rules")}. A room already booked for the next day stays and still opens, and past rooms keep their chat. Delete one of those from Rooms if it should not open. This can't be undone.`,
  })
  // A featured rule features every room it books, on Browse rooms.
  const feature = async (ids: readonly string[], featured: boolean) => {
    const { changed, same } = await featurePomodoroRoomRepeats([...ids], featured)
    return { done: changed, same, kept: [] }
  }
  const setFeatured = (row: AdminRoomRepeatRow, featured: boolean) => work.act(row.id, () => feature([row.id], featured))
  const actionsOf = (row: AdminRoomRepeatRow): RecordAction[] => [
    {
      tick: "feature",
      label: row.featured ? "Unfeature" : "Feature",
      icon: row.featured ? StarOffIcon : StarIcon,
      act: () => setFeatured(row, !row.featured),
    },
    deletes.one(row),
  ]

  return (
    <FlowflyList<AdminRoomRepeatRow, RoomRepeatSortColumn>
      state={state}
      title="Weekly room"
      icon={CalendarSyncIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search weekly rooms by name or host"
      filters={[
        {
          key: "status",
          label: "Status",
          options: [
            { value: "active", label: "Still booking" },
            { value: "cancelled", label: "Stopped by the host" },
          ],
        },
      ]}
      words={["name", "host", "next"]}
      main={{
        key: "name",
        label: "Weekly room",
        cell: (row) => ({ name: row.name, line: [when(row), shownOf(row), row.featured && "Featured"].filter(Boolean).join(" · ") }),
      }}
      columns={[
        {
          key: "host",
          label: "Host",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => <MemberName id={row.hostUserId} name={row.hostName} email={row.hostEmail} />,
        },
        {
          key: "next",
          label: "Next room",
          className: "md:hidden @lg:table-cell",
          cell: (row) =>
            row.cancelledAt ? <StatusLabel tone="quiet">Stopped</StatusLabel> : row.nextStartsAt ? formatDateTime(row.nextStartsAt) : <NoneCell />,
        },
        { key: "created", label: "Created", className: "hidden md:hidden @5xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{
        actions: [
          { tick: "feature", label: "Feature", icon: StarIcon, act: () => list.change(() => feature(list.ticked, true)) },
          { tick: "unfeature", label: "Unfeature", icon: StarOffIcon, act: () => list.change(() => feature(list.ticked, false)) },
          deletes.ticked(),
        ],
      }}
      record={(row) => {
        const status = row.cancelledAt ? "Stopped by the host" : "Still booking"
        const tone = row.cancelledAt ? "quiet" : "live"
        return (
          <FlowflyRecord
            key={row.id}
            kind="weekly"
            noun="weekly room"
            avatar={<CalendarSyncIcon aria-hidden />}
            title={row.name}
            line={`Hosted by ${row.hostName}`}
            status={{ label: status, dot: STATUS_DOT[tone] }}
            defaults={["feature"]}
            actions={actionsOf(row)}
          >
            <Fact icon={<CircleDotIcon />} label="Status" value={<StatusLabel tone={tone}>{status}</StatusLabel>} />
            <PersonFact label="Host" id={row.hostUserId} name={row.hostName} email={row.hostEmail} />
            <Fact icon={<Repeat2Icon />} label="Repeats" value={when(row)} />
            <Fact
              icon={<CalendarClockIcon />}
              label="Next room"
              value={!row.cancelledAt && row.nextStartsAt ? formatDateTime(row.nextStartsAt) : null}
            />
            <Fact icon={<EyeIcon />} label="Who can find it" value={shownOf(row)} />
            <PropertyMenuRow
              icon={<StarIcon />}
              label="Featured"
              value={row.featured ? "Yes" : "No"}
              options={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
              selected={row.featured ? "yes" : "no"}
              onPick={(next) => setFeatured(row, next === "yes")}
            />
            <DateFact value={row.createdAt} />
          </FlowflyRecord>
        )
      }}
      empty="No weekly rooms yet."
    />
  )
}
