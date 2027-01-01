import type * as React from "react"

import { DashboardCardHeader, DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { useRightCover } from "@/components/shared/notes/page-cover"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { ScrollArea } from "@/components/ui/scroll-area"

/**
 * The pieces every panel on a program's dashboard is made of, so all three
 * panels and every view line up with the UI standard's three-column rules: a
 * 57px header row, then a body that scrolls on its own.
 */
export function PanelHeader({ className, children }: { className?: string; children: React.ReactNode }) {
  return <DashboardCardHeader className={className}>{children}</DashboardCardHeader>
}

export function PanelBody({ children, padded = true }: { children: React.ReactNode; padded?: boolean }) {
  return (
    <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
      {padded ? <div className="grid gap-3 p-3">{children}</div> : children}
    </ScrollArea>
  )
}

/** A view's quiet line when there is nothing to show yet. */
export function PanelEmpty({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

/**
 * The right panel's header: what is open, a muted word about it, its own
 * buttons, then the collapse icon every side panel ends with. It has no × (the
 * right panel is never empty). Over the program's cover its line goes
 * see-through rather than away, so the header keeps its height.
 */
export function RightHeader({
  title,
  meta,
  actions,
}: {
  title: React.ReactNode
  meta?: React.ReactNode
  actions?: React.ReactNode
}) {
  const cover = useRightCover()
  return (
    <DashboardCardTitleHeader
      title={title}
      meta={meta}
      className={cover ? "border-b-transparent" : undefined}
      action={
        <div className="flex items-center gap-1">
          {actions}
          <SidePanelCollapseButton side="right" label="Hide this panel" />
        </div>
      }
    />
  )
}
