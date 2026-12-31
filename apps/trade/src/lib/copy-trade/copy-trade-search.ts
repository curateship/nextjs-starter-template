import {
  readTraderFilters,
  TRADER_SORTS,
  type TraderFilters,
  type TraderOrder,
} from "@/lib/copy-trade/filters"
import { readDirection, readOneOf, readSearchText } from "@/lib/nav/list-search"

/**
 * The Copy trade dashboard's address.
 *
 * - `?view=` is the row picked in the left page's Dashboards block.
 * - `?open=` is the record on the right: a trader's address, or a copy's id.
 * - `?full=1` opens it in the middle: a trader's trades and chart, or what a
 *   copy copied and skipped. `?tab=` is which of the two shows.
 * - `?trade=` is the finished trade on an opened trader's chart.
 * - The Traders table's period, filters and sort are the rest
 *   (`filters.ts`), so a reload and a pasted link show the same rows.
 *
 * Every key belongs to one section. Picking another section starts the
 * address again.
 */
export const COPY_TRADE_VIEWS = ["overview", "traders", "copying"] as const
export type CopyTradeView = (typeof COPY_TRADE_VIEWS)[number]

export const COPY_TRADE_VIEW_LABELS: Record<CopyTradeView, string> = {
  overview: "Overview",
  traders: "Traders",
  copying: "Copying",
}

const TRADER_TABS = ["trades", "chart"] as const
const COPY_TABS = ["copied", "skipped"] as const
type TraderTab = (typeof TRADER_TABS)[number]
type CopyTab = (typeof COPY_TABS)[number]

/** Slices of the Copying table, each a row under Filter. */
export const COPY_SHOWS = ["active", "paused", "stopped", "practice", "real"] as const
export type CopyShow = (typeof COPY_SHOWS)[number]
export const COPY_SHOW_LABELS: Record<CopyShow, string> = {
  active: "Active",
  paused: "Paused",
  stopped: "Stopped",
  practice: "Practice",
  real: "Real",
}

export type CopyTradeSearch = {
  /** Traders when absent: a first visit lands on the list, not on an empty Overview. */
  view?: CopyTradeView
  open?: string
  full?: true
  tab?: TraderTab | CopyTab
  trade?: string
  copies?: CopyShow
} & TraderFilters &
  TraderOrder

const ADDRESS = /^0x[0-9a-f]{40}$/
const COPY_ID = /^[\w-]{1,36}$/

/** `1`, as the address writes it, or `true`, as the router hands it back. */
function readFlag(value: unknown): true | undefined {
  return value === true || value === 1 || value === "1" || value === "true" ? true : undefined
}

const matching = (value: unknown, shape: RegExp) =>
  typeof value === "string" && shape.test(value) ? value : undefined

/** Every value is checked before use; a key the open section does not own is dropped. */
export function readCopyTradeSearch(search: Record<string, unknown>): CopyTradeSearch {
  const view = readOneOf(search.view, COPY_TRADE_VIEWS)
  if (view === "overview") return { view }
  if (view === "copying") {
    const open = matching(search.open, COPY_ID)
    const full = open ? readFlag(search.full) : undefined
    return {
      view,
      open,
      full,
      tab: full && readOneOf(search.tab, COPY_TABS) === "skipped" ? "skipped" : undefined,
      copies: readOneOf(search.copies, COPY_SHOWS),
      q: readSearchText(search.q),
    }
  }
  const open = matching(typeof search.open === "string" ? search.open.toLowerCase() : undefined, ADDRESS)
  const full = open ? readFlag(search.full) : undefined
  const tab = full && readOneOf(search.tab, TRADER_TABS) === "chart" ? "chart" : undefined
  return {
    view,
    open,
    full,
    tab,
    trade: tab === "chart" ? matching(search.trade, /^[\w:.@#/-]{1,120}$/) : undefined,
    ...readTraderFilters(search),
    sort: readOneOf(search.sort, TRADER_SORTS),
    dir: readDirection(search.dir),
  }
}

export function copyTradeViewOf(search: CopyTradeSearch): CopyTradeView {
  return search.view ?? "traders"
}

/** The filters alone, without what is open or how the rows are sorted. */
export function traderFiltersOf(search: CopyTradeSearch): TraderFilters {
  return readTraderFilters(search)
}

/** An address that opens one trader, for links from elsewhere: a notice, the header's search. */
export function traderHref(address: string): string {
  return `/copy-trade?view=traders&open=${address}&full=1`
}

/** An address that opens one copy. */
export function copyHref(id: string): string {
  return `/copy-trade?view=copying&open=${encodeURIComponent(id)}&full=1`
}

/** The Dashboards block's sections an admin hid or ordered in its three dots. */
export type CopyTradeSections = {
  /** Never Overview, which is where the block starts. */
  hidden: Exclude<CopyTradeView, "overview">[]
  order: CopyTradeView[]
}

const MOVABLE = COPY_TRADE_VIEWS.filter(
  (view): view is Exclude<CopyTradeView, "overview"> => view !== "overview"
)

/** Stored lists, cleaned: known sections once each, Overview first and never hidden. */
export function readCopyTradeSections(hidden: unknown, order: unknown): CopyTradeSections {
  const named = Array.isArray(order) ? MOVABLE.filter((view) => order.includes(view)) : []
  if (Array.isArray(order)) named.sort((a, b) => order.indexOf(a) - order.indexOf(b))
  return {
    hidden: Array.isArray(hidden) ? MOVABLE.filter((view) => hidden.includes(view)) : [],
    order: ["overview", ...named, ...MOVABLE.filter((view) => !named.includes(view))],
  }
}
