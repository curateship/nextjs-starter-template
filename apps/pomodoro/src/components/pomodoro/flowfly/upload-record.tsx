import { CheckIcon, CircleAlertIcon, EyeIcon, FolderUpIcon, HardDriveIcon, MusicIcon, ShapesIcon, WandSparklesIcon } from "lucide-react"

import type { useFlowflyGo } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { MediaPreview } from "@/components/pomodoro/flowfly/media-preview"
import { shareActions, shareLabel, shareTone } from "@/components/pomodoro/flowfly/share-actions"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import type { AdminUploadRow } from "@/lib/api/pomodoro/admin-uploads-tags"
import { plural } from "@/lib/format/plural"
import { formatBytes } from "@/lib/pomodoro/media-limits"

const STATUS_LINE: Record<string, string> = {
  queued: "Waiting to be converted",
  processing: "Being converted",
  failed: "Failed",
}

/** "Sound · Made by AI", and what the converter is doing with it. */
export const uploadLine = (row: AdminUploadRow) =>
  [row.purpose === "background" ? "Background" : "Sound", row.generated ? "Made by AI" : "Uploaded", STATUS_LINE[row.status]]
    .filter(Boolean)
    .join(" · ")

/** What a file is, for its preview: the browser can't tell a sound that is not ready from a picture. */
export const uploadKind = (row: { purpose: string; kind: string | null }) => (row.purpose === "sound" ? "audio" : row.kind)

/** What can be done to an upload, from its row, its footer, and on Needs you. */
export const uploadActions = (
  row: AdminUploadRow,
  {
    approve,
    remove,
    ...rest
  }: {
    approve: () => void
    remove: RecordAction
    act: (job: () => Promise<unknown>) => void
    onDone: () => Promise<unknown>
    go: ReturnType<typeof useFlowflyGo>
  }
): RecordAction[] => [
  ...(row.share === "waiting" ? [approveAction(approve)] : []),
  ...shareActions(row, rest),
  remove,
]

export const approveAction = (act: () => void): RecordAction => ({
  tick: "approve",
  label: "Approve",
  icon: CheckIcon,
  pinned: true,
  primary: true,
  act,
})

/** What deleting uploads takes, and who notices. `count` is more than the rows when one was never on screen. */
export function describeUploadDeletion(rows: readonly { usedAs: string[] }[], count: number) {
  const inUse = rows.filter((row) => row.usedAs.length).length
  const it = plural(count, "it", "them")
  return [
    `The ${plural(count, "file is", "files are")} removed from storage, and the owner loses ${it} from their picker.`,
    inUse
      ? `${count === 1 ? "It is" : `${inUse.toLocaleString()} ${plural(inUse, "is", "are")}`} in use: a room background goes back to the default background, a room sound to silence, and a profile banner to none.`
      : null,
    "The owner is not told. This can't be undone.",
  ]
    .filter(Boolean)
    .join(" ")
}

/** One file a member uploaded or had made, with the file itself on top. */
export function UploadRecord({ row, actions }: { row: AdminUploadRow; actions: RecordAction[] }) {
  const sharing = shareLabel(row.share, row.featured)
  const failed = row.status === "failed"
  return (
    <FlowflyRecord
      kind="upload"
      noun="upload"
      avatar={row.purpose === "sound" ? <MusicIcon aria-hidden /> : <FolderUpIcon aria-hidden />}
      title={row.name}
      line={`${row.ownerName} · ${formatBytes(row.fileSize)}`}
      status={{ label: failed ? "Failed" : (sharing ?? "Not shared"), dot: STATUS_DOT[failed ? "wrong" : shareTone(row.share)] }}
      media={
        <MediaPreview
          kind={uploadKind(row)}
          url={row.url || null}
          name={row.name}
          seed={row.mediaId}
          missing={row.status === "ready" ? undefined : `${STATUS_LINE[row.status] ?? "Not ready yet"}.`}
        />
      }
      defaults={["delete"]}
      actions={actions}
    >
      <PersonFact label="Owner" id={row.userId} name={row.ownerName} email={row.ownerEmail} />
      <Fact icon={<ShapesIcon />} label="Type" value={row.purpose === "background" ? "Background" : "Sound"} />
      <Fact icon={<WandSparklesIcon />} label="Made by" value={row.generated ? "AI" : "The member"} />
      <Fact icon={<HardDriveIcon />} label="Size" value={formatBytes(row.fileSize)} />
      <Fact icon={<FolderUpIcon />} label="In use" value={row.usedAs.join(", ")} />
      <Fact icon={<EyeIcon />} label="Sharing" value={sharing} />
      {row.takenDownReason ? <Fact icon={<CircleAlertIcon />} label="Why it was taken off" value={row.takenDownReason} /> : null}
      {failed ? <Fact icon={<CircleAlertIcon />} label="Why it failed" value={row.failureReason} /> : null}
      <DateFact value={row.createdAt} />
    </FlowflyRecord>
  )
}
