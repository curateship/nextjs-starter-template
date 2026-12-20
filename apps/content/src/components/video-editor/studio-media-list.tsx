import * as React from "react"
import { CheckIcon, LayoutGridIcon, ListIcon, MusicIcon, PauseIcon, PlayIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"
import { useSoundPreview } from "@/components/video-editor/use-sound-preview"
import type { VideoMediaItem } from "@/lib/api/video/media"
import { formatFileSize } from "@/lib/format/format-bytes"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { lengthAndSize, mediaDayWords, type MediaLayout } from "@/lib/video/media-layout"
import { mediaPreparation, preparationStep } from "@/lib/video/media-preparation"
import { formatClock } from "@/lib/video/timeline-utils"

/** The Media panel's grid or list (`media-layout.ts`). */
const LAYOUT_LABELS: Record<MediaLayout, string> = { grid: "Show as a grid", list: "Show as a list" }

/**
 * The one icon in the panel's header for the look: it shows the other look,
 * and a click switches to it (Tyler's picture of 20 Dec 2026). It was two
 * icons side by side, List and Grid, from 5 Dec 2026.
 */
export function MediaLayoutButton({ layout, onChange }: { layout: MediaLayout; onChange: (next: MediaLayout) => void }) {
  const other: MediaLayout = layout === "grid" ? "list" : "grid"
  return (
    <Hint label={LAYOUT_LABELS[other]}>
      <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={LAYOUT_LABELS[other]} onClick={() => onChange(other)}>
        {other === "grid" ? <LayoutGridIcon /> : <ListIcon />}
      </Button>
    </Hint>
  )
}

/**
 * The mark on a file the open video uses (Polish/14 Part 25), under a row or
 * a tile. It goes when the file's last clip is deleted.
 */
export function OnTimelineMark({ className }: { className?: string }) {
  return <span className={cn("text-xs leading-tight font-medium text-(--acc)", className)}>On the timeline</span>
}

/** A label over a tile's picture: dark with white words in either theme, as the editor's other labels over a picture are. */
const TILE_LABEL =
  "pointer-events-none absolute rounded bg-black/60 px-1 py-0.5 text-[11px] leading-none font-medium text-white tabular-nums backdrop-blur-md"

/** The green check on a file the open video uses, on its picture's corner. */
function OnTimelineCheck({ className }: { className: string }) {
  return (
    <span
      role="img"
      aria-label="On the timeline"
      className={cn(
        "pointer-events-none absolute grid size-5 place-items-center rounded-full bg-emerald-500 text-white shadow-sm",
        className
      )}
    >
      <CheckIcon aria-hidden className="size-3" strokeWidth={3} />
    </span>
  )
}

/**
 * The marks on a video or picture tile's corners (Tyler, 17 Dec 2026, with
 * pictures: "put the video lenght in bottom right, size top right. add a green
 * check mark on top left", the check "for clip in use"). The size steps aside
 * while selecting, where the tick box sits, and on a tile too narrow for both
 * it and whatever holds the top left corner: the check, or a picture's ▣. The length steps aside while the file is being made
 * ready, whose note runs along the bottom.
 */
export function TileMarks({
  item,
  onTimeline,
  selecting,
}: {
  item: Pick<VideoMediaItem, "file_size" | "duration_ms" | "file_type" | "proxy_status" | "filmstrip_status">
  onTimeline: boolean
  selecting: boolean
}) {
  return (
    <>
      {onTimeline ? (
        <OnTimelineCheck className="top-1.5 left-1.5" />
      ) : null}
      {selecting ? null : (
        // The top left holds the check, or a picture's ▣ mark: on a tile too narrow for both, the size gives way.
        <span className={cn(TILE_LABEL, "top-1.5 right-1.5", (onTimeline || item.file_type === "image") && "@max-[6.5rem]:hidden")}>
          {formatFileSize(item.file_size)}
        </span>
      )}
      {item.duration_ms && mediaPreparation(item) !== "preparing" ? (
        <span className={cn(TILE_LABEL, "right-1.5 bottom-1.5")}>{formatClock(item.duration_ms)}</span>
      ) : null}
    </>
  )
}

/**
 * One file as a row of the list look: a small picture, its name, and its
 * length, its size and the day it was recorded under it. A click shows a video or a picture
 * in the player, a drag puts it on the timeline, and a sound has its play
 * button on its picture, as its card does.
 */
export function MediaListRow({
  item,
  picked,
  soundActive,
  onSoundActiveChange,
  onTimeline,
  ...pressProps
}: {
  item: VideoMediaItem
  /** Showing in the player now. */
  picked: boolean
  /** A clip on this video's timeline uses it. */
  onTimeline: boolean
  soundActive: boolean
  onSoundActiveChange: (mediaId: string | null) => void
} & Pick<React.ComponentProps<"button">, "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onClick">) {
  const preparing = mediaPreparation(item) === "preparing" ? preparationStep(item) : null
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={item.original_name}
        aria-pressed={item.file_type === "audio" ? undefined : picked}
        {...pressProps}
        className={cn(
          "flex w-full cursor-grab items-center gap-2.5 rounded-md p-1.5 text-left",
          picked ? "bg-accent" : "hover:bg-accent/60",
          focusRing
        )}
        style={{ touchAction: "none" }}
      >
        <span className="relative flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
          {item.file_type === "video" ? (
            <video src={item.playback_url} muted playsInline preload="metadata" className="size-full object-cover" />
          ) : item.file_type === "image" ? (
            <img src={item.url} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
          ) : (
            <MusicIcon aria-hidden className="size-4 text-muted-foreground" />
          )}
          {onTimeline && item.file_type !== "audio" ? <OnTimelineCheck className="top-0.5 left-0.5 size-4.5" /> : null}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="line-clamp-2 text-xs font-medium break-words">{item.original_name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {lengthAndSize(item)} · {mediaDayWords(item)}
            {item.hdr ? " · HDR" : null}
          </span>
          {/* A sound's picture is its play button, so a sound says it in words. */}
          {onTimeline && item.file_type === "audio" ? <OnTimelineMark /> : null}
          {preparing ? (
            <span role="status" className="text-xs text-muted-foreground tabular-nums">
              {preparing.percent === null ? preparing.text : `${preparing.text} - ${preparing.percent}%`}
            </span>
          ) : null}
        </span>
      </button>
      {item.file_type === "audio" ? <SoundRowPlay item={item} active={soundActive} onActiveChange={onSoundActiveChange} /> : null}
    </div>
  )
}

/**
 * A sound row's play button, over its picture. Beside the row's button rather
 * than inside it: a button inside a button is not allowed, and a press here
 * must not start a drag.
 */
function SoundRowPlay({
  item,
  active,
  onActiveChange,
}: {
  item: VideoMediaItem
  active: boolean
  onActiveChange: (mediaId: string | null) => void
}) {
  const sound = useSoundPreview({ item, active, onActiveChange })
  return (
    <>
      <Button
        type="button"
        size="icon-sm"
        // Centred on the 56px picture with margins, not a transform: the
        // Button's own pressed nudge is a transform too, and would replace it.
        className="absolute inset-y-0 left-5 z-10 my-auto rounded-full"
        aria-label={active ? `Pause ${item.original_name}` : `Play ${item.original_name}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          void sound.toggle()
        }}
      >
        {active ? <PauseIcon /> : <PlayIcon />}
      </Button>
      {sound.audio}
    </>
  )
}
