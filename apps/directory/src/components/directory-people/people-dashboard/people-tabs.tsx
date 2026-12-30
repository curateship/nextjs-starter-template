import * as React from "react"

import { DotsMenu } from "@/components/directory/listings-dashboard/dots-menu"
import { TabRows } from "@/components/directory/listings-dashboard/tab-rows"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"
import type { PeopleTabCounts } from "@/lib/api/directory-people/people"
import {
  ALL_PEOPLE_TABS,
  PEOPLE_SECTION_LABELS,
  PEOPLE_TAB_SECTIONS,
  PEOPLE_TABS_SHOWN,
  type AnyPeopleTab,
  type PeopleTabSection,
} from "@/lib/directory-people/people-dashboard-search"
import { PEOPLE_TAB_LABELS } from "@/lib/directory-people/person-sort"

const isList = (tab: AnyPeopleTab): tab is PeopleTabSection => (PEOPLE_TAB_SECTIONS as readonly string[]).includes(tab)
const labelOf = (tab: AnyPeopleTab) => (isList(tab) ? PEOPLE_SECTION_LABELS[tab] : PEOPLE_TAB_LABELS[tab])

type PeopleTabsApi = {
  counts: PeopleTabCounts | null
  /** Every tab in the site's order: the first five are tabs, and the ⋮ holds them all. */
  order: AnyPeopleTab[]
  /** Unset while the site's saved order is read, or could not be: the rows only open then. */
  onReorder?: (order: AnyPeopleTab[]) => void
  onPick: (tab: AnyPeopleTab) => void
}

const Context = React.createContext<PeopleTabsApi | null>(null)

export function PeopleTabsProvider({ value, children }: { value: PeopleTabsApi; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/**
 * The tabs that start the header of People and of the three lists under it,
 * drawn as the Listings dashboard's are (`listings-tabs.tsx`). The ⋮ after
 * them holds all eight, and stays put when a narrow header has the tabs
 * scroll sideways. Its rows drag, and the first five are the tabs. One from
 * under its line is drawn as one more tab while it is open, so the header
 * still says where you are.
 */
export function PeopleTabs({ value, counts }: { value: AnyPeopleTab; counts?: PeopleTabCounts }) {
  const api = React.useContext(Context)
  const numbers = counts ?? api?.counts
  const order = api?.order ?? ALL_PEOPLE_TABS
  const shown = order.slice(0, PEOPLE_TABS_SHOWN)
  if (!shown.includes(value)) shown.push(value)
  // The header is drawn before its panel settles on a width, so the open tab
  // is scrolled into sight again whenever the strip's box changes size.
  const strip = React.useRef<HTMLSpanElement>(null)
  React.useEffect(() => {
    const tab = strip.current?.querySelector('[role="tab"][data-state="active"]')
    const viewport = tab?.closest('[data-slot="scroll-area-viewport"]')
    if (!tab || !viewport) return
    const watch = new ResizeObserver(() => tab.scrollIntoView({ block: "nearest", inline: "nearest" }))
    watch.observe(viewport)
    return () => watch.disconnect()
  }, [value])
  return (
    <span ref={strip} className="contents">
      <PanelReopenButton side="left" label="Show the page" />
      <DashboardTabs
        className="flex-[0_100_auto]"
        value={value}
        onValueChange={(next) => api?.onPick(next as AnyPeopleTab)}
        tabs={shown.map((tab) => ({ value: tab, label: labelOf(tab), count: numbers?.[tab] }))}
      />
      <DotsMenu label="More for people" hint="Every tab, and the lists that are not tabs">
        {(close) => (
          <TabRows
            id="people-tab-rows"
            order={order}
            shown={PEOPLE_TABS_SHOWN}
            labelOf={labelOf}
            countOf={(tab) => numbers?.[tab]}
            onPick={(tab) => {
              close()
              api?.onPick(tab)
            }}
            onReorder={api?.onReorder}
          />
        )}
      </DotsMenu>
    </span>
  )
}
