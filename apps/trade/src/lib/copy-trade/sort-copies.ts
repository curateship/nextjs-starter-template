import type { CopyListRow } from "@/lib/copy-trade/copies"
import { copyNeedsYou } from "@/lib/copy-trade/copy-needs"
import type { CopyShow } from "@/lib/copy-trade/copy-trade-search"
import { traderName } from "@/lib/copy-trade/trader-names"

/** The Copying table's headings, all of them sortable. */
export type CopySort =
  | "name"
  | "status"
  | "wallet"
  | "made"
  | "trader"
  | "copied"
  | "skipped"
  | "speed"
  | "started"

export type CopyOrder = { sort: CopySort; dir: "asc" | "desc" }

/** Running copies first, and the newest first among them. */
export const FIRST_COPY_ORDER: CopyOrder = { sort: "status", dir: "asc" }

const STATUS_RANK = { active: 0, paused: 1, stopped: 2 } as const

const FIGURE: Record<Exclude<CopySort, "name" | "wallet">, (row: CopyListRow) => number | null> = {
  status: (row) => STATUS_RANK[row.status],
  // Nothing copied yet has no result, which is not the same as level.
  made: (row) => (row.copied > 0 ? row.made : null),
  trader: (row) => (row.copied > 0 ? row.trader : null),
  copied: (row) => row.copied,
  skipped: (row) => row.skipped,
  speed: (row) => row.laterMs,
  started: (row) => row.startedAt,
}

/** A heading picked again turns round. Words start at A, and figures at the most. */
export function nextCopyOrder(order: CopyOrder, sort: CopySort): CopyOrder {
  if (order.sort === sort) return { sort, dir: order.dir === "asc" ? "desc" : "asc" }
  return { sort, dir: sort === "name" || sort === "wallet" || sort === "status" ? "asc" : "desc" }
}

export function sortCopies(rows: readonly CopyListRow[], { sort, dir }: CopyOrder): CopyListRow[] {
  const way = dir === "asc" ? 1 : -1
  const newest = (left: CopyListRow, right: CopyListRow) => right.startedAt - left.startedAt
  return [...rows].sort((left, right) => {
    if (sort === "name") return way * traderName(left).localeCompare(traderName(right)) || newest(left, right)
    if (sort === "wallet") return way * left.walletLabel.localeCompare(right.walletLabel) || newest(left, right)
    const a = FIGURE[sort](left)
    const b = FIGURE[sort](right)
    if (a === null || b === null) return Number(a === null) - Number(b === null) || newest(left, right)
    return way * (a - b) || newest(left, right)
  })
}

/** The copies one tab, one Filter row and the words searched leave in the table. */
export function filterCopies(
  rows: readonly CopyListRow[],
  { show, needs, q }: { show?: CopyShow; needs?: boolean; q?: string }
): CopyListRow[] {
  const asked = q?.trim().toLowerCase()
  const shows = (row: CopyListRow) => {
    if (show === "every") return true
    if (show === "active" || show === "paused" || show === "stopped") return row.status === show
    return row.status !== "stopped" && (!show || row.money === show)
  }
  return rows.filter(
    (row) =>
      (!needs || copyNeedsYou(row)) &&
      shows(row) &&
      (!asked ||
        [row.name ?? "", row.address, traderName(row), row.walletLabel].some((value) =>
          value.toLowerCase().includes(asked)
        ))
  )
}

/** "3 sec", "1 min 20 sec", or "-" before a copy has filled. */
export function speedText(ms: number | null): string {
  if (ms === null) return "-"
  const seconds = Math.round(ms / 1_000)
  if (seconds < 1) return "Under 1 sec"
  if (seconds < 60) return `${seconds} sec`
  const rest = seconds % 60
  return rest ? `${Math.floor(seconds / 60)} min ${rest} sec` : `${seconds / 60} min`
}

/** How much worse the price was, as a percent. Worse is a plus, as Tyler's task has it. */
export function awayText(fraction: number | null): string {
  if (fraction === null) return "-"
  const percent = fraction * 100
  if (Math.abs(percent) < 0.005) return "0.00%"
  return `${percent > 0 ? "+" : "-"}${Math.abs(percent).toFixed(2)}%`
}
