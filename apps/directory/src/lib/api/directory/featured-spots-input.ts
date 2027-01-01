import { z } from "zod"

import { SPOT_FILTERS, SPOT_SORTS, type SpotFilter, type SpotQuery, type SpotSort } from "@/lib/directory/featured-spots"
import { readOneOf } from "@/lib/nav/list-search"

/** What every dashboard's Featured list asks its server for, and the spot it ends. */

export const spotsInput = z.object({
  spots: z.enum(SPOT_FILTERS),
  q: z.string().max(200).optional(),
  sort: z.enum(SPOT_SORTS).optional(),
  direction: z.enum(["asc", "desc"]).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  limit: z.number().int().min(1).max(200).optional(),
})
export type SpotsInput = z.infer<typeof spotsInput>

export const spotIdInput = z.object({ kind: z.enum(["admin", "paid"]), id: z.string().min(1).max(36) })

/** The page asked for, and the query that reads it. */
export function spotQueryOf({ q, page = 1, limit = 50, ...asked }: SpotsInput): { query: SpotQuery; page: number; pageSize: number } {
  return { query: { ...asked, search: q, limit, offset: (page - 1) * limit }, page, pageSize: limit }
}

/** What the dashboard's address asks for. Its other lists' columns are let go. */
export function spotsAsked(search: {
  spots?: SpotFilter
  q?: string
  sort?: string
  direction?: "asc" | "desc"
  page?: number
  size?: number
}): SpotsInput {
  const sort: SpotSort | undefined = readOneOf(search.sort, SPOT_SORTS)
  return { spots: search.spots ?? "running", q: search.q, sort, direction: search.direction, page: search.page, limit: search.size }
}
