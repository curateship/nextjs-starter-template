/** The Jobs list's columns that sort, named once for the address, the door and the headers. */
export const JOB_SORT_COLUMNS = ["title", "kind", "pay", "applications", "views", "date"] as const

export type JobSortColumn = (typeof JOB_SORT_COLUMNS)[number]

/** The four tabs over the Jobs list (Tyler's plan, 21 Dec 2026). Open is the one it opens on. */
export const JOB_TABS = ["open", "waiting", "closed", "draft"] as const
export type JobTab = (typeof JOB_TABS)[number]
export const JOB_TAB_LABELS: Record<JobTab, string> = {
  open: "Open",
  waiting: "Needs you",
  closed: "Closed",
  draft: "Draft",
}

/**
 * How a column starts: words A to Z, pay and counts with the most. Dates start
 * with the newest, but Open starts with the job that closes soonest and Needs
 * you with whoever has waited longest.
 */
export function jobSortDirection(column: JobSortColumn, tab: JobTab): "asc" | "desc" {
  if (column === "date") return tab === "waiting" || tab === "open" ? "asc" : "desc"
  return column === "pay" || column === "applications" || column === "views" ? "desc" : "asc"
}

/** What the last column says on each tab. */
export const JOB_TAB_DATE_LABELS: Record<JobTab, string> = {
  open: "Closes",
  waiting: "Waiting",
  closed: "Closed",
  draft: "Saved",
}
