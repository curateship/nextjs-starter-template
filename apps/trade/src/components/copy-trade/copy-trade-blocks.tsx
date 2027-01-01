import * as React from "react"
import { PlusIcon, RadarIcon } from "lucide-react"

import { blockView, useBlockCount, useBlockMenu } from "@/components/shared/notes/block-card"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { COPY_TRADE_SECTIONS_NODE, TRADER_SCANNER_NODE } from "@/lib/copy-trade/copy-trade-page"
import type { TraderScan } from "@/lib/copy-trade/scans"

/** What the Trader scanner block draws, handed down by the dashboard. It keeps no values of its own. */
export type CopyTradeBlocks = {
  scans: { list: TraderScan[] | null; error: string | null; retry: () => void }
  /** The scan whose filters the table shows now. */
  openScanId: string | null
  onOpenScan: (scan: TraderScan) => void
  onNewScan: () => void
}

const CopyTradeBlocksContext = React.createContext<CopyTradeBlocks | null>(null)

export const CopyTradeBlocksProvider = CopyTradeBlocksContext.Provider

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
  if (!blocks) return <p className="p-3 text-xs text-muted-foreground">This block shows on the Copy trade dashboard.</p>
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
      empty="No scans yet."
      after={
        list.length ? null : (
          <div className="px-3 pb-3">
            <Button type="button" variant="outline" size="sm" onClick={blocks.onNewScan}>
              New scan
            </Button>
          </div>
        )
      }
    />
  )
}

/** Every block the Copy trade page knows. The editor's blocks must not change while the page shows, so they are made once. */
export const COPY_TRADE_PAGE_BLOCKS: readonly AppBlock[] = [
  dashboardsBlock({ key: "sections", node: COPY_TRADE_SECTIONS_NODE, kind: "copy-trade-sections" }),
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
