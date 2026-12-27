import * as React from "react"
import { FilmIcon, GalleryHorizontalIcon, ImageIcon, type LucideIcon } from "lucide-react"

import { NewChip } from "@/components/content-app/channel-tracker/video-card"
import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { CoverImage } from "@/components/viral/cover-image"
import type { IgPost, PostKind } from "@/lib/content-app/ig-tracker/ig-tally"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/viral/creators"

export const KIND_ICONS: Record<PostKind, LucideIcon> = { reel: FilmIcon, carousel: GalleryHorizontalIcon, photo: ImageIcon }

/** The card grid's columns: narrower for reels, whose pictures are upright. */
export const UPRIGHT_GRID = "grid-cols-[repeat(auto-fill,minmax(10.4rem,1fr))]"
export const SQUARE_GRID = "grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]"

/** A post's picture, or its kind's icon when it has none or it will not load. */
export function PostPicture({ post, className, iconClassName }: { post: Pick<IgPost, "thumbnailUrl" | "kind">; className?: string; iconClassName?: string }) {
  const Icon = KIND_ICONS[post.kind]
  return (
    <CoverImage
      src={post.thumbnailUrl}
      className={cn("size-full object-cover", className)}
      fallback={
        <span className="grid size-full place-items-center">
          <Icon className={cn("size-4 text-muted-foreground", iconClassName)} />
        </span>
      }
    />
  )
}

/** The small picture before a post's title in the trackers' tables. */
export function PostRowPicture({ post }: { post: Pick<IgPost, "thumbnailUrl" | "kind"> }) {
  return (
    <span className="size-7 shrink-0 overflow-hidden rounded-md bg-muted">
      <PostPicture post={post} iconClassName="size-3.5" />
    </span>
  )
}

/**
 * One post in the account trackers' grids: its picture with its length or its
 * slides, its title, then the lines given. A tally's Posts and a project's New
 * posts draw this one card.
 */
export function PostCard({
  post,
  upright,
  open,
  pinned = false,
  isNew = false,
  onOpen,
  onRightClick,
  children,
}: {
  post: Pick<IgPost, "thumbnailUrl" | "kind" | "title" | "durationSeconds" | "slides">
  /** A picture as tall as a reel, in a grid of reels alone; square otherwise. */
  upright: boolean
  /** It is the one on the right. */
  open: boolean
  pinned?: boolean
  /** It wears the New chip beside its length (`newAtLastRead`). */
  isNew?: boolean
  onOpen: () => void
  onRightClick?: (x: number, y: number) => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={open}
      aria-current={open ? "true" : undefined}
      onClick={onOpen}
      onContextMenu={
        onRightClick
          ? (event) => {
              event.preventDefault()
              onRightClick(event.clientX, event.clientY)
            }
          : undefined
      }
      className={cn(SHAPED_CARD, "w-full text-left", focusRing, open ? "bg-accent" : "hover:bg-accent/60")}
    >
      <span className={cn("relative flex w-full items-center justify-center overflow-hidden rounded-md bg-muted", upright ? "aspect-[9/16]" : "aspect-square")}>
        <PostPicture post={post} iconClassName="size-6" />
        <span className="absolute right-1 bottom-1 flex items-center gap-1">
          {isNew ? <NewChip /> : null}
          {post.durationSeconds > 0 ? <span className="rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">{formatDuration(post.durationSeconds)}</span> : null}
        </span>
        {post.kind === "carousel" && post.slides.length > 1 ? (
          <span className="absolute top-1 right-1 rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">{post.slides.length} slides</span>
        ) : null}
      </span>
      <span className="flex min-w-0 items-start gap-1">
        {pinned ? <PinnedMark className="mt-0.5" /> : null}
        <span className={cn("min-w-0", CARD_NAME)}>{post.title}</span>
      </span>
      {children}
    </button>
  )
}
