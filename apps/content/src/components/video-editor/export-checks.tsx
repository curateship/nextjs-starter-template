import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useReviewRows } from "@/components/video-editor/use-review-rows"
import { findGaps, type Gap } from "@/lib/video/close-gaps"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { formatClock } from "@/lib/video/timeline-utils"

/** How many places a warning names before it says how many more. */
const NAMED = 4

/**
 * What the Export popover checks before the export (close-gaps.md, Part 4):
 * stretches where nothing plays, which would be black in the file. It only
 * warns; the export still goes ahead. Opened from Content, outside the
 * editor, it has no timeline to change, so it shows nothing.
 */
export function ExportChecks({
  tracks,
  onCloseGaps,
  onSeek,
  onOpenReview,
}: {
  tracks: ProjectTimeline["tracks"]
  onCloseGaps: () => void
  onSeek: (ms: number) => void
  onOpenReview: () => void
}) {
  const gaps = findGaps(tracks)
  // Stretches in Tools → Trim clips not cut or kept yet (review-list.md, Part 20).
  const undecided = useReviewRows().rows.length
  if (!gaps.length && !undecided) return null
  return (
    <section className="grid gap-3" aria-label="Before you export">
      <h3 className="font-medium">Before you export</h3>
      {gaps.length ? (
        <>
          <div className="flex items-start gap-2 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <p>
              {gaps.length === 1 ? "1 gap with nothing playing, at " : `${gaps.length} gaps with nothing playing, at `}
              <Places gaps={gaps} onSeek={onSeek} />.
            </p>
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={onCloseGaps}>
              Close gaps
            </Button>
          </div>
        </>
      ) : null}
      {undecided ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-start gap-2 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            {undecided === 1 ? "1 stretch not checked" : `${undecided} stretches not checked`}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onOpenReview}>
            Open Trim clips
          </Button>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">The export can still go ahead.</p>
    </section>
  )
}

/** "4:10, 12:32 and 2 more", each time a button that moves the playhead there. */
function Places({ gaps, onSeek }: { gaps: Gap[]; onSeek: (ms: number) => void }) {
  const named = gaps.slice(0, NAMED)
  const more = gaps.length - named.length
  return (
    <>
      {named.map((gap, index) => (
        <span key={gap.startMs}>
          {index > 0 ? (index === named.length - 1 && !more ? " and " : ", ") : null}
          <button
            type="button"
            className="underline underline-offset-2 hover:text-foreground"
            aria-label={`Go to the gap at ${formatClock(gap.startMs)}`}
            onClick={() => onSeek(gap.startMs)}
          >
            {formatClock(gap.startMs)}
          </button>
        </span>
      ))}
      {more ? ` and ${more} more` : null}
    </>
  )
}
