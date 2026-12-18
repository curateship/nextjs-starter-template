import { Badge } from "@/components/ui/badge"
import { VIDEO_STATUS_LABELS, type VideoStatus } from "@/lib/video/project-videos"
import { STATUS_CHIP_COLOURS } from "@/lib/video/status-chip-colours"
import { cn } from "@/lib/utils"

/** The chip after a row's length in the editor's lists, in `STATUS_CHIP_COLOURS`. */
export function StatusChip({ status }: { status: VideoStatus }) {
  return (
    <Badge variant="secondary" className={cn("h-4 px-1.5 text-[11px] leading-none", STATUS_CHIP_COLOURS[status])}>
      {VIDEO_STATUS_LABELS[status]}
    </Badge>
  )
}
