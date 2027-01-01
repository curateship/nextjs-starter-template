import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { AddWalletDropdown } from "@/components/copy-trade/add-wallet-dropdown"
import { COPY_TRADE_PAGE_BLOCKS, CopyTradeBlocksProvider, type CopyTradeBlocks } from "@/components/copy-trade/copy-trade-blocks"
import { CopyingSection } from "@/components/copy-trade/copying-section"
import { CopyTradeOverview } from "@/components/copy-trade/copy-trade-overview"
import { CopyTradeListening } from "@/components/copy-trade/copy-trade-listening"
import { CopyTradeSettingsRows } from "@/components/copy-trade/copy-trade-settings"
import { TradeRulesBand } from "@/components/copy-trade/trade-rules-settings"
import { TraderRecord } from "@/components/copy-trade/trader-record"
import { TradersSection } from "@/components/copy-trade/traders-section"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import type { DashboardsBlockRows } from "@/components/shared/three-panel/dashboards-block"
import { DashboardPagePanel, type DashboardPageApi } from "@/components/shared/three-panel/page-panel"
import { middleGutterClassName, PanelReopenButton, ThreePanels } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { useSectionFrame, type SectionFrame } from "@/components/trade/sections/section-panels"
import { ErrorRow } from "@/components/ui/error-row"
import { widgetsShown, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  getCopyTradeErrorMessage,
  loadCopyTradeLayout,
  loadCopyTradePage,
  loadCopyTradeSectionList,
  loadScans,
  lockCopyTradePage,
  openScan,
  saveCopyTradeLayout,
  saveCopyTradePage,
  saveCopyTradeSectionList,
  setCopyTradeCover,
} from "@/lib/api/trade/copy-trade"
import { COVER_EVERYWHERE } from "@/lib/api/trade/dashboard-covers"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import {
  COPY_TRADE_VIEW_LABELS,
  COPY_TRADE_VIEWS,
  copyTradeViewOf,
  readCopyTradeSections,
  traderFiltersOf,
  type CopyTradeSearch,
  type CopyTradeSections,
  type CopyTradeView,
} from "@/lib/copy-trade/copy-trade-search"
import { COPY_TRADE_WIDGET_OFFER } from "@/lib/copy-trade/copy-trade-widgets"
import { keptTraderFilters, readTraderFilters } from "@/lib/copy-trade/filters"
import type { Hearing } from "@/lib/copy-trade/listen-state"
import type { TraderScan } from "@/lib/copy-trade/scans"
import type { TraderList } from "@/lib/copy-trade/trader"
import { useLoad } from "@/lib/hooks/use-load"
import type { StoredPage } from "@/lib/notes/page-body"
import type { SavedView } from "@/lib/saved-views"
import { copyTradePanelKey } from "@/lib/trade/panel-keys"
import { useSavedSections } from "@/lib/trade/use-saved-sections"
import { cn } from "@/lib/utils"

/** What the route's loader read, for the section showing. */
export type CopyTradeLoaded = { ranked: number; copying: number } & (
  | { view: "overview"; layout: WidgetLayout }
  | { view: "copying"; copies: CopyListRow[]; hearing: Hearing }
  | { view: "traders"; list: TraderList }
)

export type CopyTradeGo = (search: CopyTradeSearch, how?: { push?: boolean; onRight?: boolean }) => void

/** What every section is handed: the end of the middle's header, the frame, and how the address moves. */
export type CopyTradeSectionProps = {
  search: CopyTradeSearch
  /** The end of the middle's header: the button that reopens a shut right panel. */
  headingEnd: React.ReactNode
  frame: SectionFrame
  /**
   * Moves the address. `push` adds to the history, as opening a record does.
   * `onRight` is a cog: it opens a shut right panel, and on a narrow screen
   * switches to it. A line opened in the middle does neither.
   */
  go: CopyTradeGo
}

const PAGE_API: DashboardPageApi = {
  save: saveCopyTradePage,
  lock: lockCopyTradePage,
  setCover: setCopyTradeCover,
  message: getCopyTradeErrorMessage,
}

const WIDGET_STORE: WidgetStore = {
  load: loadCopyTradeLayout,
  save: saveCopyTradeLayout,
  message: getCopyTradeErrorMessage,
}

const SECTIONS_STORE = {
  load: loadCopyTradeSectionList,
  save: (change: Partial<CopyTradeSections>) => saveCopyTradeSectionList(change),
  message: getCopyTradeErrorMessage,
}

const sameFilters = (one: Record<string, unknown>, other: Record<string, unknown>) =>
  JSON.stringify(keptTraderFilters(one)) === JSON.stringify(keptTraderFilters(other))

/**
 * The Copy trade dashboard at `/copy-trade` (Tyler, 30 Dec 2026: "list all the
 * best traders in hyperliquid and give detail stats and breakdown on their
 * trades with an easy way to copy their trade"), laid out as Bots and the
 * shell's Admin dashboard are.
 *
 * - **Left:** each admin's own page. Its fixed Dashboards block picks
 *   Overview, Traders or Copying, and the Trader scanner block lists scans.
 * - **Middle:** the section's table. A line opened fills the middle: a
 *   trader's trades, or what a copy copied and skipped. Overview's
 *   widgets sit straight on the dashboard.
 * - **Right:** the record picked. The first line's while none is.
 */
export function CopyTradeDashboard({ loaded, search }: { loaded: CopyTradeLoaded; search: CopyTradeSearch }) {
  const navigate = useNavigate({ from: "/copy-trade" })
  const view = copyTradeViewOf(search)
  const overview = loaded.view === "overview"

  const pageRead = useLoad(loadCopyTradePage, getCopyTradeErrorMessage)
  const setPage = (change: Partial<StoredPage>) =>
    pageRead.setData((current) => (current ? { ...current, ...change } : current))
  // `loaded` is new after every read of the section, so a mark that moves a
  // trader in or out of a scan counts there too.
  const scansRead = useLoad(loadScans, getCopyTradeErrorMessage, { keys: [loaded] })
  const widgets = useWidgetLayout(WIDGET_STORE, loaded.view === "overview" ? loaded.layout : null)
  const { sections, change: changeSections } = useSavedSections(SECTIONS_STORE)
  // The left ⋮, held here so a widget's Manage widgets opens it at Widgets.
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  const [askedRight, setAskedRight] = React.useState<string>()
  const go = React.useCallback<CopyTradeGo>(
    (next, how) => {
      if (how?.onRight) setAskedRight(next.open)
      void navigate({ search: next, replace: !how?.push })
    },
    [navigate]
  )
  const pickView = (next: CopyTradeView) => void navigate({ search: { view: next } })

  // Opening a scan says who is new in it and counts them as seen. They stay
  // marked for as long as its filters are the ones showing.
  const [opened, setOpened] = React.useState<{ id: string; fresh: ReadonlySet<string> } | null>(null)
  const [makingScan, setMakingScan] = React.useState(false)
  const { retry: readScansAgain } = scansRead
  const openView = React.useCallback(
    (scan: SavedView) => {
      go({ view: "traders", ...readTraderFilters(scan.filters) }, { push: true })
      openScan(scan.id)
        .then(({ fresh }) => {
          setOpened({ id: scan.id, fresh: new Set(fresh) })
          readScansAgain()
        })
        // The table still opens; only the marks on new ones are missing.
        .catch(() => setOpened(null))
    },
    [go, readScansAgain]
  )
  const scans: TraderScan[] | null = scansRead.data
  const filters = traderFiltersOf(search)
  const showingScan =
    view === "traders" && Object.keys(keptTraderFilters(filters)).length > 0
      ? (scans?.find((scan) => sameFilters(scan.filters, filters)) ?? null)
      : null

  const counts: Partial<Record<CopyTradeView, number>> = {
    overview: widgets.layout ? widgetsShown(widgets.layout) : undefined,
    traders: loaded.ranked,
    copying: loaded.copying,
  }
  const dashboards: DashboardsBlockRows = {
    current: view,
    rows: COPY_TRADE_VIEWS.map((key) => ({
      key,
      label: COPY_TRADE_VIEW_LABELS[key],
      count: counts[key],
      fixed: key === "overview",
    })),
    hidden: sections?.hidden ?? [],
    order: sections?.order,
    onPick: (key) => pickView(key as CopyTradeView),
    // From an open record, its own row goes back to the table, that line still picked.
    onRepick: () => {
      if (search.full) void navigate({ search: { ...search, full: undefined, tab: undefined, trade: undefined } })
    },
    onHide: sections ? (hidden) => changeSections({ hidden: hidden as CopyTradeSections["hidden"] }) : undefined,
    onReorder: sections ? (order) => changeSections({ order: readCopyTradeSections([], order).order }) : undefined,
  }
  const blocks: CopyTradeBlocks = {
    scans: { list: scans, error: scansRead.error, retry: scansRead.retry },
    openScanId: showingScan?.id ?? null,
    onOpenScan: openView,
    onNewScan: () => {
      if (view !== "traders") pickView("traders")
      setMakingScan(true)
    },
  }

  const { frame, place, rightContent } = useSectionFrame<CopyTradeView>(loaded.view, overview)
  const recordLabel = place.rightLabel ?? "Record"
  const section: CopyTradeSectionProps = {
    search,
    headingEnd: <PanelReopenButton side="right" label={`Show the ${recordLabel.toLowerCase()}`} />,
    frame,
    go,
  }

  let middle: React.ReactNode = null
  if (loaded.view === "traders") {
    middle =
      search.full && search.open ? (
        <TraderRecord key={search.open} address={search.open} list={loaded.list} {...section} />
      ) : (
        <TradersSection
          list={loaded.list}
          scans={scans ?? []}
          openScanId={showingScan?.id ?? null}
          fresh={opened && opened.id === showingScan?.id ? opened.fresh : null}
          onOpenView={openView}
          makingScan={makingScan}
          onMakingScan={setMakingScan}
          {...section}
        />
      )
  } else if (loaded.view === "copying") {
    middle = <CopyingSection copies={loaded.copies} hearing={loaded.hearing} {...section} />
  } else if (widgets.layout) {
    middle = (
      <CopyTradeOverview
        layout={widgets.layout}
        onChange={widgets.change}
        onOpenTrader={(address) => go({ view: "traders", open: address, full: true }, { push: true })}
        onOpenCopy={(id) => go({ view: "copying", open: id, full: true }, { push: true })}
        onShowTraders={() => go({ view: "traders" }, { push: true })}
        onShowNeeds={() => go({ view: "copying", needs: true }, { push: true })}
      />
    )
  } else if (widgets.error) {
    middle = <ErrorRow message={widgets.error} onRetry={widgets.retry} />
  }

  return (
    <RightCoverProvider value={pageRead.data?.coverUrl ?? null}>
      <ManageWidgetsProvider value={manageWidgets}>
        <ThreePanels
          // Overview is two panels, with a layout of its own.
          layoutKey={overview ? copyTradePanelKey.twoPanels : copyTradePanelKey.dashboard}
          place={{ key: copyTradePanelKey.place, search, ids: place.ids, ready: place.ready, section: loaded.view }}
          showMiddleFor={`${view}:${search.full ? search.open : ""}`}
          showRightFor={askedRight}
          reopenInHeader={!overview}
          left={{
            label: "Page",
            showLabel: "Show the page",
            content: (
              <DashboardPagePanel
                title="Copy trade"
                menuState={leftMenu}
                add={
                  <AddWalletDropdown
                    left
                    onAdded={(address) => go({ view: "traders", show: "added", open: address, full: true }, { push: true })}
                  />
                }
                addLabel="Add wallet"
                coverEverywhere={COVER_EVERYWHERE}
                page={pageRead.data}
                error={pageRead.error}
                onRetry={pageRead.retry}
                api={PAGE_API}
                onPageChange={setPage}
                dashboards={dashboards}
                appBlocks={COPY_TRADE_PAGE_BLOCKS}
                blocks={(children) => <CopyTradeBlocksProvider value={blocks}>{children}</CopyTradeBlocksProvider>}
                settings={<CopyTradeSettingsRows />}
                settingsToggles={<TradeRulesBand />}
                tabs={[
                  { value: "listening", label: "Listening", content: <CopyTradeListening /> },
                  {
                    value: "widgets",
                    label: "Widgets",
                    content: (
                      <WidgetSettings
                        flat
                        offer={COPY_TRADE_WIDGET_OFFER}
                        layout={widgets.layout}
                        error={widgets.error}
                        onRetry={widgets.retry}
                        onChange={widgets.change}
                      />
                    ),
                  },
                ]}
              />
            ),
          }}
          middle={{
            label: COPY_TRADE_VIEW_LABELS[view],
            bare: overview,
            content: (
              // The container its tables measure, so their columns drop out as the middle narrows.
              <div
                className={cn(
                  "@container flex h-full min-h-0 flex-col overflow-hidden",
                  !overview && middleGutterClassName,
                  !overview && "bg-card"
                )}
              >
                {middle}
              </div>
            ),
          }}
          right={
            overview
              ? undefined
              : { label: recordLabel, showLabel: `Show the ${recordLabel.toLowerCase()}`, content: rightContent }
          }
        />
      </ManageWidgetsProvider>
    </RightCoverProvider>
  )
}
