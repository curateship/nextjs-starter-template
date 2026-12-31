import * as React from "react"

import {
  botsBlocks,
  BotsBlocksProvider,
  BotsSectionsBlock,
  type BotsBlocks,
} from "@/components/bots/bots-blocks"
import { SectionPagePanel, type SectionPageStore } from "@/components/trade/sections/section-page-panel"
import {
  getBotsErrorMessage,
  lockBotsPage,
  saveBotsPage,
  setBotsPageCoverPhoto,
} from "@/lib/api/trade/bots"

const STORE: SectionPageStore = {
  saveBody: saveBotsPage,
  lock: lockBotsPage,
  setCover: setBotsPageCoverPhoto,
  message: getBotsErrorMessage,
}

/** The Bots dashboard's left page (`SectionPagePanel`), with its own blocks. */
export function BotsPagePanel({
  blocks,
  ...panel
}: { blocks: BotsBlocks } & Omit<
  React.ComponentProps<typeof SectionPagePanel>,
  "title" | "pageBlocks" | "sectionsBlock" | "store"
>) {
  // Made once: the editor's blocks must not change while the page shows.
  const [pageBlocks] = React.useState(botsBlocks)
  return (
    <BotsBlocksProvider value={blocks}>
      <SectionPagePanel
        title="Bots"
        pageBlocks={pageBlocks}
        sectionsBlock={<BotsSectionsBlock />}
        store={STORE}
        {...panel}
      />
    </BotsBlocksProvider>
  )
}
