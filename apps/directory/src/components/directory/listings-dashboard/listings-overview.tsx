import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, OverviewNote, weekAgainstLast } from "@/components/shared/three-panel/overview"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadListingsOverview, type ListingsOverview as Overview } from "@/lib/api/directory/listings-dashboard"
import { LISTINGS_WIDGET_OFFER, type ListingsWidgetId } from "@/lib/directory/listings-dashboard-page"
import type { ListingsSearch } from "@/lib/directory/listings-dashboard-search"
import { namedMoney } from "@/lib/directory/named-money"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The Listings dashboard's Overview (Tyler, 18 Nov 2026), on the shell's shared
 * page (`shared/three-panel/overview.tsx`). A number opens what it counts, and
 * a row its record: a saved listing on Listings, a send on Invitations.
 */
export function ListingsOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadListingsOverview, getDashboardErrorMessage, { remember: "directory-listings-overview" })
  const go = (search: ListingsSearch) => void navigate({ to: "/admin/listings", search })

  return (
    <DashboardOverview<ListingsWidgetId, Overview>
      offer={LISTINGS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        "needs-you": (data) => <NeedsYouCard waiting={data.waiting} oldest={data.oldestWaiting} onOpen={() => go({ section: "needs" })} />,
        "views-this-week": (data) => (
          <NumberCard
            value={data.viewsThisWeek}
            line={weekAgainstLast(data.viewsThisWeek, data.viewsWeekBefore)}
            onOpen={() => go({ sort: "views", days: 7 })}
          />
        ),
        "featured-income": (data) => <Income data={data} onOpen={() => go({ section: "placements", spots: "all" })} />,
        "featured-running": (data) => (
          <NumberCard value={data.running} line="Featured listings running now" onOpen={() => go({ section: "placements" })} />
        ),
        "plans-offered": (data) => (
          <NumberCard
            value={data.plansOffered}
            line={plansLine(data.plansOffered, data.plans)}
            // The plans are in the left ⋮, so Overview stays behind it.
            onOpen={() => go({ section: "overview", menu: "plans" })}
          />
        ),
        "most-saved": (data) => (
          <OverviewList
            empty="No listing has been saved on this site yet."
            rows={data.mostSaved.map((row) => ({
              key: row.id,
              title: row.title,
              value: `${row.saves.toLocaleString()} ${plural(row.saves, "save", "saves")}`,
              onOpen: () => go({ open: row.id }),
            }))}
            onSeeAll={() => go({ section: "saved" })}
          />
        ),
        "send-history": (data) => (
          <OverviewList
            empty="No invitation has been sent yet."
            rows={data.sends.map((row) => ({
              key: row.id,
              title: row.title,
              line: `${SEND_WORDS[row.status]} to ${row.email}${row.kind === "property" ? ", to post properties" : ""}`,
              value: formatDate(row.at),
              onOpen: () => go({ section: "outreach", open: row.listingId }),
            }))}
            onSeeAll={() => go({ section: "outreach" })}
          />
        ),
      }}
    />
  )
}

/** Every featured sale's money, a number per currency. */
function Income({ data, onOpen }: { data: Overview; onOpen: () => void }) {
  if (!data.revenue.length) return <OverviewNote>No featured spot has been bought yet.</OverviewNote>
  const cards = data.revenue.map((row) => (
    <NumberCard
      key={row.currency}
      value={namedMoney(row.amount, row.currency)}
      line={`From ${row.purchases.toLocaleString()} ${plural(row.purchases, "purchase", "purchases")}`}
      onOpen={onOpen}
    />
  ))
  // One number fits the shortest widget and fills it, so all of it clicks. More
  // than one scrolls, since a widget can be dragged shorter than they are.
  return cards.length === 1 ? cards[0] : <ScrollArea className="min-h-0 flex-1">{cards}</ScrollArea>
}

/** Under the Plans offered number: how many are on sale out of all of them, in words (polish/16, Part 19). */
function plansLine(onSale: number, all: number): string {
  if (!all) return "No plans made yet."
  if (!onSale) return `None on sale. ${all.toLocaleString()} ${plural(all, "plan is", "plans are")} switched off.`
  return `${onSale.toLocaleString()} of ${all.toLocaleString()} ${plural(all, "plan", "plans")} on sale.`
}

const SEND_WORDS: Record<Overview["sends"][number]["status"], string> = {
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
}
