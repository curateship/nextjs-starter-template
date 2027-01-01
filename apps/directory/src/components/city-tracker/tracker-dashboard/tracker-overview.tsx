import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, weekAgainstLast } from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadTrackerOverview, type TrackerOverview as Overview } from "@/lib/api/city-tracker/tracker-dashboard"
import { TRACKER_WIDGET_OFFER, type TrackerWidgetId } from "@/lib/city-tracker/tracker-dashboard-page"
import type { TrackerSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import { TRACKER_GAP_LABELS } from "@/lib/city-tracker/tracker-fields"
import { viewsText } from "@/lib/directory/listing-sort"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/** The City tracker dashboard's Overview (task city-tracker/01, Part 1), on the shell's shared page. */
export function TrackerOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadTrackerOverview, getDashboardErrorMessage, { remember: "city-tracker-overview" })
  const go = (search: TrackerSearch) => void navigate({ to: "/admin/city-tracker", search })

  return (
    <DashboardOverview<TrackerWidgetId, Overview>
      offer={TRACKER_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        "needs-you": (data) => <NeedsYouCard waiting={data.waiting} oldest={data.oldestWaiting} onOpen={() => go({ tab: "needs" })} />,
        "published-places": (data) => (
          <NumberCard
            value={data.published}
            line={data.drafts ? `On the site now, and ${data.drafts.toLocaleString()} ${plural(data.drafts, "draft", "drafts")}` : "On the site now"}
            onOpen={() => go({})}
          />
        ),
        "views-this-week": (data) => (
          <NumberCard
            value={data.viewsThisWeek}
            line={weekAgainstLast(data.viewsThisWeek, data.viewsWeekBefore)}
            onOpen={() => go({ days: 7, sort: "views", direction: "desc" })}
          />
        ),
        "opening-next": (data) => (
          <OverviewList
            empty="Nothing is due to open in the next 30 days."
            rows={data.openingNext.map((place) => ({
              key: place.id,
              title: place.name,
              line: place.when,
              onOpen: () => go({ open: place.id }),
            }))}
            onSeeAll={() => go({ status: "soon" })}
          />
        ),
        "most-viewed": (data) => (
          <OverviewList
            empty="No place's page has been opened in the last 30 days."
            rows={data.mostViewed.map((place) => ({
              key: place.id,
              title: place.name,
              line: place.status,
              value: viewsText(place.views),
              onOpen: () => go({ open: place.id }),
            }))}
            onSeeAll={() => go({ days: 30, sort: "views", direction: "desc" })}
          />
        ),
        "needs-work": (data) => (
          <OverviewList
            empty={data.published ? "Every place on the site is filled in." : "No places are on the site yet."}
            rows={data.needsWork.places.map((place) => ({
              key: place.id,
              title: place.name,
              line: place.gaps.map((gap) => TRACKER_GAP_LABELS[gap]).join(", "),
              onOpen: () => go({ gap: "any", open: place.id }),
            }))}
            onSeeAll={() => go({ gap: "any" })}
          />
        ),
      }}
    />
  )
}
