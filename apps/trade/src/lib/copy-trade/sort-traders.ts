import { firstDirection, type TraderOrder, type TraderSort } from "@/lib/copy-trade/filters"
import { compareByWinRate } from "@/lib/copy-trade/ranking"
import { compareByRating } from "@/lib/copy-trade/rating"
import { traderName } from "@/lib/copy-trade/trader-names"
import type { TraderRow } from "@/lib/copy-trade/trader"
import { formatUsd, formatWholeUsd } from "@/lib/trade/format"

const FIGURE: Record<Exclude<TraderSort, "rating" | "win" | "name">, (row: TraderRow) => number | null> = {
  trades: (row) => row.trades,
  average: (row) => (row.trades > 0 ? row.averageUsd : null),
  // With nothing lost it goes before every trader who lost something.
  winloss: (row) =>
    row.trades === 0 ? null : row.averageLoss === null ? Number.MAX_VALUE : row.averageWin / row.averageLoss,
  age: (row) => row.ageDays,
  account: (row) => row.accountValue,
  made: (row) => row.made,
  stretch: (row) => row.worstStretch,
}

/** The order an address asks for: the Rating, best first, where it says nothing. */
export function firstTraderOrder(sort: TraderSort = "rating", dir = firstDirection(sort)): Required<TraderOrder> {
  return { sort, dir }
}

/**
 * The rows in the order picked. A trader
 * with nothing under it goes last both ways, and a tie falls back to the Rating.
 */
export function sortTraders<Row extends TraderRow>(
  rows: readonly Row[],
  sort: TraderSort,
  direction: "asc" | "desc"
): Row[] {
  const way = direction === "asc" ? 1 : -1
  return [...rows].sort((left, right) => {
    if (sort === "rating") return -way * compareByRating(left, right)
    if (sort === "win") return -way * compareByWinRate(left, right)
    if (sort === "name") {
      return way * traderName(left).localeCompare(traderName(right)) || compareByRating(left, right)
    }
    const a = FIGURE[sort](left)
    const b = FIGURE[sort](right)
    if (a === null || b === null) {
      return Number(a === null) - Number(b === null) || compareByRating(left, right)
    }
    return way * (a - b) || compareByRating(left, right)
  })
}

/** "$190", and "$0.42" where whole dollars would say nothing. */
export const averageMoney = (usd: number): string => (usd < 10 ? formatUsd(usd) : formatWholeUsd(usd))

/** "$50 / $190", an average win beside an average loss. */
export function winLossText({ averageWin, averageLoss }: Pick<TraderRow, "averageWin" | "averageLoss">): string {
  return averageLoss === null ? "No losses" : `${averageMoney(averageWin)} / ${averageMoney(averageLoss)}`
}

/** "1,043 days". */
export function ageText(days: number | null): string {
  return days === null ? "Not known" : `${days.toLocaleString("en-US")} ${days === 1 ? "day" : "days"}`
}
