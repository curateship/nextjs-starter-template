import * as React from "react"
import { FilmIcon, HourglassIcon, Loader2Icon, SquareIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CoverImage } from "@/components/viral/cover-image"
import { useNow } from "@/components/video-assets/use-time-so-far"
import type { RenderJobSummary } from "@/lib/api/video/exports"
import { cn } from "@/lib/utils"
import { exportProgressView, type ProgressSample } from "@/lib/video/export-status"
import { formatClock } from "@/lib/video/timeline-utils"

type CardJob = Pick<
  RenderJobSummary,
  "id" | "status" | "error_message" | "queue_position" | "started_at" | "progress" | "aspect"
>

/**
 * A waiting or running export, the same in the editor's Exports panel, the
 * Export window and the draft's Exports card (Tyler, 7 Dec 2026: a mockup
 * and "revamp ui"; export-progress.md): its picture, name, shape and length,
 * Stop, a bar of how much of the film is exported, what it is doing and,
 * at the side, the time left or how long it has run.
 *
 * The card lays itself out by its own width, since all three places can be
 * narrow: from 20rem inside, Stop export is a button at the right of the
 * name, as in the mockup; narrower, as in the Exports panel and a right
 * panel at its narrowest, Stop sits on the picture (Tyler, 7 Dec 2026: "put
 * the stop export right on top of the image") and the name wraps.
 */
export function RunningExportCard({
  job,
  name,
  picture = null,
  stopping = false,
  onStop,
  className,
}: {
  job: CardJob
  name: string
  /**
   * The video's main thumbnail (`mainThumbnail`): an export has no cover of
   * its own until it is made (Polish/10 Part 2). The film icon without one.
   */
  picture?: string | null
  stopping?: boolean
  onStop?: () => void
  className?: string
}) {
  const now = useNow(job.status === "running")
  const samples = usePictureSamples(job, now)
  const view = exportProgressView(job, now, samples)
  const runtime = job.progress?.of_ms ? `${formatClock(job.progress.of_ms)} runtime` : null
  const facts = [job.aspect, runtime].filter(Boolean).join(" · ")
  const stopLabel = `Stop export ${name}`
  const stopIcon = stopping ? <Loader2Icon className="animate-spin" /> : null
  const filmIcon = <FilmIcon className="size-4 text-muted-foreground" />

  return (
    <div className={cn("@container min-w-0 rounded-lg border p-2 @min-[20rem]:p-3", className)}>
      <div className="grid gap-3">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 @min-[20rem]:grid-cols-[auto_minmax(0,1fr)_auto]">
          <span className="relative flex aspect-square w-14 items-center justify-center overflow-hidden rounded-md bg-muted @min-[20rem]:aspect-video @min-[20rem]:w-16">
            {picture ? <CoverImage src={picture} className="size-full object-cover" fallback={filmIcon} /> : filmIcon}
            {onStop ? (
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "absolute inset-0 h-auto flex-col gap-1 rounded-md p-0 text-xs @min-[20rem]:hidden",
                  picture ? "bg-background/75 hover:bg-background/90" : "bg-muted"
                )}
                disabled={stopping}
                aria-label={stopLabel}
                onClick={onStop}
              >
                {stopIcon ?? <SquareIcon className="fill-current" />}
                Stop
              </Button>
            ) : null}
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="line-clamp-2 text-xs font-medium [overflow-wrap:anywhere] @min-[20rem]:line-clamp-1 @min-[20rem]:text-sm">
              {name}
            </span>
            {facts ? <span className="text-xs text-muted-foreground tabular-nums">{facts}</span> : null}
          </span>
          {onStop ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden @min-[20rem]:inline-flex"
              disabled={stopping}
              aria-label={stopLabel}
              onClick={onStop}
            >
              {stopIcon}
              Stop export
            </Button>
          ) : null}
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={`${name} exported`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(view.fraction * 100)}
        >
          <div
            className="h-full rounded-full bg-foreground transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${view.fraction * 100}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums @min-[20rem]:text-sm">
          <span className="flex min-w-0 items-center gap-2">
            {view.running ? (
              <Loader2Icon className="size-4 shrink-0 animate-spin" />
            ) : (
              <HourglassIcon className="size-4 shrink-0" />
            )}
            <span>
              {view.done ? <span className="font-medium text-foreground">{view.done} </span> : null}
              {view.words}
            </span>
          </span>
          {view.side ? <span>{view.side}</span> : null}
        </div>
      </div>
    </div>
  )
}

/**
 * The first and the latest amount of the picture this page has seen made,
 * with when it saw them, for the time left. Kept from the render that sees a
 * new amount; a new export, or one started again, begins afresh.
 */
function usePictureSamples(job: CardJob, now: number | null) {
  const [samples, setSamples] = React.useState<{
    id: string
    first: ProgressSample
    last: ProgressSample
  } | null>(null)
  const progress = job.progress
  if (progress?.stage === "picture" && now !== null) {
    const doneMs = progress.done_ms
    if (!samples || samples.id !== job.id || doneMs < samples.last.doneMs) {
      const seen = { doneMs, at: now }
      setSamples({ id: job.id, first: seen, last: seen })
    } else if (doneMs !== samples.last.doneMs) {
      setSamples({ ...samples, last: { doneMs, at: now } })
    }
  }
  return samples?.id === job.id ? samples : null
}
