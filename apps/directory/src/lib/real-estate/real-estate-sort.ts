import type { RealEstateStatus } from "@/lib/real-estate/real-estate-fields"

/** The Properties list's columns that sort, named once for the address, the door and the headers. */
export const REAL_ESTATE_SORT_COLUMNS = ["title", "kind", "price", "views", "date"] as const

export type RealEstateSortColumn = (typeof REAL_ESTATE_SORT_COLUMNS)[number]

/** The four tabs over the Properties list (task real-estate/01). Active is the one it opens on. */
export const REAL_ESTATE_TABS = ["active", "waiting", "ended", "draft"] as const
export type RealEstateTab = (typeof REAL_ESTATE_TABS)[number]
export const REAL_ESTATE_TAB_LABELS: Record<RealEstateTab, string> = {
  active: "Active",
  waiting: "Needs you",
  ended: "Ended",
  draft: "Draft",
}

/** What Needs you lists: what waits for an admin, and under it what was approved and waits for its owner to pay. Only the first is counted. */
export const WAITING_STATUSES = ["waiting", "unpaid"] as const

/**
 * The tab a property is on, as the address says it, so a link opens it where
 * its row is. Active is the tab with no name in the address. A property that
 * was not approved is on none, and opens over Active.
 */
export function realEstateTabOf(status: RealEstateStatus): Exclude<RealEstateTab, "active"> | undefined {
  if (WAITING_STATUSES.some((each) => each === status)) return "waiting"
  return status === "ended" || status === "draft" ? status : undefined
}

/**
 * How a column starts: words A to Z, the price and views with the highest,
 * dates with the newest. On Active the one ending soonest comes first, and on Needs you
 * whoever has waited longest.
 */
export function realEstateSortDirection(column: RealEstateSortColumn, tab: RealEstateTab): "asc" | "desc" {
  if (column === "date") return tab === "waiting" || tab === "active" ? "asc" : "desc"
  return column === "price" || column === "views" ? "desc" : "asc"
}

/** What the last column says on each tab. */
export const REAL_ESTATE_TAB_DATE_LABELS: Record<RealEstateTab, string> = {
  active: "Ends",
  waiting: "Waiting",
  ended: "Ended",
  draft: "Saved",
}
