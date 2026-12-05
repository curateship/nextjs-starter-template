import * as React from "react"
import { EllipsisVerticalIcon } from "lucide-react"

import { DashboardTabButton, DashboardTabs, useDashboardTabStyle } from "@/components/shared/dashboard-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { TabsCount } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DIRECTORY_LISTING_STATUS_LABELS, type ListingStatus } from "@/lib/directory/listing-status"
import {
  LISTINGS_SECTION_LABELS,
  LISTINGS_TAB_SECTIONS,
  type ListingsTabSection,
} from "@/lib/directory/listings-dashboard-search"

/** The Listings header's tabs: the three statuses, then the queues. */
const STATUS_TABS: ListingStatus[] = ["published", "draft", "closed"]
export type ListingsTab = ListingStatus | ListingsTabSection

export type ListingsTabsApi = {
  /** Every listing by status, and each queue's pill. Null while read. */
  counts: (Record<ListingsTabSection, number> & { listingStatuses: Record<ListingStatus, number> }) | null
  /** Opens a tab: a status opens Listings on it, a queue opens its own row. */
  onPick: (tab: ListingsTab) => void
}

const Context = React.createContext<ListingsTabsApi | null>(null)

export function ListingsTabsProvider({ value, children }: { value: ListingsTabsApi; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/**
 * The tabs that start the header of Listings and of the six queues that
 * moved under it (Tyler, 4 Dec 2026: "All these should be moved from the
 * dashboard links to the listings tabs"): Published, Draft and Closed, then
 * a ⋮ holding Submissions, Claims, Owner changes, Reports, Duplicates and
 * Needs work (Tyler, 4 Dec 2026: "add a 3 vertical dot dropdown and hide the
 * rest in there"). While one of the six shows, its name and count sit
 * beside the ⋮ with the line under them, so the header still says where you
 * are. Every one of the nine headers draws the same row, so switching never
 * moves it.
 *
 *
 * Listings hands in its own status counts, which follow its search and
 * category. A queue shows the site's whole counts. A queue's count is the
 * Dashboards block's old pill: what is waiting, every pair, every listing
 * that needs work.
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
  const tabStyle = useDashboardTabStyle()
  const queue = (LISTINGS_TAB_SECTIONS as readonly string[]).includes(value) ? (value as ListingsTabSection) : undefined
  // Each row draws its own header, so a narrow header's strip starts
  // scrolled to Published. Scroll the picked tab, or the ⋮ when a queue
  // shows, into sight, and again whenever the strip's box changes size: the
  // header is drawn before its panel settles on a width, and a scroll made
  // then is lost.
  const strip = React.useRef<HTMLSpanElement>(null)
  React.useEffect(() => {
    const tab = strip.current?.querySelector('[data-slot="dashboard-tab"][data-state="active"]')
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
          tabs are, so their line sits on its bottom line. */}
      <DashboardTabs
        value={value}
        onValueChange={(next) => {
          const tab = next as ListingsTab
          if (onStatus && (STATUS_TABS as string[]).includes(tab)) onStatus(tab as ListingStatus)
          else api?.onPick(tab)
        }}
        tabs={STATUS_TABS.map((status) => ({
          value: status,
          label: DIRECTORY_LISTING_STATUS_LABELS[status],
          count: statuses?.[status],
        }))}
        after={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              {/* The trigger hands down its own data-slot and data-state, which
                  would hide the line under the ⋮ while a queue shows; the
                  tab's own, given here, win over them. */}
              <DashboardTabButton
                active={queue !== undefined}
                data-slot={tabStyle === "underline" ? "dashboard-tab" : "tabs-trigger"}
                data-state={queue ? "active" : "inactive"}
                aria-label="More for listings: the queues"
              >
                {queue ? (
                  <>
                    {LISTINGS_SECTION_LABELS[queue]}
                    {api?.counts ? <TabsCount>{api.counts[queue]}</TabsCount> : null}
                  </>
                ) : null}
                <EllipsisVerticalIcon className="size-4" />
              </DashboardTabButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              {LISTINGS_TAB_SECTIONS.map((section) => (
                <DropdownMenuItem key={section} onSelect={() => api?.onPick(section)}>
                  {LISTINGS_SECTION_LABELS[section]}
                  {api?.counts ? <TabsCount className="ml-auto">{api.counts[section].toLocaleString()}</TabsCount> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
    </span>
  )
}
