import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { OverviewFigure } from "@/components/directory/overview-figure"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getTrackerDashboardErrorMessage, loadTrackerOverview } from "@/lib/api/city-tracker/tracker-dashboard"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import { TRACKER_WIDGET_OFFER, findTrackerWidget, type TrackerWidgetId } from "@/lib/city-tracker/tracker-dashboard-page"
import type { TrackerSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import { TRACKER_GAP_LABELS } from "@/lib/city-tracker/tracker-fields"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The City tracker dashboard's Overview (task city-tracker/01, Part 1): the
 * site's widgets in the shell's grid, straight on the dashboard beside the
 * left page. Three figures (Needs you, published, views this week) and three
 * lists (opening next, most viewed, needs work). A row opens its place, and a
 * figure opens the list it counts.
 */
export function TrackerOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const read = useLoad(loadTrackerOverview, getTrackerDashboardErrorMessage, { remember: "city-tracker-overview" })

  const navigate = useNavigate()
  const go = (search: TrackerSearch) => void navigate({ to: "/admin/city-tracker", search })

  const draw = (id: TrackerWidgetId) => {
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
      case "published-places":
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
      case "opening-next":
        return data.openingNext.length ? (
          <Rows>
            {data.openingNext.map((place) => (
              <Row key={place.id} name={place.name} line={place.when} onPress={() => go({ open: place.id })} />
            ))}
          </Rows>
        ) : (
          <Quiet>Nothing is due to open in the next 30 days.</Quiet>
        )
      case "most-viewed":
        return data.mostViewed.length ? (
          <Rows>
            {data.mostViewed.map((place) => (
              <Row
                key={place.id}
                name={place.name}
                line={place.status}
                value={place.views.toLocaleString()}
                onPress={() => go({ open: place.id })}
              />
            ))}
          </Rows>
        ) : (
          <Quiet>Nobody has opened a place's page yet.</Quiet>
        )
      case "needs-work":
        return data.needsWork.places.length ? (
          <Rows>
            {data.needsWork.places.map((place) => (
              <Row
                key={place.id}
                name={place.name}
                line={place.gaps.map((gap) => TRACKER_GAP_LABELS[gap]).join(", ")}
                onPress={() => go({ gap: "any", open: place.id })}
              />
            ))}
            {data.needsWork.total > data.needsWork.places.length ? (
              <Row name={`See all ${data.needsWork.total.toLocaleString()}`} onPress={() => go({ gap: "any" })} />
            ) : null}
          </Rows>
        ) : (
          <Quiet>{data.published ? "Every place on the site is filled in." : "No places are on the site yet."}</Quiet>
        )
    }
  }

  return (
    <WidgetGrid
      offer={TRACKER_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findTrackerWidget(id)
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
