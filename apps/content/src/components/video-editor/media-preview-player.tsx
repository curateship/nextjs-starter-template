import * as React from "react"

import { Slider } from "@/components/ui/slider"
import type { PreviewMedia } from "@/components/video-editor/editor-store"
import type { MediaPreviewTransport } from "@/lib/video/media-preview-transport"
import { formatClock } from "@/lib/video/timeline-utils"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The time bar's row under the picture: its 6px line and the room the thumb needs. */
const TIME_BAR_ROOM = "2rem"

/** The editor frame's own look, so a file shows the way the timeline's picture does. */
const FRAME_LOOK: React.CSSProperties = {
  display: "block",
  borderRadius: 18,
  boxShadow: "0 8px 24px -6px rgba(20, 20, 30, 0.3), 0 0 0 1px rgba(0, 0, 0, 0.05)",
  background: "#000",
}

/**
 * A Media panel file in the player, over the timeline's picture
 * (media-preview.md). A video plays from its start with its sound, with a
 * time bar of its own right under the picture, as wide as the picture; a
 * picture shows still. Either fills the stage at its own shape. The element
 * that marks it, `data-media-preview-player`, also keeps a click on it from
 * sending the player back to the timeline.
 */
export function MediaPreviewPlayer({
  media,
  transport,
}: {
  media: PreviewMedia
  transport: MediaPreviewTransport
}) {
  // The file's own shape once the browser has read it; 16:9 until then.
  const [shape, setShape] = React.useState(16 / 9)
  const videoRef = React.useRef<HTMLVideoElement>(null)
  // The bar under the picture and the time bar drive this `<video>`, a new one for each file.
  React.useEffect(() => {
    transport.attach(videoRef.current)
    return () => transport.attach(null)
  }, [transport, media.id, media.kind])
  const room = media.kind === "video" ? TIME_BAR_ROOM : "0px"
  // As wide as the stage allows at the file's shape, leaving the time bar its row.
  const width = `min(100cqw, calc((100cqh - ${room}) * ${shape}))`

  return (
    <div
      data-media-preview-player
      data-keeps-media-preview
      className="absolute inset-0 z-[7] flex items-center justify-center [container-type:size]"
    >
      <div className="flex flex-col" style={{ width }}>
        {media.kind === "video" ? (
          <>
            <video
              key={media.id}
              ref={videoRef}
              src={media.url}
              autoPlay
              playsInline
              aria-label={media.name}
              onLoadedMetadata={(event) => {
                const { videoWidth, videoHeight } = event.currentTarget
                if (videoWidth && videoHeight) setShape(videoWidth / videoHeight)
              }}
              onError={() => showErrorToast(`${media.name} could not be played.`)}
              style={{ ...FRAME_LOOK, width: "100%", aspectRatio: shape }}
            />
            <MediaTimeBar transport={transport} name={media.name} />
          </>
        ) : (
          <img
            key={media.id}
            src={media.url}
            alt={media.name}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget
              if (naturalWidth && naturalHeight) setShape(naturalWidth / naturalHeight)
            }}
            onError={() => showErrorToast(`${media.name} could not be shown.`)}
            style={{ ...FRAME_LOOK, width: "100%", aspectRatio: shape, objectFit: "contain" }}
          />
        )}
      </div>
    </div>
  )
}

/**
 * The file's own time bar (Tyler, 5 Dec 2026: "Media preview gets its own
 * timeline bar so we can jump to different time in the video"). A click
 * jumps there and a drag scrubs, in tenths of a second, as do the arrow keys.
 * It follows the playing video every frame.
 */
function MediaTimeBar({ transport, name }: { transport: MediaPreviewTransport; name: string }) {
  const timeMs = React.useSyncExternalStore(transport.subscribe, () => transport.getTime(), () => 0)
  const durationMs = React.useSyncExternalStore(transport.subscribe, () => transport.durationMs, () => 0)
  return (
    <div className="flex items-center" style={{ height: TIME_BAR_ROOM }}>
      <Slider
        value={[Math.min(timeMs, durationMs)]}
        max={Math.max(durationMs, 1)}
        step={100}
        disabled={durationMs === 0}
        aria-label={`Where in ${name}`}
        aria-valuetext={`${formatClock(timeMs)} of ${formatClock(durationMs)}`}
        onValueChange={([ms]) => transport.seek(ms)}
      />
    </div>
  )
}
