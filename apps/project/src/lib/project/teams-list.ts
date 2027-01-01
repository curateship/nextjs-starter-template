import { readOneOf, readSearchText } from "@/lib/nav/list-search"
import { readListPage } from "@/lib/project/projects-filter"

export const TEAM_SORTS = ["name", "people", "projects", "checkin", "today", "stuck", "overdue"] as const
export type TeamsSort = (typeof TEAM_SORTS)[number]

/** What the address says of the Teams list. */
export type TeamsList = {
  q?: string
  sort?: TeamsSort
  direction?: "asc" | "desc"
  page?: number
  size?: number
}

export function readTeamsList(search: Record<string, unknown>): TeamsList {
  return { q: readSearchText(search.q), sort: readOneOf(search.sort, TEAM_SORTS), ...readListPage(search) }
}
