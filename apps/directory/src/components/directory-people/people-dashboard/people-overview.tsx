import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { OverviewFigure } from "@/components/directory/overview-figure"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getPeopleDashboardErrorMessage, loadPeopleOverview } from "@/lib/api/directory-people/people-dashboard"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import { PEOPLE_WIDGET_OFFER, findPeopleWidget, type PeopleWidgetId } from "@/lib/directory-people/people-dashboard-page"
import type { PeopleSearch } from "@/lib/directory-people/people-dashboard-search"
import { PERSON_GAP_LABELS } from "@/lib/directory-people/person-fields"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The People dashboard's Overview (task people/01, Part 1): the site's widgets
 * in the shell's grid, straight on the dashboard beside the left page. Three
 * figures (Needs you, published, views this week) and two lists (most viewed,
 * needs work). A row opens its person, and a figure opens the list it counts.
 */
export function PeopleOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const read = useLoad(loadPeopleOverview, getPeopleDashboardErrorMessage, { remember: "directory-people-overview" })

  const navigate = useNavigate()
  const go = (search: PeopleSearch) => void navigate({ to: "/admin/people", search })

  const draw = (id: PeopleWidgetId) => {
    if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
    if (!read.data) return <Quiet>Reading…</Quiet>
    const data = read.data
    switch (id) {
      case "needs-you":
        return (
          <OverviewFigure
            value={data.waiting}
            line={
              data.oldestWaiting
                ? `Waiting for your answer. The oldest: ${waitedText(data.oldestWaiting).toLowerCase()}.`
                : "Waiting for your answer"
            }
            onPress={() => go({ tab: "needs" })}
          />
        )
      case "published-people":
        return (
          <OverviewFigure
            value={data.published}
            line={
              data.drafts ? `On the site now, and ${data.drafts.toLocaleString()} ${plural(data.drafts, "draft", "drafts")}` : "On the site now"
            }
            onPress={() => go({})}
          />
        )
      case "views-this-week":
        return (
          <OverviewFigure
            value={data.viewsThisWeek}
            line={`In the last seven days. ${data.viewsWeekBefore.toLocaleString()} in the seven before.`}
            onPress={() => go({ days: 7, sort: "views", direction: "desc" })}
          />
        )
      case "most-viewed":
        return data.mostViewed.length ? (
          <Rows>
            {data.mostViewed.map((person) => (
              <Row
                key={person.id}
                name={person.name}
                line={person.role}
                value={person.views.toLocaleString()}
                onPress={() => go({ open: person.id })}
              />
            ))}
          </Rows>
        ) : (
          <Quiet>Nobody has opened a person's page yet.</Quiet>
        )
      case "needs-work":
        return data.needsWork.people.length ? (
          <Rows>
            {data.needsWork.people.map((person) => (
              <Row
                key={person.id}
                name={person.name}
                line={person.gaps.map((gap) => PERSON_GAP_LABELS[gap]).join(", ")}
                onPress={() => go({ gap: "any", open: person.id })}
              />
            ))}
            {data.needsWork.total > data.needsWork.people.length ? (
              <Row name={`See all ${data.needsWork.total.toLocaleString()}`} onPress={() => go({ gap: "any" })} />
            ) : null}
          </Rows>
        ) : (
          <Quiet>{data.published ? "Everybody on the site is filled in." : "Nobody is on the site yet."}</Quiet>
        )
    }
  }

  return (
    <WidgetGrid
      offer={PEOPLE_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findPeopleWidget(id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            {draw(widget.id)}
          </WidgetCard>
        )
      }}
    />
  )
}

function Rows({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">{children}</div>
    </ScrollArea>
  )
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

function Row({ name, line, value, onPress }: { name: string; line?: string; value?: string; onPress: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onPress}
    >
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{name}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      {value ? (
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">{value}</span>
      ) : null}
    </button>
  )
}
