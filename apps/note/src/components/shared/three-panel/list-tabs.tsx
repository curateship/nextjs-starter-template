import * as React from "react"

import { MoreTabs, type MoreTab } from "@/components/shared/three-panel/more-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"

/** The tabs of a dashboard's main list, and the lists that belong under it. */
export type DashboardListTabs = {
  /** "People": names the drag area, and the ⋮ to a screen reader. */
  name: string
  /** Every one, in the order a site starts with. */
  tabs: readonly MoreTab<string>[]
  /** How many are tabs when there is room. The rest are in the ⋮. */
  shown: number
  onPick: (key: string) => void
  /** Left out while the site's saved order is not read: the rows only open then. */
  onReorder?: (order: string[]) => void
}

const Context = React.createContext<DashboardListTabs | null>(null)
export const ListTabsProvider = Context.Provider

/**
 * What starts the header of a dashboard's main list and of every list under
 * it. The dashboard hands its tabs to the frame once (`listTabs`), and each
 * list says which one it is.
 */
export function ListTabs({
  value,
  counts,
}: {
  value: string
  /** The list's own counts, where they follow its search and filters. The rest are the site's. */
  counts?: Partial<Record<string, number>>
}) {
  const api = React.useContext(Context)
  if (!api) return null
  return (
    <>
      <PanelReopenButton side="left" label="Show the menu" />
      <MoreTabs
        id={`${api.name.toLowerCase().replaceAll(" ", "-")}-tab-rows`}
        menuLabel={`More for ${api.name.toLowerCase()}`}
        value={value}
        shown={api.shown}
        tabs={counts ? api.tabs.map((tab) => ({ ...tab, count: counts[tab.key] ?? tab.count })) : api.tabs}
        onPick={api.onPick}
        onReorder={api.onReorder}
      />
    </>
  )
}
