import { AtSignIcon, BanIcon, CalendarOffIcon, CircleDotIcon, DoorOpenIcon, EyeIcon, EyeOffIcon, MessageSquareWarningIcon, ShieldAlertIcon, ShieldIcon, UndoIcon, type LucideIcon } from "lucide-react"

import { deletesOf, FlowflyList, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import type { ListColumn } from "@/components/shared/three-panel/records-list"
import {
  getSafetyErrorMessage,
  liftPomodoroSafety,
  type AdminHiddenProfileRow,
  type AdminRoomBanRow,
  type AdminSuspensionRow,
} from "@/lib/api/pomodoro/admin-safety"
import { formatDate } from "@/lib/format/format-time"
import type { SafetySortColumn, SafetyTab } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

type SafetyRow = AdminRoomBanRow | AdminHiddenProfileRow | AdminSuspensionRow

const text = (value: string | null, max = "max-w-64") => (value ? <span className={`block truncate ${max}`}>{value}</span> : <NoneCell />)
const isBan = (row: SafetyRow): row is AdminRoomBanRow => "roomName" in row
const isHidden = (row: SafetyRow): row is AdminHiddenProfileRow => "hiddenAt" in row
const isSuspension = (row: SafetyRow): row is AdminSuspensionRow => "endsAt" in row

const created = (className: string): ListColumn<SafetyRow, SafetySortColumn> => ({
  key: "created",
  label: "Created",
  className,
  cell: (row) => <DayOf value={isHidden(row) ? row.hiddenAt : row.createdAt} />,
})
const by = (className: string): ListColumn<SafetyRow, SafetySortColumn> => ({
  key: "by",
  label: "By",
  className,
  cell: (row) => (isHidden(row) ? null : text(isBan(row) ? row.bannedByName : row.suspendedByName, "max-w-40")),
})

/** Bans' three lists: what each is called, how its rows end, and its own columns. */
const KINDS: Record<
  SafetyTab,
  {
    label: string
    icon: LucideIcon
    one: string
    many: string
    status: string
    tone: StatusTone
    search: string
    empty: string
    end: { label: string; icon: LucideIcon; ask: (names: string, count: number) => string; kept: string; words: string }
    columns: ListColumn<SafetyRow, SafetySortColumn>[]
  }
> = {
  bans: {
    label: "Room bans",
    icon: BanIcon,
    one: "room ban",
    many: "room bans",
    status: "Banned from a room",
    tone: "wrong",
    search: "Search room bans by name, email or room",
    empty: "No room bans yet.",
    end: {
      label: "Unban",
      icon: UndoIcon,
      ask: (names, count) => (count === 1 ? `Unban ${names}?` : `End ${names}?`),
      kept: "it has ended already",
      words: "They can join that room again. Nobody is told.",
    },
    columns: [
      { key: "room", label: "Room", cell: (row) => (isBan(row) ? text(row.roomName) : null) },
      by("hidden md:hidden @2xl:table-cell"),
      created("hidden md:hidden @3xl:table-cell"),
    ],
  },
  hidden: {
    label: "Hidden profiles",
    icon: EyeOffIcon,
    one: "hidden profile",
    many: "hidden profiles",
    status: "Profile hidden",
    tone: "wrong",
    search: "Search hidden profiles by name, email or handle",
    empty: "No hidden profiles yet.",
    end: {
      label: "Show profile again",
      icon: EyeIcon,
      ask: (names, count) => (count === 1 ? `Show ${names}'s profile again?` : `Show ${names} again?`),
      kept: "it shows already",
      words: "Their public page reads again at once, and each person is told in the bell.",
    },
    columns: [
      {
        key: "handle",
        label: "Handle",
        className: "hidden md:hidden @2xl:table-cell",
        cell: (row) => (isHidden(row) && row.handle ? text(`@${row.handle}`, "max-w-48") : <NoneCell />),
      },
      { key: "reason", label: "Reported for", cell: (row) => (isHidden(row) ? text(row.reportReason) : null) },
      created("hidden md:hidden @3xl:table-cell"),
    ],
  },
  suspensions: {
    label: "Suspensions",
    icon: ShieldAlertIcon,
    one: "suspension",
    many: "suspensions",
    status: "Suspended",
    tone: "waiting",
    search: "Search suspensions by name or email",
    empty: "No suspensions yet.",
    end: {
      label: "End suspension",
      icon: UndoIcon,
      ask: (names, count) => (count === 1 ? `End ${names}'s suspension?` : `End ${names}?`),
      kept: "it has ended already",
      words: "They can join, open and chat in rooms again at once. Nobody is told.",
    },
    columns: [
      { key: "reason", label: "Reason", className: "hidden md:hidden @2xl:table-cell", cell: (row) => (isSuspension(row) ? text(row.reason) : null) },
      { key: "ends", label: "Ends", cell: (row) => (isSuspension(row) ? endsOn(row) : null) },
      by("hidden md:hidden @4xl:table-cell"),
      created("hidden md:hidden @5xl:table-cell"),
    ],
  },
}
const TABS = Object.keys(KINDS) as SafetyTab[]
const endsOn = (row: AdminSuspensionRow) => (row.endsAt ? formatDate(row.endsAt) : "When an admin ends it")

/**
 * Safety → Bans: room bans, hidden profiles and suspensions (admin task 05),
 * picked in Filter, which always has one of them on. Suspensions show only
 * while they run; one ends by itself on its date. See
 * `workspace/docs/admin-safety-tools.md`.
 */
export function AdminSafetyDashboard({ data }: { data: FlowflyDataOf<"bans"> }) {
  const { tab } = data.list
  const kind = KINDS[tab]
  const state = useFlowflyList<SafetyRow>({
    noun: { one: kind.one, many: kind.many },
    rows: data.list.rows,
    nameOf: (row) => row.name,
    read: (id) => loadFlowflyRow("bans", id, tab),
    describeError: getSafetyErrorMessage,
  })
  const ends = deletesOf<SafetyRow>(state, {
    tick: "lift",
    run: async (ids) => {
      const { changed, skipped } = await liftPomodoroSafety(tab, ids)
      return { deleted: changed, skipped }
    },
    label: kind.end.label,
    icon: kind.end.icon,
    ask: kind.end.ask,
    kept: kind.end.kept,
    destructive: false,
    describe: () => kind.end.words,
  })
  const actionsOf = (row: SafetyRow) => [ends.one(row)]

  return (
    <FlowflyList<SafetyRow, SafetySortColumn>
      state={state}
      title={kind.label.replace(/s$/, "")}
      icon={kind.icon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel={kind.search}
      filters={[
        { key: "tab", label: "Show", usual: "bans", another: true, options: TABS.map((value) => ({ value, label: KINDS[value].label })) },
      ]}
      words={["who", "room", "handle", "reason", "by"]}
      main={{ key: "who", label: "Member", cell: (row) => ({ avatar: { name: row.name, email: row.email }, name: row.name, line: row.email }) }}
      columns={kind.columns}
      actions={actionsOf}
      bulk={{ actions: [ends.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind={`safety-${tab}`}
          noun={kind.one}
          avatar={<kind.icon aria-hidden />}
          title={row.name}
          line={row.email}
          status={{ label: kind.status, dot: STATUS_DOT[kind.tone] }}
          defaults={["lift"]}
          actions={actionsOf(row)}
        >
          <Fact icon={<CircleDotIcon />} label="Status" value={kind.status} />
          <PersonFact label="Member" id={"userId" in row ? row.userId : row.id} name={row.name} email={row.email} />
          {isBan(row) ? (
            <>
              <Fact icon={<DoorOpenIcon />} label="Room" value={row.roomName} />
              <Fact icon={<ShieldIcon />} label="By" value={row.bannedByName} />
              <DateFact value={row.createdAt} />
            </>
          ) : isHidden(row) ? (
            <>
              <Fact icon={<AtSignIcon />} label="Handle" value={row.handle && `@${row.handle}`} />
              <Fact icon={<MessageSquareWarningIcon />} label="Reported for" value={row.reportReason} />
              <DateFact value={row.hiddenAt} />
            </>
          ) : (
            <>
              <Fact icon={<MessageSquareWarningIcon />} label="Reason" value={row.reason} />
              <Fact icon={<CalendarOffIcon />} label="Ends" value={endsOn(row)} />
              <Fact icon={<ShieldIcon />} label="By" value={row.suspendedByName} />
              <DateFact value={row.createdAt} />
            </>
          )}
        </FlowflyRecord>
      )}
      empty={kind.empty}
    />
  )
}
