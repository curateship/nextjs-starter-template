import * as React from "react"

import { DotsMenu } from "@/components/directory/listings-dashboard/dots-menu"
import { TabRows } from "@/components/directory/listings-dashboard/tab-rows"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { DIRECTORY_LISTING_STATUS_LABELS, type ListingStatus } from "@/lib/directory/listing-status"
import {
  LISTINGS_SECTION_LABELS,
  LISTINGS_TABS_SHOWN,
  type ListingsTab,
  type ListingsTabSection,
} from "@/lib/directory/listings-dashboard-search"

const isStatus = (tab: ListingsTab): tab is ListingStatus => tab in DIRECTORY_LISTING_STATUS_LABELS

const labelOf = (tab: ListingsTab) => (isStatus(tab) ? DIRECTORY_LISTING_STATUS_LABELS[tab] : LISTINGS_SECTION_LABELS[tab])

export type ListingsTabsApi = {
  /** Every listing by status, and the pill of each other tab. Null while read. */
  counts: (Record<ListingsTabSection, number> & { listingStatuses: Record<ListingStatus, number> }) | null
  /** Every tab in the site's order: the first six are tabs, and the ⋮ holds them all. */
  order: ListingsTab[]
  /** Unset while the site's saved order is read, or could not be: the rows only open then. */
  onReorder?: (order: ListingsTab[]) => void
  /** Opens a tab: a status opens Listings on it, another opens its own row. */
  onPick: (tab: ListingsTab) => void
}

const Context = React.createContext<ListingsTabsApi | null>(null)

export function ListingsTabsProvider({ value, children }: { value: ListingsTabsApi; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/**
 * The tabs that start the header of Listings and of the twelve rows that
 * moved under it (Tyler, 4 Dec 2026: "All these should be moved from the
 * dashboard links to the listings tabs", and 21 Dec 2026: "move all these into
 * the dropdown as well").
 *
 * - **Six tabs show**, and the ⋮ after them lists every one, the six first
 *   and a line under them. Rows drag into any order there, so what is dragged
 *   above the line becomes a tab (Tyler, 21 Dec 2026: "have 6 tabs shown and I
 *   want to be able to drag and drop the orders"). The order is the site's.
 * - **A tab from below the line** that is showing is drawn as a seventh, so
 *   the header still says where you are.
 * - **The ⋮ stays put** when a narrow header has the tabs scroll sideways.
 *
 * Every one of the thirteen headers draws the same row, so switching never
 * moves it.
 *
 * Listings hands in its own status counts, which follow its search and
 * category. The others show the site's whole counts. A row's own count is the
 * Dashboards block's old pill: what is waiting, every pair, every listing
 * that needs work, every saved list, deal and award, and the
 * placements running.
 */
export function ListingsTabs({
  value,
  statusCounts,
  onStatus,
}: {
  value: ListingsTab
  /** Listings' own counts for its search and category. */
  statusCounts?: Record<ListingStatus, number>
  /** Listings changes its own status in place, keeping its search. */
  onStatus?: (status: ListingStatus) => void
}) {
  const api = React.useContext(Context)
  const statuses = statusCounts ?? api?.counts?.listingStatuses
  const order = api?.order ?? []
  const shown = order.slice(0, LISTINGS_TABS_SHOWN)
  if (!shown.includes(value)) shown.push(value)
  const countOf = (tab: ListingsTab) => (isStatus(tab) ? statuses?.[tab] : api?.counts?.[tab])
  const pick = (tab: ListingsTab) => {
    if (onStatus && isStatus(tab)) onStatus(tab)
    else api?.onPick(tab)
  }
  // Each row draws its own header, so a narrow header's strip starts
  // scrolled to its first tab. Scroll the picked tab into sight, and again
  // whenever the strip's box changes size: the header is drawn before its
  // panel settles on a width, and a scroll made then is lost.
  const strip = React.useRef<HTMLSpanElement>(null)
  React.useEffect(() => {
    const tab = strip.current?.querySelector('[role="tab"][data-state="active"]')
    const viewport = tab?.closest('[data-slot="scroll-area-viewport"]')
    if (!tab || !viewport) return
    const watch = new ResizeObserver(() => tab.scrollIntoView({ block: "nearest", inline: "nearest" }))
    watch.observe(viewport)
    return () => watch.disconnect()
  }, [value])
  return (
    <span ref={strip} className="contents">
      <PanelReopenButton side="left" label="Show the page" />
      {/* Straight in the header, as the CRM's Broadcasts and Sequences
          tabs are, so their line sits on its bottom line. As wide as its
          tabs, so the ⋮ follows the last one, and the first thing to give
          way when the header is narrow. */}
      <DashboardTabs
        className="flex-[0_100_auto]"
        value={value}
        onValueChange={(next) => pick(next as ListingsTab)}
        tabs={shown.map((tab) => ({ value: tab, label: labelOf(tab), count: countOf(tab) }))}
      />
      <DotsMenu label="More for listings" hint="Every tab, and the lists that are not tabs" data-listings-tabs="">
        {(close) => (
          <TabRows
            id="listings-tab-rows"
            order={order}
            shown={LISTINGS_TABS_SHOWN}
            labelOf={labelOf}
            countOf={countOf}
            onPick={(tab) => {
              close()
              pick(tab)
            }}
            onReorder={api?.onReorder}
          />
        )}
      </DotsMenu>
    </span>
  )
}
