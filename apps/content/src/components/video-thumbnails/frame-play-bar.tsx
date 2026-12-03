import * as React from "react"
import { FilmIcon, Loader2Icon } from "lucide-react"

import { Slider } from "@/components/ui/slider"
import { useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { framePreviewAt, getThumbnailErrorMessage } from "@/lib/api/video/thumbnails"
import { formatClock } from "@/lib/video/timeline-utils"

/** How long the bar waits after the last drag before it asks for the frame. */
const ASK_AFTER_MS = 250

/**
 * The Thumbnail editor's play bar (thumbnails.md): a strip under the board,
 * shown while the open thumbnail is for a video, where a frame is found by
 * dragging along the video (Tyler, 3 Nov 2026: "Shoudlnt there be a way to
 * play the video in the timeline so I can select a frame?"). It shows that
 * moment small, drawn by the server as an export would show it, and This
 * frame and the + menu's "From the play bar's frame" take it at full size.
 */
export function FramePlayBar() {
  const { video, frameMs, setFrameMs } = useThumbnails()
  // A video with nothing on it yet has no frame to ask for: its line says so, with no spinner.
  const videoId = video && video.durationMs > 0 ? video.id : null
  // The last frame read and the last failure, each with the video and moment it was for, so a moment still
  // being read shows the one before it under a spinner, and another video starts with no picture.
  const [shown, setShown] = React.useState<{ videoId: string; atMs: number; url: string } | null>(null)
  const [failed, setFailed] = React.useState<{ videoId: string; atMs: number; message: string } | null>(null)
  const picture = shown && shown.videoId === videoId ? shown.url : null
  const error = failed && failed.videoId === videoId && failed.atMs === frameMs ? failed.message : null
  const reading = videoId !== null && !error && !(shown?.videoId === videoId && shown.atMs === frameMs)

  // The frame under the bar, asked for once the drag settles; an older answer never covers a newer one.
  React.useEffect(() => {
    if (!videoId) return
    let live = true
    const timer = setTimeout(() => {
      framePreviewAt(videoId, frameMs)
        .then((answer) => live && setShown({ videoId, atMs: frameMs, url: answer.data_url }))
        .catch((failure) => live && setFailed({ videoId, atMs: frameMs, message: getThumbnailErrorMessage(failure) }))
    }, ASK_AFTER_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [videoId, frameMs])

  if (!video) return null
  const endMs = Math.max(0, video.durationMs)
  return (
    <div className="flex shrink-0 items-center gap-4 border-t px-4 py-3">
      {/* Two fifths of the bar, at most 18rem, so the slider and its words keep the rest on a phone. */}
      <div className="relative flex aspect-video w-2/5 max-w-72 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
        {picture ? (
          <img src={picture} alt={`${video.name} at ${formatClock(frameMs)}`} className="size-full object-contain" />
        ) : (
          <FilmIcon aria-hidden className="size-5 text-muted-foreground" />
        )}
        {reading ? (
          <span className="absolute right-1.5 bottom-1.5 rounded-full bg-background/80 p-1">
            <Loader2Icon aria-hidden className="size-3.5 animate-spin" />
          </span>
        ) : null}
      </div>
      <div className="grid min-w-0 flex-1 gap-2">
        <p className="truncate text-sm font-medium">{video.name}</p>
        <Slider
          aria-label="Moment in the video"
          min={0}
          max={Math.max(1, endMs)}
          step={100}
          value={[Math.min(frameMs, endMs)]}
          onValueChange={([next]) => setFrameMs(next ?? 0)}
          disabled={endMs <= 0}
        />
        <p className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span>{formatClock(frameMs)}</span>
          <span>{formatClock(endMs)}</span>
        </p>
        <p role={error ? "alert" : undefined} className="text-xs text-muted-foreground">
          {error ?? (endMs <= 0 ? "This video has nothing on it yet." : "Drag to find a frame, then pick This frame under Add.")}
        </p>
      </div>
    </div>
  )
}
