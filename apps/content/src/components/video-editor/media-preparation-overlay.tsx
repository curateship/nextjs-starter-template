import { Loader2 } from "lucide-react"

import { mediaPreparation, preparationStep, type MediaJobStage } from "@/lib/video/media-preparation"
import { cn } from "@/lib/utils"

/** What the overlay reads of a library video. */
type PreparingItem = {
  file_type: string
  proxy_status: string | null
  proxy_stage: MediaJobStage | null
  proxy_progress: number | null
  proxy_note: string | null
  filmstrip_status: string | null
  filmstrip_stage: MediaJobStage | null
  filmstrip_progress: number | null
}

/**
 * Over the foot of a video tile while the worker makes its smooth copy or its
 * frames: the step, how far it has got and a bar (Misc 4, Tyler, 5 Dec 2026:
 * "Put this progress indicator on top of the video"), in the chip look the
 * draft cards' lengths use. The words always show, on two lines in a small
 * tile (Tyler, 5 Dec 2026, of a tile showing "25%" alone: "This doesnt say
 * what its doing"). Only a tile under 5rem wide, as small as 56 by 32 pixels
 * in a narrow window, has room for the percent alone, and still reads the
 * words out. It lets every press through, so a
 * drag or a right-click on the tile still reaches the tile.
 */
export function PreparationOverlay({ item }: { item: PreparingItem }) {
  if (mediaPreparation(item) !== "preparing") return null
  // The step and its percent, so a long wait shows it is moving (getting-media-ready.md).
  const step = preparationStep(item)
  const words = step.percent === null ? step.text : `${step.text} - ${step.percent}%`
  return (
    <div
      role="status"
      // Dark with white words in either theme, as the editor's other labels
      // over a picture are (Tyler, 5 Dec 2026: "The bg for this should be
      // dark ... and the text should be white"), with the picture behind blurred.
      className="pointer-events-none absolute inset-x-1 bottom-1 grid gap-1 rounded bg-black/60 px-1.5 py-1 text-[11px] leading-tight text-white backdrop-blur-md"
    >
      <p className="flex min-w-0 items-start gap-1">
        <Loader2 aria-hidden className="mt-px size-3 shrink-0 motion-safe:animate-spin" />
        <span className={cn("line-clamp-2 min-w-0", step.percent === null ? null : "@max-[5rem]:sr-only")}>{words}</span>
        {step.percent === null ? null : (
          <span aria-hidden className="hidden tabular-nums @max-[5rem]:inline">
            {step.percent}%
          </span>
        )}
      </p>
      {step.percent === null ? null : (
        <div
          className="h-1 overflow-hidden rounded-full bg-white/25"
          role="progressbar"
          aria-label={step.text}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={step.percent}
        >
          <div
            className="h-full bg-white transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${step.percent}%` }}
          />
        </div>
      )}
    </div>
  )
}
