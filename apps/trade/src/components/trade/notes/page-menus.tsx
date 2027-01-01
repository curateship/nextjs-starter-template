import * as React from "react"
import {
  CheckIcon,
  EyeOffIcon,
  PinIcon,
  PlusIcon,
} from "lucide-react"

import { WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuRow } from "@/components/trade/middle-menu"
import type { TradeSettingsAsk } from "@/components/trade/notes/open-trade-settings"
import {
  TradeSettingsRows,
  type TradingRulesChoices,
} from "@/components/trade/notes/settings-rows"
import {
  CoverViewRow,
  LockRow,
  type PageCover,
  type PageLock,
} from "@/components/shared/notes/page-rows"
import { TabbedMenu, type TabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { OnOffRow } from "@/components/trade/setting-rows"
import { SoundsToggle } from "@/components/trade/trade-sound-settings"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { COVER_EVERYWHERE } from "@/lib/api/trade/dashboard-covers"
import { getTradeDashboardErrorMessage } from "@/lib/api/trade/trade-dashboard"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  foldersInOrder,
  type MarketFolder,
  type MarketFolderActions,
} from "@/lib/trade/market-folders"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { tradingWidgetOffer } from "@/lib/trade/dashboard/widgets"
import { usePinnedMarkets } from "@/lib/trade/use-pinned-markets"

/**
 * The Trade dashboard's menus (the Admin 3 panel design): the tabbed ⋮ over
 * the left page, and the market's rows in the chart header's ⋮. Every row
 * saves itself.
 */

/** What the Widgets tab of the dashboard's ⋮ reads and changes. */
export type WidgetChoices = {
  layout: WidgetLayout | null
  error: string | null
  onRetry: () => void
  onChange: (layout: WidgetLayout) => void
}

/**
 * The ⋮ over the Trade dashboard's left page, drawn as the shared left panel
 * draws every other dashboard's (`shared/three-panel/page-panel.tsx`; Trade has
 * a frame of its own, so it puts the same rows together here):
 *
 * - **Settings:** the cover photo, Hide empty blocks and Trade's own settings,
 *   with Lock blocks at the foot.
 * - **Alerts:** the alerts, fired and waiting (Tyler, 8 Nov 2026: "Put the
 *   alerts archive here and remove the alert block. We already have these alert
 *   in the notification tray").
 * - **Widgets:** Overview's rows and spots.
 *
 * Every row saves itself, and none leaves the ⋮.
 */
export function DashboardPageMenu({
  admin,
  lock,
  cover,
  hideEmptyBlocks,
  tradingRules,
  widgets,
  alerts,
  menuState,
  ask,
  onAsked,
}: {
  admin: boolean
  /** The ⋮'s open state and tab, held by the dashboard so a widget's Manage widgets opens it at Widgets. */
  menuState: TabbedMenuState
  /** The setting something outside the ⋮ opened it on. */
  ask: TradeSettingsAsk | null
  onAsked: () => void
  alerts: React.ReactNode
  lock: PageLock
  cover: PageCover
  /**
   * "Hide empty blocks": Manual trades, Grid trades and DCA trades leave the
   * page while they have nothing to show (Tyler, 8 Nov 2026).
   */
  hideEmptyBlocks: { on: boolean; onChange: (on: boolean) => void }
  tradingRules: TradingRulesChoices
  widgets: WidgetChoices
}) {
  return (
    <TabbedMenu
      flat
      label="Trade settings"
      // Opens to the right, over the middle, from the ⋮ at the left panel's
      // right end, rather than hanging off the screen's left edge (Tyler,
      // 8 Nov 2026: "the left panel dropdown to align right").
      align="start"
      // The shared left panel's own.
      width="18.4rem"
      open={menuState.open}
      onOpenChange={menuState.onOpenChange}
      tab={menuState.tab}
      onTabChange={menuState.onTabChange}
      tabs={[
        {
          value: "settings",
          label: "Settings",
          content: (
            <div className="grid grid-cols-[minmax(0,1fr)]">
              <div className="grid p-1.5">
                <CoverViewRow
                  cover={cover}
                  // Bots and Copy trade are an admin's, and so is setting theirs.
                  everywhere={
                    admin
                      ? { ...COVER_EVERYWHERE, describeError: getTradeDashboardErrorMessage }
                      : undefined
                  }
                />
                <OnOffRow
                  icon={<EyeOffIcon />}
                  label="Hide empty blocks"
                  on={hideEmptyBlocks.on}
                  onChange={hideEmptyBlocks.onChange}
                />
                <TradeSettingsRows
                  admin={admin}
                  tradingRules={tradingRules}
                  ask={ask}
                  onAsked={onAsked}
                />
              </div>
              <SoundsToggle />
            </div>
          ),
          footer: (
            <LockRow
              locked={lock.locked}
              busy={lock.busy}
              onLock={lock.setLocked}
            />
          ),
        },
        {
          value: "alerts",
          label: "Alerts",
          content: alerts,
        },
        {
          value: "widgets",
          label: "Widgets",
          content: (
            <WidgetSettings
              flat
              offer={tradingWidgetOffer(admin)}
              layout={widgets.layout}
              error={widgets.error}
              onRetry={widgets.onRetry}
              onChange={widgets.onChange}
            />
          ),
        },
      ]}
    />
  )
}

/**
 * What the Folders row of the chart header's ⋮ opens (Tyler, 8 Nov 2026: no
 * right panel, so the market's Folders and Pin to top moved here): every
 * folder, ticked where the market is in it. One click adds the market or
 * takes it out, and the list stays for the next one. "New folder" at the foot
 * names a folder that starts with this market in it.
 */
export function FoldersView({
  marketKey,
  folders,
  actions,
  onBack,
}: {
  marketKey: string
  folders: readonly MarketFolder[]
  actions: MarketFolderActions
  onBack: () => void
}) {
  const [name, setName] = React.useState("")
  const ordered = React.useMemo(() => foldersInOrder(folders), [folders])
  async function create() {
    const trimmed = name.trim()
    if (actions.busy) return
    if (!trimmed) {
      showErrorToast("Type the folder's name first.")
      return
    }
    if (await actions.create(marketKey, trimmed)) setName("")
  }
  return (
    <DropdownView
      title="Folders"
      label="Back from folders"
      dirty={name.trim() !== ""}
      onLeave={onBack}
      onSubmit={() => void create()}
      footer={
        <>
          <Input
            aria-label="New folder name"
            placeholder="New folder"
            value={name}
            maxLength={80}
            disabled={actions.busy}
            onChange={(event) => setName(event.target.value)}
            className="min-w-0 flex-1"
          />
          <Button
            type="submit"
            size="icon"
            variant="outline"
            aria-label="Create folder"
            // Never greyed for an empty box: the click says what is missing.
            disabled={actions.busy}
            aria-disabled={actions.busy || !name.trim()}
          >
            <PlusIcon className="size-4" />
          </Button>
        </>
      }
    >
      {ordered.length ? (
        <div className="-m-2 grid gap-0.5">
          {ordered.map((folder) => {
            const saved = folder.marketKeys.includes(marketKey)
            return (
              <MenuRow
                key={folder.id}
                icon={saved ? <CheckIcon /> : null}
                label={folder.name}
                aria-pressed={saved}
                onClick={() =>
                  void actions.toggle(marketKey, folder.id, !saved)
                }
              />
            )
          })}
        </div>
      ) : (
        <p className="text-muted-foreground">
          No folders yet. Name one below and this market starts in it.
        </p>
      )}
    </DropdownView>
  )
}

/**
 * Pin to top, as a row of the chart header's ⋮: one press puts the market's
 * chip in the header's pinned row, or takes it out. Saved on the account.
 */
export function PinMenuRow({ marketKey }: { marketKey: string }) {
  const { pins, loaded, busy, store } = usePinnedMarkets()
  const pinned = pins.includes(marketKey)
  return (
    <MenuRow
      icon={<PinIcon />}
      label="Pin to top"
      detail={pinned ? "On" : "Off"}
      aria-pressed={pinned}
      disabled={!loaded || busy}
      onClick={() => void store.setPin(marketKey, !pinned)}
    />
  )
}
