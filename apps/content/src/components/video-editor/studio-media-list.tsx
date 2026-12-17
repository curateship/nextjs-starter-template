import * as React from "react"
import { CheckIcon, GridIcon, ListIcon, MusicIcon, PauseIcon, PlayIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  DashboardToolbarButton,
  dashboardToolbarButtonActiveClassName,
  dashboardToolbarButtonGroupClassName,
  dashboardToolbarButtonGroupItemClassName,
} from "@/components/shared/dashboard-toolbar"
import { useSoundPreview } from "@/components/video-editor/use-sound-preview"
import type { VideoMediaItem } from "@/lib/api/video/media"
import { formatFileSize } from "@/lib/format/format-bytes"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { lengthAndSize, MEDIA_LAYOUTS, mediaDayWords, type MediaLayout } from "@/lib/video/media-layout"
import { mediaPreparation, preparationStep } from "@/lib/video/media-preparation"
import { formatClock } from "@/lib/video/timeline-utils"

/** The Media panel's grid or list (`media-layout.ts`). */
const LAYOUT_LABELS: Record<MediaLayout, string> = { grid: "Show as a grid", list: "Show as a list" }

/**
 * The two icons in the panel's header, between search and +: one rounded
 * control with a light grey line round it, List then Grid, the picked one
 * solid (Tyler, 5 Dec 2026, with a picture: "grid and list icons to look like
 * this"). Drawn as the admin Media page's own switch.
 */
export function MediaLayoutSwitch({ layout, onChange }: { layout: MediaLayout; onChange: (next: MediaLayout) => void }) {
  return (
    <div className={cn(dashboardToolbarButtonGroupClassName, "shrink-0 border-zinc-200/60 bg-background dark:border-zinc-700/60")}>
      {MEDIA_LAYOUTS.map((each) => (
        <Tooltip key={each}>
          <TooltipTrigger asChild>
            <DashboardToolbarButton
              type="button"
              variant={layout === each ? "default" : "ghost"}
              className={cn(dashboardToolbarButtonGroupItemClassName, layout === each && dashboardToolbarButtonActiveClassName)}
              aria-label={LAYOUT_LABELS[each]}
              aria-pressed={layout === each}
              onClick={() => onChange(each)}
            >
              {each === "grid" ? <GridIcon className="size-4" /> : <ListIcon className="size-4" />}
            </DashboardToolbarButton>
          </TooltipTrigger>
          <TooltipContent>{LAYOUT_LABELS[each]}</TooltipContent>
        </Tooltip>
      ))}
    </div>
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
        <span
          role="img"
          aria-label="On the timeline"
          className="pointer-events-none absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-emerald-500 text-white shadow-sm"
        >
          <CheckIcon aria-hidden className="size-3" strokeWidth={3} />
        </span>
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
 * One file as a row of the list look: a small picture, its name, and the day
 * it was recorded, its length and its size under it. A click shows a video or a picture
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
        <span className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
          {item.file_type === "video" ? (
            <video src={item.playback_url} muted playsInline preload="metadata" className="size-full object-cover" />
          ) : item.file_type === "image" ? (
            <img src={item.url} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
          ) : (
            <MusicIcon aria-hidden className="size-4 text-muted-foreground" />
          )}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="line-clamp-2 text-xs font-medium break-words">{item.original_name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {mediaDayWords(item)} · {lengthAndSize(item)}
            {item.hdr ? " · HDR" : null}
          </span>
          {onTimeline ? <OnTimelineMark /> : null}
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
