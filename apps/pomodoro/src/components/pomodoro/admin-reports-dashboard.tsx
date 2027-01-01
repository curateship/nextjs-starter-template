import { CheckIcon, EyeIcon, EyeOffIcon, FlagIcon, RotateCcwIcon, XIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import {
  describeReportDeletion,
  reportActions,
  reportReason,
  ReportRecord,
  reportStatus,
  reportSubject,
  reportTone,
  type Decision,
} from "@/components/pomodoro/flowfly/report-record"
import { StatusLabel } from "@/components/shared/status-label"
import {
  deletePomodoroReports,
  getPomodoroAdminErrorMessage,
  hidePomodoroProfiles,
  reviewPomodoroReports,
  type AdminReportRow,
} from "@/lib/api/pomodoro/admin"
import type { BulkChange } from "@/lib/bulk-change"
import { formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { REPORT_STATUS_LABELS, type ReportSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { usualReportStatus } from "@/lib/pomodoro/flowfly-search"

/** Decides these. Another admin may have been first, which each refusal says. */
export async function decideReports(ids: readonly string[], decision: Decision): Promise<BulkChange> {
  const { reviewed, skipped } = await reviewPomodoroReports([...ids], decision)
  return { done: reviewed, same: [], kept: skipped.map((id) => ({ id, reason: "another admin decided it first, or it is gone" })) }
}

/**
 * Safety → Reports: a member reports a message, a profile, a shared file or a
 * group; here an admin reads it and decides. It opens on the undecided ones,
 * and on every one for a single person.
 *
 * A reported message is shown as it was written, even one the host has
 * deleted: the body stays in `room_messages` for exactly this reason.
 */
export function AdminReportsDashboard({ data }: { data: FlowflyDataOf<"reports"> }) {
  const go = useFlowflyGo()
  const state = useFlowflyList<AdminReportRow>({
    noun: { one: "report", many: "reports" },
    rows: data.list.rows,
    nameOf: (row) => `the report about ${reportSubject(row)}`,
    read: (id) => loadFlowflyRow("reports", id),
    describeError: getPomodoroAdminErrorMessage,
  })
  const { list, work, search } = state
  const usual = usualReportStatus(search)
  const status = search.status ?? usual
  const person = search.person as string | undefined

  const deletes = deletesOf(state, { run: deletePomodoroReports, label: "Delete report", ask: (names) => `Delete ${names}?`, describe: (_rows, count) => describeReportDeletion(count) })
  /** One that no longer fits the Status picked leaves the list, and the next one opens. */
  const decide = (ids: readonly string[], decision: Decision) =>
    void work.run(() => list.changeMany(ids, () => decideReports(ids, decision), { leave: status !== "all" && status !== decision }))
  const actionsOf = (row: AdminReportRow) =>
    reportActions(row, {
      decide: (decision) => decide([row.id], decision),
      act: (job) => work.act(row.id, job),
      onDone: () => work.refresh(),
      go,
      remove: deletes.one(row),
    })

  const ticked = state.rowsOf(list.ticked)
  const profiles = ticked.filter((row) => row.kind === "profile").map((row) => row.id)
  const these = `${profiles.length.toLocaleString()} ${plural(profiles.length, "profile", "profiles")}`
  const setHidden = async (hidden: boolean): Promise<BulkChange> => {
    const { changed, skipped } = await hidePomodoroProfiles(profiles, hidden)
    return { done: changed, same: skipped, kept: [] }
  }

  return (
    <FlowflyList<AdminReportRow, ReportSortColumn>
      state={state}
      title="Report"
      icon={FlagIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search reports by reason, room or reporter"
      filters={[
        {
          key: "status",
          label: "Status",
          usual,
          options: [...Object.entries(REPORT_STATUS_LABELS).map(([value, label]) => ({ value, label })), { value: "all", label: "Any" }],
        },
      ]}
      narrowed={onlyPerson(
        person,
        state.rows.find((row) => row.subjectUserId === person)?.subjectName ?? state.rows.find((row) => row.reporterUserId === person)?.reporterName,
        "person"
      )}
      words={["context", "room", "reporter", "status"]}
      main={{
        key: "context",
        label: "What was reported",
        cell: (row) => ({
          name: reportReason(row.kind, row.reason),
          line: row.kind === "profile" && row.reportedHiddenAt ? "Profile hidden" : undefined,
          narrow: reportSubject(row),
        }),
      }}
      columns={[
        {
          key: "room",
          label: "Where",
          className: "hidden max-w-44 md:hidden @4xl:table-cell",
          cell: (row) => <span className="block truncate">{reportSubject(row)}</span>,
        },
        {
          key: "reporter",
          label: "Reported by",
          className: "hidden md:hidden @5xl:table-cell",
          cell: (row) => <MemberName id={row.reporterUserId} name={row.reporterName ?? "Signed-out reader"} email={row.reporterEmail} />,
        },
        { key: "status", label: "Status", className: "md:hidden @lg:table-cell", cell: (row) => <StatusLabel tone={reportTone(row.status)}>{reportStatus(row.status)}</StatusLabel> },
        { key: "created", label: "Created", className: "hidden md:hidden @6xl:table-cell", cell: (row) => formatDateTime(row.createdAt) },
      ]}
      actions={actionsOf}
      rowIcons={["resolve", "dismiss"]}
      bulk={{
        actions: [
          { tick: "resolve", label: "Resolve", icon: CheckIcon, act: () => decide(list.ticked, "resolved") },
          { tick: "dismiss", label: "Dismiss", icon: XIcon, act: () => decide(list.ticked, "dismissed") },
          { tick: "reopen", label: "Reopen", icon: RotateCcwIcon, act: () => decide(list.ticked, "pending") },
          // Hiding means nothing for a message, so it is offered only over profiles.
          ...(profiles.length
            ? [
                { tick: "hide", label: `Hide ${these}`, icon: EyeOffIcon, act: () => list.change(() => setHidden(true)) },
                { tick: "show", label: `Show ${these} again`, icon: EyeIcon, act: () => list.change(() => setHidden(false)) },
              ]
            : []),
          deletes.ticked(),
        ],
      }}
      record={(row) => <ReportRecord key={row.id} row={row} actions={actionsOf(row)} />}
      empty={usual === "pending" && !search.status ? "Nothing to decide right now." : "No reports yet."}
    />
  )
}
