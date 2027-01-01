import { ShieldOffIcon, UserXIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { AdminMemberRecord } from "@/components/pomodoro/admin-member-record"
import { FlowflyList, onlyPerson, useFlowflyList, type FlowflyFilter } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { getAdminSocialErrorMessage, type AdminBlockRow, type AdminMostBlockedRow } from "@/lib/api/pomodoro/admin-social"
import type { BlockSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

const SHOW: FlowflyFilter = {
  key: "tab",
  label: "Show",
  usual: "blocks",
  another: true,
  options: [
    { value: "blocks", label: "Every block" },
    { value: "most", label: "Most blocked" },
  ],
}

type BlocksData = FlowflyDataOf<"blocks">

/**
 * Safety → Blocks: who blocked whom (admin task 06, part 9), or the accounts
 * blocked the most, picked in Filter. It can only be read: a block is a private
 * choice between members. See `workspace/docs/admin-members.md`.
 */
export function AdminBlocksDashboard({ data }: { data: BlocksData }) {
  const { list, pageSize } = data
  return list.tab === "most" ? (
    <MostBlocked key="most" rows={list.rows} total={list.total} pageSize={pageSize} />
  ) : (
    <EveryBlock key="blocks" rows={list.rows} total={list.total} pageSize={pageSize} />
  )
}

type ListOf<Row> = { rows: Row[]; total: number; pageSize: number }

function EveryBlock({ rows, total, pageSize }: ListOf<AdminBlockRow>) {
  const state = useFlowflyList<AdminBlockRow>({
    noun: { one: "block", many: "blocks" },
    rows,
    nameOf: (row) => `${row.blockerName} blocking ${row.blockedName}`,
    read: async (id) => (await loadFlowflyRow("blocks", id, "blocks")) as AdminBlockRow | null,
    describeError: getAdminSocialErrorMessage,
  })
  const person = state.search.user
  const onlyName = rows.flatMap((row) => (row.blockerId === person ? row.blockerName : row.blockedId === person ? row.blockedName : []))[0]

  return (
    <FlowflyList<AdminBlockRow, BlockSortColumn>
      state={state}
      title="Block"
      icon={ShieldOffIcon}
      total={total}
      pageSize={pageSize}
      searchLabel="Search blocks by either person"
      filters={[SHOW]}
      narrowed={onlyPerson(person, onlyName)}
      words={["blocker", "blocked"]}
      main={{
        key: "blocker",
        label: "Who blocked",
        cell: (row) => ({ avatar: { name: row.blockerName, email: row.blockerEmail }, name: row.blockerName }),
      }}
      columns={[
        { key: "blocked", label: "Whom", cell: (row) => <MemberName id={row.blockedId} name={row.blockedName} /> },
        { key: "created", label: "Created", className: "hidden md:hidden @2xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="block"
          noun="block"
          avatar={<UserXIcon aria-hidden />}
          title={`${row.blockerName} blocked ${row.blockedName}`}
          line="A private choice between members"
          actions={[]}
        >
          <PersonFact label="Who blocked" id={row.blockerId} name={row.blockerName} email={row.blockerEmail} />
          <PersonFact icon={<UserXIcon />} label="Whom" id={row.blockedId} name={row.blockedName} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No blocks yet."
    />
  )
}

/** The accounts the most people have blocked. A row opens the member. */
function MostBlocked({ rows, total, pageSize }: ListOf<AdminMostBlockedRow>) {
  const state = useFlowflyList<AdminMostBlockedRow>({
    noun: { one: "blocked member", many: "blocked members" },
    rows,
    nameOf: (row) => row.name,
    read: async (id) => (await loadFlowflyRow("blocks", id, "most")) as AdminMostBlockedRow | null,
    describeError: getAdminSocialErrorMessage,
  })
  const person = state.search.user

  return (
    <FlowflyList<AdminMostBlockedRow, BlockSortColumn>
      state={state}
      title="Member"
      icon={ShieldOffIcon}
      total={total}
      pageSize={pageSize}
      searchLabel="Search blocked members by name or email"
      filters={[SHOW]}
      narrowed={onlyPerson(person, rows.find((row) => row.id === person)?.name)}
      words={["blocked"]}
      main={{ key: "blocked", label: "Member", cell: (row) => ({ avatar: { name: row.name, email: row.email }, name: row.name }) }}
      columns={[
        { key: "count", label: "Blocked by", cell: (row) => `${row.blocks.toLocaleString()} ${row.blocks === 1 ? "person" : "people"}` },
        { key: "last", label: "Last blocked", className: "hidden md:hidden @2xl:table-cell", cell: (row) => <DayOf value={row.lastBlockedAt} /> },
      ]}
      record={(row) => <AdminMemberRecord key={row.id} userId={row.id} />}
      empty="No blocks yet."
    />
  )
}
