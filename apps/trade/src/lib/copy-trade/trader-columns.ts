import type { TraderSort } from "@/lib/copy-trade/filters"

/**
 * The Traders table's columns. Four of them never drop out as the middle
 * narrows: Win rate, Trades, Average trade and Account age are what the list
 * is ranked on. Folder goes first, then Style, then Account size.
 */
export const TRADER_COLUMNS = [
  { key: "name", label: "Trader" },
  { key: "win", label: "Win rate" },
  { key: "trades", label: "Trades" },
  { key: "average", label: "Average trade" },
  { key: "age", label: "Account age" },
  { key: "account", label: "Account size" },
  { key: "made", label: "Made" },
  { key: "stretch", label: "Worst stretch" },
  { key: "style", label: "Style" },
  { key: "folder", label: "Folder" },
] as const satisfies readonly { key: TraderSort | "style" | "folder"; label: string }[]

export type TraderColumn = (typeof TRADER_COLUMNS)[number]["key"]
/** Trader is what a row is, so it can't be hidden. */
export type HidableTraderColumn = Exclude<TraderColumn, "name">

export function readHiddenTraderColumns(stored: unknown): HidableTraderColumn[] {
  if (!Array.isArray(stored)) return []
  return TRADER_COLUMNS.map((column) => column.key).filter(
    (key): key is HidableTraderColumn => key !== "name" && stored.includes(key)
  )
}
