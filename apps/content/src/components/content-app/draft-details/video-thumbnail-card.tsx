import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { DownloadIcon, ImageIcon, Loader2Icon, PencilLineIcon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CoverImage } from "@/components/viral/cover-image"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"
import { DraftCard } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { downloadThumbnailJpeg, getThumbnailErrorMessage } from "@/lib/api/video/thumbnails"
import type { RenderJobSummary } from "@/server/video/render-queue"
import { shapeRatio } from "@/lib/content-app/card-shape"
import { isNumber, keptKey, readKept, useKeptOwner, writeKept } from "@/lib/content-app/kept-in-browser"
import type { ArchiveItemView } from "@/lib/api/archive/items"
import type { VideoDraftDetails } from "@/lib/content-app/draft-details"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { mainThumbnail } from "@/lib/video/main-thumbnail"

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
        <div className="grid gap-2">
          <span
            className="flex w-full items-center justify-center overflow-hidden rounded-md bg-muted"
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
          <div className={BUTTON_ROW}>
              <Button type="button" variant="outline" className={THUMBNAIL_BUTTON} onClick={() => openThumbnails(made.id)}>
                <PencilLineIcon />
                Edit
              </Button>
            <DownloadThumbnailButton thumbnailId={made.id} />
          </div>
        </div>
      ) : (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-muted-foreground">No thumbnail yet.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => openThumbnails()}>
            <PlusIcon />
            Make a thumbnail
          </Button>
        </div>
      )}
    </DraftCard>
  )
}

/** Edit and Download: full width, and a label wraps rather than runs past its button. */
const THUMBNAIL_BUTTON = "h-auto min-h-9 w-full min-w-0 whitespace-normal"

/**
 * Edit and Download side by side whenever both fit, about 264px, and one above
 * the other below that, as at the panel's narrowest, about 170px (Tyler, 7 Dec
 * 2026: "why does it need 2 row", of a card about 317px wide, when the rule
 * was 320px for the longer labels).
 */
const BUTTON_ROW = "grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2"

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
      Download
    </Button>
  )
}

/**
 * The newest finished export, at the foot of the Video card (Tyler, 7 Dec
 * 2026: "Move the video into the "this video block""; he picked the bottom,
 * under the rows), with Edit and Download under it as the Thumbnail card has
 * (Tyler, 7 Dec 2026: "Same for videos"). It carries on from where it was
 * stopped, per export, in this browser (polish batch 3).
 */
export function ExportPlayer({ job, poster, details }: { job: RenderJobSummary; poster: string | undefined; details: VideoDraftDetails }) {
  return (
    <CardPlayer
      id={job.id}
      src={`/api/v1/video/exports/${job.id}/file`}
      poster={job.has_thumbnail ? `/api/v1/video/exports/${job.id}/cover` : poster}
      download={`/api/v1/video/exports/${job.id}/file?filename=${encodeURIComponent(job.title ?? details.name)}`}
      edit={<EditVideoButton details={details} />}
    />
  )
}

/** A posting copy in the same place, for a video whose Wide and Tall are switched at the panel's top, or whose export is gone. */
export function CopyPlayer({ copy, details }: { copy: Pick<ArchiveItemView, "id" | "fileUrl" | "coverUrl">; details: VideoDraftDetails }) {
  return <CardPlayer id={copy.id} src={copy.fileUrl} poster={copy.coverUrl || undefined} download={copy.fileUrl} edit={<EditVideoButton details={details} />} />
}

/** Opens the video in its editor, a guest's own one for a guest. */
function EditVideoButton({ details }: { details: VideoDraftDetails }) {
  const navigate = useNavigate()
  const { guest } = useDraftPlace()
  return (
    <Button
      type="button"
      variant="outline"
      className={THUMBNAIL_BUTTON}
      onClick={() =>
        void navigate({
          to: guest ? "/guest/video-editor/$projectId" : "/admin/video-editor/$projectId",
          params: { projectId: details.projectId },
          search: { video: details.id },
        })
      }
    >
      <PencilLineIcon />
      Edit
    </Button>
  )
}

/**
 * The player at the foot of a Video card, which carries on from where it was
 * stopped, with its buttons under it: Edit for a video with an editor behind
 * it, and Download where the person may have the file.
 */
export function CardPlayer({
  id,
  src,
  poster,
  download,
  edit,
}: {
  id: string
  src: string
  poster: string | undefined
  download: string | null
  edit?: React.ReactNode
}) {
  const key = keptKey("export-player-at", useKeptOwner(), id)
  return (
    <div className="grid gap-2">
      <video
        key={id}
        src={src}
        poster={poster}
        controls
        playsInline
        preload="metadata"
        className="max-h-[60vh] w-full rounded-md bg-black"
        onLoadedMetadata={(event) => {
          const at = readKept(key, isNumber)
          const video = event.currentTarget
          // Within a second of the end starts again from the beginning.
          if (at && at < video.duration - 1) video.currentTime = at
        }}
        onPause={(event) => writeKept(key, Math.round(event.currentTarget.currentTime * 10) / 10)}
        onEnded={() => writeKept(key, 0)}
      />
      {edit || download ? (
        <div className={BUTTON_ROW}>
          {edit}
          {/* A posting copy's file is on the storage's own address, where a browser opens it rather than saves it, so in a tab of its own, as the ⋮'s Download. */}
          {download ? (
            <Button asChild variant="outline" className={THUMBNAIL_BUTTON}>
              <a href={download} download {...(download.startsWith("/") ? {} : { target: "_blank", rel: "noreferrer" })}>
                <DownloadIcon />
                Download
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
