import {
  DEFAULT_TRADER_PERIOD,
  TRADER_PERIOD_LABELS,
  TRADER_PERIODS,
  type TraderPeriod,
  type TraderRules,
} from "@/lib/copy-trade/rules"
import {
  isStyleKey,
  STYLE_KEYS,
  styleLabel,
  type StyleKey,
} from "@/lib/copy-trade/style-labels"
import type { TraderRow } from "@/lib/copy-trade/trader"
import { readOneOf, readSearchText } from "@/lib/nav/list-search"
import type { SavedViewValues } from "@/lib/saved-views"

/**
 * What the Traders table can be narrowed to and sorted by. The same flat set
 * is the address, a saved view and a trader scan, so all three always mean
 * the same rows.
 */

/** Slices of the list. Each is a row under Filter, never a tab. */
export const TRADER_SHOWS = [
  "following",
  "added",
  "vaults",
  "not-ranked",
  "hidden",
] as const
export type TraderShow = (typeof TRADER_SHOWS)[number]

export const TRADER_SHOW_LABELS: Record<TraderShow, string> = {
  following: "Following",
  added: "Added by you",
  vaults: "Vaults",
  "not-ranked": "Not ranked",
  hidden: "Hidden",
}

export const TRADER_SORTS = [
  "win",
  "trades",
  "average",
  "age",
  "account",
  "made",
  "stretch",
  "name",
] as const
export type TraderSort = (typeof TRADER_SORTS)[number]

export type TraderFilters = {
  period?: TraderPeriod
  show?: TraderShow
  /** A folder's id. */
  folder?: string
  /** Style labels, commas between them. */
  style?: string
  /** Won at least this many of 100. */
  win?: number
  /** Finished at least this many trades in the period. */
  trades?: number
  q?: string
}

export type TraderOrder = { sort?: TraderSort; dir?: "asc" | "desc" }

/** Best first on every heading's first click: highest, or for a fall the smallest. */
export function firstDirection(sort: TraderSort): "asc" | "desc" {
  return sort === "stretch" || sort === "name" ? "asc" : "desc"
}

function readWhole(value: unknown, most: number): number | undefined {
  const number = typeof value === "string" ? Number(value) : value
  return typeof number === "number" &&
    Number.isInteger(number) &&
    number > 0 &&
    number <= most
    ? number
    : undefined
}

/** The style labels in the address, known ones only, in the chips' own order. */
export function readStyles(value: unknown): StyleKey[] {
  if (typeof value !== "string") return []
  const named = value.split(",").filter(isStyleKey)
  return STYLE_KEYS.filter((key) => named.includes(key))
}

/** Every value checked. A default is left out, so one list has one address. */
export function readTraderFilters(values: Record<string, unknown>): TraderFilters {
  const period = readOneOf(values.period, TRADER_PERIODS)
  const styles = readStyles(values.style)
  return {
    period: period === DEFAULT_TRADER_PERIOD ? undefined : period,
    show: readOneOf(values.show, TRADER_SHOWS),
    folder:
      typeof values.folder === "string" && /^[\w-]{1,36}$/.test(values.folder)
        ? values.folder
        : undefined,
    style: styles.length > 0 ? styles.join(",") : undefined,
    win: readWhole(values.win, 100),
    trades: readWhole(values.trades, 100_000),
    q: readSearchText(values.q),
  }
}

/** Only the filters that are set, for a saved view or a scan. */
export function keptTraderFilters(values: Record<string, unknown>): SavedViewValues {
  return Object.fromEntries(
    Object.entries(readTraderFilters(values)).filter(
      (entry): entry is [string, string | number] => entry[1] !== undefined
    )
  )
}

/** "Win rate 65 or more · 200 trades or more · Holds for hours". */
export function describeTraderFilters(
  values: Record<string, unknown>,
  rules: TraderRules,
  folderName?: string
): string {
  const filters = readTraderFilters(values)
  const parts = [
    filters.period ? TRADER_PERIOD_LABELS[filters.period] : null,
    filters.show ? TRADER_SHOW_LABELS[filters.show] : null,
    filters.folder ? (folderName ?? "A folder") : null,
    filters.win ? `Win rate ${filters.win} or more` : null,
    filters.trades
      ? `${filters.trades.toLocaleString("en-US")} trades or more`
      : null,
    ...readStyles(filters.style).map((key) => styleLabel(key, rules)),
    filters.q ? `"${filters.q}"` : null,
  ].filter((part) => part !== null)
  return parts.join(" · ") || "Every ranked trader"
}

const STYLE_GROUPS: readonly (readonly StyleKey[])[] = [
  ["minutes", "hours", "days"],
  ["long", "short", "both"],
  ["one-coin", "few-coins", "many-coins"],
]

/**
 * Whether a style matches: any of the labels ticked inside one kind, and
 * every kind that has a tick. "Holds for hours" and "Holds for days" together
 * mean either; "Holds for hours" and "Mostly long" mean both.
 */
function matchesStyles(row: TraderRow, wanted: readonly StyleKey[]): boolean {
  return STYLE_GROUPS.every((group) => {
    const ticked = group.filter((key) => wanted.includes(key))
    return ticked.length === 0 || ticked.some((key) => row.styles.includes(key))
  })
}

/**
 * Whether a row belongs in the list with these filters on. A plain list is
 * ranked wallets only. A slice somebody picked by hand, such as a folder or
 * the wallets they follow, shows everything in it, ranked or not, and each
 * row that is not ranked says why.
 */
export function matchesTraderFilters(
  row: TraderRow,
  filters: TraderFilters,
  won100: number | null
): boolean {
  if (row.hidden !== (filters.show === "hidden")) return false
  if (filters.show === "following" && !row.following) return false
  if (filters.show === "added" && !row.added) return false
  if (filters.show === "vaults" && !row.vault) return false
  if (filters.show === "not-ranked" && row.whyNot === null) return false
  if (filters.folder && row.folderId !== filters.folder) return false
  const picked =
    Boolean(filters.folder) ||
    Boolean(filters.q) ||
    (filters.show !== undefined && filters.show !== "vaults")
  if (!picked && row.whyNot !== null) return false
  if (filters.win && (won100 === null || won100 < filters.win)) return false
  if (filters.trades && row.trades < filters.trades) return false
  if (filters.style && !matchesStyles(row, readStyles(filters.style))) return false
  if (filters.q) {
    const typed = filters.q.toLowerCase()
    return (
      row.address.includes(typed) ||
      (row.name?.toLowerCase().includes(typed) ?? false)
    )
  }
  return true
}
