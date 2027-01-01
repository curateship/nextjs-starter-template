import { z } from "zod"

/**
 * What every list of requests, such as claims or reports, is sorted by: the
 * name on the row, or how long it has waited. Named once for the address, the
 * door and the server.
 */
export const REQUEST_SORTS = ["name", "waited"] as const

/** A list's order as its door takes it. None is the newest first. */
export const requestSortInput = { sort: z.enum(REQUEST_SORTS).optional(), direction: z.enum(["asc", "desc"]).optional() }

export type RequestSort = { sort?: (typeof REQUEST_SORTS)[number]; direction?: "asc" | "desc" }

/** A list's order from its address: the longest wait first, or the newest first once Filter lets the answered ones in. */
export function requestSortOf(search: { sort?: string; direction?: "asc" | "desc" }, answeredToo = false) {
  const sort = REQUEST_SORTS.find((each) => each === search.sort) ?? "waited"
  return { sort, direction: search.direction ?? (sort === "waited" && answeredToo ? ("desc" as const) : ("asc" as const)) }
}

/** The same order for a list already read. With no heading clicked it stays as it came, the most urgent first. */
export function sortRequests<Row extends { id: string; name: string; waitingSince: Date }>(rows: Row[], { sort, direction = "asc" }: RequestSort): Row[] {
  if (!sort) return rows
  const turned = direction === "asc" ? 1 : -1
  return [...rows].sort(
    (a, b) =>
      turned * (sort === "name" ? a.name.localeCompare(b.name) : a.waitingSince.getTime() - b.waitingSince.getTime()) || a.id.localeCompare(b.id)
  )
}
