import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { SLOT_LABELS } from "@/components/fitness/photos/measurements"
import { PrivatePhoto } from "@/components/fitness/photos/private-photo"
import { IconButton } from "@/components/fitness/icon-button"
import { BigWindow } from "@/components/shared/big-window"
import type { PhotoSession, PhotoSlot } from "@/lib/api/fitness/photos"
import { formatDay } from "@/lib/fitness/dates"

/**
 * One photo large, whole and from its private address (Tyler, 1 Jan 2027,
 * pick 63). The arrows, and the arrow keys, go to the same side of the photo
 * day before and after it, so front follows front.
 */
export function PhotoViewer({
  sessions,
  at,
  onMove,
  onClose,
}: {
  sessions: readonly PhotoSession[]
  at: { id: string; slot: PhotoSlot }
  onMove: (id: string) => void
  onClose: () => void
}) {
  const same = sessions.filter((session) => session.photos[at.slot]).sort((a, b) => a.day.localeCompare(b.day))
  const index = same.findIndex((session) => session.id === at.id)
  const shown = same[index]
  if (!shown) return null
  const name = SLOT_LABELS[at.slot]
  const earlier = same[index - 1]
  const later = same[index + 1]
  return (
    <BigWindow
      open
      onOpenChange={(open) => !open && onClose()}
      title={formatDay(shown.day)}
      line={`${name} · ${index + 1} of ${same.length}`}
      onKeyDown={(event) => {
        const next = event.key === "ArrowLeft" ? earlier : event.key === "ArrowRight" ? later : null
        if (next) onMove(next.id)
      }}
    >
      <div className="relative flex min-h-0 flex-1 items-center justify-center bg-muted/40 p-3">
        <PrivatePhoto src={shown.photos[at.slot]!} alt={`${name}, ${formatDay(shown.day)}`} className="max-h-full min-h-0 max-w-full object-contain" />
        {earlier ? (
          <IconButton label="Earlier photo" tip={formatDay(earlier.day)} variant="secondary" className="absolute top-1/2 left-3 -translate-y-1/2" onClick={() => onMove(earlier.id)}>
            <ChevronLeftIcon />
          </IconButton>
        ) : null}
        {later ? (
          <IconButton label="Later photo" tip={formatDay(later.day)} variant="secondary" className="absolute top-1/2 right-3 -translate-y-1/2" onClick={() => onMove(later.id)}>
            <ChevronRightIcon />
          </IconButton>
        ) : null}
      </div>
    </BigWindow>
  )
}
