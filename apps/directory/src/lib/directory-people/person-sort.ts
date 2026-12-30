/** The People row's tabs and headings (task people/01, Part 1). Browser-safe. */

export const PEOPLE_TABS = ["published", "needs", "waiting", "draft", "left"] as const
export type PeopleTab = (typeof PEOPLE_TABS)[number]

export const PEOPLE_TAB_LABELS: Record<PeopleTab, string> = {
  published: "Published",
  needs: "Needs you",
  waiting: "Waiting",
  draft: "Draft",
  left: "Left",
}

/** The tabs that list people. The other two list what waits for an answer. */
export type PeopleListTab = Exclude<PeopleTab, "needs" | "waiting">

export function isPeopleListTab(tab: PeopleTab): tab is PeopleListTab {
  return tab !== "needs" && tab !== "waiting"
}

export const PEOPLE_SORT_COLUMNS = ["name", "role", "place", "views", "changed"] as const
export type PeopleSortColumn = (typeof PEOPLE_SORT_COLUMNS)[number]

/** Names, roles and places start at A; views and dates start at the most and the newest. */
export function peopleSortDirection(column: PeopleSortColumn): "asc" | "desc" {
  return column === "views" || column === "changed" ? "desc" : "asc"
}
