import type * as React from "react"
import { FilmIcon } from "lucide-react"

import { PinnedMark } from "@/components/content-app/pinned-mark"
import { CoverImage } from "@/components/viral/cover-image"
import type { TallyVideo } from "@/lib/content-app/channel-tracker/tally"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/viral/creators"

/**
 * One video in the tracker's grids: its picture with its length, its title,
 * then the lines given. A click on the picture plays the video in a popup, and
 * one anywhere else on the card opens it on the right (Tyler, 26 Dec 2026),
 * which the list's `grid.picture` says. A tally's Videos and a project's New
 * videos draw this one card.
 */
export function VideoCard({
  video,
  upright = false,
  pinned = false,
  isNew = false,
  children,
}: {
  video: Pick<TallyVideo, "title" | "thumbnailUrl" | "durationSeconds">
  /** A picture as tall as a Short, in a grid of Shorts alone. */
  upright?: boolean
  pinned?: boolean
  /** It wears the New chip beside its length (`newAtLastRead`). */
  isNew?: boolean
  children: React.ReactNode
}) {
  return (
    <>
      <span className={cn("relative flex w-full items-center justify-center overflow-hidden rounded-lg bg-muted", videoShape(upright))}>
        <CoverImage src={video.thumbnailUrl} className="size-full object-cover" fallback={<FilmIcon className="size-6 text-muted-foreground" />} />
        {/* The length on the picture's corner, as YouTube draws it (Tyler, 29 Nov 2026: "put the video time
            here just like yt"). A Short read without a key has no length yet, so none. */}
        <span className="absolute right-1 bottom-1 flex items-center gap-1">
          {isNew ? <NewChip /> : null}
          {video.durationSeconds > 0 ? (
            <span className="rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">{formatDuration(video.durationSeconds)}</span>
          ) : null}
        </span>
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="flex min-w-0 items-start gap-1">
          {pinned ? <PinnedMark className="mt-0.5" /> : null}
          <span className="line-clamp-2 min-w-0 text-sm leading-snug font-medium wrap-anywhere">{video.title}</span>
        </span>
        {children}
      </span>
    </>
  )
}

/** The picture's shape on a card, and of the part of it a click plays. */
export const videoShape = (upright: boolean) => (upright ? "aspect-[9/16]" : "aspect-video")

/** The narrowest a card gets: wide ones 18.2rem, upright Shorts 10.4rem (Tyler, 29 Nov 2026: "increase the grid item 30% bigger"). */
export const videoCardWidth = (upright: boolean) => (upright ? "10.4rem" : "18.2rem")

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
