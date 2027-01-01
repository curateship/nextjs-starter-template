import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { COVER_EVERYWHERE, usePageOffNotice } from "@/components/directory/dashboard-extras"
import { JobsSettings, JobsToggles } from "@/components/directory/dashboard-settings/small-settings"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { JobsOverview } from "@/components/jobs/jobs-dashboard/jobs-overview"
import type { JobsLoaded } from "@/components/jobs/jobs-dashboard/load-section"
import { NewJobDropdown } from "@/components/jobs/jobs-dashboard/new-job-dropdown"
import { ApplicationsSection } from "@/components/jobs/jobs-dashboard/sections/applications-section"
import { JobsSection as JobsRow } from "@/components/jobs/jobs-dashboard/sections/jobs-section"
import { KindsSection } from "@/components/jobs/jobs-dashboard/sections/kinds-section"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadJobsCounts, loadJobsDashboardPage } from "@/lib/api/jobs/jobs-dashboard"
import { JOBS_SECTIONS_NODE, JOBS_WIDGET_OFFER } from "@/lib/jobs/jobs-dashboard-page"
import {
  JOBS_FILTERS,
  JOBS_PLACE_KEY,
  JOBS_SECTION_LABELS,
  jobsSectionOf,
  jobsSectionSearch,
  type JobsSearch,
  type JobsSection,
} from "@/lib/jobs/jobs-dashboard-search"

const API: DashboardApi<Awaited<ReturnType<typeof loadJobsDashboardPage>>> = {
  remember: "directory-jobs-page",
  load: loadJobsDashboardPage,
  counts: loadJobsCounts,
  ...dashboardDoors("jobs"),
}

const BLOCKS = [dashboardsBlock({ key: "jobsSections", node: JOBS_SECTIONS_NODE, kind: "directory-jobs-sections" })]

/**
 * Admin → Jobs, drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`). The + adds a job.
 */
export function JobsDashboard({ loaded, search }: { loaded: JobsLoaded; search: JobsSearch }) {
  const navigate = useNavigate({ from: "/admin/jobs" })
  const section = jobsSectionOf(search)
  const dash = useDashboard(API, { section, loaded, search, filters: JOBS_FILTERS, filterName: "directory-jobs-filter" })
  const { read } = dash
  const goTo = (next: JobsSearch) => void navigate({ search: next })
  const props = { search, frame: dash.frame, onChanged: dash.onChanged }

  let middle: React.ReactNode = null
  if (loaded.section === "jobs") {
    middle = <JobsRow key="jobs" {...props} data={loaded} />
  } else if (loaded.section === "applications") {
    middle = <ApplicationsSection key="applications" {...props} data={loaded} />
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="job" {...props} data={loaded.sections} />
  }

  return (
    <ThreePanelDashboard
      dash={dash}
      title="Jobs"
      placeKey={JOBS_PLACE_KEY}
      sectionLabel={JOBS_SECTION_LABELS[section]}
      rows={[
        { key: "jobs", label: "Jobs", count: read?.counts.jobs },
        { key: "applications", label: "Applications", count: read?.counts.applications },
        { key: "kinds", label: JOBS_SECTION_LABELS.kinds, count: read?.counts.kinds },
        { key: "fields", label: "Fields", count: read?.counts.fields },
      ]}
      onPick={(row, filters) => goTo({ ...jobsSectionSearch(row as JobsSection), ...filters })}
      add={<NewJobDropdown left />}
      addLabel="New job"
      settings={<JobsSettings />}
      settingsToggles={<JobsToggles />}
      offer={JOBS_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <JobsOverview layout={layout} onChange={onChange} />}
      recordLabel="Job"
      notice={usePageOffNotice("/jobs", "Jobs")}
    >
      {middle}
    </ThreePanelDashboard>
  )
}
