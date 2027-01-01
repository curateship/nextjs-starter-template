import * as React from "react"
import { Loader2, PauseIcon, PlayIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Hint } from "@/components/video-assets/hint"
import { PreparationOverlay } from "@/components/video-editor/media-preparation-overlay"
import { MediaListRow, OnTimelineMark, TileMarks } from "@/components/video-editor/studio-media-list"
import type { useDragToTimeline } from "@/components/video-editor/use-drag-to-timeline"
import { useSoundPreview } from "@/components/video-editor/use-sound-preview"
import type { VideoMediaItem } from "@/lib/api/video/media"
import { formatFileSize } from "@/lib/format/format-bytes"
import { hdrNote } from "@/lib/video/hdr"
import type { MediaLayout } from "@/lib/video/media-layout"
import { mediaPreparation } from "@/lib/video/media-preparation"
import { formatClock, waveformDataUrl } from "@/lib/video/timeline-utils"

/**
 * One file of a project, as a tile or a row, with its marks and notes
 * (media-panel.md). The left Media panel and the right panel's Media tab both
 * draw their files with it, so the two never look different.
 */
export function MediaFileTile({
  item,
  layout,
  picked,
  onTimeline,
  selecting,
  soundActive,
  onSoundActiveChange,
  retrying,
  onRetry,
  ...pressProps
}: {
  item: VideoMediaItem
  layout: MediaLayout
  /** Showing in the player now. */
  picked: boolean
  /** A clip on this video's timeline uses it. */
  onTimeline: boolean
  selecting: boolean
  soundActive: boolean
  onSoundActiveChange: (mediaId: string | null) => void
  /** Being got ready once more, after the worker gave up on it. */
  retrying: boolean
  onRetry: () => void
} & ReturnType<ReturnType<typeof useDragToTimeline<VideoMediaItem>>["dragHandlers"]>) {
  return (
    <>
      {layout === "list" ? (
        <MediaListRow
          item={item}
          picked={picked}
          onTimeline={onTimeline}
          soundActive={soundActive}
          onSoundActiveChange={onSoundActiveChange}
          {...pressProps}
        />
      ) : item.file_type === "audio" ? (
        <AudioMediaCard
          item={item}
          active={soundActive}
          onActiveChange={onSoundActiveChange}
          {...pressProps}
        />
      ) : item.file_type === "video" ? (
        <VideoMediaTile
          item={item}
          picked={picked}
          onTimeline={onTimeline}
          selecting={selecting}
          {...pressProps}
        />
      ) : (
        <button
          type="button"
          className="st-hovlift @container"
          aria-label={item.original_name}
          aria-pressed={picked}
          {...pressProps}
          style={{
            position: "relative",
            display: "block",
            width: "100%",
            borderRadius: 11,
            overflow: "hidden",
            border: "1px solid var(--line)",
            cursor: "grab",
            background: "var(--panel)",
            padding: 0,
            touchAction: "none",
            ...pickedOutline(picked),
          }}
        >
          <img
            src={item.url}
            alt=""
            loading="lazy"
            draggable={false}
            style={{ display: "block", width: "100%" }}
          />
          {/* The picture mark gives its corner to the in-use check. */}
          {onTimeline ? null : <div
            style={{
              position: "absolute",
              left: 6,
              top: 6,
              height: 22,
              width: 22,
              display: "grid",
              placeItems: "center",
              background: "rgba(0,0,0,.5)",
              borderRadius: 7,
              color: "#fff",
              fontSize: 11,
            }}
          >
            ▣
          </div>}
          <TileMarks item={item} onTimeline={onTimeline} selecting={selecting} />
        </button>
      )}
      {/* A video or picture tile has its length, size and in-use
          check on its corners (TileMarks). A sound card shows its
          size beside its length, and a row on its own line. */}
      {item.file_type === "audio" || layout === "list" || !item.hdr ? null : (
        // HDR phone footage, shown in normal colour (hdr-footage.md).
        <p className="mt-1 px-0.5 text-xs leading-tight text-muted-foreground">HDR</p>
      )}
      {layout !== "list" && item.file_type === "audio" && onTimeline ? (
        <OnTimelineMark className="mt-0.5 block px-0.5" />
      ) : null}
      {/* Free up space deleted its original: only the 720p copy is left (free-up-space.md). */}
      {item.original_removed ? (
        <p className="mt-0.5 px-0.5 text-xs leading-tight text-muted-foreground">720p only</p>
      ) : null}
      {hdrNote(item.hdr, item.hdr_converted ?? false) ? (
        <p className="mt-0.5 px-0.5 text-xs leading-tight text-muted-foreground">{hdrNote(item.hdr, item.hdr_converted ?? false)}</p>
      ) : null}
      <PreparationNote
        item={item}
        retrying={retrying}
        onRetry={onRetry}
      />
    </>
  )
}

/**
 * A line under a video tile after the worker gave up on its smooth copy or
 * its frames, with Try again. Under the tile rather than over it, as the
 * progress is: a Try again button over the tile would be a button inside a
 * button.
 */
function PreparationNote({
  item,
  retrying,
  onRetry,
}: {
  item: VideoMediaItem
  retrying: boolean
  onRetry: () => void
}) {
  if (mediaPreparation(item) !== "failed") return null
  return (
    <div role="status" className="mt-1.5 grid gap-1 px-0.5">
      <p className="text-xs leading-tight font-medium text-foreground">
        Could not get it ready. It still plays.
      </p>
      <Button
        type="button"
        variant="outline"
        size="xs"
        className="justify-self-start"
        disabled={retrying}
        aria-label={`Try getting ${item.original_name} ready again`}
        onClick={onRetry}
      >
        {retrying ? <Loader2 className="animate-spin" /> : null}
        Try again
      </Button>
    </div>
  )
}

function AudioMediaCard({
  item,
  active,
  onActiveChange,
  ...pointerProps
}: {
  item: VideoMediaItem
  active: boolean
  onActiveChange: (mediaId: string | null) => void
} & Pick<
  React.ComponentProps<typeof Card>,
  "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
>) {
  const { audio, toggle: togglePreview, durationMs, progress } = useSoundPreview({ item, active, onActiveChange })

  const waveformMask = waveformDataUrl("#000000")

  return (
    <Card
      size="sm"
      className="st-hovlift cursor-grab gap-3"
      style={{ touchAction: "none" }}
      {...pointerProps}
    >
      <CardContent className="grid gap-3">
        <div className="relative h-14 min-w-0">
          <Hint label={active ? "Pause preview" : "Play preview"}>
            <Button
              type="button"
              size="icon-lg"
              // Centred with margins, not a transform: the Button's own pressed
              // nudge is a transform too, and would replace a centring one.
              className="absolute inset-y-0 left-0 z-10 my-auto rounded-full"
              aria-label={active ? `Pause ${item.original_name}` : `Play ${item.original_name}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                void togglePreview()
              }}
            >
              {active ? <PauseIcon /> : <PlayIcon />}
            </Button>
          </Hint>
          <div className="absolute inset-0 overflow-hidden" aria-hidden>
            <div
              className="absolute inset-0 bg-muted-foreground/25"
              style={{
                maskImage: waveformMask,
                WebkitMaskImage: waveformMask,
                maskPosition: "center",
                WebkitMaskPosition: "center",
                maskRepeat: "no-repeat",
                WebkitMaskRepeat: "no-repeat",
                maskSize: "100% 100%",
                WebkitMaskSize: "100% 100%",
              }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-primary transition-[width]"
              style={{
                width: `${progress * 100}%`,
                maskImage: waveformMask,
                WebkitMaskImage: waveformMask,
                maskPosition: "left center",
                WebkitMaskPosition: "left center",
                maskRepeat: "no-repeat",
                WebkitMaskRepeat: "no-repeat",
                maskSize:
                  progress > 0 ? `${100 / progress}% 100%` : "100% 100%",
                WebkitMaskSize:
                  progress > 0 ? `${100 / progress}% 100%` : "100% 100%",
              }}
            />
          </div>
        </div>

        <div className="min-w-0 text-left">
          <Hint label={item.original_name}>
            <span
              className="line-clamp-2 text-xs leading-4 font-medium"
            >
              {item.original_name}
            </span>
          </Hint>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {durationMs ? formatClock(durationMs) : "-"} ·{" "}
            {formatFileSize(item.file_size)}
          </span>
        </div>
      </CardContent>

      {audio}
    </Card>
  )
}

/**
 * A video in the Media panel. A click shows it in the player and plays it
 * there (media-preview.md); a drag puts it on the timeline. Its round play
 * button, which played it inside the tile, went on 5 Dec 2026 (Misc 5).
 */
function VideoMediaTile({
  item,
  picked,
  onTimeline,
  selecting,
  ...pressProps
}: {
  item: VideoMediaItem
  /** Showing in the player now. */
  picked: boolean
  /** A clip on this video's timeline uses it. */
  onTimeline: boolean
  selecting: boolean
} & Pick<
  React.ComponentProps<"button">,
  "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onClick"
>) {
  return (
    // The box the picture fills, which the progress sits in.
    <div className="@container relative">
      <button
        type="button"
        className="st-hovlift"
        aria-label={item.original_name}
        aria-pressed={picked}
        {...pressProps}
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          borderRadius: 11,
          overflow: "hidden",
          border: "1px solid var(--line)",
          cursor: "grab",
          background: "var(--panel)",
          padding: 0,
          touchAction: "none",
          ...pickedOutline(picked),
        }}
      >
        <video
          src={item.playback_url}
          muted
          playsInline
          preload="metadata"
          style={{ display: "block", width: "100%" }}
        />
      </button>
      <TileMarks item={item} onTimeline={onTimeline} selecting={selecting} />
      <PreparationOverlay item={item} />
    </div>
  )
}

/** The ring round the tile showing in the player; an outline, so the tile keeps its size. */
function pickedOutline(picked: boolean): React.CSSProperties {
  return picked ? { outline: "2px solid var(--ink)", outlineOffset: 2 } : {}
}
