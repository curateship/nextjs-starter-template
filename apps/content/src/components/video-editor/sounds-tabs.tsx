import * as React from "react"

import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { AudioLinesIcon, MicIcon, MusicIcon } from "lucide-react"

import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { SOUNDS_TABS, SoundsTabContext, isSoundsTab } from "@/lib/video/sounds-tabs"

const SOUNDS_TAB_ICONS = { music: MusicIcon, sounds: AudioLinesIcon, voiceovers: MicIcon } as const

/**
 * The header each of the three tabs draws: the tabs on the left and that
 * tab's own buttons on the right, so Music and Voices keep their + and
 * search, and Sounds its upload.
 *
 * The three tabs need about 280px with Voices' two buttons. The panel opens
 * at its narrowest, which on a 1440px screen leaves the header 108px, so
 * below that room the tabs give way to a picker holding the same three
 * (a container query on the header, measured on its own width).
 */
export function SoundsTabsHeader({ action }: { action?: React.ReactNode }) {
  const current = React.useContext(SoundsTabContext)
  return (
    <DashboardCardHeader className="@container/sounds">
      {current ? (
        // Underlined, on the header's bottom edge, as the editor's other tab rows (Tyler, 3 Dec 2026: "these
        // tabs should be the bottom border style").
        <DashboardTabs
          style="underline"
          className="@max-[17.5rem]/sounds:hidden"
          value={current.tab}
          onValueChange={(value) => {
            if (isSoundsTab(value)) current.onTabChange(value)
          }}
          tabs={SOUNDS_TABS.map((tab) => ({ value: tab.id, label: tab.label }))}
        />
      ) : null}
      {current ? (
        // The icon alone, never a cut word: the picker read "Voic" beside Voices' two buttons (Polish/07 Part 31).
        <div className="hidden min-w-0 @max-[17.5rem]/sounds:block">
          <IconChoiceMenu
            label="Music, Sounds or Voices"
            value={current.tab}
            onPick={(value) => current.onTabChange(value)}
            choices={SOUNDS_TABS.map((tab) => ({ value: tab.id, label: tab.label, icon: SOUNDS_TAB_ICONS[tab.id] }))}
          />
        </div>
      ) : null}
      {action ? (
        <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div>
      ) : null}
    </DashboardCardHeader>
  )
}
