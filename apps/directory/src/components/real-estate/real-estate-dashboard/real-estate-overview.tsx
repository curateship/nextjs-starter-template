import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { OverviewFigure } from "@/components/directory/overview-figure"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getRealEstateDashboardErrorMessage, loadRealEstateOverview } from "@/lib/api/real-estate/real-estate-dashboard"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import {
  REAL_ESTATE_WIDGET_OFFER,
  findRealEstateWidget,
  type RealEstateWidgetId,
} from "@/lib/real-estate/real-estate-dashboard-page"
import { viewsText } from "@/lib/real-estate/real-estate-fields"

/**
 * The Real estate dashboard's Overview (task real-estate/01, Part 1): the
 * site's widgets in the shell's grid, straight on the dashboard beside the
 * left page, as the Jobs dashboard's Overview is. Three figures (waiting,
 * enquiries this week, active) and two lists (ending this week, most viewed).
 * A row opens its property, and a figure opens the list it counts.
 */
export function RealEstateOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const read = useLoad(loadRealEstateOverview, getRealEstateDashboardErrorMessage, {
    remember: "directory-real-estate-overview",
  })

  const navigate = useNavigate()
  const openList = (search: { tab?: "waiting"; section?: "enquiries" }) => void navigate({ to: "/admin/real-estate", search })

  const draw = (id: RealEstateWidgetId) => {
    if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
    if (!read.data) return <Quiet>Reading…</Quiet>
    const data = read.data
    switch (id) {
      case "waiting-properties":
        return (
          <OverviewFigure
            value={data.waiting}
            line={
              data.oldestWaiting
                ? `Properties and changes to answer. The oldest: ${waitedText(data.oldestWaiting).toLowerCase()}.`
                : "Properties and changes to answer"
            }
            onPress={() => openList({ tab: "waiting" })}
          />
        )
      case "active-properties":
        return (
          <OverviewFigure
            value={data.active}
            line={`${data.forSale.toLocaleString()} for sale, ${data.forRent.toLocaleString()} for rent`}
            onPress={() => openList({})}
          />
        )
      case "ending-this-week":
        return (
          <RealEstateRows
            empty="No active property ends in the next seven days."
            rows={data.ending.map((property) => ({ ...property, value: formatDate(property.endsAt) }))}
          />
        )
      case "enquiries-this-week":
        return (
          <OverviewFigure
            value={data.enquiriesThisWeek}
            line="People who asked about a property in the last seven days"
            onPress={() => openList({ section: "enquiries" })}
          />
        )
      case "most-viewed":
        return (
          <RealEstateRows
            empty="No active property's page has been opened in the last 30 days."
            rows={data.mostViewed.map((property) => ({ ...property, value: viewsText(property.views) }))}
          />
        )
    }
  }

  return (
    <WidgetGrid
      offer={REAL_ESTATE_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findRealEstateWidget(id)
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

function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">{children}</div>
    </ScrollArea>
  )
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

function Row({ title, line, value, onPress }: { title: string; line?: string; value?: string; onPress: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onPress}
    >
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{title}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      {value ? (
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">{value}</span>
      ) : null}
    </button>
  )
}

function RealEstateRows({
  rows,
  empty,
}: {
  rows: { id: string; title: string; address?: string; value: string }[]
  empty: string
}) {
  const navigate = useNavigate()
  if (!rows.length) return <Quiet>{empty}</Quiet>
  return (
    <Scroll>
      {rows.map((property) => (
        <Row
          key={property.id}
          title={property.title}
          line={property.address}
          value={property.value}
          onPress={() => void navigate({ to: "/admin/real-estate", search: { open: property.id } })}
        />
      ))}
    </Scroll>
  )
}
