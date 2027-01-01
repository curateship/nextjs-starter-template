import { z } from "zod"

import { readOneOf } from "@/lib/nav/list-search"

/**
 * What the lists of messages from visitors are sorted by: enquiries, viewings,
 * rental applications and job applications. `about` is the property or the
 * job, `place` the job's, and `when` the day they wrote, or a viewing's own time, which has
 * `booked` beside it. Named once for the address, the door and the server.
 */
export const VISITOR_SORT_COLUMNS = ["person", "about", "place", "stage", "when", "booked"] as const
export type VisitorSortColumn = (typeof VISITOR_SORT_COLUMNS)[number]

export type VisitorSort = { sort?: VisitorSortColumn; direction?: "asc" | "desc" }

/** The order as each list's door takes it. None is the newest first. */
export const visitorSortInput = { sort: z.enum(VISITOR_SORT_COLUMNS).optional(), direction: z.enum(["asc", "desc"]).optional() }

/** How a column starts: words A to Z, and days with the newest. */
export const visitorSortDirection = (column: VisitorSortColumn): "asc" | "desc" => (column === "when" || column === "booked" ? "desc" : "asc")

/** A list's order from its address. `soonestFirst` is for times still to come. */
export function visitorSortOf(search: { sort?: string; direction?: "asc" | "desc" }, soonestFirst = false) {
  const sort = readOneOf(search.sort, VISITOR_SORT_COLUMNS) ?? "when"
  return { sort, direction: search.direction ?? (sort === "when" && soonestFirst ? ("asc" as const) : visitorSortDirection(sort)) }
}
