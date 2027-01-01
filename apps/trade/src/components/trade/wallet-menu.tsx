import * as React from "react"

import {
  WalletDetailsView,
  WalletMenuContent,
  type WalletTab,
} from "@/components/trade/account-panel"
import { DropdownView } from "@/components/shared/dropdown-view"
import { DustSweepView } from "@/components/trade/dust-sweep-dialog"
import { FlattenWalletView } from "@/components/trade/flatten-wallet-dialog"
import type { useTradeAccount } from "@/components/trade/use-trade-account"
import type { useTrading } from "@/components/trade/use-trading"
import { AddWalletView, EditWalletView } from "@/components/trade/wallet-dialogs"
import type { MarketRow, ProtocolId } from "@/lib/protocols/contracts"

/** What the wallet dropdown shows. Everything but the list is about one wallet. */
type Shown =
  | { view: "list"; cameFrom: string | null }
  | { view: "add" }
  | { view: "details" | "edit" | "empty" | "sweep"; walletId: string }

/**
 * Wallets, inside the middle header's ⋮: the list, one wallet's details, and
 * the views those open. Each is one step from the one before it, so the back
 * arrow always has one place to go.
 *
 * A wallet is held by id and looked up in the live list on every render, so
 * one deleted in another tab falls back to the list instead of being edited,
 * or emptied, as a ghost.
 */
export function WalletMenu({
  account,
  protocol,
  cacheScope,
  trading,
  fallbackMarks,
  markets,
  onBack,
}: {
  account: ReturnType<typeof useTradeAccount>
  /** The dashboard's exchange, which a wallet added here belongs to. */
  protocol: ProtocolId
  cacheScope: string
  trading: Pick<
    ReturnType<typeof useTrading>,
    "positions" | "smartOrders" | "busy" | "flattenWallet"
  >
  fallbackMarks: ReadonlyMap<string, number>
  markets: ReadonlyMap<string, MarketRow>
  /** Back to the ⋮'s own rows. */
  onBack: () => void
}) {
  const [shown, setShown] = React.useState<Shown>({
    view: "list",
    cameFrom: null,
  })
  const [tab, setTab] = React.useState<WalletTab>("active")
  const wallet =
    "walletId" in shown
      ? (account.wallets.find((one) => one.id === shown.walletId) ?? null)
      : null
  const refresh = () => void account.refresh()

  if (shown.view === "add") {
    return (
      <AddWalletView
        protocol={protocol}
        onClose={() => setShown({ view: "list", cameFrom: "add" })}
        onAdded={(added) => {
          // Only when nothing was being traded with yet. Adding a second
          // wallet must never move the one an order would go to — that is a
          // switch, and switching is its own deliberate act.
          if (!account.activeWallet) account.switchWallet(added.id)
          refresh()
        }}
      />
    )
  }

  if (!wallet || shown.view === "list") {
    return (
      <DropdownView
        title="Wallets"
        label="Back from wallets"
        scrolls={false}
        onLeave={onBack}
      >
        <WalletMenuContent
          account={account}
          cacheScope={cacheScope}
          tab={tab}
          cameFrom={shown.view === "list" ? shown.cameFrom : null}
          onTabChange={setTab}
          onAddWallet={() => setShown({ view: "add" })}
          onOpenWalletDetails={(one) =>
            setShown({ view: "details", walletId: one.id })
          }
        />
      </DropdownView>
    )
  }

  const go = (view: "details" | "edit" | "empty" | "sweep") => () =>
    setShown({ view, walletId: wallet.id })
  const toList = () => setShown({ view: "list", cameFrom: wallet.id })

  if (shown.view === "edit") {
    return (
      <EditWalletView
        // Keyed by wallet so edits can never carry across to another one.
        key={wallet.id}
        wallet={wallet}
        active={wallet.id === account.activeWallet?.id}
        onClose={go("details")}
        onDeleted={toList}
        onChanged={refresh}
        onUse={account.switchWallet}
      />
    )
  }
  if (shown.view === "empty") {
    return (
      <FlattenWalletView
        wallet={wallet}
        positions={trading.positions}
        smartOrders={trading.smartOrders}
        busy={trading.busy}
        onConfirm={(one) => {
          void trading.flattenWallet(one.id)
          go("details")()
        }}
        onDismiss={go("details")}
      />
    )
  }
  if (shown.view === "sweep") {
    return (
      <DustSweepView
        key={wallet.id}
        wallet={wallet}
        markets={markets}
        onClose={go("details")}
        onSwept={refresh}
      />
    )
  }
  return (
    <WalletDetailsView
      wallet={wallet}
      summary={account.summaryOf(wallet.id)}
      positions={trading.positions}
      fallbackMarks={fallbackMarks}
      onBack={toList}
      onEdit={go("edit")}
      onEmpty={go("empty")}
      onSweepLeftovers={go("sweep")}
      onRetry={refresh}
    />
  )
}
