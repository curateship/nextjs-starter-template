import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, weekAgainstLast } from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadJobsOverview, type JobsOverview as Overview } from "@/lib/api/jobs/jobs-dashboard"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import type { JobStatus } from "@/lib/jobs/job-fields"
import type { JobTab } from "@/lib/jobs/job-sort"
import { JOBS_WIDGET_OFFER, type JobsWidgetId } from "@/lib/jobs/jobs-dashboard-page"
import type { JobsSearch } from "@/lib/jobs/jobs-dashboard-search"

/** The Jobs dashboard's Overview (task jobs/01, Part 1), on the shell's shared page. */
export function JobsOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadJobsOverview, getDashboardErrorMessage, { remember: "directory-jobs-overview" })
  const go = (search: JobsSearch) => void navigate({ to: "/admin/jobs", search })
  const row = (job: { id: string; title: string; placeName: string; status?: JobStatus }, value: string) => ({
    key: job.id,
    title: job.title,
    line: job.placeName,
    value,
    onOpen: () => go({ open: job.id, tab: tabOf(job.status) }),
  })

  return (
    <DashboardOverview<JobsWidgetId, Overview>
      offer={JOBS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        "waiting-jobs": (data) => <NeedsYouCard waiting={data.waiting} oldest={data.oldestWaiting} onOpen={() => go({ tab: "waiting" })} />,
        "views-this-week": (data) => (
          <NumberCard
            value={data.viewsThisWeek}
            line={weekAgainstLast(data.viewsThisWeek, data.viewsWeekBefore)}
            onOpen={() => go({ sort: "views", days: 7 })}
          />
        ),
        "applications-this-week": (data) => (
          <NumberCard
            value={data.applicationsThisWeek}
            line={weekAgainstLast(data.applicationsThisWeek, data.applicationsWeekBefore)}
            onOpen={() => go({ section: "applications" })}
          />
        ),
        "open-jobs": (data) => <NumberCard value={data.open} line="Jobs on the Jobs page now" onOpen={() => go({})} />,
        "closing-this-week": (data) => (
          <OverviewList
            empty="No open job closes in the next seven days."
            rows={data.closing.map((job) => row(job, formatDate(job.closesAt)))}
            // Open starts with the job that closes soonest.
            onSeeAll={() => go({})}
          />
        ),
        "most-applied": (data) => (
          <OverviewList
            empty="Nobody has applied yet."
            rows={data.mostApplied.map((job) => row(job, `${job.applications.toLocaleString()} ${plural(job.applications, "person", "people")}`))}
            onSeeAll={() => go({ sort: "applications" })}
          />
        ),
      }}
    />
  )
}

/** The tab a job is on, so it opens where its row is. A refused or unpaid job is on none, and opens on Open. */
function tabOf(status: JobStatus | undefined): Exclude<JobTab, "open"> | undefined {
  return status === "waiting" || status === "closed" || status === "draft" ? status : undefined
}
