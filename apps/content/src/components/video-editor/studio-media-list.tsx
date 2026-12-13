import * as React from "react"
import { GridIcon, ListIcon, MusicIcon, PauseIcon, PlayIcon } from "lucide-react"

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
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { lengthAndSize, MEDIA_LAYOUTS, mediaDayWords, type MediaLayout } from "@/lib/video/media-layout"
import { mediaPreparation, preparationStep } from "@/lib/video/media-preparation"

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
