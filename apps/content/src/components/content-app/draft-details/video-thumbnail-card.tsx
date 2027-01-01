import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CircleCheckIcon, DownloadIcon, ImageIcon, ImagePlusIcon, Loader2Icon, PlayIcon, SettingsIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CoverImage } from "@/components/viral/cover-image"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"
import { CardButtons, DraftCard, WIDE_CARD_BUTTON } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { downloadThumbnailJpeg, getThumbnailErrorMessage } from "@/lib/api/video/thumbnails"
import type { RenderJobSummary } from "@/server/video/render-queue"
import { shapeRatio } from "@/lib/content-app/card-shape"
import { isNumber, keptKey, readKept, useKeptOwner, writeKept } from "@/lib/content-app/kept-in-browser"
import type { ArchiveItemView } from "@/lib/api/archive/items"
import type { VideoDraftDetails } from "@/lib/content-app/draft-details"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { mainThumbnail } from "@/lib/video/main-thumbnail"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * The video's main thumbnail, under Description (Tyler, 7 Dec 2026: "add
 * another block called "Thumbnail" under the discription block"; he picked
 * the main thumbnail and its buttons, on Content, the Editors block and in
 * the editor). The starred one, else the newest, with Edit and Download;
 * with none, "No thumbnail yet." and Make a thumbnail.
 * It is not the list of every thumbnail Tyler had taken off on 3 Dec 2026.
 */
export function ThumbnailCard({ details }: { details: VideoDraftDetails }) {
  const navigate = useNavigate()
  const { guest } = useDraftPlace()
  const made = mainThumbnail(details.thumbnails)

  function openThumbnails(thumbnailId?: string) {
    void navigate({
      to: guest ? "/guest/thumbnails/$projectId" : "/admin/thumbnails/$projectId",
      params: { projectId: details.projectId },
      search: thumbnailId ? { thumbnail: thumbnailId, video: details.id } : { video: details.id },
    })
  }

  return (
    <DraftCard id="thumbnail" title="Thumbnail" icon={<ImageIcon />}>
      {made ? (
        <div className="grid gap-3">
          <span
            className="flex w-full items-center justify-center overflow-hidden rounded-lg bg-muted"
            style={{ aspectRatio: shapeRatio(made.shape === "wide" ? "16:9" : "9:16") }}
          >
            {made.picture_url ? (
              <CoverImage
                src={made.picture_url}
                className="size-full object-contain"
                fallback={<ImageIcon className="size-6 text-muted-foreground" />}
              />
            ) : (
              <ThumbnailFill
                design={{ shape: made.shape, backgroundColor: made.background_color, layers: made.layers }}
                filterKey={`card-made-${made.id}`}
              />
            )}
          </span>
          {/* The card's title says what they act on, so they are just Edit and Download (Tyler, 7 Dec 2026). */}
          <CardButtons>
            <Button type="button" variant="outline" className={WIDE_CARD_BUTTON} onClick={() => openThumbnails(made.id)}>
              <SettingsIcon />
              Edit
            </Button>
            <DownloadThumbnailButton thumbnailId={made.id} />
          </CardButtons>
        </div>
      ) : (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">No thumbnail yet.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => openThumbnails()}>
            <ImagePlusIcon />
            Make a thumbnail
          </Button>
        </div>
      )}
    </DraftCard>
  )
}

/**
 * The YouTube-ready JPEG of a thumbnail, the same file the Thumbnail editor's
 * Download gives (Tyler, 5 Dec 2026: "add another button here that says
 * "Download thumbnail""). Says itself what went wrong.
 */
export async function downloadThumbnail(thumbnailId: string) {
  try {
    const file = await downloadThumbnailJpeg(thumbnailId)
    const link = document.createElement("a")
    link.href = file.data_url
    link.download = file.file_name
    link.click()
    dismissErrorToast()
  } catch (error) {
    showErrorToast(getThumbnailErrorMessage(error))
  }
}

function DownloadThumbnailButton({ thumbnailId }: { thumbnailId: string }) {
  const [busy, setBusy] = React.useState(false)
  return (
    <Button
      type="button"
      className={WIDE_CARD_BUTTON}
      disabled={busy}
      onClick={() => {
        setBusy(true)
        void downloadThumbnail(thumbnailId).finally(() => setBusy(false))
      }}
    >
      {busy ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
      Download
    </Button>
  )
}

/**
 * The newest finished export, at the top of the Video card (Tyler's picture,
 * 21 Dec 2026), with Edit and Download under it as the Thumbnail card has
 * (Tyler, 7 Dec 2026: "Same for videos"). It carries on from where it was
 * stopped, per export, in this browser (polish batch 3).
 */
export function ExportPlayer({
  job,
  poster,
  details,
  line,
}: {
  job: RenderJobSummary
  poster: string | undefined
  details: VideoDraftDetails
  line?: React.ReactNode
}) {
  return (
    <CardPlayer
      id={job.id}
      src={`/api/v1/video/exports/${job.id}/file`}
      poster={job.has_thumbnail ? `/api/v1/video/exports/${job.id}/cover` : poster}
      durationMs={job.duration_ms}
      download={`/api/v1/video/exports/${job.id}/file?filename=${encodeURIComponent(job.title ?? details.name)}`}
      edit={<EditVideoButton details={details} />}
      line={line}
    />
  )
}

/** A posting copy in the same place, for a video whose Wide and Tall are switched at the panel's top, or whose export is gone. */
export function CopyPlayer({
  copy,
  details,
  line,
}: {
  copy: Pick<ArchiveItemView, "id" | "fileUrl" | "coverUrl" | "durationMs">
  details: VideoDraftDetails
  line?: React.ReactNode
}) {
  return (
    <CardPlayer
      id={copy.id}
      src={copy.fileUrl}
      poster={copy.coverUrl || undefined}
      durationMs={copy.durationMs}
      download={copy.fileUrl}
      edit={<EditVideoButton details={details} />}
      line={line}
    />
  )
}

/** Opens the video in its editor, a guest's own one for a guest. */
export function EditVideoButton({ details }: { details: VideoDraftDetails }) {
  const navigate = useNavigate()
  const { guest } = useDraftPlace()
  return (
    <Button
      type="button"
      variant="outline"
      className={WIDE_CARD_BUTTON}
      onClick={() =>
        void navigate({
          to: guest ? "/guest/video-editor/$projectId" : "/admin/video-editor/$projectId",
          params: { projectId: details.projectId },
          search: { video: details.id },
        })
      }
    >
      <SettingsIcon />
      Edit
    </Button>
  )
}

/**
 * Where the video stands at the left, after a green tick, and when it last
 * changed at the right. In a narrow panel the second goes under the first.
 */
export function StandingLine({ standing, when }: { standing: string | null; when: string | null }) {
  if (!standing && !when) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
      {standing ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <CircleCheckIcon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          {standing}
        </span>
      ) : null}
      {when ? <span className="text-muted-foreground">{when}</span> : null}
    </div>
  )
}

/**
 * The top of a Video card: the player, `line` under it, then its buttons:
 * Edit for a video with an editor behind it, and Download where the person may
 * have the file.
 */
export function CardPlayer({
  id,
  src,
  poster,
  durationMs,
  download,
  edit,
  line,
}: {
  id: string
  src: string
  poster: string | undefined
  /** The file's own length, which an export of part of a video has shorter than the video's. */
  durationMs: number | null
  download: string | null
  edit?: React.ReactNode
  line?: React.ReactNode
}) {
  return (
    <div className="grid gap-3">
      {/* By its id, so another file starts on its own Play button. */}
      <Player key={id} id={id} src={src} poster={poster} durationMs={durationMs} />
      {line}
      {edit || download ? (
        <CardButtons>
          {edit}
          {/* A posting copy's file is on the storage's own address, where a browser opens it rather than saves it, so in a tab of its own, as the ⋮'s Download. */}
          {download ? (
            <Button asChild className={WIDE_CARD_BUTTON}>
              <a href={download} download {...(download.startsWith("/") ? {} : { target: "_blank", rel: "noreferrer" })}>
                <DownloadIcon />
                Download
              </a>
            </Button>
          ) : null}
        </CardButtons>
      ) : null}
    </div>
  )
}

/**
 * The video with a round Play button and its length over it, and the
 * browser's own controls once Play is clicked. It carries on from where it
 * was stopped.
 */
function Player({ id, src, poster, durationMs }: { id: string; src: string; poster: string | undefined; durationMs: number | null }) {
  const key = keptKey("export-player-at", useKeptOwner(), id)
  const player = React.useRef<HTMLVideoElement>(null)
  const [started, setStarted] = React.useState(false)

  function play() {
    setStarted(true)
    // The button goes once clicked, so the keyboard carries on in the player.
    player.current?.focus()
    player.current?.play().catch((failure: unknown) => {
      // Paused or left before it began is not a fault.
      if (failure instanceof DOMException && failure.name === "AbortError") return
      showErrorToast("The video could not be played. Try again.")
    })
  }

  return (
    <div className="relative overflow-hidden rounded-lg bg-black">
      <video
        ref={player}
        src={src}
        poster={poster}
        controls={started}
        tabIndex={started ? 0 : -1}
        playsInline
        preload="metadata"
        className="max-h-[60vh] w-full"
        onLoadedMetadata={(event) => {
          const at = readKept(key, isNumber)
          const video = event.currentTarget
          // Within a second of the end starts again from the beginning.
          if (at && at < video.duration - 1) video.currentTime = at
        }}
        onPause={(event) => writeKept(key, Math.round(event.currentTarget.currentTime * 10) / 10)}
        onEnded={() => writeKept(key, 0)}
      />
      {started ? null : (
        <button type="button" aria-label="Play" className="group/play absolute inset-0 flex cursor-pointer items-center justify-center outline-none" onClick={play}>
          <span className="flex size-12 items-center justify-center rounded-full bg-white text-black transition-transform group-hover/play:scale-105 group-focus-visible/play:ring-3 group-focus-visible/play:ring-ring">
            <PlayIcon className="size-5 fill-current" aria-hidden />
          </span>
          {durationMs ? (
            <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums">
              {formatClock(durationMs)}
            </span>
          ) : null}
        </button>
      )}
    </div>
  )
}
