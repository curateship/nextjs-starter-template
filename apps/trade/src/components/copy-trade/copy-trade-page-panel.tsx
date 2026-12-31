import * as React from "react"

import {
  copyTradeBlocks,
  CopyTradeBlocksProvider,
  CopyTradeSectionsBlock,
  type CopyTradeBlocks,
} from "@/components/copy-trade/copy-trade-blocks"
import { SectionPagePanel, type SectionPageStore } from "@/components/trade/sections/section-page-panel"
import {
  getCopyTradeErrorMessage,
  lockCopyTradePage,
  saveCopyTradePage,
  setCopyTradeCover,
} from "@/lib/api/trade/copy-trade"

const STORE: SectionPageStore = {
  saveBody: saveCopyTradePage,
  lock: lockCopyTradePage,
  setCover: setCopyTradeCover,
  message: getCopyTradeErrorMessage,
}

/** The Copy trade dashboard's left page (`SectionPagePanel`), with its own blocks. */
export function CopyTradePagePanel({
  blocks,
  ...panel
}: { blocks: CopyTradeBlocks } & Omit<
  React.ComponentProps<typeof SectionPagePanel>,
  "title" | "pageBlocks" | "sectionsBlock" | "store"
>) {
  // Made once: the editor's blocks must not change while the page shows.
  const [pageBlocks] = React.useState(copyTradeBlocks)
  return (
    <CopyTradeBlocksProvider value={blocks}>
      <SectionPagePanel
        title="Copy trade"
        pageBlocks={pageBlocks}
        sectionsBlock={<CopyTradeSectionsBlock />}
        store={STORE}
        {...panel}
      />
    </CopyTradeBlocksProvider>
  )
}
