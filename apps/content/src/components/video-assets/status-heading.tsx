import type * as React from "react"
import { PinIcon } from "lucide-react"

import { CONTENT_STATUS_LABELS, type ContentStatus } from "@/lib/video/project-videos"
import { STATUS_DOT_COLOURS } from "@/lib/video/status-chip-colours"
import { cn } from "@/lib/utils"

/**
 * A status's name over its group, in small capitals after its dot
 * (`workspace/docs/content-status.md`): over a group of cards on Content, and
 * over a group of rows in the editors' Videos and Carousels lists. There it
 * has a line and how many are in the group at its end (Tyler, 24 Dec 2026:
 * "Add label divider with amount here"), and the pinned rows have a heading
 * of their own, since they stay on top whatever their status.
 */
export function StatusHeading({ group, count }: { group: ContentStatus | "pinned"; count?: number }): React.ReactNode {
  return (
    <h3 className="flex min-w-0 items-center gap-2 px-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
      {group === "pinned" ? (
        <PinIcon aria-hidden className="size-3 shrink-0" />
      ) : (
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", STATUS_DOT_COLOURS[group])} />
      )}
      {groupLabel(group)}
      {count === undefined ? null : (
        <>
          <span aria-hidden className="min-w-0 flex-1 border-t" />
          <span className="shrink-0 tabular-nums">{count.toLocaleString("en-US")}</span>
        </>
      )}
    </h3>
  )
}

export function groupLabel(group: ContentStatus | "pinned") {
  return group === "pinned" ? "Pinned" : CONTENT_STATUS_LABELS[group]
}
