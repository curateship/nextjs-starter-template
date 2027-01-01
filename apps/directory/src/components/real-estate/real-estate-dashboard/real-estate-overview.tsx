import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, weekAgainstLast } from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadRealEstateOverview, type RealEstateOverview as Overview } from "@/lib/api/real-estate/real-estate-dashboard"
import { viewsText } from "@/lib/directory/listing-sort"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { REAL_ESTATE_WIDGET_OFFER, type RealEstateWidgetId } from "@/lib/real-estate/real-estate-dashboard-page"
import type { RealEstateSearch } from "@/lib/real-estate/real-estate-dashboard-search"

/** The Real estate dashboard's Overview (task real-estate/01, Part 1), on the shell's shared page. */
export function RealEstateOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadRealEstateOverview, getDashboardErrorMessage, { remember: "directory-real-estate-overview" })
  const go = (search: RealEstateSearch) => void navigate({ to: "/admin/real-estate", search })

  return (
    <DashboardOverview<RealEstateWidgetId, Overview>
      offer={REAL_ESTATE_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        "waiting-properties": (data) => (
          <NeedsYouCard waiting={data.waiting} oldest={data.oldestWaiting} onOpen={() => go({ tab: "waiting" })} />
        ),
        "views-this-week": (data) => (
          <NumberCard
            value={data.viewsThisWeek}
            line={weekAgainstLast(data.viewsThisWeek, data.viewsWeekBefore)}
            onOpen={() => go({ sort: "views", days: 7 })}
          />
        ),
        "enquiries-this-week": (data) => (
          <NumberCard
            value={data.enquiriesThisWeek}
            line={weekAgainstLast(data.enquiriesThisWeek, data.enquiriesWeekBefore)}
            onOpen={() => go({ section: "enquiries" })}
          />
        ),
        "active-properties": (data) => (
          <NumberCard
            value={data.active}
            line={`${data.forSale.toLocaleString()} for sale, ${data.forRent.toLocaleString()} for rent`}
            onOpen={() => go({})}
          />
        ),
        "ending-this-week": (data) => (
          <OverviewList
            empty="No active property ends in the next seven days."
            rows={data.ending.map((property) => ({
              key: property.id,
              title: property.title,
              line: property.address,
              value: formatDate(property.endsAt),
              onOpen: () => go({ open: property.id }),
            }))}
            // Active starts with the property that ends soonest.
            onSeeAll={() => go({})}
          />
        ),
        "most-viewed": (data) => (
          <OverviewList
            empty="No active property's page has been opened in the last 30 days."
            rows={data.mostViewed.map((property) => ({
              key: property.id,
              title: property.title,
              value: viewsText(property.views),
              onOpen: () => go({ open: property.id }),
            }))}
            onSeeAll={() => go({ sort: "views", days: 30 })}
          />
        ),
      }}
    />
  )
}
