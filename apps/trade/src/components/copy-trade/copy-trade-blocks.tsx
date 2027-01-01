import * as React from "react"
import { LayoutDashboardIcon, PlusIcon, RadarIcon } from "lucide-react"

import { blockView, useBlockCount, useBlockMenu } from "@/components/shared/notes/block-card"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import { SectionsBlock, type SavedSections } from "@/components/trade/sections/sections-block"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { COPY_TRADE_SECTIONS_NODE, TRADER_SCANNER_NODE } from "@/lib/copy-trade/copy-trade-page"
import {
  COPY_TRADE_VIEW_LABELS,
  COPY_TRADE_VIEWS,
  type CopyTradeView,
} from "@/lib/copy-trade/copy-trade-search"
import type { TraderScan } from "@/lib/copy-trade/scans"

/**
 * The Copy trade dashboard's own "/" blocks. Dashboards is fixed on its left
 * page, and Trader scanner is offered in the "/" list. Neither keeps values:
 * the dashboard hands down what it read through `CopyTradeBlocksProvider`.
 */
export type CopyTradeBlocks = {
  view: CopyTradeView
  onPickView: (view: CopyTradeView) => void
  /** What each row counts; a row still being read has none. */
  counts: Partial<Record<CopyTradeView, number>>
  onReturn?: () => void
  sections: SavedSections<CopyTradeView> | null
  onSectionsChange: (change: Partial<SavedSections<CopyTradeView>>) => void
  scans: { list: TraderScan[] | null; error: string | null; retry: () => void }
  /** The scan whose filters the table shows now. */
  openScanId: string | null
  onOpenScan: (scan: TraderScan) => void
  onNewScan: () => void
}

const CopyTradeBlocksContext = React.createContext<CopyTradeBlocks | null>(null)

export const CopyTradeBlocksProvider = CopyTradeBlocksContext.Provider

const ELSEWHERE = <p className="p-3 text-xs text-muted-foreground">This block shows on the Copy trade dashboard.</p>

/** Overview, Traders and Copying, with their counts (`SectionsBlock`). */
export function CopyTradeSectionsBlock() {
  const blocks = React.useContext(CopyTradeBlocksContext)
  if (!blocks) return ELSEWHERE
  return (
    <SectionsBlock
      views={COPY_TRADE_VIEWS}
      labels={COPY_TRADE_VIEW_LABELS}
      current={blocks.view}
      values={{
        overview: blocks.counts.overview?.toLocaleString(),
        traders: blocks.counts.traders?.toLocaleString(),
        copying: blocks.counts.copying?.toLocaleString(),
      }}
      sections={blocks.sections}
      onPick={blocks.onPickView}
      onReturn={blocks.onReturn}
      onHiddenChange={(hidden) => blocks.onSectionsChange({ hidden })}
      onOrderChange={(order) => blocks.onSectionsChange({ order })}
    />
  )
}

/**
 * The admin's trader scans: each a name and a set of the Traders table's
 * filters, with how many traders passed since it was last opened. Clicking one
 * opens the table narrowed to it.
 */
function TraderScannerBlock() {
  const blocks = React.useContext(CopyTradeBlocksContext)
  const list = blocks?.scans.list ?? null
  const fresh = list?.reduce((sum, scan) => sum + scan.fresh, 0) ?? 0
  useBlockCount(fresh > 0 ? fresh : undefined)
  useBlockMenu(
    blocks ? [{ label: "New scan", icon: <PlusIcon className="size-4" />, onSelect: blocks.onNewScan }] : undefined
  )
  if (!blocks) return ELSEWHERE
  if (blocks.scans.error && !list) {
    return <ErrorRow message={blocks.scans.error} onRetry={blocks.scans.retry} />
  }
  if (!list) return <LoadingRow label="Reading your scans" />
  return (
    <SideRows
      rows={list.map((scan) => ({
        key: scan.id,
        name: scan.name,
        picked: scan.id === blocks.openScanId,
        value: scan.fresh > 0 ? `${scan.fresh.toLocaleString()} new` : scan.passing.toLocaleString(),
        onPress: () => blocks.onOpenScan(scan),
      }))}
      empty="No scans yet. Open the three dots and click New scan."
    />
  )
}

let made: readonly AppBlock[] | null = null

/** Every block the Copy trade page knows, made once. */
export function copyTradeBlocks(): readonly AppBlock[] {
  made ??= [
    {
      key: "sections",
      label: "Dashboards",
      icon: LayoutDashboardIcon,
      node: COPY_TRADE_SECTIONS_NODE,
      extension: keepOnPage(
        blockNode(
          COPY_TRADE_SECTIONS_NODE,
          {},
          blockView({
            kind: "copy-trade-sections",
            title: "Dashboards",
            icon: <LayoutDashboardIcon />,
            Draw: CopyTradeSectionsBlock,
            fixed: true,
          })
        )
      ),
      offered: false,
    },
    {
      key: "trader-scanner",
      label: "Trader scanner",
      icon: RadarIcon,
      node: TRADER_SCANNER_NODE,
      extension: blockNode(
        TRADER_SCANNER_NODE,
        {},
        blockView({ kind: "trader-scanner", title: "Trader scanner", icon: <RadarIcon />, Draw: TraderScannerBlock })
      ),
    },
  ]
  return made
}
