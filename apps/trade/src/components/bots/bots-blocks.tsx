import * as React from "react"
import { LayoutDashboardIcon } from "lucide-react"

import { blockView } from "@/components/shared/notes/block-card"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SectionsBlock } from "@/components/trade/sections/sections-block"
import { BOTS_SECTIONS_NODE } from "@/lib/bots/bots-page"
import { BOTS_VIEW_LABELS, BOTS_VIEWS, type BotsSections, type BotsView } from "@/lib/bots/bots-search"
import type { BotsSectionCounts } from "@/lib/api/trade/bots"

/**
 * The Bots dashboard's own "/" block: Dashboards, fixed on its left page, a
 * row per section with a count, the one showing picked. It keeps no values;
 * the dashboard hands down what it read through `BotsBlocksProvider`.
 */
export type BotsBlocks = {
  view: BotsView
  onPickView: (view: BotsView) => void
  /** Null while they are read, or when the read failed. */
  counts: BotsSectionCounts | null
  /** How many widgets Overview shows; null while the layout is read. */
  widgetCount: number | null
  /** From an open record, its own row goes back to the table (`SectionsBlock`). */
  onReturn?: () => void
  /** The sections hidden and their order, from the block's ⋮; null while read. */
  sections: BotsSections | null
  onHiddenSectionsChange: (hidden: BotsSections["hidden"]) => void
  onSectionOrderChange: (order: BotsSections["order"]) => void
}

const BotsBlocksContext = React.createContext<BotsBlocks | null>(null)

export const BotsBlocksProvider = BotsBlocksContext.Provider

/** Overview, Recipes, Backtests and Bots, with their counts (`SectionsBlock`). */
export function BotsSectionsBlock() {
  const blocks = React.useContext(BotsBlocksContext)
  if (!blocks) return <p className="p-3 text-xs text-muted-foreground">This block shows on the Bots dashboard.</p>
  const { counts, widgetCount } = blocks
  return (
    <SectionsBlock
      views={BOTS_VIEWS}
      labels={BOTS_VIEW_LABELS}
      current={blocks.view}
      values={{
        overview: widgetCount?.toLocaleString(),
        recipes: counts?.recipes.toLocaleString(),
        backtests: counts?.backtests.toLocaleString(),
        bots: counts?.bots.toLocaleString(),
      }}
      sections={blocks.sections}
      onPick={blocks.onPickView}
      onReturn={blocks.onReturn}
      onHiddenChange={blocks.onHiddenSectionsChange}
      onOrderChange={blocks.onSectionOrderChange}
    />
  )
}

let made: readonly AppBlock[] | null = null

/** Every block the Bots page knows, made once: the fixed Dashboards block, never in the "/" list. */
export function botsBlocks(): readonly AppBlock[] {
  made ??= [
    {
      key: "sections",
      label: "Dashboards",
      icon: LayoutDashboardIcon,
      node: BOTS_SECTIONS_NODE,
      extension: keepOnPage(
        blockNode(
          BOTS_SECTIONS_NODE,
          {},
          blockView({ kind: "bots-sections", title: "Dashboards", icon: <LayoutDashboardIcon />, Draw: BotsSectionsBlock, fixed: true })
        )
      ),
      offered: false,
    },
  ]
  return made
}
