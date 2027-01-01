import {
  BotIcon,
  CalendarDaysIcon,
  ChartNoAxesCombinedIcon,
  ListChecksIcon,
  ListIcon,
  ServerOffIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from "lucide-react"

import {
  cleanWidgetLayout,
  type WidgetChoice,
  type WidgetLayout,
  type WidgetOffer,
} from "@/lib/admin-dashboard/overview-widgets"

/**
 * Overview's widgets on the Trade dashboard (Tyler, 8 Nov 2026: "The widgets
 * gets moved to the middle like how shell does it (widgets are not in
 * settings)"). They sit in the shell's rows: a top row of 1 to 4 columns and
 * a bottom row of None or 1 to 4, each column a spot holding one widget or
 * Empty (`src/lib/admin-dashboard/overview-widgets.ts`). Only Trade's own are
 * offered, and the layout is each person's own ("Per
 * account"), saved in `trade_prefs.overview_widgets`.
 */

export type TradingDashboardWidgetId =
  | "equity"
  | "active-trades"
  | "running-bots"
  | "profit-calendar"
  | "trades"
  | "moving-now"
  | "engine-downtime"
  | "engine-errors"

export const TRADING_DASHBOARD_WIDGETS = [
  { id: "equity", label: "PnL graph", icon: ChartNoAxesCombinedIcon },
  { id: "active-trades", label: "Active trades", icon: ListChecksIcon },
  { id: "running-bots", label: "Running bots", icon: BotIcon },
  { id: "profit-calendar", label: "Profit calendar", icon: CalendarDaysIcon },
  { id: "trades", label: "All trades", icon: ListIcon },
  { id: "moving-now", label: "Moving now", icon: TrendingUpIcon },
  // Two cards of the Trading engine settings until 1 Jan 2027 (Tyler:
  // "Convert these 2 log into widgets").
  { id: "engine-downtime", label: "Engine downtime", icon: ServerOffIcon },
  { id: "engine-errors", label: "Engine errors", icon: TriangleAlertIcon },
] as const satisfies readonly (WidgetChoice & { id: TradingDashboardWidgetId })[]

export const TRADING_DASHBOARD_WIDGET_IDS: readonly TradingDashboardWidgetId[] =
  TRADING_DASHBOARD_WIDGETS.map((widget) => widget.id)

/** The trading engine is the whole app's, so only an admin reads its logs. */
const ADMIN_WIDGETS: ReadonlySet<string> = new Set<TradingDashboardWidgetId>(["engine-downtime", "engine-errors"])

const ADMIN_OFFER: WidgetOffer = { choices: TRADING_DASHBOARD_WIDGETS }
const MEMBER_OFFER: WidgetOffer = {
  choices: TRADING_DASHBOARD_WIDGETS.filter((widget) => !ADMIN_WIDGETS.has(widget.id)),
}

/** What the grid, its Widgets tab and each widget's ⋮ offer this person. */
export function tradingWidgetOffer(admin: boolean): WidgetOffer {
  return admin ? ADMIN_OFFER : MEMBER_OFFER
}

export function findTradingDashboardWidget(id: string) {
  return TRADING_DASHBOARD_WIDGETS.find((widget) => widget.id === id)
}

/**
 * A fresh start ("Shell's rows, fresh start"): PnL Graph and Active Trades on
 * top, Running bots and All trades under them. The others
 * wait in the Widgets tab until placed.
 */
export const DEFAULT_TRADING_WIDGET_LAYOUT: WidgetLayout = {
  top: { columns: 2, spots: ["equity", "active-trades"] },
  bottom: { columns: 2, spots: ["running-bots", "trades"] },
}

/** A stored or sent layout made safe; nothing stored reads as the fresh start. */
export function readTradingWidgetLayout(value: unknown): WidgetLayout {
  return cleanWidgetLayout(value ?? undefined, TRADING_DASHBOARD_WIDGET_IDS, DEFAULT_TRADING_WIDGET_LAYOUT)
}

/** Every widget a layout shows: the filled spots in the rows that show. */
function placedWidgets(layout: WidgetLayout): Set<string> {
  const rows = layout.bottom.columns > 0 ? [layout.top, layout.bottom] : [layout.top]
  return new Set(rows.flatMap((row) => row.spots.filter((id): id is string => id !== null)))
}

/** The optional reads behind widgets that may not be on this Overview. */
export function tradingOverviewWidgetReads(layout: WidgetLayout) {
  const placed = placedWidgets(layout)
  return {
    includeActiveTrades: placed.has("active-trades"),
    includeBots: placed.has("running-bots"),
  }
}
