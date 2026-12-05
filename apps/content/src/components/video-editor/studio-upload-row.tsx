import { ClockIcon, Loader2Icon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  cancelUpload,
  uploadPercent,
  type QueuedUpload,
} from "@/lib/media/upload-queue"

/**
 * One file going up, at the top of the editor's Media panel (Tyler, 2 Dec
 * 2026: "the media library also needs some indicator that a file is
 * uploading too"): its name, how far it has got, a bar and Cancel. It reads
 * the app-wide upload list, so leaving the panel or the editor and coming
 * back still shows it. A picture or a sound file goes in one short request
 * that reports nothing and cannot be stopped part way, so it shows a spinner
 * with no number, bar or Cancel, as on the upload line. Once every piece
 * has landed it reads "Finishing" while the bucket joins them, with no
 * Cancel: that step cannot be stopped.
 */
export function UploadingRow({ upload }: { upload: QueuedUpload }) {
  const percent = uploadPercent(upload)
  // The panel is narrow, so the name gives way and the number always shows.
  const amount = upload.finishing
    ? "Finishing"
    : !upload.pausable
      ? null
      : upload.paused
        ? `Paused, ${percent}%`
        : `${percent}%`
  return (
    <div
      role="status"
      aria-label={
        upload.finishing
          ? `Finishing ${upload.name}`
          : !upload.pausable
            ? `Uploading ${upload.name}`
            : upload.paused
              ? `Paused ${upload.name} at ${percent}%`
              : `Uploading ${upload.name}, ${percent}%`
      }
      className="grid grid-cols-1 gap-1.5 rounded-lg border p-2"
      style={{ background: "var(--panel2)", borderColor: "var(--line)" }}
    >
      <div className="flex items-center gap-1.5">
        {upload.paused ? null : (
          <Loader2Icon className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        )}
        <span className="min-w-0 flex-1 truncate text-xs">{upload.name}</span>
        {amount ? (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {amount}
          </span>
        ) : null}
        {upload.pausable && !upload.finishing ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Cancel ${upload.name}`}
                onClick={() => cancelUpload(upload.id)}
              >
                <XIcon />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Cancel upload</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      {upload.pausable ? (
        <div
          className="h-1 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={`${upload.name} uploaded`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div
            className="h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}
    </div>
  )
}

/**
 * A file picked with others, waiting under the one going up (Misc 4, Tyler,
 * 5 Dec 2026: "It should list a list of files waiting in queue"): its name,
 * "Waiting", and Cancel, which takes it out of line so it never goes up.
 */
export function WaitingUploadRow({ name, onCancel }: { name: string; onCancel: () => void }) {
  return (
    <div
      role="status"
      aria-label={`${name} is waiting to upload`}
      className="flex items-center gap-1.5 rounded-lg border p-2"
      style={{ background: "var(--panel2)", borderColor: "var(--line)" }}
    >
      <ClockIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-xs">{name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">Waiting</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={`Cancel ${name}`} onClick={onCancel}>
            <XIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Cancel upload</TooltipContent>
      </Tooltip>
    </div>
  )
}
