import type * as React from "react"
import { PinIcon } from "lucide-react"

import { CONTENT_STATUS_LABELS, type ContentStatus } from "@/lib/video/project-videos"
import { STATUS_DOT_COLOURS } from "@/lib/video/status-chip-colours"
import { cn } from "@/lib/utils"

/**
 * A status's name over its group, in small capitals after its dot
 * (`workspace/docs/content-status.md`): over a group of cards on Content, and
 * over a group of rows in the editors' Videos and Carousels lists. How many
 * are in the group is beside it (Tyler, 26 Dec 2026, of the lists: "move the
 * amount to be beside the label with bg", then the grids too), with no line
 * under it ("remove border"). The pinned rows have a heading of their own,
 * since they stay on top whatever their status.
 */
export function StatusHeading({ group, count }: { group: ContentStatus | "pinned"; count: number }): React.ReactNode {
  return (
    <h3 className="flex min-w-0 items-center gap-2 px-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
      {group === "pinned" ? (
        <PinIcon aria-hidden className="size-3 shrink-0" />
      ) : (
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", STATUS_DOT_COLOURS[group])} />
      )}
      {groupLabel(group)}
      <GroupCount count={count} />
    </h3>
  )
}

/** How many are in a group, in a grey pill after its heading's name. */
export function GroupCount({ count }: { count: number }) {
  return (
    <span className="shrink-0 rounded-full bg-muted px-2 text-xs leading-5 font-medium tracking-normal text-foreground tabular-nums">
      {count.toLocaleString("en-US")}
    </span>
  )
}

export function groupLabel(group: ContentStatus | "pinned") {
  return group === "pinned" ? "Pinned" : CONTENT_STATUS_LABELS[group]
}
