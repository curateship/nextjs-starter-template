import * as React from "react"

import { useShowLeftPanel } from "@/components/shared/three-panels"

/** A row of Settings in Trade's left ⋮ that opens in the same box. */
export type TradeSettingsView = "trading-engine" | "drawings" | "trading-rules"

/** What the ⋮ is asked to open on. `ruleId` opens Trading rules on that rule, and `newRule` on naming one. */
export type TradeSettingsAsk = { view: TradeSettingsView; ruleId?: string; newRule?: true }

/** Opens the left ⋮ on one of its settings. Provided by the Trade dashboard. */
export const OpenTradeSettings = React.createContext<((ask: TradeSettingsAsk) => void) | null>(null)

/**
 * For a button elsewhere on the dashboard, such as the cog on the Rules block:
 * brings the left panel into view, since the ⋮ sits in its header, and then
 * opens it there. Null away from the Trade dashboard.
 */
export function useOpenTradeSettings() {
  const open = React.useContext(OpenTradeSettings)
  const showLeft = useShowLeftPanel()
  return React.useMemo(
    () =>
      open
        ? (ask: TradeSettingsAsk) => {
            showLeft?.()
            open(ask)
          }
        : null,
    [open, showLeft]
  )
}
