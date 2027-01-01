import { endsSoon } from "@/lib/directory/listings-dashboard-page"

/**
 * Featured spots as every dashboard's Featured list shows them: an admin's
 * free switch, or a spot somebody paid for. Browser-safe.
 */

/** Spots running now, or ended ones too. */
export const SPOT_FILTERS = ["running", "all"] as const
export type SpotFilter = (typeof SPOT_FILTERS)[number]

export const SPOT_SORTS = ["name", "plan", "ends", "paid"] as const
export type SpotSort = (typeof SPOT_SORTS)[number]
type Direction = "asc" | "desc"
/** The one ending next is what an admin looks for. */
export const DEFAULT_SPOT_SORT: SpotSort = "ends"
export const spotSortDirection = (column: SpotSort): Direction => (column === "paid" ? "desc" : "asc")

export type FeaturedSpot = {
  /** The spot's own id for a paid one, the record's for the admin's switch. */
  id: string
  kind: "admin" | "paid"
  title: string
  /** The plan they paid for. Null for the admin's switch, and for a plan since deleted. */
  plan: string | null
  /** When a paid spot started and ends. An admin's runs as long as the switch is on. */
  startsAt: Date | null
  endsAt: Date | null
  running: boolean
  /** Once it no longer runs: why, and when if a moment is known. */
  endedWords: string
  endedAt: Date | null
  amount: number | null
  currency: string | null
  buyerEmail: string | null
}

/** What only the admin's free switch has: no plan, no days and nothing paid. */
export const FREE_SPOT = {
  kind: "admin",
  plan: null,
  startsAt: null,
  endsAt: null,
  amount: null,
  currency: null,
  buyerEmail: null,
} as const satisfies Partial<FeaturedSpot>

export function spotPlanText(spot: Pick<FeaturedSpot, "kind" | "plan">): string {
  return spot.kind === "admin" ? "Free, from an admin" : (spot.plan ?? "A plan since deleted")
}

/** Running, ending within the week, and not about to be paid for again. */
export function spotEndsSoon(spot: Pick<FeaturedSpot, "running" | "endsAt">, renews = false): boolean {
  return spot.running && !renews && spot.endsAt !== null && endsSoon(spot.endsAt)
}

export type SpotQuery = {
  spots: SpotFilter
  search?: string
  sort?: SpotSort
  direction?: Direction
  limit: number
  offset: number
}

/** No date comes after every date, whichever way they run. */
const byDate = (a: Date | null, b: Date | null, way: number) =>
  a && b ? (a.getTime() - b.getTime()) * way : Number(a === null) - Number(b === null)

/**
 * One page of a site's spots, searched by name and sorted. By when they end,
 * the running ones come before the ended ones, a spot with no end comes after
 * the ones that have one, and the ended ones start with the latest.
 *
 * A site has a handful, read whole: whether one runs depends on the record,
 * its owner and the site's clock together.
 */
export function pageOfSpots<Row extends FeaturedSpot>(
  all: readonly Row[],
  { search, sort = DEFAULT_SPOT_SORT, direction = spotSortDirection(sort), limit, offset }: SpotQuery,
  /** When a row ends, where that isn't its own `endsAt`. */
  endOf: (row: Row) => Date | null = (row) => row.endsAt
): { rows: Row[]; total: number } {
  const words = search?.trim().toLowerCase()
  const way = direction === "asc" ? 1 : -1
  const found = words ? all.filter((row) => row.title.toLowerCase().includes(words)) : [...all]
  const by: Record<SpotSort, (a: Row, b: Row) => number> = {
    name: (a, b) => a.title.localeCompare(b.title) * way,
    plan: (a, b) => spotPlanText(a).localeCompare(spotPlanText(b)) * way,
    paid: (a, b) => ((a.amount ?? 0) - (b.amount ?? 0)) * way,
    ends: (a, b) =>
      Number(b.running) - Number(a.running) ||
      (a.running ? byDate(endOf(a), endOf(b), way) : byDate(a.endedAt, b.endedAt, -way)),
  }
  found.sort((a, b) => by[sort](a, b) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
  return { rows: found.slice(offset, offset + limit), total: found.length }
}
