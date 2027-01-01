import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, weekAgainstLast } from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadPeopleOverview, type PeopleOverview as Overview } from "@/lib/api/directory-people/people-dashboard"
import { PEOPLE_WIDGET_OFFER, type PeopleWidgetId } from "@/lib/directory-people/people-dashboard-page"
import type { PeopleSearch } from "@/lib/directory-people/people-dashboard-search"
import { PERSON_GAP_LABELS } from "@/lib/directory-people/person-fields"
import { viewsText } from "@/lib/directory/listing-sort"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/** The People dashboard's Overview (task people/01, Part 1), on the shell's shared page. */
export function PeopleOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadPeopleOverview, getDashboardErrorMessage, { remember: "directory-people-overview" })
  const go = (search: PeopleSearch) => void navigate({ to: "/admin/people", search })

  return (
    <DashboardOverview<PeopleWidgetId, Overview>
      offer={PEOPLE_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        "needs-you": (data) => <NeedsYouCard waiting={data.waiting} oldest={data.oldestWaiting} onOpen={() => go({ tab: "needs" })} />,
        "published-people": (data) => (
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
        "most-viewed": (data) => (
          <OverviewList
            empty="Nobody's page has been opened in the last 30 days."
            rows={data.mostViewed.map((person) => ({
              key: person.id,
              title: person.name,
              line: person.role,
              value: viewsText(person.views),
              onOpen: () => go({ open: person.id }),
            }))}
            onSeeAll={() => go({ days: 30, sort: "views", direction: "desc" })}
          />
        ),
        "needs-work": (data) => (
          <OverviewList
            empty={data.published ? "Everybody on the site is filled in." : "Nobody is on the site yet."}
            rows={data.needsWork.people.map((person) => ({
              key: person.id,
              title: person.name,
              line: person.gaps.map((gap) => PERSON_GAP_LABELS[gap]).join(", "),
              onOpen: () => go({ gap: "any", open: person.id }),
            }))}
            onSeeAll={() => go({ gap: "any" })}
          />
        ),
      }}
    />
  )
}
