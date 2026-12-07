import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { DownloadIcon, ImageIcon, Loader2Icon, PencilLineIcon, PlusIcon } from "lucide-react"

import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { CoverImage } from "@/components/viral/cover-image"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"
import { DRAFT_ICONS, draftShape, type ContentDraft } from "@/components/content-app/content-layout"
import { CoveredPanel } from "@/components/content-app/covered-panel"
import { useCoveredHeaderClass } from "@/components/content-app/use-covered-header"
import { CarouselDraftCards } from "@/components/content-app/draft-details/carousel-draft-cards"
import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace, useReadAgainWhile, WAITING_RECHECK_MS, type DraftPlace } from "@/components/content-app/draft-details/draft-place"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { ThisThumbnailCard } from "@/components/content-app/draft-details/thumbnail-card"
import { DraftMenu } from "@/components/content-app/draft-details/draft-menu"
import { DraftStandingLines, LanguagesList, VideoDraftCards } from "@/components/content-app/draft-details/video-draft-cards"
import { ExportPopover } from "@/components/video-editor/export-popover"
import { useProjectExports } from "@/components/video-editor/use-project-exports"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { getDraftDetailsErrorMessage, loadCarouselDraftDetails, loadVideoDraftDetails } from "@/lib/api/content-app/draft-details"
import { getCarouselErrorMessage, openCarousel } from "@/lib/api/video/carousels"
import { downloadThumbnailJpeg, getThumbnailErrorMessage } from "@/lib/api/video/thumbnails"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { shapeRatio } from "@/lib/content-app/card-shape"
import { newestReadyExport, type VideoDraftDetails } from "@/lib/content-app/draft-details"
import { useLoad } from "@/lib/hooks/use-load"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"
import { videoFrameRate } from "@/lib/video/footage-frame-rate"
import type { AspectRatio } from "@/lib/video/timeline-schema"

/**
 * Content's right panel for a draft (`workspace/docs/draft-panel.md`): the
 * one picked, else the first listed while no Archive item is open, so the
 * right panel is never empty (Tyler's rule, 23 Oct 2026). A video's panel is
 * the same cards, in the same order, as its editor shows with no clip picked
 * (Tyler, 3 Dec 2026: "The editor right panel and the project's content right
 * panel should be as one"). Above them sit what only this side has: the
 * newest export playing, or the picture while there is none, and Open in the
 * editor and Export. Pressing a draft's card twice still opens its editor on
 * the whole screen, as Open in the editor does.
 */
export function DraftPanel({
  projectId,
  draft,
  onOpen,
  onShowDraft,
  onChanged,
  onDeleted,
  collapse = false,
}: {
  projectId: string
  draft: ContentDraft
  /** Opens the draft's own editor. */
  onOpen: () => void
  /** Shows another draft of the project here, such as a language copy or a duplicate. */
  onShowDraft: (draftId: string) => void
  /** Reads the list again after a change made here, such as a new name. */
  onChanged: () => void
  onDeleted: () => void
  /** The hide button at the header's edge, on the Projects dashboard, whose right panel shuts from it. */
  collapse?: boolean
}) {
  const navigate = useNavigate()
  const place: DraftPlace = {
    where: "content",
    // A guest's Content lists no drafts, so this panel is the owner's.
    guest: false,
    openPanel:
      draft.kind === "video"
        ? (panel) => void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel } })
        : undefined,
    showVideo: onShowDraft,
    anotherLanguage:
      draft.kind === "video"
        ? () => void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel: "translate" } })
        : undefined,
  }
  return (
    <DraftPlaceProvider value={place}>
      <HideButton.Provider value={collapse}>
        {draft.kind === "video" ? (
          <VideoPanel key={draft.id} projectId={projectId} draft={draft} onOpen={onOpen} onShowDraft={onShowDraft} onChanged={onChanged} onDeleted={onDeleted} />
        ) : draft.kind === "carousel" ? (
          <CarouselPanel key={draft.id} projectId={projectId} draft={draft} onOpen={onOpen} onShowDraft={onShowDraft} onChanged={onChanged} onDeleted={onDeleted} />
        ) : (
          <ThumbnailPanel draft={draft} onOpen={onOpen} />
        )}
      </HideButton.Provider>
    </DraftPlaceProvider>
  )
}

/** Whether the header ends in the hide button, which only the Projects dashboard's right panel has. */
const HideButton = React.createContext(false)

type PanelProps<Kind extends ContentDraft["kind"]> = {
  projectId: string
  draft: Extract<ContentDraft, { kind: Kind }>
  onOpen: () => void
  onShowDraft: (draftId: string) => void
  onChanged: () => void
  onDeleted: () => void
}

/** The header, the scrolling body, and the panel's cards marked as its body (UI standard, "A side panel's body"). */
function PanelFrame({
  draft,
  menu,
  top,
  children,
}: {
  draft: ContentDraft
  menu?: React.ReactNode
  /** The picture or player, the lines under it and the buttons: not cards, so they keep the panel's padding. */
  top: React.ReactNode
  children?: React.ReactNode
}) {
  const Icon = DRAFT_ICONS[draft.kind]
  const headerClass = useCoveredHeaderClass()
  const collapse = React.useContext(HideButton)
  return (
    <CoveredPanel>
      <DashboardCardTitleHeader
        icon={<Icon className="size-4" />}
        title={draft.name}
        className={headerClass}
        action={
          collapse ? (
            <span className="flex items-center gap-1">
              {menu}
              <SidePanelCollapseButton side="right" label={`Hide the ${draft.kind}`} />
            </span>
          ) : (
            menu
          )
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, "gap-3 pt-3.75")}>
          {top}
          {children ? (
            <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)] gap-0">
              {children}
            </div>
          ) : null}
        </div>
      </ScrollArea>
    </CoveredPanel>
  )
}

/** The draft's still picture at the panel's full width, in its own shape (Tyler, 2 Dec 2026: "this shoould be the width of the panel"). */
function Picture({ draft }: { draft: ContentDraft }) {
  const Icon = DRAFT_ICONS[draft.kind]
  // A video with no picture yet keeps the empty box short (`emptyBoxRatio`).
  const empty = draft.kind === "video" && !draft.thumbnailUrl
  const ratio = shapeRatio(draftShape(draft))
  return (
    <span className="flex w-full items-center justify-center overflow-hidden rounded-md bg-muted" style={{ aspectRatio: empty ? emptyBoxRatio(ratio) : ratio }}>
      {draft.kind === "thumbnail" && !draft.thumbnailUrl ? (
        <ThumbnailFill design={draft.design} filterKey={`panel-${draft.id}`} />
      ) : (
        <CoverImage src={draft.thumbnailUrl} className="size-full object-contain" fallback={<Icon className="size-6 text-muted-foreground" />} />
      )}
    </span>
  )
}

/**
 * An empty picture box is never taller than a 16:9 one: a 9:16 video with no
 * picture drew a 600px grey box on a phone and pushed This video off the first
 * screen (Polish/07 Part 13). A box with a picture keeps the video's shape.
 */
function emptyBoxRatio(ratio: number) {
  return Math.max(ratio, 16 / 9)
}

/**
 * A video's picture while it has no finished export: its thumbnail, the
 * starred one or else the newest, in place of the first clip's picture, with
 * Edit thumbnail under it (Tyler, 5 Dec 2026: "It should show on the right
 * panel with a link to edit it instead. It should replace this default
 * thumbnail with the newly created one"). A thumbnail not yet drawn to a
 * picture is drawn from its layers. With no thumbnail, the first clip's
 * picture shows, or with none of that either the box says so and offers to
 * make one (Tyler, 3 Dec 2026: "if there's no thumbnail then it should say
 * here and add a button to create it"). Until the read arrives, the plain
 * picture shows.
 */
function VideoPicture({
  draft,
  details,
  onMake,
  onEdit,
}: {
  draft: Extract<ContentDraft, { kind: "video" }>
  details: VideoDraftDetails | null
  onMake: () => void
  onEdit: (thumbnailId: string) => void
}) {
  const made = details?.thumbnails.find((thumbnail) => thumbnail.is_main) ?? details?.thumbnails[0]
  if (made) {
    return (
      <div className="grid gap-2">
        <span
          className="flex w-full items-center justify-center overflow-hidden rounded-md bg-muted"
          style={{ aspectRatio: shapeRatio(made.shape === "wide" ? "16:9" : "9:16") }}
        >
          {made.picture_url ? (
            <CoverImage src={made.picture_url} className="size-full object-contain" fallback={<ImageIcon className="size-6 text-muted-foreground" />} />
          ) : (
            <ThumbnailFill
              design={{ shape: made.shape, backgroundColor: made.background_color, layers: made.layers }}
              filterKey={`panel-made-${made.id}`}
            />
          )}
        </span>
        {/* Side by side only where both labels fit: the panel opens at its narrowest, about 170px, where two
            columns drew "Edit thumbnail" and "Download thumbnail" over each other. A label wraps before it spills. */}
        <div className="@container">
          <div className="grid gap-2 @min-[20rem]:grid-cols-2">
            <Button type="button" variant="outline" className={THUMBNAIL_BUTTON} onClick={() => onEdit(made.id)}>
              <PencilLineIcon />
              Edit thumbnail
            </Button>
            <DownloadThumbnailButton thumbnailId={made.id} />
          </div>
        </div>
      </div>
    )
  }
  if (draft.thumbnailUrl || !details) return <Picture draft={draft} />
  return (
    <span
      className="flex w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-md bg-muted p-4 text-center"
      style={{ aspectRatio: emptyBoxRatio(shapeRatio(draftShape(draft))) }}
    >
      <ImageIcon className="size-6 text-muted-foreground" aria-hidden />
      <span className="text-sm text-muted-foreground">No thumbnail yet.</span>
      <Button type="button" variant="outline" size="sm" onClick={onMake}>
        <PlusIcon />
        Make a thumbnail
      </Button>
    </span>
  )
}

/** Edit thumbnail and Download thumbnail: full width, and a label wraps rather than runs past its button. */
const THUMBNAIL_BUTTON = "h-auto min-h-9 w-full min-w-0 whitespace-normal"

/**
 * The YouTube-ready JPEG of the video's thumbnail, the same file the
 * Thumbnail editor's Download gives (Tyler, 5 Dec 2026: "add another button
 * here that says "Download thumbnail"").
 */
function DownloadThumbnailButton({ thumbnailId }: { thumbnailId: string }) {
  const [busy, setBusy] = React.useState(false)
  async function download() {
    setBusy(true)
    try {
      const file = await downloadThumbnailJpeg(thumbnailId)
      const link = document.createElement("a")
      link.href = file.data_url
      link.download = file.file_name
      link.click()
      dismissErrorToast()
    } catch (error) {
      showErrorToast(getThumbnailErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button type="button" variant="outline" className={THUMBNAIL_BUTTON} disabled={busy} onClick={() => void download()}>
      {busy ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
      Download thumbnail
    </Button>
  )
}

/**
 * A thumbnail's ⋮: Open in the editor, as a video's and a carousel's ⋮ have
 * it. A thumbnail is renamed and deleted in the Thumbnail editor.
 */
function ThumbnailMenu({ onOpen }: { onOpen: () => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <FoldingMenu label="More for this thumbnail" fit align="end" open={open} onOpenChange={setOpen}>
      <MenuAction
        icon={<PencilLineIcon className="size-4" />}
        onClick={() => {
          setOpen(false)
          onOpen()
        }}
      >
        Open in the editor
      </MenuAction>
    </FoldingMenu>
  )
}

function VideoPanel({ projectId, draft, onOpen, onShowDraft, onChanged, onDeleted }: PanelProps<"video">) {
  const navigate = useNavigate()
  const { anotherLanguage } = useDraftPlace()
  const exports = useProjectExports(draft.id)
  // Read again when the draft is saved, and when an export starts, finishes or fails.
  const jobsKey = exports.jobs.map((job) => `${job.id}:${job.status}`).join(",")
  const details = useLoad(() => loadVideoDraftDetails(draft.id, true), getDraftDetailsErrorMessage, {
    keys: [draft.id, draft.updatedAt, jobsKey],
  })
  // Exports are watched by the Export button's own reads above; a clip getting ready is read again here.
  useReadAgainWhile(Boolean(details.data?.preparing), WAITING_RECHECK_MS.preparing, details.retry, details.data)

  const shown = details.data && details.data.id === draft.id ? details.data : null
  const ready = shown ? newestReadyExport(shown.exports) : null
  return (
    <PanelFrame
      draft={draft}
      menu={
        <VideoMenu details={shown} exports={exports}>
          {(onExport) => (
            <DraftMenu
              kind="video"
              id={draft.id}
              name={draft.name}
              onRenamed={onChanged}
              onDuplicated={(copyId) => {
                onChanged()
                onShowDraft(copyId)
              }}
              onDeleted={onDeleted}
              onOpenEditor={onOpen}
              onExport={onExport}
              exporting={exports.running}
              onMakeThumbnail={() => void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: draft.id } })}
              onAnotherLanguage={anotherLanguage}
              languages={shown ? <LanguagesList details={shown} showVideo={onShowDraft} /> : undefined}
            />
          )}
        </VideoMenu>
      }
      top={
        <>
          {ready ? (
            // Part 12: the newest finished export plays here, the way a Published item's file does.
            <video
              key={ready.id}
              src={`/api/v1/video/exports/${ready.id}/file`}
              poster={ready.has_thumbnail ? `/api/v1/video/exports/${ready.id}/cover` : draft.thumbnailUrl || undefined}
              controls
              playsInline
              preload="metadata"
              className="max-h-[60vh] w-full rounded-md bg-black"
            />
          ) : (
            <VideoPicture
              draft={draft}
              details={shown}
              onMake={() => void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: draft.id } })}
              onEdit={(thumbnailId) =>
                void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { thumbnail: thumbnailId, video: draft.id } })
              }
            />
          )}
          {shown ? (
            <DraftStandingLines exports={shown.exports} wentOut={shown.wentOut} preparing={shown.preparing} fromRun={shown.fromRun} projectId={projectId} />
          ) : null}
          {details.error ? <ErrorRow message={details.error} onRetry={details.retry} /> : !shown ? <LoadingRow label="Reading the video…" /> : null}
        </>
      }
    >
      {shown ? <VideoDraftCards details={shown} live={null} spend={shown.spend} onChanged={details.retry} /> : null}
    </PanelFrame>
  )
}

/**
 * Export from the panel (Part 13): the editor's own Export popover, opened
 * from the ⋮ and drawn against it, fed from the last save, since no editor is
 * open here. What it makes is the video as it was last saved. Until the read
 * says what was saved, the ⋮ has no Export.
 */
function VideoMenu({
  details,
  exports,
  children,
}: {
  details: VideoDraftDetails | null
  exports: ReturnType<typeof useProjectExports>
  children: (onExport: (() => void) | undefined) => React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  const saved = details?.saved
  const footageSizes = React.useMemo(
    () => new Map((saved?.footageSizes ?? []).map((size) => [size.mediaId, { bytesPerSecond: size.bytesPerSecond }])),
    [saved?.footageSizes]
  )
  if (!details || !saved) return children(undefined)
  return (
    <ExportPopover
      open={open}
      onOpenChange={setOpen}
      videoId={details.id}
      videoName={details.name}
      projectAspect={details.aspect as AspectRatio}
      projectMs={details.durationMs}
      frameRate={videoFrameRate(saved.frameRate.picked, saved.frameRate.footage)}
      tracks={saved.timeline.tracks}
      footageSizes={footageSizes}
      jobs={exports.jobs}
      onJobsChange={exports.setJobs}
      hasIntroOutro={saved.hasIntroOutro}
    >
      {children(() => setOpen(true))}
    </ExportPopover>
  )
}

/** A carousel: its slides, then This carousel, Exports and Where it went out (Part 23). */
function CarouselPanel({ projectId, draft, onOpen, onShowDraft, onChanged, onDeleted }: PanelProps<"carousel">) {
  const details = useLoad(() => loadCarouselDraftDetails(draft.id), getDraftDetailsErrorMessage, { keys: [draft.id, draft.updatedAt] })
  const shown = details.data && details.data.id === draft.id ? details.data : null
  return (
    <PanelFrame
      draft={draft}
      menu={
        <DraftMenu
          kind="carousel"
          id={draft.id}
          name={draft.name}
          onRenamed={onChanged}
          onDuplicated={(copyId) => {
            onChanged()
            onShowDraft(copyId)
          }}
          onDeleted={onDeleted}
          onOpenEditor={onOpen}
        />
      }
      top={
        <>
          <CarouselSlides projectId={projectId} carouselId={draft.id} updatedAt={draft.updatedAt} />
          {shown ? <DraftStandingLines exports={shown.exports} wentOut={shown.wentOut} projectId={projectId} /> : null}
          {details.error ? <ErrorRow message={details.error} onRetry={details.retry} /> : null}
        </>
      }
    >
      {shown ? <CarouselDraftCards details={shown} onChanged={details.retry} /> : null}
    </PanelFrame>
  )
}

/** A carousel's saved slides, one at a time at the panel's width, read again whenever it was saved since. */
function CarouselSlides({ projectId, carouselId, updatedAt }: { projectId: string; carouselId: string; updatedAt: string }) {
  const opened = useLoad(() => openCarousel(projectId, carouselId), getCarouselErrorMessage, { keys: [projectId, carouselId, updatedAt] })
  if (opened.error) return <ErrorRow message={opened.error} onRetry={opened.retry} />
  const carousel = opened.data?.carousel
  if (!carousel) return <LoadingRow label="Opening the slides…" />
  if (!carousel.slides.length) return <p className="text-sm text-muted-foreground">This carousel has no slides yet.</p>
  return (
    // Each slide the panel's full width, the rest a swipe away (Tyler, 3 Dec 2026: "carousel should fill the width").
    <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto">
      {carousel.slides.map((slide, index) => (
        <div key={slide.id} className="w-full shrink-0 snap-start overflow-hidden rounded-md border">
          <StaticSlidePreview slide={slide} format={carousel.format} index={index} count={carousel.slides.length} />
        </div>
      ))}
    </div>
  )
}

/** A thumbnail: its picture, then This thumbnail, the same card its editor shows (Part 24). */
function ThumbnailPanel({ draft, onOpen }: { draft: Extract<ContentDraft, { kind: "thumbnail" }>; onOpen: () => void }) {
  return (
    <PanelFrame draft={draft} menu={<ThumbnailMenu onOpen={onOpen} />} top={<Picture draft={draft} />}>
      <ThisThumbnailCard thumbnail={{ id: draft.id, shape: draft.shape, forVideo: draft.forVideo, updatedAt: draft.updatedAt }} />
    </PanelFrame>
  )
}
