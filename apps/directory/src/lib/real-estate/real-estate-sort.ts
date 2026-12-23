/** The Properties list's columns that sort, named once for the address, the door and the headers. */
export const REAL_ESTATE_SORT_COLUMNS = ["title", "kind", "price", "date"] as const

export type RealEstateSortColumn = (typeof REAL_ESTATE_SORT_COLUMNS)[number]

/** The four tabs over the Properties list (task real-estate/01). Active is the one it opens on. */
export const REAL_ESTATE_TABS = ["active", "waiting", "ended", "draft"] as const
export type RealEstateTab = (typeof REAL_ESTATE_TABS)[number]
export const REAL_ESTATE_TAB_LABELS: Record<RealEstateTab, string> = {
  active: "Active",
  waiting: "Waiting",
  ended: "Ended",
  draft: "Draft",
}

/**
 * How a column starts: words A to Z, the price with the highest, dates with
 * the newest. On Active the one ending soonest comes first, and on Waiting
 * whoever has waited longest.
 */
export function realEstateSortDirection(column: RealEstateSortColumn, tab: RealEstateTab): "asc" | "desc" {
  if (column === "date") return tab === "waiting" || tab === "active" ? "asc" : "desc"
  return column === "price" ? "desc" : "asc"
}

/** What the last column says on each tab. */
export const REAL_ESTATE_TAB_DATE_LABELS: Record<RealEstateTab, string> = {
  active: "Ends",
  waiting: "Sent",
  ended: "Ended",
  draft: "Saved",
}
