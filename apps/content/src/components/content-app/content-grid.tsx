import type * as React from "react"

import { CARD_NAME } from "@/components/content-app/content-layout"
import { shapeRatio } from "@/lib/content-app/card-shape"
import { cn } from "@/lib/utils"

/**
 * What a card of Content's grid shows, on a project's Content and in the
 * Editors lists (`workspace/docs/content-app.md`; Tyler, 20 Dec 2026: "revamp
 * the grid", with a picture): a wide picture with its length in the corner and
 * its name underneath. The box round it and its clicks are the shared list's.
 */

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
