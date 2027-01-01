import { UserIcon, UsersIcon, UsersRoundIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { PanelCard } from "@/components/shared/panel-card"
import type { RecordAction } from "@/components/shared/record-footer"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { deletePomodoroGroups, getAdminSocialErrorMessage, loadPomodoroGroup, type AdminGroupRow } from "@/lib/api/pomodoro/admin-social"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import type { GroupSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

/**
 * Social → Groups: every private focus group (admin task 06, part 11), who
 * owns it and who is in it. Deleting one tells everybody who was in it. See
 * `workspace/docs/admin-members.md`.
 */
export function AdminGroupsDashboard({ data }: { data: FlowflyDataOf<"groups"> }) {
  const state = useFlowflyList<AdminGroupRow>({
    noun: { one: "group", many: "groups" },
    rows: data.list.rows,
    nameOf: (row) => row.name,
    read: (id) => loadFlowflyRow("groups", id),
    describeError: getAdminSocialErrorMessage,
  })
  const { search } = state
  const deletes = deletesOf(state, {
    run: deletePomodoroGroups,
    describe: (rows, count) => {
      const people = rows.reduce((sum, row) => sum + row.memberCount, 0)
      const told =
        rows.length === count
          ? `${people.toLocaleString()} ${plural(people, "person is", "people are")} in ${plural(count, "it", "them")}, and each is told in the bell that the group was deleted.`
          : "Everybody in them is told in the bell that the group was deleted."
      return `${told} Their focus time and the global leaderboard are untouched. This can't be undone.`
    },
  })
  const actionsOf = (row: AdminGroupRow) => [deletes.one(row)]

  return (
    <FlowflyList<AdminGroupRow, GroupSortColumn>
      state={state}
      title="Group"
      icon={UsersIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search groups by name or owner"
      narrowed={onlyPerson(search.user, state.rows.find((row) => row.ownerId === search.user)?.ownerName)}
      words={["name", "owner"]}
      main={{ key: "name", label: "Group", cell: (row) => ({ name: row.name }) }}
      columns={[
        {
          key: "owner",
          label: "Owner",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <MemberName id={row.ownerId} name={row.ownerName} />,
        },
        { key: "members", label: "Members", cell: (row) => row.memberCount.toLocaleString() },
        { key: "created", label: "Created", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => <GroupRecord key={row.id} row={row} actions={actionsOf(row)} />}
      empty="No groups yet."
    />
  )
}

/** One group on the right: its owner and when it was made, then who is in it, owner first. */
function GroupRecord({ row, actions }: { row: AdminGroupRow; actions: RecordAction[] }) {
  const read = useLoad(() => loadPomodoroGroup(row.id), getAdminSocialErrorMessage, { keys: [row.id] })
  return (
    <FlowflyRecord
      kind="group"
      noun="group"
      avatar={<UsersIcon aria-hidden />}
      title={row.name}
      line={`Owned by ${row.ownerName}`}
      defaults={["delete"]}
      actions={actions}
      cards={
        <PanelCard storageId="pomodoro-flowfly-group-members" icon={<UsersRoundIcon />} title="Members" meta="Owner first">
          {read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} />
          ) : !read.data ? (
            <LoadingRow label="Loading the members…" />
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {read.data.members.map((member) => (
                <li key={member.userId} className="grid min-w-0 gap-0.5 text-sm">
                  <MemberName id={member.userId} name={member.name} email={member.email} className="max-w-full" />
                  <span className="truncate pl-6.5 text-xs text-muted-foreground">
                    {member.userId === row.ownerId ? "Owner · " : ""}
                    Joined {formatDate(member.joinedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      }
    >
      <PersonFact icon={<UserIcon />} label="Owner" id={row.ownerId} name={row.ownerName} />
      <Fact icon={<UsersRoundIcon />} label="Members" value={row.memberCount.toLocaleString()} />
      <DateFact value={row.createdAt} />
    </FlowflyRecord>
  )
}
