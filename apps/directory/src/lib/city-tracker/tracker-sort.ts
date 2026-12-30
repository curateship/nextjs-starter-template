/** The Places row's tabs and headings (task city-tracker/01, Part 1). Browser-safe. */

export const TRACKER_TABS = ["published", "needs", "tips", "draft"] as const
export type TrackerTab = (typeof TRACKER_TABS)[number]

export const TRACKER_TAB_LABELS: Record<TrackerTab, string> = {
  published: "Published",
  needs: "Needs you",
  tips: "Tips",
  draft: "Draft",
}

/** The tabs that list places. The other two list what waits for an answer. */
export type TrackerListTab = Exclude<TrackerTab, "needs" | "tips">

export function isTrackerListTab(tab: TrackerTab): tab is TrackerListTab {
  return tab === "published" || tab === "draft"
}

export const TRACKER_SORT_COLUMNS = ["name", "status", "kind", "neighbourhood", "views", "changed"] as const
export type TrackerSortColumn = (typeof TRACKER_SORT_COLUMNS)[number]

/** Names start at A and statuses at Opening soon; views and dates start at the most and the newest. */
export function trackerSortDirection(column: TrackerSortColumn): "asc" | "desc" {
  return column === "views" || column === "changed" ? "desc" : "asc"
}
