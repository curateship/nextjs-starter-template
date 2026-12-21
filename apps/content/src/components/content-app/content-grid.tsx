import * as React from "react"
import { FolderIcon } from "lucide-react"

import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { CARD_COLUMNS, shapeRatio } from "@/lib/content-app/card-shape"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { CONTENT_STATUS_LABELS, type ContentStatus } from "@/lib/video/project-videos"
import { STATUS_DOT_COLOURS } from "@/lib/video/status-chip-colours"

/**
 * Content's grid, on a project's Content and in the Editors lists
 * (`workspace/docs/content-app.md`; Tyler, 20 Dec 2026: "revamp the grid",
 * with a picture): the cards under a dot and their status, each a wide
 * picture with its length in the corner and its name underneath.
 */

/**
 * One group of cards, under its status in small capitals after its dot, or
 * under its Video project's `name` after a folder, as the name is written.
 * With neither, no heading.
 */
export function CardGroup({ status, name, children }: { status?: ContentStatus; name?: string; children: React.ReactNode }) {
  return (
    <section aria-label={status ? CONTENT_STATUS_LABELS[status] : name} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {status ? (
        <h3 className="flex items-center gap-2 px-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", STATUS_DOT_COLOURS[status])} />
          {CONTENT_STATUS_LABELS[status]}
        </h3>
      ) : name ? (
        <h3 className="flex items-center gap-2 px-1.5 text-sm font-semibold text-muted-foreground">
          <FolderIcon aria-hidden className="size-4 shrink-0" />
          {name}
        </h3>
      ) : null}
      <div className="grid items-start gap-x-3 gap-y-4" style={{ gridTemplateColumns: CARD_COLUMNS }}>
        {children}
      </div>
    </section>
  )
}

/** The room between the groups, and round them. */
export const CARD_GROUPS = "grid grid-cols-[minmax(0,1fr)] gap-9 p-3 pt-4"

/** A card's outer box: the picked one and the one under the pointer show grey round the picture and the name. */
export function gridCardClass({ open, ticked }: { open: boolean; ticked: boolean }) {
  return cn(SHAPED_CARD, "rounded-xl", open ? "bg-accent" : "hover:bg-accent/60", ticked && "bg-accent/60")
}

/** The card's one button, its picture over its name. */
export const GRID_CARD_BUTTON = cn("grid grid-cols-[minmax(0,1fr)] gap-2.5 rounded-lg text-left select-none", focusRing)

/**
 * A card's picture. Every card's box is wide, so the columns and the names
 * line up, and an upright or square item sits whole in the middle of it, so
 * its shape still shows (Tyler, 28 Nov 2026: "so that we can identify
 * vertical, horizontal or square better"). `corner` is its length.
 */
export function CardPicture({
  shape,
  corner,
  over,
  children,
}: {
  /** "9:16" and the like; null fills the box, for words in place of a picture or a shape nobody saved. */
  shape: string | null
  corner?: React.ReactNode
  /** Drawn over the whole picture, such as Arriving. */
  over?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <span className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-zinc-200/80 dark:bg-zinc-700/60">
      <span
        className={cn("relative flex h-full max-w-full items-center justify-center overflow-hidden", shape ? null : "w-full")}
        style={shape ? { aspectRatio: shapeRatio(shape) } : undefined}
      >
        {children}
      </span>
      {over}
      {corner ? (
        <span className="absolute right-2 bottom-2 z-10 flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
          {corner}
        </span>
      ) : null}
    </span>
  )
}

/** The name under a card's picture, on up to two lines, with its pin and a grey line when it has them. */
export function CardWords({ name, mark, line }: { name: string; mark?: React.ReactNode; line?: string }) {
  return (
    <span className="grid gap-0.5 px-0.5 pb-0.5">
      <span className="flex min-w-0 items-start gap-1.5">
        <span className={cn(CARD_NAME, "min-w-0 font-semibold")}>{name}</span>
        {mark}
      </span>
      {line ? <span className="line-clamp-2 text-xs text-muted-foreground">{line}</span> : null}
    </span>
  )
}
