import { CheckIcon, FolderUpIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DayOf } from "@/components/pomodoro/flowfly/flowfly-record"
import { MediaThumb } from "@/components/pomodoro/flowfly/media-preview"
import { approveShares, shareLabel, shareTone, unshareAction, unshareMany } from "@/components/pomodoro/flowfly/share-actions"
import { describeUploadDeletion, uploadActions, uploadKind, uploadLine, UploadRecord } from "@/components/pomodoro/flowfly/upload-record"
import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { deletePomodoroUploads, getMemberFilesErrorMessage, type AdminUploadRow } from "@/lib/api/pomodoro/admin-uploads-tags"
import type { UploadSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { formatBytes } from "@/lib/pomodoro/media-limits"

type Row = AdminUploadRow & { id: string }
const withId = (row: AdminUploadRow): Row => ({ ...row, id: row.mediaId })

/**
 * Library → Member uploads: every background and sound a member uploaded or
 * had made by AI (admin task 06, part 3). A share waiting for its check is
 * approved here or on Needs you. See `workspace/docs/own-media-uploads.md`.
 */
export function AdminUploadsDashboard({ data }: { data: FlowflyDataOf<"uploads"> }) {
  const go = useFlowflyGo()
  const state = useFlowflyList<Row>({
    noun: { one: "upload", many: "uploads" },
    rows: data.list.rows.map(withId),
    nameOf: (row) => row.name,
    read: async (id) => {
      const row = await loadFlowflyRow("uploads", id)
      return row && withId(row)
    },
    describeError: getMemberFilesErrorMessage,
  })
  const { list, work, search } = state
  const deletes = deletesOf(state, { run: deletePomodoroUploads, describe: describeUploadDeletion })
  // Under "Waiting for a check" an approved file leaves the list.
  const leave = search.sharing === "waiting"
  const approve = (ids: readonly string[]) => void work.run(() => list.changeMany(ids, () => approveShares(ids), { leave }))
  const actionsOf = (row: Row) =>
    uploadActions(row, {
      approve: () => approve([row.id]),
      act: (job) => work.act(row.id, job),
      onDone: () => work.refresh(),
      go,
      remove: deletes.one(row),
    })

  return (
    <FlowflyList<Row, UploadSortColumn>
      state={state}
      title="Upload"
      icon={FolderUpIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search uploads by owner or file name"
      filters={[
        {
          key: "purpose",
          label: "Type",
          options: [
            { value: "background", label: "Background" },
            { value: "sound", label: "Sound" },
          ],
        },
        {
          key: "sharing",
          label: "Sharing",
          options: [
            { value: "shared", label: "Shared" },
            { value: "waiting", label: "Waiting for a check" },
            { value: "taken_down", label: "Taken off sharing" },
          ],
        },
      ]}
      narrowed={onlyPerson(search.user, state.rows[0]?.ownerName)}
      words={["file", "owner", "used", "sharing"]}
      main={{
        key: "file",
        label: "File",
        cell: (row) => ({ lead: <MediaThumb kind={uploadKind(row)} url={row.url || null} seed={row.id} />, name: row.name, line: uploadLine(row) }),
      }}
      columns={[
        {
          key: "owner",
          label: "Owner",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <MemberName id={row.userId} name={row.ownerName} email={row.ownerEmail} className="max-w-48" />,
        },
        { key: "size", label: "Size", className: "hidden md:hidden @3xl:table-cell", cell: (row) => formatBytes(row.fileSize) },
        {
          key: "used",
          label: "In use",
          className: "hidden md:hidden @4xl:table-cell",
          cell: (row) => (row.usedAs.length ? <span className="block max-w-40 truncate">{row.usedAs.join(", ")}</span> : <NoneCell />),
        },
        {
          key: "sharing",
          label: "Sharing",
          cell: (row) => {
            const label = shareLabel(row.share, row.featured)
            return label ? <StatusLabel tone={shareTone(row.share)}>{label}</StatusLabel> : <NoneCell />
          },
        },
        { key: "created", label: "Created", className: "hidden md:hidden @5xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{
        actions: [
          { tick: "approve", label: "Approve", icon: CheckIcon, act: () => approve(list.ticked) },
          unshareAction(list.ticked.length, (input) => list.changeMany(list.ticked, () => unshareMany(list.ticked, input))),
          deletes.ticked(),
        ],
      }}
      record={(row) => <UploadRecord key={row.id} row={row} actions={actionsOf(row)} />}
      empty="No uploads yet."
    />
  )
}
