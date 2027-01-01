import type { CopyMoney } from "@/lib/copy-trade/copies"
import type { DayResult, PeriodFigures } from "@/lib/copy-trade/day-totals"
import type { TraderDownload } from "@/lib/copy-trade/download-status"
import type { TraderListKey } from "@/lib/copy-trade/filters"
import type { Hearing } from "@/lib/copy-trade/listen-state"
import type { TradeOrder } from "@/lib/copy-trade/round-trips"
import type { TraderPeriod, TraderRules } from "@/lib/copy-trade/rules"
import type { StyleKey } from "@/lib/copy-trade/style-labels"

/** What Copy trade knows about a trader, as the screens read it. */

/** One period's trades, and what the account did in it. */
export type TraderFigures = PeriodFigures & {
  /** Percent made on the money put in, or null when it can't be measured. */
  made: number | null
  /** The biggest fall from a high, as a percent of the high. */
  worstStretch: number | null
}

export type TraderFiguresByPeriod = Record<TraderPeriod, TraderFigures>

export type TraderKindName = "wallet" | "vault" | "linked" | "missing"

/** A copy of a trader that is not stopped. */
export type RunningCopy = { id: string; money: CopyMoney }

/** One line of the Traders table. */
export type TraderRow = {
  address: string
  name: string | null
  vault: boolean
  /** Out of 100, or null with no finished trade in the period. */
  rating: number | null
  won: number
  trades: number
  /** The average dollars a trade held at its biggest. */
  averageUsd: number
  averageWin: number
  /** Null when no trade lost money. */
  averageLoss: number | null
  ageDays: number | null
  accountValue: number | null
  made: number | null
  worstStretch: number | null
  styles: StyleKey[]
  /** Whether its trades are here, or still on their way. */
  download: TraderDownload
  folderId: string | null
  following: boolean
  added: boolean
  hidden: boolean
  /** This account's copies of the trader that run or are paused. */
  running: RunningCopy[]
  /** Why it is not ranked for the period picked, or null when it is. */
  whyNot: string | null
}

/**
 * What a refused folder change says, on the server and in the browser's toast
 * alike. Kept out of the server's files: the browser would load the database
 * with them, and then no page starts.
 */
export const TRADER_ERRORS = {
  tooManyFolders: "You can keep at most 50 folders. Delete one to make another.",
  noFolder: "That folder no longer exists.",
  folderNeedsName: "Give the folder a name.",
  folderNameTaken: "You already have a folder with that name.",
} as const

export type TraderFolder = { id: string; name: string; traders: number }

/** How the list itself is doing, for the line under the header. */
export type TraderListState = {
  /** When Hyperliquid's file was last read, or null before the first time. */
  fileReadAt: number | null
  fileError: string | null
  /** Wallets that pass the first cut, and how many of them were ever read. */
  toRead: number
  read: number
  /** Read before sizes were kept, and still to be read again for them. Until then all their trades count. */
  toSize: number
  /** Their figures are being worked out again with a new smallest trade. */
  counting: number
  /** Set where only the first few wallets are read, as on Tyler's Mac. */
  readLimit: number | null
  ranked: number
  /** Whether trades are heard, which followed traders' notices wait on. */
  hearing: Hearing
}

export type TraderList = {
  /** One page of the tab showing. */
  rows: TraderRow[]
  /** How many match in all, when more match than Winners shows. */
  matches: number
  /** How many each tab lists with these filters on. */
  counts: Record<TraderListKey, number>
  page: number
  pageSize: number
  state: TraderListState
  folders: TraderFolder[]
  /** The numbers behind the ranking and the style labels, as the left ⋮ has them. */
  rules: TraderRules
}

/** One trader's right panel. */
export type TraderDetail = {
  address: string
  name: string | null
  kind: TraderKindName | null
  accountValue: number | null
  firstDay: number | null
  recordStart: number | null
  lastTradeAt: number | null
  readAt: number | null
  readError: string | null
  /** Its trades are being read right now. */
  reading: boolean
  /** Trade keeps its trades, not only the totals. */
  hasTrades: boolean
  figures: Partial<TraderFiguresByPeriod>
  styles: StyleKey[]
  whyNot: Partial<Record<TraderPeriod, string | null>>
  linked: { counted: string[]; total: number; master: string | null }
  rules: TraderRules
  days: DayResult[]
  folderId: string | null
  notes: string
  following: boolean
  added: boolean
  hidden: boolean
}

/** One finished trade in an opened trader's list. */
export type TraderTradeRow = {
  id: string
  /** The wallet it was made in, when linked wallets are counted together. */
  address: string
  marketId: string
  direction: "long" | "short"
  openedAt: number
  closedAt: number
  entryPx: number
  exitPx: number
  usd: number
  pnl: number
  fees: number
  buys: number
  sells: number
  liquidated: boolean
}

/** A trade with every order in it, as its chart draws it. One still held has no end yet. */
export type ChartedTrade = Pick<TraderTradeRow, "id" | "marketId" | "direction" | "openedAt" | "entryPx" | "usd"> & {
  closedAt: number | null
  exitPx: number | null
  pnl: number | null
  orders: TradeOrder[]
}

/** Made or lost on the most it held, in percent. */
export function tradePercent(trade: { pnl: number; usd: number }): number | null {
  return trade.usd > 0 ? (trade.pnl / trade.usd) * 100 : null
}

export const TRADER_TRADE_SORTS = ["closed", "opened", "coin", "side", "held", "size", "made"] as const
export type TraderTradeSort = (typeof TRADER_TRADE_SORTS)[number]

/** Which of an opened trader's trades to list. */
export type TraderTradeQuery = {
  sort: TraderTradeSort
  dir: "asc" | "desc"
  page: number
  pageSize: number
  /** Only the ones that finished on this Toronto day. */
  day?: string
}

/** One page of them. `page` is the one answered: never past the last. */
export type TraderTradePage = { trades: TraderTradeRow[]; total: number; page: number }

/** How a read somebody asked for ended, or that it is still going. */
export type TraderReading = "read" | "reading" | "no-room" | "failed"
