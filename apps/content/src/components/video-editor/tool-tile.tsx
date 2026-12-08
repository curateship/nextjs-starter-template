import type * as React from "react"
import type { LucideIcon } from "lucide-react"

import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * One tool as a tile: its icon, its name, a line on what it does, and what is
 * waiting in it or how long it has been running (tools-panel.md). The Tools
 * panel draws every one of its tools with it.
 *
 * The list it sits in is the `tools` container. At the panel's narrowest the
 * tile is one row, icon and name, and the line on what it does shows from
 * 12rem of list up (Polish/11 Part 11): at 1280 only 5 of 7 tiles fitted
 * before the list scrolled.
 */
export function ToolTile({
  id,
  label,
  description,
  Icon,
  meta,
  onPress,
}: {
  /** Marks the tile, so the back arrow can put the keyboard on it again. */
  id: string
  label: string
  description: string
  Icon: LucideIcon
  /** "42 lines · 3 to fix", or "Listening… 0:12" while it runs. */
  meta?: React.ReactNode
  onPress: () => void
}) {
  return (
    <button
      type="button"
      data-tool={id}
      onClick={onPress}
      className={cn(
        "flex w-full items-center gap-2 overflow-hidden rounded-lg border border-foreground/5 bg-card p-2 text-left transition-colors hover:border-primary/40 hover:bg-muted/30 @[12rem]/tools:items-start",
        focusRingInset
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground @[12rem]/tools:mt-0.5">
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 overflow-hidden">
        {/* Two lines, not one cut: in the narrowest panel at 1280 "Another language" read "An…" (polish batch 15). */}
        <span className="line-clamp-2 block text-xs font-medium">{label}</span>
        {/* The whole line, however many lines it takes: two read "Write down the talkin…" (Polish/07 Part 32). */}
        <span className="hidden text-xs leading-4 break-words text-muted-foreground @[12rem]/tools:block">
          {description}
        </span>
        {meta ? <span className="block text-xs leading-4 text-muted-foreground tabular-nums">{meta}</span> : null}
      </span>
    </button>
  )
}
