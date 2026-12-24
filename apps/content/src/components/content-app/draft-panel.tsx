import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ArchiveIcon, ImagePlusIcon, LanguagesIcon, PencilLineIcon } from "lucide-react"

import { ArchiveItemPanel } from "@/components/archive/archive-item-panel"
import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { CoverImage } from "@/components/viral/cover-image"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"
import { DRAFT_ICONS, draftShape, type ContentDraft } from "@/components/content-app/content-layout"
import { ArchivedVideoPanel } from "@/components/content-app/archived-video-panel"
import { CarouselDraftCards } from "@/components/content-app/draft-details/carousel-draft-cards"
import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace, useReadAgainWhile, WAITING_RECHECK_MS, type DraftPlace } from "@/components/content-app/draft-details/draft-place"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { ThisThumbnailCard } from "@/components/content-app/draft-details/thumbnail-card"
import { DraftPanelFrame, DraftPanelHide } from "@/components/content-app/draft-details/draft-panel-frame"
import { DraftMenu } from "@/components/content-app/draft-details/draft-menu"
import { RouteTab } from "@/components/content-app/draft-details/route-tab"
import { ShareLinkRows } from "@/components/content-app/share-link-rows"
import { useShareLink } from "@/components/content-app/use-share-link"
import { DraftStandingLines, LanguagesList, VideoDraftCards } from "@/components/content-app/draft-details/video-draft-cards"
import { ExportPopover } from "@/components/video-editor/export-popover"
import { useProjectExports } from "@/components/video-editor/use-project-exports"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getDraftDetailsErrorMessage, loadCarouselDraftDetails, loadVideoDraftDetails } from "@/lib/api/content-app/draft-details"
import { getCarouselErrorMessage, openCarousel } from "@/lib/api/video/carousels"
import { goesToBin } from "@/lib/content-app/deleting"
import { shapeRatio } from "@/lib/content-app/card-shape"
import { archiveCopyArriving, standingWords, type VideoDraftDetails } from "@/lib/content-app/draft-details"
import { useLoad } from "@/lib/hooks/use-load"
import { videoFrameRate } from "@/lib/video/footage-frame-rate"
import { mainThumbnail } from "@/lib/video/main-thumbnail"
import { routeStops } from "@/lib/video/route"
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
  bin = true,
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
  /** False in No project, which has no Bin to put a finished one back from, so its Delete asks and is for good. */
  bin?: boolean
  /** The hide button at the header's edge, on the Projects dashboard, whose right panel shuts from it. */
  collapse?: boolean
}) {
  const place = useContentPlace(projectId, draft, onShowDraft)
  return (
    <DraftPlaceProvider value={place}>
      <DraftPanelHide value={collapse}>
        {draft.kind === "video" && draft.status === "archived" ? (
          <ArchivedVideoPanel key={draft.id} projectId={projectId} draft={draft} onChanged={onChanged} onLeft={onDeleted} />
        ) : draft.kind === "video" ? (
          <VideoPanel key={draft.id} projectId={projectId} draft={draft} onOpen={onOpen} onShowDraft={onShowDraft} onChanged={onChanged} onDeleted={onDeleted} toBin={bin && goesToBin(draft)} />
        ) : draft.kind === "carousel" ? (
          <CarouselPanel key={draft.id} projectId={projectId} draft={draft} onOpen={onOpen} onShowDraft={onShowDraft} onChanged={onChanged} onDeleted={onDeleted} toBin={bin && goesToBin(draft)} />
        ) : (
          <ThumbnailPanel draft={draft} onOpen={onOpen} />
        )}
      </DraftPanelHide>
    </DraftPlaceProvider>
  )
}

/** Where the cards sit: Content, the owner's, with the video's editor a link away. */
function useContentPlace(projectId: string, draft: ContentDraft, onShowDraft: (draftId: string) => void): DraftPlace {
  const navigate = useNavigate()
  return {
    where: "content",
    // A guest's Content lists no drafts, so this panel is the owner's.
    guest: false,
    // An Archived video has no files left for the editor, so its cards offer nothing that opens it.
    openPanel:
      draft.kind === "video" && draft.status !== "archived"
        ? (panel) => void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel } })
        : undefined,
    showVideo: onShowDraft,
    anotherLanguage:
      draft.kind === "video" && draft.status !== "archived"
        ? () => void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel: "translate" } })
        : undefined,
  }
}

type FinishedPanelProps<Kind extends ContentDraft["kind"]> = {
  projectId: string
  draft: Extract<ContentDraft, { kind: Kind }>
  /** The posting copy the panel plays, posts and says the status of. Where it went out leaves it out. */
  itemId: string
  onOpen: (itemId: string | undefined) => void
  onOpenEditor: () => void
  onShowDraft: (draftId: string) => void
  onChanged: () => void
  /** Asks to archive it. The window is the page's, as the list reads itself again once it is Archived. */
  onArchive: (close: () => void) => void
}

/**
 * A finished (Exported or Posted) video's or carousel's right panel: its
 * posting copy's (`ArchiveItemPanel`), with the draft's own cards in it
 * (Tyler, 16 Dec 2026: "why does exported videos right panel missing 90% of
 * the cards? like subtiles, thumbnails etc.."), the same cards in the same
 * order as its draft panel and its editor show, and what its draft ⋮ has on
 * its ⋮.
 */
export function FinishedDraftPanel({ draft, ...rest }: Omit<FinishedPanelProps<"video">, "draft"> & { draft: Extract<ContentDraft, { kind: "video" | "carousel" }> }) {
  const place = useContentPlace(rest.projectId, draft, rest.onShowDraft)
  return (
    <DraftPlaceProvider value={place}>
      {draft.kind === "video" ? <FinishedVideoPanel {...rest} draft={draft} /> : <FinishedCarouselPanel {...rest} draft={draft} />}
    </DraftPlaceProvider>
  )
}

/** A finished video's: its status in its Video card, its share link and Archived on the ⋮, and a walk's Route tab. */
function FinishedVideoPanel({ projectId, draft, itemId, onOpen, onOpenEditor, onChanged, onArchive }: FinishedPanelProps<"video">) {
  const { details, shown } = useVideoDetails(draft, "")
  const shareLink = useShareLink({ exports: shown?.exports ?? null, onChanged: details.retry })
  return (
    <>
      <ArchiveItemPanel
        itemId={itemId}
        canManage
        onChanged={onChanged}
        onOpen={onOpen}
        onOpenEditor={onOpenEditor}
        cards={(copy, status) =>
          details.error ? (
            <CardsError message={details.error} onRetry={details.retry} />
          ) : shown ? (
            <VideoDraftCards
              details={shown}
              live={null}
              spend={shown.spend}
              onChanged={details.retry}
              postedCopyId={itemId}
              copy={copy}
              status={status}
            />
          ) : null
        }
        menuActions={(close) => (
          <FinishedVideoActions projectId={projectId} videoId={draft.id} close={close} onArchive={() => onArchive(close)}>
            <ShareLinkRows
              link={shareLink}
              onManage={() => {
                close()
                shareLink.manage()
              }}
            />
          </FinishedVideoActions>
        )}
        menuTabs={shown && routeStops(shown.subtitles).length ? [{ value: "route", label: "Route", content: <RouteTab videoId={shown.id} subtitles={shown.subtitles} /> }] : undefined}
      />
      {shareLink.dialog}
    </>
  )
}

function FinishedCarouselPanel({ draft, itemId, onOpen, onOpenEditor, onChanged }: FinishedPanelProps<"carousel">) {
  const { details, shown } = useCarouselDetails(draft)
  return (
    <ArchiveItemPanel
      itemId={itemId}
      canManage
      onChanged={onChanged}
      onOpen={onOpen}
      onOpenEditor={onOpenEditor}
      cards={() =>
        details.error ? (
          <CardsError message={details.error} onRetry={details.retry} />
        ) : shown ? (
          <CarouselDraftCards details={shown} onChanged={details.retry} postedCopyId={itemId} />
        ) : null
      }
    />
  )
}

/**
 * A finished video's ⋮ actions beside Open in the editor, as its draft ⋮ has
 * them: Make a thumbnail and Another language, the share link (`children`),
 * then Archived (archived-videos.md). A carousel has none.
 */
function FinishedVideoActions({
  projectId,
  videoId,
  close,
  onArchive,
  children,
}: {
  projectId: string
  videoId: string
  close: () => void
  onArchive: () => void
  children: React.ReactNode
}) {
  const navigate = useNavigate()
  return (
    <>
      <MenuAction
        icon={<ImagePlusIcon className="size-4" />}
        onClick={() => {
          close()
          void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: videoId } })
        }}
      >
        Make a thumbnail
      </MenuAction>
      <MenuAction
        icon={<LanguagesIcon className="size-4" />}
        onClick={() => {
          close()
          void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: videoId, panel: "translate" } })
        }}
      >
        Another language
      </MenuAction>
      {children}
      <MenuAction icon={<ArchiveIcon className="size-4" />} onClick={onArchive}>
        Archived
      </MenuAction>
    </>
  )
}

/** A failed read of the cards, in the panel's padding, since it is not a card. */
function CardsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="py-3">
      <ErrorRow message={message} onRetry={onRetry} />
    </div>
  )
}

/**
 * A video's details for its cards, read again when it is saved and when
 * `jobsKey` (its exports' states) changes, and while a clip gets ready or an
 * export's posting copy is still arriving, for Post to YouTube (Features/08
 * Part 6).
 */
function useVideoDetails(draft: Extract<ContentDraft, { kind: "video" }>, jobsKey: string) {
  const details = useLoad(() => loadVideoDraftDetails(draft.id, true), getDraftDetailsErrorMessage, {
    keys: [draft.id, draft.updatedAt, jobsKey],
  })
  useReadAgainWhile(
    Boolean(details.data?.preparing) || archiveCopyArriving(details.data?.wentOut ?? []),
    WAITING_RECHECK_MS.preparing,
    details.retry,
    details.data
  )
  const shown = details.data && details.data.id === draft.id ? details.data : null
  return { details, shown }
}

function useCarouselDetails(draft: Extract<ContentDraft, { kind: "carousel" }>) {
  const details = useLoad(() => loadCarouselDraftDetails(draft.id), getDraftDetailsErrorMessage, { keys: [draft.id, draft.updatedAt] })
  const shown = details.data && details.data.id === draft.id ? details.data : null
  return { details, shown }
}

type PanelProps<Kind extends ContentDraft["kind"]> = {
  projectId: string
  draft: Extract<ContentDraft, { kind: Kind }>
  onOpen: () => void
  onShowDraft: (draftId: string) => void
  onChanged: () => void
  onDeleted: () => void
  toBin: boolean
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

function VideoPanel({ projectId, draft, onOpen, onShowDraft, onChanged, onDeleted, toBin }: PanelProps<"video">) {
  const navigate = useNavigate()
  const { anotherLanguage } = useDraftPlace()
  const exports = useProjectExports(draft.id)
  // Read again when the draft is saved, and when an export starts, finishes or fails.
  const jobsKey = exports.jobs.map((job) => `${job.id}:${job.status}`).join(",")
  const { details, shown } = useVideoDetails(draft, jobsKey)
  // When where the video stands changes while its panel is open (an export finishing, a post going out), the
  // list beside it reads itself again, so its card stops saying Draft (Polish/13 Part 1).
  const standing = shown ? standingWords(shown.exports, shown.wentOut, false) : undefined
  const lastStanding = React.useRef(standing)
  React.useEffect(() => {
    if (standing === undefined) return
    if (lastStanding.current !== undefined && lastStanding.current !== standing) onChanged()
    lastStanding.current = standing
  }, [onChanged, standing])
  return (
    <DraftPanelFrame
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
              toBin={toBin}
              onOpenEditor={onOpen}
              onExport={onExport}
              exporting={exports.running}
              onMakeThumbnail={() => void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: draft.id } })}
              onAnotherLanguage={anotherLanguage}
              languages={shown ? <LanguagesList details={shown} showVideo={onShowDraft} /> : undefined}
              route={shown && routeStops(shown.subtitles).length ? <RouteTab videoId={shown.id} subtitles={shown.subtitles} /> : undefined}
              share={shown ? { exports: shown.exports, onChanged: details.retry } : undefined}
              move={{ projectId, onMoved: onDeleted }}
              onArchived={draft.status === "draft" ? undefined : onChanged}
            />
          )}
        </VideoMenu>
      }
      top={
        <>
          {shown ? (
            <DraftStandingLines exports={shown.exports} wentOut={shown.wentOut} preparing={shown.preparing} standing={false} />
          ) : null}
          {details.error ? <ErrorRow message={details.error} onRetry={details.retry} /> : !shown ? <LoadingRow label="Reading the video" /> : null}
        </>
      }
    >
      {shown ? <VideoDraftCards details={shown} live={null} spend={shown.spend} onChanged={details.retry} /> : null}
    </DraftPanelFrame>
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
      offer4k={details.footage4k}
      originalsDeleted={details.originalsDeleted}
      jobs={exports.jobs}
      onJobsChange={exports.setJobs}
      hasIntroOutro={saved.hasIntroOutro}
      picture={mainThumbnail(details.thumbnails)?.picture_url ?? null}
    >
      {children(() => setOpen(true))}
    </ExportPopover>
  )
}

/** A carousel: its slides, then This carousel, Exports and Where it went out (Part 23). */
function CarouselPanel({ projectId, draft, onOpen, onShowDraft, onChanged, onDeleted, toBin }: PanelProps<"carousel">) {
  const { details, shown } = useCarouselDetails(draft)
  return (
    <DraftPanelFrame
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
          toBin={toBin}
          onOpenEditor={onOpen}
        />
      }
      top={
        <>
          <CarouselSlides projectId={projectId} carouselId={draft.id} updatedAt={draft.updatedAt} />
          {shown ? <DraftStandingLines exports={shown.exports} wentOut={shown.wentOut} /> : null}
          {details.error ? <ErrorRow message={details.error} onRetry={details.retry} /> : null}
        </>
      }
    >
      {shown ? <CarouselDraftCards details={shown} onChanged={details.retry} /> : null}
    </DraftPanelFrame>
  )
}

/** A carousel's saved slides, one at a time at the panel's width, read again whenever it was saved since. */
function CarouselSlides({ projectId, carouselId, updatedAt }: { projectId: string; carouselId: string; updatedAt: string }) {
  const opened = useLoad(() => openCarousel(projectId, carouselId), getCarouselErrorMessage, { keys: [projectId, carouselId, updatedAt] })
  if (opened.error) return <ErrorRow message={opened.error} onRetry={opened.retry} />
  const carousel = opened.data?.carousel
  if (!carousel) return <LoadingRow label="Opening the slides" />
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
    <DraftPanelFrame draft={draft} menu={<ThumbnailMenu onOpen={onOpen} />} top={<Picture draft={draft} />}>
      <ThisThumbnailCard thumbnail={{ id: draft.id, shape: draft.shape, forVideo: draft.forVideo, updatedAt: draft.updatedAt }} onEdit={onOpen} />
    </DraftPanelFrame>
  )
}
