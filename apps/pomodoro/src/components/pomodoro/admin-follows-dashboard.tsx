import { PartyPopperIcon, UserIcon, UserPlusIcon, UsersRoundIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { deletePomodoroFollows, getAdminSocialErrorMessage, type AdminCheerRow, type AdminFollowRow } from "@/lib/api/pomodoro/admin-social"
import type { FollowSortColumn } from "@/lib/pomodoro/admin-lists"
import { findCheer } from "@/lib/pomodoro/cheers"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

const cheerName = (row: AdminCheerRow) => findCheer(row.cheerId)?.label ?? row.cheerId

/** Social → Follows: who follows whom (admin task 06, part 8). Nobody is told of a delete, the same as an unfollow. */
export function AdminFollowsDashboard({ data }: { data: FlowflyDataOf<"follows"> }) {
  const state = useFlowflyList<AdminFollowRow>({
    noun: { one: "follow", many: "follows" },
    rows: data.list.rows as AdminFollowRow[],
    nameOf: (row) => `${row.followerName} following ${row.followedName}`,
    read: async (id) => (await loadFlowflyRow("follows", id)) as AdminFollowRow | null,
    describeError: getAdminSocialErrorMessage,
  })
  const { user } = state.search
  const one = state.rows.find((row) => row.followerId === user || row.followedId === user)
  const deletes = deletesOf(state, {
    run: (ids) => deletePomodoroFollows("follows", ids),
    describe: (_rows, count) =>
      `${count === 1 ? "They stop" : "Each of them stops"} following, the same as an unfollow, and nobody is told. They can follow again. This can't be undone.`,
  })
  const actionsOf = (row: AdminFollowRow) => [deletes.one(row)]

  return (
    <FlowflyList<AdminFollowRow, FollowSortColumn>
      state={state}
      title="Follow"
      icon={UserPlusIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search follows by either person"
      narrowed={onlyPerson(user, one && (one.followerId === user ? one.followerName : one.followedName))}
      words={["from", "to"]}
      main={{
        key: "from",
        label: "Follower",
        cell: (row) => ({ avatar: { name: row.followerName, email: row.followerEmail }, name: row.followerName }),
      }}
      columns={[
        {
          key: "to",
          label: "Who they follow",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => <MemberName id={row.followedId} name={row.followedName} />,
        },
        {
          key: "most",
          label: "They follow in all",
          className: "hidden md:hidden @4xl:table-cell",
          cell: (row) => row.followerFollows.toLocaleString(),
        },
        { key: "created", label: "Created", className: "hidden md:hidden @5xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="follow"
          noun="follow"
          avatar={<UserPlusIcon aria-hidden />}
          title={`${row.followerName} follows ${row.followedName}`}
          defaults={["delete"]}
          actions={actionsOf(row)}
        >
          <PersonFact label="Follower" id={row.followerId} name={row.followerName} email={row.followerEmail} />
          <PersonFact icon={<UserPlusIcon />} label="Follows" id={row.followedId} name={row.followedName} />
          <Fact icon={<UsersRoundIcon />} label="They follow in all" value={row.followerFollows.toLocaleString()} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No follows yet."
    />
  )
}

/** Social → Cheers: who cheered whom, and with what. */
export function AdminCheersDashboard({ data }: { data: FlowflyDataOf<"cheers"> }) {
  const state = useFlowflyList<AdminCheerRow>({
    noun: { one: "cheer", many: "cheers" },
    rows: data.list.rows as AdminCheerRow[],
    nameOf: (row) => `the cheer from ${row.fromName} to ${row.toName}`,
    read: async (id) => (await loadFlowflyRow("cheers", id)) as AdminCheerRow | null,
    describeError: getAdminSocialErrorMessage,
  })
  const { user } = state.search
  const one = state.rows.find((row) => row.fromId === user || row.toId === user)
  const deletes = deletesOf(state, {
    run: (ids) => deletePomodoroFollows("cheers", ids),
    describe: (_rows, count) =>
      count === 1
        ? "The cheer comes off the record. The bell notice it sent stays, and nobody is told. This can't be undone."
        : "The cheers come off the record. The bell notice each one sent stays, and nobody is told. This can't be undone.",
  })
  const actionsOf = (row: AdminCheerRow) => [deletes.one(row)]

  return (
    <FlowflyList<AdminCheerRow, FollowSortColumn>
      state={state}
      title="Cheer"
      icon={PartyPopperIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search cheers by either person"
      narrowed={onlyPerson(user, one && (one.fromId === user ? one.fromName : one.toName))}
      words={["from", "to", "cheer"]}
      main={{ key: "from", label: "From", cell: (row) => ({ avatar: { name: row.fromName, email: row.fromEmail }, name: row.fromName }) }}
      columns={[
        {
          key: "to",
          label: "To",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => <MemberName id={row.toId} name={row.toName} />,
        },
        { key: "cheer", label: "Cheer", className: "hidden md:hidden @4xl:table-cell", cell: cheerName },
        { key: "created", label: "Created", className: "hidden md:hidden @5xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="cheer"
          noun="cheer"
          avatar={<PartyPopperIcon aria-hidden />}
          title={`${row.fromName} cheered ${row.toName}`}
          defaults={["delete"]}
          actions={actionsOf(row)}
        >
          <PersonFact label="From" id={row.fromId} name={row.fromName} email={row.fromEmail} />
          <PersonFact icon={<UserIcon />} label="To" id={row.toId} name={row.toName} />
          <Fact icon={<PartyPopperIcon />} label="Cheer" value={cheerName(row)} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No cheers yet."
    />
  )
}
