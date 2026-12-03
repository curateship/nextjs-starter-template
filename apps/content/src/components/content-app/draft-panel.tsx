import { Link } from "@tanstack/react-router"
import { PencilLineIcon, WorkflowIcon } from "lucide-react"

import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { CoverImage } from "@/components/viral/cover-image"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"
import { DRAFT_ICONS, DRAFT_STATUS_WORD, draftMeasure, draftShape, type ContentDraft } from "@/components/content-app/content-layout"
import { CoveredPanel } from "@/components/content-app/covered-panel"
import { useCoveredHeaderClass } from "@/components/content-app/use-covered-header"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { getCarouselErrorMessage, openCarousel } from "@/lib/api/video/carousels"
import { shapeRatio } from "@/lib/content-app/card-shape"
import { editedWhen } from "@/lib/content-app/edited-when"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * Content's right panel while no Archive item is open and the project has a
 * draft: the first draft listed, so the right panel is never empty (Tyler's
 * rule, 23 Oct 2026). A video shows its picture; a carousel shows its slides,
 * drawn as the export draws them. Pressing a draft's card still opens its
 * editor on the whole screen, as Open in the editor here does (Tyler,
 * 26 Nov 2026: "Option 1: whole screen"). A video a Flow run saved here says
 * which flow made it, with Open the run beside Open in the editor.
 */
export function DraftPanel({ projectId, draft, onOpen }: { projectId: string; draft: ContentDraft; onOpen: () => void }) {
  const Icon = DRAFT_ICONS[draft.kind]
  const headerClass = useCoveredHeaderClass()
  return (
    <CoveredPanel>
      <DashboardCardTitleHeader icon={<Icon className="size-4" />} title={draft.name} className={headerClass} />
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
          {draft.kind === "carousel" ? (
            <CarouselSlides projectId={projectId} carouselId={draft.id} updatedAt={draft.updatedAt} />
          ) : (
            // The video's own shape at the panel's full width, an upright one too (Tyler, 2 Dec 2026: "this shoould be
            // the width of the panel"; an upright one was 256px tall in the middle until then).
            <span className="flex w-full items-center justify-center overflow-hidden rounded-md bg-muted" style={{ aspectRatio: shapeRatio(draftShape(draft)) }}>
              {draft.kind === "thumbnail" && !draft.thumbnailUrl ? (
                <ThumbnailFill design={draft.design} filterKey={`panel-${draft.id}`} />
              ) : (
                <CoverImage src={draft.thumbnailUrl} className="size-full object-contain" fallback={<Icon className="size-6 text-muted-foreground" />} />
              )}
            </span>
          )}
          <p className="text-sm text-muted-foreground">
            {DRAFT_STATUS_WORD} · {draftMeasure(draft)} · Edited {editedWhen(draft.updatedAt)}
          </p>
          {draft.kind === "video" && draft.fromRun ? (
            <p className="text-sm text-muted-foreground">Made by the flow {draft.fromRun.flowName}.</p>
          ) : null}
          {draft.kind === "thumbnail" ? (
            <p className="text-sm text-muted-foreground">{draft.forVideo ? `For ${draft.forVideo}.` : "For no video."}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onOpen}>
              <PencilLineIcon className="size-4" />
              Open in the editor
            </Button>
            {/* The run that made it, on the project's Flow tab, to make a step again (Tyler, 28 Nov 2026). */}
            {draft.kind === "video" && draft.fromRun ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/admin/projects/$projectId" params={{ projectId }} search={{ pane: "flow", run: draft.fromRun.runId }}>
                  <WorkflowIcon className="size-4" />
                  Open the run
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </ScrollArea>
    </CoveredPanel>
  )
}

/** A carousel's saved slides, two to a row, read again whenever it was saved since. */
function CarouselSlides({ projectId, carouselId, updatedAt }: { projectId: string; carouselId: string; updatedAt: string }) {
  const opened = useLoad(() => openCarousel(projectId, carouselId), getCarouselErrorMessage, { keys: [projectId, carouselId, updatedAt] })
  if (opened.error) return <ErrorRow message={opened.error} onRetry={opened.retry} />
  const carousel = opened.data?.carousel
  if (!carousel) return <LoadingRow label="Opening the slides…" />
  if (!carousel.slides.length) return <p className="text-sm text-muted-foreground">This carousel has no slides yet.</p>
  return (
    <div className="grid grid-cols-2 gap-2">
      {carousel.slides.map((slide, index) => (
        <div key={slide.id} className="overflow-hidden rounded-md border">
          <StaticSlidePreview slide={slide} format={carousel.format} index={index} count={carousel.slides.length} />
        </div>
      ))}
    </div>
  )
}
