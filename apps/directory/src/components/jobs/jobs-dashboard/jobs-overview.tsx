import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { OverviewFigure } from "@/components/directory/overview-figure"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getJobsDashboardErrorMessage, loadJobsOverview } from "@/lib/api/jobs/jobs-dashboard"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import type { JobStatus } from "@/lib/jobs/job-fields"
import type { JobTab } from "@/lib/jobs/job-sort"
import { JOBS_WIDGET_OFFER, findJobsWidget, type JobsWidgetId } from "@/lib/jobs/jobs-dashboard-page"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The Jobs dashboard's Overview (task jobs/01, Part 1): the site's widgets in
 * the shell's grid, straight on the dashboard beside the left page, as the
 * Events dashboard's Overview is. Three figures (waiting, applications this
 * week, open) and two lists (closing this week, most applied). A row opens
 * its job, and a figure opens the list it counts.
 */
export function JobsOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const read = useLoad(loadJobsOverview, getJobsDashboardErrorMessage, { remember: "directory-jobs-overview" })

  const navigate = useNavigate()
  const openList = (search: { tab?: "waiting"; section?: "applications" }) => void navigate({ to: "/admin/jobs", search })

  const draw = (id: JobsWidgetId) => {
    if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
    if (!read.data) return <Quiet>Reading…</Quiet>
    const data = read.data
    switch (id) {
      case "waiting-jobs":
        return (
          <OverviewFigure
            value={data.waiting}
            line={
              data.oldestWaiting
                ? `Jobs and changes to answer. The oldest: ${waitedText(data.oldestWaiting).toLowerCase()}.`
                : "Jobs and changes to answer"
            }
            onPress={() => openList({ tab: "waiting" })}
          />
        )
      case "applications-this-week":
        return (
          <OverviewFigure
            value={data.applicationsThisWeek}
            line={`In the last seven days. ${data.applicationsWeekBefore.toLocaleString()} in the seven before.`}
            onPress={() => openList({ section: "applications" })}
          />
        )
      case "open-jobs":
        return <OverviewFigure value={data.open} line="Jobs on the Jobs page now" onPress={() => openList({})} />
      case "closing-this-week":
        return (
          <JobRows
            empty="No open job closes in the next seven days."
            rows={data.closing.map((job) => ({ ...job, value: formatDate(job.closesAt) }))}
          />
        )
      case "most-applied":
        return (
          <JobRows
            empty="Nobody has applied yet."
            rows={data.mostApplied.map((job) => ({
              ...job,
              value: `${job.applications.toLocaleString()} ${plural(job.applications, "person", "people")}`,
            }))}
          />
        )
    }
  }

  return (
    <WidgetGrid
      offer={JOBS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findJobsWidget(id)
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

/** The tab a job is on, so it opens where its row is. A refused or unpaid job is on none, and opens on Open. */
function tabOf(status: JobStatus | undefined): Exclude<JobTab, "open"> | undefined {
  return status === "waiting" || status === "closed" || status === "draft" ? status : undefined
}

function JobRows({
  rows,
  empty,
}: {
  rows: { id: string; title: string; placeName: string; value: string; status?: JobStatus }[]
  empty: string
}) {
  const navigate = useNavigate()
  if (!rows.length) return <Quiet>{empty}</Quiet>
  return (
    <Scroll>
      {rows.map((job) => (
        <Row
          key={job.id}
          title={job.title}
          line={job.placeName}
          value={job.value}
          onPress={() => void navigate({ to: "/admin/jobs", search: { open: job.id, tab: tabOf(job.status) } })}
        />
      ))}
    </Scroll>
  )
}
