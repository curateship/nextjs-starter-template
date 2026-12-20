import * as React from "react"

import { DRAFT_ICONS, type ContentDraft } from "@/components/content-app/content-layout"
import { CoveredPanel } from "@/components/content-app/covered-panel"
import { useCoveredHeaderClass } from "@/components/content-app/use-covered-header"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { ScrollArea } from "@/components/ui/scroll-area"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"

/** Whether the header ends in the hide button, which only the Projects dashboard's right panel has. */
const HideButton = React.createContext(false)

export function DraftPanelHide({ value, children }: { value: boolean; children: React.ReactNode }) {
  return <HideButton.Provider value={value}>{children}</HideButton.Provider>
}

/** The header, the scrolling body, and the panel's cards marked as its body (UI standard, "A side panel's body"). */
export function DraftPanelFrame({
  draft,
  menu,
  top,
  children,
}: {
  draft: ContentDraft
  menu?: React.ReactNode
  /** The picture, the lines under it and the buttons: not cards, so they keep the panel's padding. */
  top: React.ReactNode
  children?: React.ReactNode
}) {
  const Icon = DRAFT_ICONS[draft.kind]
  const headerClass = useCoveredHeaderClass()
  const collapse = React.useContext(HideButton)
  return (
    <CoveredPanel>
      <DashboardCardTitleHeader
        icon={<Icon className="size-4" />}
        title={draft.name}
        className={headerClass}
        action={
          collapse ? (
            <span className="flex items-center gap-1">
              {menu}
              <SidePanelCollapseButton side="right" label={`Hide the ${draft.kind}`} />
            </span>
          ) : (
            menu
          )
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, "gap-3")}>
          {/* Its padding only while something shows above the cards: a video with nothing to say there starts on
              its cards (Tyler, 7 Dec 2026: "remopve the extra padding here"). */}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 pt-3.75 empty:hidden">{top}</div>
          {children ? (
            <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)] gap-0">
              {children}
            </div>
          ) : null}
        </div>
      </ScrollArea>
    </CoveredPanel>
  )
}
