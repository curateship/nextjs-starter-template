import * as React from "react"
import { FilmIcon } from "lucide-react"

import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { CoverImage } from "@/components/viral/cover-image"
import type { TallyVideo } from "@/lib/content-app/channel-tracker/tally"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/viral/creators"

/**
 * One video in the tracker's grids: its picture with its length, its title,
 * then the lines given. A click on the picture plays the video in a popup, and
 * one anywhere else on the card opens it on the right (Tyler, 26 Dec 2026). A
 * tally's Videos and a project's New videos draw this one card.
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
  /** A click below the picture. */
  onOpen: () => void
  /** A click on the picture. */
  onWatch: () => void
  onRightClick?: (x: number, y: number) => void
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(SHAPED_CARD, "min-w-0", open ? "bg-accent" : "hover:bg-accent/60")}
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
        onClick={onWatch}
        className={cn(
          // Above the button under it, which takes every click on the rest of the card.
          "relative z-10 flex w-full items-center justify-center overflow-hidden rounded-md bg-muted",
          upright ? "aspect-[9/16]" : "aspect-video",
          focusRing
        )}
      >
        <span className="sr-only">Watch {video.title} in a popup</span>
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
      </button>
      <button
        type="button"
        aria-pressed={open}
        aria-current={open ? "true" : undefined}
        onClick={onOpen}
        // Its clicks reach the card's edges, the gap under the picture included.
        className={cn("grid grid-cols-[minmax(0,1fr)] gap-1.5 rounded-md text-left after:absolute after:inset-0", focusRing)}
      >
        <span className="flex min-w-0 items-start gap-1">
          {pinned ? <PinnedMark className="mt-0.5" /> : null}
          <span className={cn("min-w-0", CARD_NAME)}>{video.title}</span>
        </span>
        {children}
      </button>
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
