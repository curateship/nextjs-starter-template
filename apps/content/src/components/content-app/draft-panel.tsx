import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { DownloadIcon, LanguagesIcon, Loader2Icon, MapIcon, UploadIcon } from "lucide-react"

import { cardSeen, EditorCaption, ItemStatusCard } from "@/components/archive/archive-item-panel"
import { CaptionsCard, copyStatus, ItemPreview, ItemTextLines, ShapeTabs, useArchiveItem } from "@/components/archive/archive-item-parts"
import { LandPostingCopy } from "@/components/archive/land-posting-copy"
import { downloadActions } from "@/components/archive/upload-actions"
import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { ArchivedVideoPanel } from "@/components/content-app/archived-video-panel"
import { DRAFT_ICONS, draftShape, type ContentDraft } from "@/components/content-app/content-layout"
import type { DraftActions } from "@/components/content-app/draft-actions"
import { CarouselDraftCards } from "@/components/content-app/draft-details/carousel-draft-cards"
import { DraftCard, DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { CardsError, DraftFrame } from "@/components/content-app/draft-details/draft-frame"
import { CarouselLines, MoveToLine, NameAndStatusLines, ThumbnailLines, VideoLines } from "@/components/content-app/draft-details/draft-lines"
import { useReadAgainWhile, WAITING_RECHECK_MS, type DraftLinkedPanel, type DraftPlace } from "@/components/content-app/draft-details/draft-place"
import { RouteTab } from "@/components/content-app/draft-details/route-tab"
import { hasLanguages, hasOrigin, LanguagesList, OriginLines, otherCopies, VideoDraftCards, WentOutLines } from "@/components/content-app/draft-details/video-draft-cards"
import { downloadThumbnail } from "@/components/content-app/draft-details/video-thumbnail-card"
import { useShareLinkActions } from "@/components/content-app/share-link-actions"
import { PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ExportPopover } from "@/components/video-editor/export-popover"
import { useProjectExports } from "@/components/video-editor/use-project-exports"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"
import { CoverImage } from "@/components/viral/cover-image"
import type { ArchiveCard } from "@/lib/api/archive/items"
import { getDraftDetailsErrorMessage, loadCarouselDraftDetails, loadVideoDraftDetails } from "@/lib/api/content-app/draft-details"
import { getCarouselErrorMessage, openCarousel } from "@/lib/api/video/carousels"
import { shapeRatio } from "@/lib/content-app/card-shape"
import { archiveCopyArriving, standingWords, type DraftArchiveCopy, type VideoDraftDetails } from "@/lib/content-app/draft-details"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { videoFrameRate } from "@/lib/video/footage-frame-rate"
import { mainThumbnail } from "@/lib/video/main-thumbnail"
import { routeStops } from "@/lib/video/route"
import type { AspectRatio } from "@/lib/video/timeline-schema"

/** A finished video's or carousel's posting copy, which its project's Content plays and posts. */
export type PostingCopy = {
  /** The wide one first. Null while it has none yet. */
  card: ArchiveCard | null
  /** False until the list's copies are read, so a missing copy is not mistaken for none. */
  loaded: boolean
}

type PanelProps<Kind extends ContentDraft["kind"]> = {
  projectId: string
  draft: Extract<ContentDraft, { kind: Kind }>
  actions: DraftActions
  work: RecordWork
  /** Shows another draft of the project here, such as a language copy. */
  onShowDraft: (draftId: string) => void
  /** Left out in the Editors block, whose lists have no posting copies. */
  copy?: PostingCopy
}

/**
 * The right panel of a video, carousel or thumbnail
 * (`workspace/docs/draft-panel.md`), on a project's Content and in the Editors
 * block. What it looks like comes first, then Details, then the cards its
 * editor shows with nothing picked, in the same order (Tyler, 3 Dec 2026: "The
 * editor right panel and the project's content right panel should be as one").
 * A finished (Exported or Posted) one also has what its posting copy says:
 * where it went out, the drafts waiting for it and its captions (Tyler, 16 Dec
 * 2026: "why does exported videos right panel missing 90% of the cards?").
 * What can be done to it is the footer, the same as on its row.
 */
export function DraftPanel({ draft, ...rest }: Omit<PanelProps<"video">, "draft"> & { draft: ContentDraft }) {
  const place = useContentPlace(rest.projectId, draft, rest.onShowDraft)
  return (
    <DraftPlaceProvider value={place}>
      {draft.kind === "video" && draft.status === "archived" ? (
        <ArchivedVideoPanel key={draft.id} projectId={rest.projectId} draft={draft} actions={rest.actions} />
      ) : draft.kind === "video" ? (
        <VideoPanel key={draft.id} {...rest} draft={draft} />
      ) : draft.kind === "carousel" ? (
        <CarouselPanel key={draft.id} {...rest} draft={draft} />
      ) : (
        <ThumbnailPanel key={draft.id} {...rest} draft={draft} />
      )}
    </DraftPlaceProvider>
  )
}

/** Where the cards sit: Content, the owner's, with the video's editor a link away. */
function useContentPlace(projectId: string, draft: ContentDraft, onShowDraft: (draftId: string) => void): DraftPlace {
  const navigate = useNavigate()
  // An Archived video has no files left for the editor, so its cards offer nothing that opens it.
  const inEditor = draft.kind === "video" && draft.status !== "archived"
  const open = (panel: DraftLinkedPanel | "translate") =>
    void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel } })
  return {
    where: "content",
    // A guest's Content lists no drafts, so this panel is the owner's.
    guest: false,
    openPanel: inEditor ? open : undefined,
    showVideo: onShowDraft,
    anotherLanguage: inEditor ? () => open("translate") : undefined,
  }
}

/** A finished draft's posting copy, read for its cards, and what makes one while there is none. */
function usePostingCopy(draft: ContentDraft, copy: PostingCopy | undefined, work: RecordWork) {
  const finished = draft.status === "exported" || draft.status === "posted"
  const card = (finished && copy?.card) || null
  const itemId = card?.id ?? null
  const read = useArchiveItem(itemId, card ? cardSeen(card) : "")
  return {
    ...read,
    itemId,
    status: read.item ? copyStatus(read.item, true, read.patch) : undefined,
    /** The copy is still being read, and the cards say what it says. */
    waiting: itemId !== null && !read.item && !read.error,
    landing: finished && copy?.loaded && !itemId ? <LandPostingCopy key={draft.id} draft={draft} onLanded={() => void work.refresh()} /> : null,
  }
}

/** Where it went out, as a tab of Details: each posting copy but the one whose status is already in the panel's own card. */
function wentOutTab(wentOut: DraftArchiveCopy[], postedCopyId: string | null) {
  const others = otherCopies(wentOut, postedCopyId ?? undefined)
  return others.length ? { key: "went-out", name: "Went out", lines: <WentOutLines wentOut={others} /> } : null
}

/** What only a posting copy has: the caption it was exported with, and its captions per network. */
function CopyCards({ copy }: { copy: ReturnType<typeof usePostingCopy> }) {
  if (!copy.item) return null
  return (
    <>
      <EditorCaption item={copy.item} />
      {copy.item.status === "ready" ? <CaptionsCard key={copy.item.id} item={copy.item} onSaved={(captions) => copy.patch({ captions })} /> : null}
    </>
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
  return { details, shown: details.data?.id === draft.id ? details.data : null }
}

/** A video: its Video card with the newest export playing, Details, then its editor's cards, its languages, a walk's route and its captions. */
function VideoPanel({ projectId, draft, actions, work, onShowDraft, copy: posting }: PanelProps<"video">) {
  const exports = useProjectExports(draft.id)
  // Read again when the draft is saved, and when an export starts, finishes or fails.
  const jobsKey = exports.jobs.map((job) => `${job.id}:${job.status}`).join(",")
  const { details, shown } = useVideoDetails(draft, jobsKey)
  const copy = usePostingCopy(draft, posting, work)
  const share = useShareLinkActions({ exports: shown?.exports ?? null, onChanged: details.retry })
  // When where the video stands changes while its panel is open (an export finishing, a post going out), the
  // list beside it reads itself again, so its card stops saying Draft (Polish/13 Part 1).
  const standing = shown ? standingWords(shown.exports, shown.wentOut, false) : undefined
  const lastStanding = React.useRef(standing)
  const readList = React.useEffectEvent(() => void work.refresh())
  React.useEffect(() => {
    if (standing === undefined) return
    if (lastStanding.current !== undefined && lastStanding.current !== standing) readList()
    lastStanding.current = standing
  }, [standing])
  const error = details.error ?? copy.error
  const isWalk = shown ? routeStops(shown.subtitles).length > 0 : false
  return (
    <DraftFrame
      draft={draft}
      actions={actions}
      body={
        <>
          {copy.landing}
          {shown?.preparing ? (
            <RecordNotice>
              {shown.preparing} {plural(shown.preparing, "clip is", "clips are")} still getting ready to scrub.
            </RecordNotice>
          ) : null}
          {shown?.exports.newest[0]?.status === "error" ? <RecordNotice>Its newest export failed.</RecordNotice> : null}
          {error ? <CardsError message={error} onRetry={details.error ? details.retry : copy.retry} /> : null}
          {copy.item ? <ShapeTabs item={copy.item} onPick={copy.pickShape} /> : null}
          {shown && !copy.waiting ? (
            <>
              <VideoDraftCards
                details={shown}
                live={null}
                spend={shown.spend}
                onChanged={details.retry}
                copy={copy.item ?? undefined}
                status={copy.status}
                after={
                  <RecordDetails
                    storageId="content-draft-details"
                    tabs={[
                      {
                        key: "general",
                        name: "General",
                        lines: (
                          <PropertyRows>
                            <NameAndStatusLines draft={draft} actions={actions} status={standing} />
                            <VideoLines details={shown} />
                            {copy.item ? <ItemTextLines item={copy.item} patch={copy.patch} /> : null}
                            <MoveToLine projectId={projectId} busy={actions.busyId === draft.id} move={(target) => actions.move(draft, target)} />
                          </PropertyRows>
                        ),
                      },
                      hasOrigin(shown) ? { key: "came-from", name: "Came from", lines: <OriginLines details={shown} /> } : null,
                      wentOutTab(shown.wentOut, copy.itemId),
                    ]}
                  />
                }
              />
              {hasLanguages(shown) ? (
                <DraftCard id="languages" title="Languages" icon={<LanguagesIcon />}>
                  <LanguagesList details={shown} showVideo={onShowDraft} />
                </DraftCard>
              ) : null}
              {isWalk ? (
                <DraftCard id="route" title="Route" icon={<MapIcon />}>
                  <RouteTab videoId={shown.id} subtitles={shown.subtitles} />
                </DraftCard>
              ) : null}
              <CopyCards copy={copy} />
            </>
          ) : error ? null : (
            <LoadingRow label="Reading the video" />
          )}
        </>
      }
      footer={
        <VideoFooter
          details={shown}
          exports={exports}
          actionsWith={(exporting) => actions.actionsFor(draft, [...exporting, ...share, ...(copy.item ? downloadActions(copy.item) : [])])}
        />
      }
    />
  )
}

/**
 * A video's footer with Export in it (Part 13): the editor's own Export
 * popover, hung from the footer and fed from the last save, since no editor is
 * open here. What it makes is the video as it was last saved. Until the read
 * says what was saved there is no Export.
 */
function VideoFooter({
  details,
  exports,
  actionsWith,
}: {
  details: VideoDraftDetails | null
  exports: ReturnType<typeof useProjectExports>
  actionsWith: (exporting: RecordAction[]) => RecordAction[]
}) {
  const [open, setOpen] = React.useState(false)
  const saved = details?.saved
  const footageSizes = React.useMemo(
    () => new Map((saved?.footageSizes ?? []).map((size) => [size.mediaId, { bytesPerSecond: size.bytesPerSecond }])),
    [saved?.footageSizes]
  )
  const footer = (exporting: RecordAction[]) => (
    <RecordFooter kind="content-video" defaults={["editor", "export"]} label="More for this video" actions={actionsWith(exporting)} />
  )
  if (!details || !saved) return footer([])
  return (
    <ExportPopover
      anchorClassName="w-full"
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
      {footer([
        {
          tick: "export",
          label: exports.running ? "Exporting" : "Export",
          icon: exports.running ? Loader2Icon : UploadIcon,
          act: () => setOpen((now) => !now),
        },
      ])}
    </ExportPopover>
  )
}

/** A carousel: its slides, Details, where it stands, its exports and where they went out (Part 23). */
function CarouselPanel({ projectId, draft, actions, work, copy: posting }: PanelProps<"carousel">) {
  const details = useLoad(() => loadCarouselDraftDetails(draft.id), getDraftDetailsErrorMessage, { keys: [draft.id, draft.updatedAt] })
  const shown = details.data?.id === draft.id ? details.data : null
  const copy = usePostingCopy(draft, posting, work)
  const error = details.error ?? copy.error
  const standing = shown ? standingWords(shown.exports, shown.wentOut, false) : null
  return (
    <DraftFrame
      draft={draft}
      actions={actions}
      body={
        <>
          {copy.landing}
          {error ? <CardsError message={error} onRetry={details.error ? details.retry : copy.retry} /> : null}
          <div className="py-3">
            {copy.item ? <ItemPreview item={copy.item} /> : copy.waiting ? null : <CarouselSlides projectId={projectId} carouselId={draft.id} updatedAt={draft.updatedAt} />}
          </div>
          {shown ? (
            <>
              <RecordDetails
                storageId="content-draft-details"
                tabs={[
                  {
                    key: "general",
                    name: "General",
                    lines: (
                      <PropertyRows>
                        <NameAndStatusLines draft={draft} actions={actions} status={standing} />
                        <CarouselLines details={shown} />
                        {copy.item ? <ItemTextLines item={copy.item} patch={copy.patch} /> : null}
                      </PropertyRows>
                    ),
                  },
                  wentOutTab(shown.wentOut, copy.itemId),
                ]}
              />
              {copy.item && copy.status ? <ItemStatusCard item={copy.item} status={copy.status} /> : null}
              <CarouselDraftCards details={shown} onChanged={details.retry} />
              <CopyCards copy={copy} />
            </>
          ) : null}
        </>
      }
      footer={
        <RecordFooter
          kind="content-carousel"
          defaults={["editor", "make-video"]}
          label="More for this carousel"
          actions={actions.actionsFor(draft, copy.item ? downloadActions(copy.item) : [])}
        />
      }
    />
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

/** A thumbnail: its image at the panel's full width (Tyler, 2 Dec 2026: "this shoould be the width of the panel"), then Details (Part 24). */
function ThumbnailPanel({ draft, actions }: PanelProps<"thumbnail">) {
  const Icon = DRAFT_ICONS.thumbnail
  const [downloading, setDownloading] = React.useState(false)
  return (
    <DraftFrame
      draft={draft}
      actions={actions}
      body={
        <>
          <div className="py-3">
            <span className="flex w-full items-center justify-center overflow-hidden rounded-md bg-muted" style={{ aspectRatio: shapeRatio(draftShape(draft)) }}>
              {draft.thumbnailUrl ? (
                <CoverImage src={draft.thumbnailUrl} className="size-full object-contain" fallback={<Icon className="size-6 text-muted-foreground" />} />
              ) : (
                <ThumbnailFill design={draft.design} filterKey={`panel-${draft.id}`} />
              )}
            </span>
          </div>
          <RecordDetails storageId="content-draft-details">
            <PropertyRows>
              <NameAndStatusLines draft={draft} actions={actions} />
              <ThumbnailLines draft={draft} />
            </PropertyRows>
          </RecordDetails>
        </>
      }
      footer={
        <RecordFooter
          kind="content-thumbnail"
          defaults={["editor", "download"]}
          label="More for this thumbnail"
          actions={actions.actionsFor(draft, [
            {
              tick: "download",
              label: "Download",
              icon: DownloadIcon,
              busy: downloading,
              act: () => {
                setDownloading(true)
                void downloadThumbnail(draft.id).finally(() => setDownloading(false))
              },
            },
          ])}
        />
      }
    />
  )
}
