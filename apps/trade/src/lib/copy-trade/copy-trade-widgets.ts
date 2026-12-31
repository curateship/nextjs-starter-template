import { ActivityIcon, CopyIcon, TrophyIcon } from "lucide-react"

import {
  cleanWidgetLayout,
  type WidgetChoice,
  type WidgetLayout,
  type WidgetOffer,
} from "@/lib/admin-dashboard/overview-widgets"

/** The Copy trade Overview's widgets, in the shell's rows. The layout is each admin's own. */
export type CopyTradeWidgetId = "best-today" | "your-copies" | "latest-trades"

const COPY_TRADE_WIDGETS = [
  { id: "best-today", label: "Best today", icon: TrophyIcon },
  { id: "your-copies", label: "Your copies", icon: CopyIcon },
  { id: "latest-trades", label: "Latest trades", icon: ActivityIcon },
] as const satisfies readonly (WidgetChoice & { id: CopyTradeWidgetId })[]

export const COPY_TRADE_WIDGET_IDS: readonly CopyTradeWidgetId[] = COPY_TRADE_WIDGETS.map((widget) => widget.id)

export const COPY_TRADE_WIDGET_OFFER: WidgetOffer = { choices: COPY_TRADE_WIDGETS }

export function findCopyTradeWidget(id: string) {
  return COPY_TRADE_WIDGETS.find((widget) => widget.id === id)
}

/** Best today beside Your copies, with Latest trades under both. */
const STARTING_LAYOUT: WidgetLayout = {
  top: { columns: 2, spots: ["best-today", "your-copies"] },
  bottom: { columns: 1, spots: ["latest-trades"] },
}

export function readCopyTradeWidgets(value: unknown): WidgetLayout {
  return cleanWidgetLayout(value ?? undefined, COPY_TRADE_WIDGET_IDS, STARTING_LAYOUT)
}
