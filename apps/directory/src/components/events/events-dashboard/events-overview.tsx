import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, weekAgainstLast } from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadEventsOverview, type EventsOverview as Overview } from "@/lib/api/events/events-dashboard"
import { viewsText } from "@/lib/directory/listing-sort"
import { formatEventShortDay } from "@/lib/events/event-time"
import { EVENTS_WIDGET_OFFER, type EventsWidgetId } from "@/lib/events/events-dashboard-page"
import type { EventsSearch } from "@/lib/events/events-dashboard-search"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The Events dashboard's Overview (task events/37, Part 1), on the shell's
 * shared page. Events has no requests tab, so Needs you counts the suggestions
 * waiting and opens them on their own page.
 */
export function EventsOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadEventsOverview, getDashboardErrorMessage, { remember: "directory-events-overview" })
  const go = (search: EventsSearch) => void navigate({ to: "/admin/events", search })

  return (
    <DashboardOverview<EventsWidgetId, Overview>
      offer={EVENTS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        "waiting-suggestions": (data) => (
          <NeedsYouCard waiting={data.waiting} oldest={data.oldestWaiting} onOpen={() => void navigate({ to: "/admin/event-submissions" })} />
        ),
        "views-this-week": (data) => (
          <NumberCard
            value={data.viewsThisWeek}
            line={weekAgainstLast(data.viewsThisWeek, data.viewsWeekBefore)}
            onOpen={() => go({ sort: "views", days: 7 })}
          />
        ),
        "coming-this-week": (data) => (
          <NumberCard value={data.comingThisWeek} line="Published events today or in the next six days" onOpen={() => go({})} />
        ),
        "signups-this-week": (data) => (
          <NumberCard
            value={data.signUpsThisWeek}
            line={weekAgainstLast(data.signUpsThisWeek, data.signUpsWeekBefore)}
            onOpen={() => go({ section: "signups" })}
          />
        ),
        "most-viewed": (data) => (
          <OverviewList
            empty="No event page has been visited in the last 30 days."
            rows={data.mostViewed.map((row) => ({
              key: row.id,
              title: row.title,
              value: viewsText(row.views),
              // On its own tab, as the address names it: a past event or a draft
              // is not in Upcoming's list, where the row would open alone.
              onOpen: () => go({ open: row.id, tab: row.tab === "upcoming" ? undefined : row.tab }),
            }))}
            onSeeAll={() => go({ sort: "views", days: 30 })}
          />
        ),
        "filling-up": (data) => (
          <OverviewList
            empty="No event to come takes sign-ups with a seat limit."
            rows={data.filling.map((row) => {
              const left = Math.max(0, row.seats - row.taken)
              return {
                key: row.id,
                title: row.title,
                line: formatEventShortDay(row.startDate),
                value: left === 0 ? "Full" : `${left} ${plural(left, "seat", "seats")} left`,
                onOpen: () => go({ open: row.id }),
              }
            })}
            onSeeAll={() => go({})}
          />
        ),
      }}
    />
  )
}
