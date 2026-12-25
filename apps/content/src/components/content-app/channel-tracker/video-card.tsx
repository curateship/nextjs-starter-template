import * as React from "react"
import { FilmIcon } from "lucide-react"

import { WatchButton } from "@/components/content-app/channel-tracker/video-player"
import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { CoverImage } from "@/components/viral/cover-image"
import type { TallyVideo } from "@/lib/content-app/channel-tracker/tally"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/viral/creators"

/**
 * One video in the tracker's grids: its picture with its length and the play
 * icon, its title, then the lines given. A tally's Videos and a project's New
 * videos draw this one card.
 */
export function VideoCard({
  video,
  upright = false,
  open,
  pinned = false,
  isNew = false,
  onOpen,
  onWatch,
  onRightClick,
  children,
}: {
  video: Pick<TallyVideo, "title" | "thumbnailUrl" | "durationSeconds">
  /** A picture as tall as a Short, in a grid of Shorts alone. */
  upright?: boolean
  /** It is the one on the right. */
  open: boolean
  pinned?: boolean
  /** It wears the New chip beside its length (`newAtLastRead`). */
  isNew?: boolean
  onOpen: () => void
  /** The play icon, which opens the video in a popup. */
  onWatch: () => void
  onRightClick?: (x: number, y: number) => void
  children: React.ReactNode
}) {
  return (
    // The play icon sits beside the card's button, not in it: a button cannot hold another.
    <div
      className="group/video relative min-w-0"
      onContextMenu={
        onRightClick
          ? (event) => {
              event.preventDefault()
              onRightClick(event.clientX, event.clientY)
            }
          : undefined
      }
    >
      <button
        type="button"
        aria-pressed={open}
        onClick={onOpen}
        className={cn(SHAPED_CARD, "w-full text-left", focusRing, open ? "bg-accent" : "hover:bg-accent/60")}
      >
        <span className={cn("relative flex w-full items-center justify-center overflow-hidden rounded-md bg-muted", upright ? "aspect-[9/16]" : "aspect-video")}>
          <CoverImage src={video.thumbnailUrl} className="size-full object-cover" fallback={<FilmIcon className="size-6 text-muted-foreground" />} />
          {/* The length on the picture's corner, as YouTube draws it (Tyler, 29 Nov 2026: "put the video time
              here just like yt"), the same badge as Research's grid (`video-grid.tsx`). A Short read without a
              key has no length yet, so none. */}
          <span className="absolute right-1 bottom-1 flex items-center gap-1">
            {isNew ? <NewChip /> : null}
            {video.durationSeconds > 0 ? (
              <span className="rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">{formatDuration(video.durationSeconds)}</span>
            ) : null}
          </span>
        </span>
        <span className="flex min-w-0 items-start gap-1">
          {pinned ? <PinnedMark className="mt-0.5" /> : null}
          <span className={cn("min-w-0", CARD_NAME)}>{video.title}</span>
        </span>
        {children}
      </button>
      <WatchButton title={video.title} onWatch={onWatch} />
    </div>
  )
}

/** The green chip on a video new as of its channel's last read (Tyler, 25 Dec 2026: "Add a green label chip here"), the length badge's size. */
export function NewChip() {
  return <span className="shrink-0 rounded bg-emerald-700 px-1 text-[11px] text-white">New</span>
}

/** The small picture before a video's title in the tracker's tables. */
export function VideoRowPicture({ url }: { url: string | null }) {
  return (
    <span className="size-7 shrink-0 overflow-hidden rounded-md bg-muted">
      <CoverImage
        src={url}
        className="size-full object-cover"
        fallback={
          <span className="grid size-full place-items-center">
            <FilmIcon className="size-3.5 text-muted-foreground" />
          </span>
        }
      />
    </span>
  )
}
