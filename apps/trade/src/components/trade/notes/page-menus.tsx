import * as React from "react"
import {
  CheckIcon,
  PinIcon,
  PlusIcon,
} from "lucide-react"

import { WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { DropdownView } from "@/components/trade/dropdown-view"
import { MenuRow } from "@/components/trade/middle-menu"
import { PickGroup, PickMenuRow } from "@/components/trade/notes/pick-rows"
import {
  CoverRow,
  LockRow,
  type PageCover,
  type PageLock,
} from "@/components/shared/notes/page-rows"
import { TabbedMenu, type TabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  foldersInOrder,
  type MarketFolder,
  type MarketFolderActions,
} from "@/lib/trade/market-folders"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { TRADING_WIDGET_OFFER } from "@/lib/trade/dashboard/widgets"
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
 * The ⋮ over the Trade dashboard's left page, as the Admin page's ⋮ (8 Nov
 * 2026): General holds the page's cover photo and its lock, the shell's own
 * rows (`shared/notes/page-rows.tsx`; Tyler: "cover photos is not using shell
 * standard"); Widgets sets
 * Overview's rows and spots, as the shell's Widgets tab
 * does ("widgets are not in settings"). Every row saves itself.
 */
export function DashboardPageMenu({
  lock,
  cover,
  hideEmptyBlocks,
  widgets,
  alerts,
  menuState,
}: {
  /** The ⋮'s open state and tab, held by the dashboard so a widget's Manage widgets opens it at Widgets. */
  menuState: TabbedMenuState
  /**
   * The alerts, fired and waiting, as a tab of the ⋮ after Widgets (Tyler,
   * 8 Nov 2026: "Put the alerts archive here and remove the alert block. We
   * already have these alert in the notification tray").
   */
  alerts: React.ReactNode
  lock: PageLock
  cover: PageCover
  /**
   * "Hide empty blocks": Manual trades, Grid trades and DCA trades leave the
   * page while they have nothing to show (Tyler, 8 Nov 2026).
   */
  hideEmptyBlocks: { on: boolean; onChange: (on: boolean) => void }
  widgets: WidgetChoices
}) {
  return (
    <TabbedMenu
      label="Dashboard settings"
      // Opens to the right, over the middle, from the ⋮ at the left panel's
      // right end, rather than hanging off the screen's left edge (Tyler,
      // 8 Nov 2026: "the left panel dropdown to align right").
      align="start"
      open={menuState.open}
      onOpenChange={menuState.onOpenChange}
      tab={menuState.tab}
      onTabChange={menuState.onTabChange}
      tabs={[
        {
          value: "general",
          label: "General",
          content: (
            <div className="grid gap-3 p-3">
              <PickGroup title="Page">
                <CoverRow cover={cover} />
                <PickMenuRow
                  label="Hide empty blocks"
                  value={hideEmptyBlocks.on ? "On" : "Off"}
                  empty={!hideEmptyBlocks.on}
                  options={[
                    { value: "on", label: "On" },
                    { value: "off", label: "Off" },
                  ]}
                  selected={hideEmptyBlocks.on ? "on" : "off"}
                  onPick={(next) => hideEmptyBlocks.onChange(next === "on")}
                />
              </PickGroup>
              <LockRow
                locked={lock.locked}
                busy={lock.busy}
                onLock={lock.setLocked}
              />
            </div>
          ),
        },
        {
          value: "widgets",
          label: "Widgets",
          content: (
            <WidgetSettings
              offer={TRADING_WIDGET_OFFER}
              layout={widgets.layout}
              error={widgets.error}
              onRetry={widgets.onRetry}
              onChange={widgets.onChange}
            />
          ),
        },
        {
          value: "alerts",
          label: "Alerts",
          content: alerts,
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
