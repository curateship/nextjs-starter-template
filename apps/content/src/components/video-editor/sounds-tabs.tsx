import * as React from "react"
import { createPortal } from "react-dom"

import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { SOUNDS_TABS, SoundsActionsSlotContext, isSoundsTab, type SoundsTab } from "@/lib/video/sounds-tabs"

/**
 * The one header over Voices, Music and Sounds: the tabs on the left and the
 * open tab's own buttons on the right, which each tab puts there itself with
 * `SoundsTabActions`. It stays on screen while the tab under it changes.
 * Until 20 Dec 2026 each tab drew a header of its own, so a click replaced
 * the tabs and the line under them jumped instead of sliding.
 *
 * The tabs show at every width (Tyler, 20 Dec 2026: "why did you chaned this
 * to dropdown? bring back tabs"). Where the panel has no room for them and the
 * buttons side by side, the buttons go on a line of their own under the header
 * and the tabs sit closer together.
 */
export function SoundsTabsHeader({
  tab,
  onTabChange,
  slotRef,
}: {
  tab: SoundsTab
  onTabChange: (tab: SoundsTab) => void
  slotRef: React.Ref<HTMLDivElement>
}) {
  return (
    <div className="@container/sounds relative shrink-0">
      <DashboardCardHeader>
        {/* Underlined, on the header's bottom edge, as the editor's other tab rows (Tyler, 3 Dec 2026: "these
            tabs should be the bottom border style"). */}
        <DashboardTabs
          style="underline"
          className="@max-[18.5rem]/sounds:[&_[role=tab]]:text-[13px] @max-[18.5rem]/sounds:[&_[role=tablist]]:gap-2"
          value={tab}
          onValueChange={(value) => {
            if (isSoundsTab(value)) onTabChange(value)
          }}
          tabs={SOUNDS_TABS.map((item) => ({ value: item.id, label: item.label }))}
        />
      </DashboardCardHeader>
      <div
        ref={slotRef}
        className="flex items-center justify-end gap-2 px-3 pt-2 @min-[16rem]/sounds:absolute @min-[16rem]/sounds:inset-y-0 @min-[16rem]/sounds:right-0 @min-[16rem]/sounds:pt-0"
      />
    </div>
  )
}

/** The open tab's own buttons, drawn at the right end of the header above it. */
export function SoundsTabActions({ children }: { children: React.ReactNode }) {
  const slot = React.useContext(SoundsActionsSlotContext)
  return slot ? createPortal(children, slot) : null
}
