import * as React from "react"
import { XIcon } from "lucide-react"

import { ArchivePickButton, type ArchivePick } from "@/components/archive/archive-picker"
import { MediaPicker } from "@/components/media/media-picker"
import { MediaThumbnail } from "@/components/media/media-thumbnail"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"

/**
 * New post's Video or Thumbnail box. Empty, the dashed box holds its two ways
 * in as buttons, "Pick video" (the media library) and "From the project", once "From archive" (Tyler,
 * 2 Dec 2026: "in the video and thumbnail image placeholder. put 2 buttons
 * there"). Filled, it shows the file; a press on it picks another, and the ×
 * clears it.
 */
export function MediaSlot({
  label,
  hint,
  pickLabel,
  value,
  onChange,
  videos = false,
  projectId,
  onArchivePick,
}: {
  label: string
  hint?: React.ReactNode
  pickLabel: string
  value: string
  onChange: (url: string) => void
  /** Videos in the media library and the archive, else pictures alone. */
  videos?: boolean
  projectId: string
  onArchivePick: (pick: ArchivePick) => void
}) {
  const [pickerOpen, setPickerOpen] = React.useState(false)
  const id = React.useId()
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2">
      {/* Tied to the picture once there is one; empty, each button says its own name. */}
      <FieldLabel htmlFor={value ? id : undefined} hint={hint}>
        {label}
      </FieldLabel>
      {value ? (
        <div className="relative">
          <button
            id={id}
            type="button"
            aria-label={`Change ${label.toLowerCase()}`}
            onClick={() => setPickerOpen(true)}
            className="block w-full overflow-hidden rounded-lg border outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MediaThumbnail url={value} fileType={videos ? "video" : "image"} alt={label} className="aspect-video bg-muted/50" />
          </button>
          <Button
            type="button"
            variant="destructive"
            size="icon-sm"
            aria-label={`Remove ${label.toLowerCase()}`}
            className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 rounded-full shadow-md ring-2 ring-background"
            onClick={() => onChange("")}
          >
            <XIcon className="size-4" />
          </Button>
        </div>
      ) : (
        <div className="flex aspect-video flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed bg-muted/50 p-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
            {pickLabel}
          </Button>
          <ArchivePickButton projectId={projectId} network="youtube" pictures={!videos} label="From the project" onPick={onArchivePick} />
        </div>
      )}
      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelectMedia={(mediaUrl) => onChange(mediaUrl)}
        currentMediaUrl={value}
        showVideos={videos}
        defaultCropAspect="wide"
      />
    </div>
  )
}
