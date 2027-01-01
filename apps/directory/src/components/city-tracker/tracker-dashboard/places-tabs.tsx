import { useNavigate } from "@tanstack/react-router"

import { allTab } from "@/components/directory/filled-filter"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import type { TrackerTabCounts } from "@/lib/api/city-tracker/places"
import { trackerTabSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import { TRACKER_TAB_LABELS, TRACKER_TABS, type TrackerTab } from "@/lib/city-tracker/tracker-sort"
import type { OrAll } from "@/lib/directory/all-tab"

/** Places' tabs: the two lists of places, and what waits for an answer. A search goes along. */
export function PlacesTabs({ value, counts, total, q }: { value: OrAll<TrackerTab>; counts: TrackerTabCounts; total?: number; q: string | undefined }) {
  const navigate = useNavigate()
  return (
    <DashboardTabs
      value={value}
      onValueChange={(next) => void navigate({ to: "/admin/city-tracker", search: trackerTabSearch(next as TrackerTab, q) })}
      tabs={[
        ...TRACKER_TABS.map((tab) => ({ value: tab, label: TRACKER_TAB_LABELS[tab], count: counts[tab] })),
        ...allTab(value, total).map(({ key, ...rest }) => ({ value: key, ...rest })),
      ]}
    />
  )
}
