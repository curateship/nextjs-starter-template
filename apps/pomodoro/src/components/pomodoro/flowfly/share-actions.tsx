import * as React from "react"
import { EyeOffIcon, LibraryBigIcon, SquareArrowOutUpRightIcon, StarIcon, StarOffIcon } from "lucide-react"

import type { useFlowflyGo } from "@/components/pomodoro/flowfly/flowfly-list"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import type { StatusTone } from "@/components/shared/status-label"
import { FieldLabel } from "@/components/ui/field-label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  approvePomodoroShares,
  copyPomodoroUploadToCatalogue,
  featurePomodoroUpload,
  getMemberFilesErrorMessage,
  unsharePomodoroUploads,
} from "@/lib/api/pomodoro/admin-uploads-tags"
import type { BulkChange } from "@/lib/bulk-change"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { sharedFilePath, type ShareState } from "@/lib/pomodoro/shared-media"
import { UNSHARE_NOTE_MAX, UNSHARE_REASONS, type UnshareReasonId } from "@/lib/pomodoro/shared-media-reports"

/**
 * What an admin can do about a shared file (uploads-and-sharing task 05), on
 * Member uploads, on a report about a file and on Needs you: approve a first
 * share, take it off sharing with a reason, feature it on the front page, or
 * copy it into the catalogue.
 */
type SharedFile = { mediaId: string; share: ShareState; featured: boolean; handle: string | null }

/** How a file's sharing stands. Nothing for one that was never shared. */
export function shareLabel(share: ShareState, featured: boolean) {
  const word = { on: "Shared", waiting: "Waiting for a check", taken_down: "Taken off sharing", off: null }[share]
  return word && featured ? `${word}, featured` : word
}
export const shareTone = (share: ShareState): StatusTone =>
  share === "on" ? "live" : share === "waiting" ? "waiting" : share === "taken_down" ? "wrong" : "quiet"

/** The catalogue, sharing and page actions a file has now. Approve is the list's own. */
export function shareActions(
  file: SharedFile,
  {
    act,
    onDone,
    go,
  }: {
    /** Runs it, says a refusal in a toast and reads the list again. */
    act: (job: () => Promise<unknown>) => void
    onDone: () => Promise<unknown>
    go: ReturnType<typeof useFlowflyGo>
  }
): RecordAction[] {
  const shared = file.share === "on"
  const { handle } = file
  return [
    ...(shared || file.share === "waiting"
      ? [
          unshareAction(1, async (input) => {
            const { done } = await unsharePomodoroUploads({ ids: [file.mediaId], ...input })
            if (!done.length) throw new Error("SHARED_MEDIA_NOT_FOUND")
            await onDone()
          }),
        ]
      : []),
    ...(shared
      ? [
          {
            tick: "feature",
            label: file.featured ? "Stop featuring" : "Feature on the front page",
            short: file.featured ? "Unfeature" : "Feature",
            icon: file.featured ? StarOffIcon : StarIcon,
            act: () => act(() => featurePomodoroUpload(file.featured ? null : file.mediaId)),
          },
          {
            tick: "catalogue",
            label: "Add to catalogue",
            short: "Catalogue",
            icon: LibraryBigIcon,
            act: () =>
              act(async () => {
                const { id, kind } = await copyPomodoroUploadToCatalogue(file.mediaId)
                go(kind === "sound" ? "sounds" : "backgrounds", { open: id })
              }),
          },
          ...(handle
            ? [
                {
                  tick: "page",
                  label: "Open its page",
                  short: "Page",
                  icon: SquareArrowOutUpRightIcon,
                  act: () => void window.open(sharedFilePath(handle, file.mediaId), "_blank", "noopener"),
                },
              ]
            : []),
        ]
      : []),
  ]
}

/** Approves these shares. One that no longer waits is named with why. */
export async function approveShares(ids: readonly string[]): Promise<BulkChange> {
  const { done, skipped } = await approvePomodoroShares([...ids])
  return { done, same: [], kept: skipped.map((id) => ({ id, reason: "it is not waiting for a check" })) }
}

type Unshare = { reason: UnshareReasonId; note: string }

/**
 * Takes files off sharing with a reason (task 05, part 4). The owner keeps the
 * file but can't share it again, and their bell names the file and the reason.
 */
export const unshareAction = (count: number, work: (input: Unshare) => Promise<unknown>): RecordAction => ({
  tick: "unshare",
  label: "Take off sharing",
  short: "Unshare",
  icon: EyeOffIcon,
  view: (dropdown) => <UnshareView {...dropdown} count={count} work={work} />,
})

/** The same for the ticked rows of a list, with a refusal that names the file. */
export async function unshareMany(ids: readonly string[], input: Unshare): Promise<BulkChange> {
  const { done, skipped } = await unsharePomodoroUploads({ ids: [...ids], ...input })
  return { done, same: [], kept: skipped.map((id) => ({ id, reason: "it is not shared" })) }
}

function UnshareView({ count, work, back, onLeave, onClose }: ActionView & { count: number; work: (input: Unshare) => Promise<unknown> }) {
  const [reason, setReason] = React.useState<UnshareReasonId>("copyright")
  const [note, setNote] = React.useState("")
  const [run, busy] = useAsyncAction(getMemberFilesErrorMessage)
  const reasonId = React.useId()
  const noteId = React.useId()
  return (
    <DropdownView
      title={count === 1 ? "Take this file off sharing?" : `Take ${count.toLocaleString()} files off sharing?`}
      tip="The owner keeps the file but can't share it again. Their bell names the file and the reason you pick. Anybody using it falls back to the default background or to silence."
      back={back}
      dirty={note.trim() !== ""}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() =>
        void run(async () => {
          await work({ reason, note })
          onClose()
        })
      }
      footer={<FormButtons submitLabel="Take off sharing" destructive busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-1.5">
        <FieldLabel htmlFor={reasonId}>Reason</FieldLabel>
        <Select value={reason} onValueChange={(value) => setReason(value as UnshareReasonId)}>
          <SelectTrigger id={reasonId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {UNSHARE_REASONS.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <FieldLabel htmlFor={noteId}>A line for the owner (optional)</FieldLabel>
        <Textarea id={noteId} value={note} maxLength={UNSHARE_NOTE_MAX} onChange={(event) => setNote(event.target.value)} />
      </div>
    </DropdownView>
  )
}
