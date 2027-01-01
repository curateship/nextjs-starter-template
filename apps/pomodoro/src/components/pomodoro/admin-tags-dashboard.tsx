import { ListChecksIcon, TagIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import type { RecordAction } from "@/components/shared/record-footer"
import { getPomodoroAdminErrorMessage } from "@/lib/api/pomodoro/admin"
import { deletePomodoroTags, type AdminTagRow } from "@/lib/api/pomodoro/admin-uploads-tags"
import { plural } from "@/lib/format/plural"
import type { TagSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

/**
 * Tasks → Tags: every tag a member made for their tasks (admin task 06, part
 * 4). Not the background and sound tags. See `workspace/docs/tasks.md`.
 */
export function AdminTagsDashboard({ data }: { data: FlowflyDataOf<"tags"> }) {
  const go = useFlowflyGo()
  const state = useFlowflyList<AdminTagRow>({
    noun: { one: "tag", many: "tags" },
    rows: data.list.rows,
    nameOf: (row) => row.name,
    read: (id) => loadFlowflyRow("tags", id),
    describeError: getPomodoroAdminErrorMessage,
  })
  const deletes = deletesOf(state, {
    run: deletePomodoroTags,
    describe: (rows, count) => {
      const tagged = rows.reduce((sum, row) => sum + row.taskCount, 0)
      return [
        tagged
          ? `${tagged.toLocaleString()} ${plural(tagged, "task loses", "tasks lose")} the label. The tasks themselves stay.`
          : rows.length === count
            ? `No task uses ${plural(count, "it", "them")}.`
            : "Tasks lose the label and stay.",
        `Focus reports stop offering ${plural(count, "it", "them")} as a filter. The owner is not told.`,
        "This can't be undone.",
      ].join(" ")
    },
  })
  const actionsOf = (row: AdminTagRow): RecordAction[] => [
    { tick: "tasks", label: "Their tasks", short: "Tasks", icon: ListChecksIcon, act: () => go("tasks", { user: row.userId }) },
    deletes.one(row),
  ]

  return (
    <FlowflyList<AdminTagRow, TagSortColumn>
      state={state}
      title="Tag"
      icon={TagIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search tags by name, owner or email"
      narrowed={onlyPerson(state.search.user, state.rows[0]?.ownerName)}
      words={["name", "owner"]}
      main={{ key: "name", label: "Tag", cell: (row) => ({ name: row.name }) }}
      columns={[
        {
          key: "owner",
          label: "Owner",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <MemberName id={row.userId} name={row.ownerName} email={row.ownerEmail} />,
        },
        { key: "tasks", label: "Tasks", cell: (row) => row.taskCount.toLocaleString() },
        { key: "created", label: "Created", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      rowIcons={["tasks"]}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="tag"
          noun="tag"
          avatar={<TagIcon aria-hidden />}
          title={row.name}
          line={row.ownerName}
          defaults={["tasks"]}
          actions={actionsOf(row)}
        >
          <PersonFact label="Owner" id={row.userId} name={row.ownerName} email={row.ownerEmail} />
          <Fact icon={<ListChecksIcon />} label="Tasks" value={row.taskCount.toLocaleString()} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No tags yet."
    />
  )
}
