import { Link } from "@tanstack/react-router"
import {
  AtSignIcon,
  CheckIcon,
  CircleDotIcon,
  DoorOpenIcon,
  EyeIcon,
  EyeOffIcon,
  FileIcon,
  FlagIcon,
  MailIcon,
  MessageSquareWarningIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"

import { useIsMadeUp } from "@/components/pomodoro/admin-member-name"
import { useFlowflyGo } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { MediaPreview } from "@/components/pomodoro/flowfly/media-preview"
import { suspendAction, warnAction } from "@/components/pomodoro/flowfly/safety-actions"
import { shareActions, shareLabel } from "@/components/pomodoro/flowfly/share-actions"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { PROPERTY_LINK } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { hidePomodoroProfiles, type AdminReportRow } from "@/lib/api/pomodoro/admin"
import { deletePomodoroUploads, getMemberFilesErrorMessage } from "@/lib/api/pomodoro/admin-uploads-tags"
import { plural } from "@/lib/format/plural"
import { REPORT_STATUS_LABELS } from "@/lib/pomodoro/admin-lists"
import { flowflyLink } from "@/lib/pomodoro/flowfly-search"
import { groupReportReasonLabel } from "@/lib/pomodoro/group-reports"
import { sharedFileReportReasonLabel } from "@/lib/pomodoro/shared-media-reports"

export type Decision = "pending" | "resolved" | "dismissed"

export const reportTone = (status: string): StatusTone => (status === "pending" ? "waiting" : status === "resolved" ? "live" : "quiet")
export const reportStatus = (status: string) => REPORT_STATUS_LABELS[status] ?? status

/** Why it was reported, in words. */
export function reportReason(kind: string, reason: string) {
  if (kind === "shared_file") return sharedFileReportReasonLabel(reason)
  if (kind === "copyright") return "Copyright claim from outside, answered by email"
  if (kind === "group") return groupReportReasonLabel(reason)
  return reason
}

/** What one report is about, in something an admin can scan: a room, a handle, a file or a group. */
export function reportSubject(row: AdminReportRow) {
  if (row.kind === "shared_file") return row.fileName ? `Shared file: ${row.fileName}` : "A shared file"
  if (row.kind === "copyright") return row.fileName ? `Copyright: ${row.fileName}` : "Copyright, outside"
  if (row.kind === "profile") return row.reportedHandle ? `@${row.reportedHandle}` : (row.reportedName ?? "A profile")
  if (row.kind === "group") return row.groupName ? `Group: ${row.groupName}` : "A deleted group"
  return row.roomName ?? "A room"
}

/** The two answers, which always have their buttons. */
export const decideActions = (decide: (decision: Decision) => void): RecordAction[] => [
  { tick: "dismiss", label: "Dismiss", icon: XIcon, pinned: true, act: () => decide("dismissed") },
  { tick: "resolve", label: "Resolve", icon: CheckIcon, pinned: true, primary: true, act: () => decide("resolved") },
]

/** What can be done to a report, from its row, its footer, and on Needs you. */
export function reportActions(
  row: AdminReportRow,
  {
    decide,
    act,
    onDone,
    go,
    remove,
  }: {
    decide: (decision: Decision) => void
    /** Runs it, says a refusal in a toast and reads the list again. */
    act: (job: () => Promise<unknown>) => void
    onDone: () => Promise<unknown>
    go: ReturnType<typeof useFlowflyGo>
    /** Deletes the report itself. */
    remove: RecordAction
  }
): RecordAction[] {
  const subject = row.subjectUserId ? { id: row.subjectUserId, name: row.subjectName ?? "this person" } : null
  const { mediaId, groupId } = row
  return [
    ...(row.status === "pending"
      ? decideActions(decide)
      : [{ tick: "reopen", label: "Reopen", icon: RotateCcwIcon, primary: true, act: () => decide("pending") }]),
    ...(subject ? [warnAction(subject, onDone, `Warn ${subject.name}`), suspendAction(subject, onDone, `Suspend ${subject.name}`)] : []),
    ...(row.kind === "profile"
      ? [
          {
            tick: "hide",
            label: row.reportedHiddenAt ? "Show profile again" : "Hide profile",
            icon: row.reportedHiddenAt ? EyeIcon : EyeOffIcon,
            act: () => act(() => hidePomodoroProfiles([row.id], !row.reportedHiddenAt)),
          },
        ]
      : []),
    ...(mediaId && row.fileName
      ? [
          ...shareActions(
            { mediaId, share: row.fileShare ?? "off", featured: row.fileFeatured, handle: row.reportedHandle },
            { act, onDone, go }
          ),
          deleteFileAction(mediaId, row.fileName, onDone),
        ]
      : []),
    ...(groupId
      ? [{ tick: "group", label: "Open in Groups", short: "Group", icon: UsersIcon, act: () => go("groups", { open: groupId }) }]
      : []),
    remove,
  ]
}

/** What deleting a report does, for its question. */
export const describeReportDeletion = (count: number) =>
  `${plural(count, "It leaves", "They leave")} the list for good. Nobody is told, unlike Resolve and Dismiss, which thank the person who reported. What ${plural(count, "it was", "they were")} about is not touched. This can't be undone.`

const deleteFileAction = (mediaId: string, name: string, onDone: () => Promise<unknown>): RecordAction => ({
  tick: "delete-file",
  label: "Delete the file",
  icon: Trash2Icon,
  destructive: true,
  view: (dropdown) => (
    <ActionQuestion
      {...dropdown}
      title={`Delete ${name}?`}
      description="The file is removed from storage and leaves its owner's uploads. Anybody using it falls back to the default background or to silence. The owner is not told. This can't be undone."
      confirmLabel="Delete the file"
      destructive
      describeError={getMemberFilesErrorMessage}
      work={async () => {
        const { deleted } = await deletePomodoroUploads([mediaId])
        if (!deleted.length) throw new Error("UPLOAD_KEPT")
        await onDone()
      }}
    />
  ),
})

/** One report, with the thing it is about in full (Tyler's pick "Report shows the thing"). */
export function ReportRecord({ row, actions }: { row: AdminReportRow; actions: RecordAction[] }) {
  const prior = row.subjectPriorReports
  const file = row.kind === "shared_file" || row.kind === "copyright"
  return (
    <FlowflyRecord
      kind="report"
      noun="report"
      avatar={<FlagIcon aria-hidden />}
      title={reportReason(row.kind, row.reason)}
      line={reportSubject(row)}
      status={{ label: reportStatus(row.status), dot: STATUS_DOT[reportTone(row.status)] }}
      media={
        file && row.fileName ? (
          <MediaPreview
            kind={row.filePurpose === "sound" ? "audio" : row.fileKind}
            url={row.fileUrl || null}
            name={row.fileName}
            seed={row.mediaId ?? row.id}
          />
        ) : undefined
      }
      defaults={["reopen", "warn"]}
      actions={actions}
      cards={
        file ? null : (
          <PanelCard storageId="pomodoro-flowfly-report-thing" icon={<FlagIcon />} title="What was reported">
            <ReportedThing row={row} />
          </PanelCard>
        )
      }
    >
      <Fact icon={<CircleDotIcon />} label="Status" value={<StatusLabel tone={reportTone(row.status)}>{reportStatus(row.status)}</StatusLabel>} />
      {row.kind === "profile" ? (
        <Fact icon={<AtSignIcon />} label="Handle" value={row.reportedHandle && `@${row.reportedHandle}`} />
      ) : row.kind === "group" ? (
        <Fact icon={<UsersIcon />} label="Group" value={row.groupName ?? "Deleted since"} />
      ) : file ? (
        <>
          <Fact icon={<FileIcon />} label="File" value={row.fileName ?? (row.kind === "copyright" ? "The address points at no shared file" : "Deleted since")} />
          {row.fileName ? <Fact icon={<EyeIcon />} label="Sharing" value={shareLabel(row.fileShare ?? "off", row.fileFeatured)} /> : null}
        </>
      ) : (
        <Fact icon={<DoorOpenIcon />} label="Room" value={row.roomName} />
      )}
      {row.subjectUserId ? (
        <PersonFact icon={<UserIcon />} label="About" id={row.subjectUserId} name={row.subjectName ?? "This person"} />
      ) : null}
      {row.subjectUserId && prior ? (
        <Fact
          icon={<MessageSquareWarningIcon />}
          label="Reported before"
          value={
            <Link to="/admin/flowfly" search={flowflyLink("reports", { person: row.subjectUserId })} className={PROPERTY_LINK}>
              {prior.toLocaleString()} {plural(prior, "time", "times")}
            </Link>
          }
        />
      ) : null}
      {row.kind === "copyright" ? (
        <>
          <Fact icon={<MailIcon />} label="From" value={row.contactName} />
          <Fact
            icon={<AtSignIcon />}
            label="Email"
            value={
              row.contactEmail ? (
                <a href={`mailto:${row.contactEmail}`} className={PROPERTY_LINK}>
                  {row.contactEmail}
                </a>
              ) : null
            }
          />
          <Fact icon={<MessageSquareWarningIcon />} label="What it copies" value={row.details} />
        </>
      ) : (
        // A profile report can come from a reader with no account at all.
        <PersonFact icon={<FlagIcon />} label="Reported by" id={row.reporterUserId} name={row.reporterName ?? "Signed-out reader"} email={row.reporterEmail} />
      )}
      <DateFact value={row.createdAt} />
      {row.reviewerName && row.reviewedAt ? (
        <>
          <Fact icon={<ShieldCheckIcon />} label="Decided by" value={row.reviewerName} />
          <DateFact label="Decided" value={row.reviewedAt} />
        </>
      ) : null}
    </FlowflyRecord>
  )
}

/** The message, the profile or the group itself. One that is gone says so. */
function ReportedThing({ row }: { row: AdminReportRow }) {
  // A report on a made-up member's line paused that account the moment it was
  // made (live activity task 05, Part 5). Deciding it does not unpause it.
  const madeUp = useIsMadeUp(row.subjectUserId)
  if (row.kind === "profile")
    return (
      <p className="text-sm text-muted-foreground">
        {row.reportedHiddenAt ? "The profile is hidden, so its page answers as if it did not exist." : "The profile is showing."}
      </p>
    )
  if (row.kind === "group")
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1 text-sm">
        <p className="wrap-anywhere">{row.groupDescription || <span className="text-muted-foreground">No line under the name.</span>}</p>
        {row.groupHandle ? <p className="text-muted-foreground">/team/{row.groupHandle}</p> : null}
      </div>
    )
  if (!row.messageBody) return <p className="text-sm text-muted-foreground">The reported message is no longer on record.</p>
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5 text-sm">
      <p className="whitespace-pre-wrap wrap-anywhere">{row.messageBody}</p>
      {row.messageDeletedAt ? (
        <p className="text-muted-foreground">{row.messageRemovedBy === "admin" ? "Removed by an admin." : "Deleted by the host."}</p>
      ) : null}
      {madeUp ? (
        <p className="text-muted-foreground">
          The report paused this made-up account. Unpause it in{" "}
          <Link to="/admin/flowfly" search={flowflyLink("madeup", { tab: "paused" })} className={PROPERTY_LINK}>
            Made-up members
          </Link>
          .
        </p>
      ) : null}
    </div>
  )
}
