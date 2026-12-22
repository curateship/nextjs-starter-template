import type { CrmFrame } from "@/components/crm/crm-frame"
import { loadCustomSectionRows, type CustomSectionSummary } from "@/lib/api/directory/custom-sections"
import { loadApplicationsPage, loadJobsPage, type ApplicationsPage, type JobsPage } from "@/lib/api/jobs/jobs"
import { loadJobKinds, type JobKind } from "@/lib/api/jobs/kinds"
import { jobsSectionOf, type JobsSearch } from "@/lib/jobs/jobs-dashboard-search"

/** What the route reads for the Jobs dashboard's row showing. Each row reads only its own records. */
export type JobsLoaded =
  | { section: "overview" }
  | { section: "jobs"; page: JobsPage; kinds: JobKind[] }
  | { section: "applications"; page: ApplicationsPage }
  | { section: "kinds"; kinds: JobKind[] }
  | { section: "fields"; sections: CustomSectionSummary[] }

/** What every row of the dashboard is handed by the frame. */
export type JobsSectionProps<Data> = {
  data: Data
  search: JobsSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}

export async function loadJobsSection(search: JobsSearch): Promise<JobsLoaded> {
  const section = jobsSectionOf(search)
  const paging = { q: search.q, page: search.page, limit: search.size }
  switch (section) {
    case "overview":
      return { section }
    case "fields":
      return { section, sections: await loadCustomSectionRows("job") }
    case "kinds":
      return { section, kinds: await loadJobKinds() }
    case "applications":
      return { section, page: await loadApplicationsPage({ stage: search.stage, jobId: search.job, ...paging }) }
    case "jobs": {
      const [page, kinds] = await Promise.all([
        loadJobsPage({
          tab: search.tab ?? "open",
          kindId: search.kind,
          sort: search.sort,
          direction: search.direction,
          ...paging,
        }),
        loadJobKinds(),
      ])
      return { section, page, kinds }
    }
  }
}
