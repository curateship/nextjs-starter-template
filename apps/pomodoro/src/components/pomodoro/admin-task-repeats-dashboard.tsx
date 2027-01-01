import { FolderIcon, Repeat2Icon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { deletePomodoroTaskRepeats, getPomodoroAdminErrorMessage, type AdminTaskRepeatRow } from "@/lib/api/pomodoro/admin"
import type { TaskRepeatSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { describeWeekdaySet } from "@/lib/pomodoro/task-repeats"

/**
 * Tasks → Repeating tasks: every repeating task rule. A rule puts a fresh
 * task on the member's list on each of its days, so deleting today's task
 * alone does not stop tomorrow's.
 */
export function AdminTaskRepeatsDashboard({ data }: { data: FlowflyDataOf<"repeats"> }) {
  const state = useFlowflyList<AdminTaskRepeatRow>({
    noun: { one: "repeating task", many: "repeating tasks" },
    rows: data.list.rows,
    nameOf: (row) => row.title,
    read: (id) => loadFlowflyRow("repeats", id),
    describeError: getPomodoroAdminErrorMessage,
  })
  const deletes = deletesOf(state, {
    run: deletePomodoroTaskRepeats,
    label: "Stop repeating",
    describe: (_rows, count) =>
      `No new copies will be added to ${count === 1 ? "the member's" : "anyone's"} task list. Tasks already made stay, and so does the focus time spent on them. This can't be undone.`,
  })
  const actionsOf = (row: AdminTaskRepeatRow) => [deletes.one(row)]

  return (
    <FlowflyList<AdminTaskRepeatRow, TaskRepeatSortColumn>
      state={state}
      title="Repeating task"
      icon={Repeat2Icon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search repeating tasks by name, member or email"
      narrowed={onlyPerson(state.search.user, state.rows[0]?.userName)}
      words={["title", "person"]}
      main={{
        key: "title",
        label: "Repeating task",
        cell: (row) => ({
          name: row.title,
          line: [`Repeats ${describeWeekdaySet(row.weekdays)}`, row.projectName].filter(Boolean).join(" · "),
        }),
      }}
      columns={[
        {
          key: "person",
          label: "Member",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <MemberName id={row.userId} name={row.userName} email={row.userEmail} />,
        },
        { key: "created", label: "Created", className: "hidden md:hidden @2xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="repeat"
          noun="repeating task"
          avatar={<Repeat2Icon aria-hidden />}
          title={row.title}
          line={row.userName}
          defaults={["delete"]}
          actions={actionsOf(row)}
        >
          <PersonFact label="Member" id={row.userId} name={row.userName} email={row.userEmail} />
          <Fact icon={<Repeat2Icon />} label="Repeats" value={describeWeekdaySet(row.weekdays)} />
          <Fact icon={<FolderIcon />} label="Project" value={row.projectName} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No repeating tasks yet."
    />
  )
}
