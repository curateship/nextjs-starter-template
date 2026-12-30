import * as React from "react"

import { PanelBox } from "@/components/shared/panel-card"
import { FieldSection } from "@/components/shared/record-details"
import { cn } from "@/lib/utils"

/*
 * The two pieces every node's settings panel is built from.
 *
 * Their own file rather than the inspector's, because a node points at its
 * panel and the inspector reads that pointer — so a panel reaching back into
 * the inspector for these would be a circle. True of the shell's own nodes and
 * of one an app adds alike.
 */

/**
 * One group of a step's settings, under the same heading that folds every
 * other right panel has (Tyler, 30 Dec 2026: "collapse this into a section
 * toggle", then "change pages panel so it all matches"). Which are folded is
 * remembered per heading in this browser.
 */
export function InspectorCard({
  title,
  children,
}: {
  title?: string
  /** No longer drawn. Apps' own steps still pass one. */
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  if (!title)
    return (
      <PanelBox>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">{children}</div>
      </PanelBox>
    )
  return (
    // Plain characters only, as before, so one folded before still opens folded.
    <FieldSection storageId={`automation-node-${title.toLowerCase().replace(/[^\w-]+/g, "-")}`} title={title}>
      {children}
    </FieldSection>
  )
}

/**
 * A box of information inside a card — something the panel is telling you
 * rather than something you fill in. White on the card's grey, like the fields,
 * so it stands off the card instead of dissolving into it.
 */
export function InspectorNote({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-background p-3 text-xs text-muted-foreground",
        className
      )}
    >
      {children}
    </div>
  )
}
