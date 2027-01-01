import { asc, desc, sql, type SQLWrapper } from "drizzle-orm"

import type { RequestSort } from "@/lib/directory/request-sort"

/** A list of requests in order. The id breaks ties, so a page boundary never repeats or skips one. */
export function requestOrder({ sort = "waited", direction = "desc" }: RequestSort, row: { name: SQLWrapper; at: SQLWrapper; id: SQLWrapper }) {
  const turned = direction === "asc" ? asc : desc
  return [...(sort === "name" ? [turned(sql`lower(${row.name})`)] : [turned(row.at)]), asc(row.id)]
}
