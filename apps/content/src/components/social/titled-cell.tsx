import * as React from "react"

import { OpenBar } from "@/components/crm/crm-table"
import { TableCell } from "@/components/ui/table"

import { Hint } from "./hint"

/**
 * A row's main cell drawn as `MainCell` draws it, the open bar then the name in the row's grey that darkens on
 * hover and while open, with muted lines under the name. `MainCell` takes one line; Reddit's Sent, Failed and
 * Today fold the columns a narrow list hides into lines of their own, so they draw this instead (Tyler,
 * 1 Dec 2026: "why not make all the tables share the same styling?"). Each line is a child, already muted and
 * cut with "…": `<span className={LINE}>`.
 */
export function TitledCell({
  name,
  hint,
  lead,
  children,
}: {
  name: string
  hint?: string
  /** An icon before the name, as `MainCell`'s. */
  lead?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <TableCell column="main" className="max-w-0 min-w-40">
      <span className="flex min-w-0 items-center gap-2">
        <OpenBar />
        {lead}
        <span className="grid min-w-0 leading-tight">
          <Hint label={hint ?? name}>
            <span data-row-name="" className="min-w-0 truncate font-medium">
              {name}
            </span>
          </Hint>
          {children}
        </span>
      </span>
    </TableCell>
  )
}

/** Why a row failed, in red and whole, under its name or its status. */
export function FailedReason({ children }: { children: string }) {
  return <span className="block min-w-0 text-xs break-words whitespace-normal text-destructive">{children}</span>
}

/** One muted line under a `TitledCell`'s name. */
export const LINE = "min-w-0 truncate text-xs text-muted-foreground"
