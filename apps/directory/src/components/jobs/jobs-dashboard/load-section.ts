import type { CrmFrame } from "@/components/crm/crm-frame"
import { type CustomSection, loadCustomSectionRows, loadCustomSections, type CustomSectionSummary } from "@/lib/api/directory/custom-sections"
import { loadApplicationsPage, loadJobsPage, type ApplicationsPage, type JobsPage } from "@/lib/api/jobs/jobs"
import { loadJobKinds, type JobKind } from "@/lib/api/jobs/kinds"
import { VISITOR_SORT_COLUMNS } from "@/lib/directory/visitor-sort"
import { JOB_SORT_COLUMNS } from "@/lib/jobs/job-sort"
import { readOneOf } from "@/lib/nav/list-search"
import { jobsSectionOf, type JobsSearch } from "@/lib/jobs/jobs-dashboard-search"

/** What the route reads for the Jobs dashboard's row showing. Each row reads only its own records. */
export type JobsLoaded =
  | { section: "overview" }
  | { section: "jobs"; page: JobsPage; kinds: JobKind[]; sections: CustomSection[] }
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
      return { section, page: await loadApplicationsPage({
          stage: search.stage,
          jobId: search.job,
          sort: readOneOf(search.sort, VISITOR_SORT_COLUMNS),
          direction: search.direction,
          ...paging,
        }) }
    case "jobs": {
      const [page, kinds, sections] = await Promise.all([
        loadJobsPage({
          tab: search.tab ?? "open",
          kindId: search.kind,
          filled: search.filled,
          sort: readOneOf(search.sort, JOB_SORT_COLUMNS),
          direction: search.direction,
          days: search.days,
          ...paging,
        }),
        loadJobKinds(),
        loadCustomSections("job"),
      ])
      return { section, page, kinds, sections }
    }
  }
}
