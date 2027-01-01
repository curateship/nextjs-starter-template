import { useNavigate } from "@tanstack/react-router"

import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import type { TrackerTabCounts } from "@/lib/api/city-tracker/places"
import { trackerTabSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import { TRACKER_TAB_LABELS, TRACKER_TABS, type TrackerTab } from "@/lib/city-tracker/tracker-sort"

/** Places' tabs: the two lists of places, and what waits for an answer. A search goes along. */
export function PlacesTabs({ value, counts, q }: { value: TrackerTab; counts: TrackerTabCounts; q: string | undefined }) {
  const navigate = useNavigate()
  return (
    <DashboardTabs
      value={value}
      onValueChange={(next) => void navigate({ to: "/admin/city-tracker", search: trackerTabSearch(next as TrackerTab, q) })}
      tabs={TRACKER_TABS.map((tab) => ({ value: tab, label: TRACKER_TAB_LABELS[tab], count: counts[tab] }))}
    />
  )
}
