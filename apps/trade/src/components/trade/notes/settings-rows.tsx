import * as React from "react"
import { CpuIcon, PencilRulerIcon, ShieldCheckIcon } from "lucide-react"

import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { MenuViewRow } from "@/components/shared/notes/menu-views"
import { DrawingsView } from "@/components/trade/drawing-settings"
import { MinimumVolumeRow } from "@/components/trade/market-settings"
import type { TradeSettingsAsk } from "@/components/trade/notes/open-trade-settings"
import { TradingRulesView } from "@/components/trade/trading-rules-settings"
import { TradingEngineView } from "@/components/workers/workers-settings"
import type { TradingRules } from "@/lib/trade/trading-rules"

/** The account's trading rules, and what to do with each change. */
export type TradingRulesChoices = {
  rules: TradingRules
  onChange: (rules: TradingRules) => void
}

/** What the exchange's half of the dashboard puts in the left ⋮. */
export type PageMenuParts = { alerts: React.ReactNode; tradingRules: TradingRulesChoices }

/**
 * Trade's own rows of Settings in its left ⋮ (Tyler, 1 Jan 2027: "move settings
 * from settings page into 3 panels dashboard 3 dot dropdown where appropriate").
 * A single field is changed on its row. What holds many opens in the same box
 * under a back arrow.
 */
export function TradeSettingsRows({
  admin,
  tradingRules,
  ask,
  onAsked,
}: {
  /** The trading engine is the whole app's, so only an admin has its row. */
  admin: boolean
  tradingRules: TradingRulesChoices
  /** What the ⋮ was opened on, such as the rule whose cog was clicked. */
  ask: TradeSettingsAsk | null
  onAsked: () => void
}) {
  const show = React.useContext(MenuViewsContext)?.show
  const [asked] = React.useState(ask)
  const [start, setStart] = React.useState({ rule: ask?.ruleId ?? null, naming: ask?.newRule === true })
  React.useEffect(() => {
    if (!asked) return
    show?.(asked.view)
    onAsked()
  }, [asked, show, onAsked])
  const on = tradingRules.rules.list.filter((rule) => rule.on).length
  return (
    <>
      <MinimumVolumeRow />
      {admin ? (
        <MenuViewRow
          id="trading-engine"
          icon={<CpuIcon />}
          label="Trading engine"
          view={(leave) => <TradingEngineView onLeave={leave} />}
        />
      ) : null}
      <MenuViewRow
        id="drawings"
        icon={<PencilRulerIcon />}
        label="Drawings"
        view={(leave) => <DrawingsView onLeave={leave} />}
      />
      <MenuViewRow
        id="trading-rules"
        icon={<ShieldCheckIcon />}
        label="Trading rules"
        value={on === 0 ? "None on" : `${on} on`}
        empty={on === 0}
        view={(leave) => (
          <TradingRulesView
            rules={tradingRules.rules}
            startAt={start.rule}
            startNaming={start.naming}
            onRulesChange={tradingRules.onChange}
            onLeave={() => {
              setStart({ rule: null, naming: false })
              leave()
            }}
          />
        )}
      />
    </>
  )
}
