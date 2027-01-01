import * as React from "react"
import {
  BotIcon,
  CalendarClockIcon,
  CircleDollarSignIcon,
  CpuIcon,
  DoorOpenIcon,
  MessageSquareTextIcon,
  PauseIcon,
  PlayIcon,
  SendIcon,
  TargetIcon,
  TimerIcon,
} from "lucide-react"

import { AdminMemberRecord } from "@/components/pomodoro/admin-member-record"
import { MemberName } from "@/components/pomodoro/admin-member-name"
import { useFlowflyTab } from "@/components/pomodoro/flowfly/flowfly-context"
import { FlowflyList, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { PanelCard } from "@/components/shared/panel-card"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { Switch } from "@/components/ui/switch"
import {
  getSimulatedErrorMessage,
  setSimulatedMembersPaused,
  type ScheduleHour,
  type SimulatedLineRow,
  type SimulatedWatchRow,
} from "@/lib/api/pomodoro/admin-simulated"
import { formatClockTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import type { LineSortColumn, ScheduleSortColumn, SimulatedSort } from "@/lib/pomodoro/admin-lists"
import { sortOf } from "@/lib/pomodoro/flowfly-search"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"

/**
 * The made-up members' three lists under Members (live activity task 05, Parts
 * 2 to 4): every account with its pause switch, today's plan before it runs,
 * and every line they said with the brief behind it. What they did today and
 * what the chat cost is on Overview. See "Your controls" in
 * `workspace/docs/made-up-members.md`.
 */

type Member = SimulatedWatchRow & { id: string }
const withId = (row: SimulatedWatchRow): Member => ({ ...row, id: row.userId })

/** Members → Made-up members. A row opens the member. */
export function MadeUpMembers({ data }: { data: FlowflyDataOf<"madeup"> }) {
  const state = useFlowflyList<Member>({
    noun: { one: "made-up member", many: "made-up members" },
    rows: data.list.rows.map(withId),
    nameOf: (row) => row.name,
    read: async (id) => {
      const row = await loadFlowflyRow("madeup", id)
      return row && withId(row)
    },
    describeError: getSimulatedErrorMessage,
  })
  const { list, work } = state
  const setPaused = async (ids: readonly string[], paused: boolean) => {
    await setSimulatedMembersPaused([...ids], paused)
    return { done: [...ids], same: [], kept: [] }
  }
  const actionsOf = (row: Member): RecordAction[] => [
    {
      tick: "pause",
      label: row.pausedAt ? "Unpause" : "Pause",
      icon: row.pausedAt ? PlayIcon : PauseIcon,
      act: () => work.act(row.id, () => setPaused([row.id], !row.pausedAt)),
    },
  ]

  return (
    <FlowflyList<Member, SimulatedSort>
      state={state}
      title="Member"
      icon={BotIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search made-up members by name or handle"
      filters={[
        {
          key: "tab",
          label: "Show",
          usual: "today",
          options: [
            { value: "today", label: "Busy today" },
            { value: "paused", label: "Paused" },
            { value: "all", label: "Any" },
          ],
        },
      ]}
      words={["name", "where", "room", "paused"]}
      main={{
        key: "name",
        label: "Member",
        cell: (row) => ({ avatar: { name: row.name, email: "" }, name: row.name, line: row.handle ? `@${row.handle}` : undefined }),
      }}
      columns={[
        {
          key: "where",
          label: "Local time",
          className: "hidden md:hidden @4xl:table-cell",
          cell: (row) => (
            <>
              <span className="block">{localTime(row.timezone) ?? <NoneCell />}</span>
              <span className="block max-w-40 truncate text-xs text-muted-foreground">{row.timezone}</span>
            </>
          ),
        },
        { key: "hours", label: "Focus today", className: "md:hidden @lg:table-cell", cell: (row) => formatFocusTime(row.todaySeconds) },
        {
          key: "room",
          label: "Room",
          className: "hidden md:hidden @5xl:table-cell",
          cell: (row) => (row.roomName ? <span className="block max-w-48 truncate">{row.roomName}</span> : <NoneCell />),
        },
        {
          key: "lines",
          label: "Lines today",
          className: "hidden md:hidden @3xl:table-cell",
          cell: (row) => (row.linesToday ? `${row.linesToday.toLocaleString()} · ${formatCents(row.centsToday)}` : <NoneCell />),
        },
        {
          key: "paused",
          label: "Paused",
          cell: (row) => (
            <Switch
              checked={Boolean(row.pausedAt)}
              aria-label={row.pausedAt ? `Unpause ${row.name}` : `Pause ${row.name}`}
              onClick={(event) => event.stopPropagation()}
              onCheckedChange={(paused) => work.act(row.id, () => setPaused([row.id], paused))}
            />
          ),
        },
      ]}
      actions={actionsOf}
      bulk={{
        actions: [
          { tick: "pause", label: "Pause", icon: PauseIcon, act: () => list.change(() => setPaused(list.ticked, true)) },
          { tick: "unpause", label: "Unpause", icon: PlayIcon, act: () => list.change(() => setPaused(list.ticked, false)) },
        ],
      }}
      record={(row) => <AdminMemberRecord key={`${row.id}-${row.pausedAt ? "paused" : "on"}`} userId={row.id} />}
      empty={
        state.search.tab === "all" ? "No made-up members yet." : state.search.tab === "paused" ? "Nobody is paused." : "None of them has been busy today yet."
      }
    />
  )
}

type Hour = ScheduleHour & { id: string }

/** The plan is read again this often while it shows. */
const SCHEDULE_REFRESH_MS = 60_000

/**
 * Members → Made-up schedule: each hour of the next 24, who starts a focus and
 * which rooms open, in the reader's own time.
 */
export function MadeUpSchedule({ data }: { data: FlowflyDataOf<"schedule"> }) {
  const { search, onChanged } = useFlowflyTab()
  const refresh = React.useRef(onChanged)
  React.useEffect(() => {
    refresh.current = onChanged
  })
  React.useEffect(() => {
    const timer = setInterval(() => void refresh.current(), SCHEDULE_REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  const order = sortOf("schedule", search)
  const rows = React.useMemo(() => {
    const by: Record<ScheduleSortColumn, (hour: ScheduleHour) => number> = {
      hour: (hour) => Date.parse(hour.startsAt),
      focusing: (hour) => hour.focusing.length,
      rooms: (hour) => hour.rooms.length,
    }
    const value = by[order.sort as ScheduleSortColumn] ?? by.hour
    const way = order.direction === "asc" ? 1 : -1
    return data
      .map((hour): Hour => ({ ...hour, id: hour.startsAt }))
      .sort((a, b) => (value(a) - value(b)) * way || by.hour(a) - by.hour(b))
  }, [data, order.sort, order.direction])
  const state = useFlowflyList<Hour>({
    noun: { one: "hour", many: "hours" },
    rows,
    nameOf: (hour) => formatClockTime(hour.startsAt),
    describeError: getSimulatedErrorMessage,
  })

  return (
    <FlowflyList<Hour, ScheduleSortColumn>
      state={state}
      title="Hour"
      icon={CalendarClockIcon}
      searchLabel={null}
      words={["hour"]}
      main={{ key: "hour", label: "Hour", cell: (hour) => ({ name: formatClockTime(hour.startsAt) }) }}
      columns={[
        {
          key: "focusing",
          label: "Starting a focus",
          cell: (hour) =>
            hour.focusing.length ? (
              <span className="block max-w-xl truncate">
                {hour.focusing.length.toLocaleString()}: {hour.focusing.map((person) => person.name).join(", ")}
              </span>
            ) : (
              <NoneCell />
            ),
        },
        {
          key: "rooms",
          label: "Rooms opening",
          className: "hidden md:hidden @3xl:table-cell",
          cell: (hour) =>
            hour.rooms.length ? (
              <span className="block max-w-72 truncate">
                {hour.rooms.map((room) => `${room.name}${room.weekly ? ", weekly" : ""}`).join("; ")}
              </span>
            ) : (
              <NoneCell />
            ),
        },
      ]}
      record={(hour) => (
        <FlowflyRecord
          key={hour.id}
          kind="madeup-hour"
          noun="hour"
          avatar={<CalendarClockIcon aria-hidden />}
          title={formatClockTime(hour.startsAt)}
          line={`${hour.focusing.length.toLocaleString()} ${plural(hour.focusing.length, "focus start", "focus starts")}, ${hour.rooms.length.toLocaleString()} ${plural(hour.rooms.length, "room", "rooms")}`}
          actions={[]}
          cards={
            <PanelCard storageId="pomodoro-flowfly-madeup-hour" icon={<BotIcon />} title="Who and where">
              {hour.focusing.length || hour.rooms.length ? (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 text-sm">
                  {hour.focusing.map((person) => (
                    <li key={person.userId}>
                      <MemberName id={person.userId} name={person.name} className="max-w-full" />
                    </li>
                  ))}
                  {hour.rooms.map((room) => (
                    <li key={`${room.name}-${room.host}`} className="truncate text-muted-foreground">
                      {room.name}
                      {room.weekly ? ", weekly" : ""} ({room.host})
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nobody and no room in this hour.</p>
              )}
            </PanelCard>
          }
        >
          <Fact
            icon={<TimerIcon />}
            label="Starting a focus"
            value={hour.focusing.length.toLocaleString()}
            tip="Each person counts once an hour."
          />
          <Fact
            icon={<DoorOpenIcon />}
            label="Rooms opening"
            value={hour.rooms.length.toLocaleString()}
            tip="Rooms opened to keep Open to join full depend on the moment, so they are not in the plan."
          />
        </FlowflyRecord>
      )}
      empty="Nothing planned yet for the next 24 hours."
    />
  )
}

const KIND_LABELS: Record<string, string> = {
  open: "Room opens",
  focus: "Before a focus",
  break: "Break starts",
  greet: "Hello to somebody real",
  reply: "Reply",
  mention: "Answer to an @",
  exchange: "Break chat",
  leave: "Goodbye",
  arrive: "Hello in a real room",
  welcome: "Hello back to somebody real",
  ask: "Question after a hello",
  reaction: "Reaction",
}
const kindOf = (row: SimulatedLineRow) => KIND_LABELS[row.kind] ?? row.kind
const said = (row: SimulatedLineRow) => row.body ?? (row.source === "ai" ? "No line came back" : "Nothing passed the checks")

/**
 * Members → Made-up chat lines: every line attempt, newest first, kept 30
 * days. A line opens with the brief the AI was sent, so a bad line is traced
 * to the setting that produced it.
 */
export function MadeUpLines({ data }: { data: FlowflyDataOf<"lines"> }) {
  const state = useFlowflyList<SimulatedLineRow>({
    noun: { one: "line", many: "lines" },
    rows: data.list.rows,
    nameOf: (row) => `the line from ${row.name}`,
    read: (id) => loadFlowflyRow("lines", id),
    describeError: getSimulatedErrorMessage,
  })

  return (
    <FlowflyList<SimulatedLineRow, LineSortColumn>
      state={state}
      title="Line"
      icon={MessageSquareTextIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel={null}
      words={["line", "who"]}
      main={{
        key: "line",
        label: "Line",
        cell: (row) => ({
          name: said(row),
          line: `${kindOf(row)}${row.sent ? "" : row.rejectedReason ? `, not sent: ${row.rejectedReason}` : ", not sent"}`,
        }),
      }}
      columns={[
        {
          key: "who",
          label: "Who",
          className: "hidden md:hidden @xl:table-cell",
          cell: (row) => <MemberName id={row.userId} name={row.name} className="max-w-40" />,
        },
        { key: "when", label: "Created", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
        { key: "cost", label: "Cost", cell: (row) => formatCents(row.costCents) },
      ]}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="madeup-line"
          noun="line"
          avatar={<MessageSquareTextIcon aria-hidden />}
          title={said(row)}
          line={`${row.name} · ${row.roomName ?? "A closed room"}`}
          status={{ label: row.sent ? "Sent" : "Not sent", dot: STATUS_DOT[row.sent ? "live" : "quiet"] }}
          actions={[]}
          cards={
            <PanelCard storageId="pomodoro-flowfly-madeup-brief" icon={<BotIcon />} title="The brief">
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">{row.brief ?? "A fixed line: no brief was sent."}</p>
            </PanelCard>
          }
        >
          <PersonFact label="Who" id={row.userId} name={row.name} />
          <Fact icon={<DoorOpenIcon />} label="Room" value={row.roomName ?? "A closed room"} />
          <Fact icon={<TargetIcon />} label="What for" value={kindOf(row)} />
          <Fact icon={<CpuIcon />} label="Source" value={row.source === "ai" ? (row.model ?? "AI") : "Fixed line"} />
          <Fact icon={<CircleDollarSignIcon />} label="Cost" value={formatCents(row.costCents)} />
          <Fact icon={<SendIcon />} label="Sent" value={row.sent ? "Yes" : row.rejectedReason ? `No: ${row.rejectedReason}` : "No"} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      // Lines only reach a room once Preview was clicked in How they sound.
      empty="No lines yet. The rooms stay quiet until Preview has been clicked in the setting How they sound."
    />
  )
}

/** Cents with the fractions kept while under one, since a line costs about a twentieth of one. */
function formatCents(cents: number) {
  if (cents === 0) return "0¢"
  return cents < 1 ? `${cents.toFixed(2)}¢` : `${Math.round(cents)}¢`
}

function localTime(timezone: string) {
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(new Date())
  } catch {
    return null
  }
}
