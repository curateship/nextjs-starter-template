import type { TraderSort } from "@/lib/copy-trade/filters"
import { compareByWinRate } from "@/lib/copy-trade/ranking"
import { traderName } from "@/lib/copy-trade/trader-names"
import type { TraderRow } from "@/lib/copy-trade/trader"

const FIGURE: Record<Exclude<TraderSort, "win" | "name">, (row: TraderRow) => number | null> = {
  trades: (row) => row.trades,
  average: (row) => (row.trades > 0 ? row.averageUsd : null),
  age: (row) => row.ageDays,
  account: (row) => row.accountValue,
  made: (row) => row.made,
  stretch: (row) => row.worstStretch,
}

/**
 * The table's rows in the order picked. The rows are the highest win rates for
 * the period whatever the heading, and a heading only orders those. A trader
 * with nothing under it goes last both ways, and a tie falls back to win rate.
 */
export function sortTraders(
  rows: readonly TraderRow[],
  sort: TraderSort,
  direction: "asc" | "desc"
): TraderRow[] {
  const way = direction === "asc" ? 1 : -1
  return [...rows].sort((left, right) => {
    if (sort === "win") return -way * compareByWinRate(left, right)
    if (sort === "name") {
      return way * traderName(left).localeCompare(traderName(right)) || compareByWinRate(left, right)
    }
    const a = FIGURE[sort](left)
    const b = FIGURE[sort](right)
    if (a === null || b === null) {
      return Number(a === null) - Number(b === null) || compareByWinRate(left, right)
    }
    return way * (a - b) || compareByWinRate(left, right)
  })
}

/** "1,043 days". */
export function ageText(days: number | null): string {
  return days === null ? "Not known" : `${days.toLocaleString("en-US")} ${days === 1 ? "day" : "days"}`
}
