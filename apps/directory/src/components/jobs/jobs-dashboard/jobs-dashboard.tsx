import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { DashboardPagePanel, type DashboardPageApi } from "@/components/directory/listings-dashboard/dashboard-page-panel"
import { JOBS_APP_BLOCKS, JobsBlocksProvider, JobsSectionsBlock, type JobsBlocks } from "@/components/jobs/jobs-dashboard/jobs-blocks"
import { JobsOverview } from "@/components/jobs/jobs-dashboard/jobs-overview"
import type { JobsLoaded } from "@/components/jobs/jobs-dashboard/load-section"
import { NewJobDropdown } from "@/components/jobs/jobs-dashboard/new-job-dropdown"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { ApplicationsSection } from "@/components/jobs/jobs-dashboard/sections/applications-section"
import { JobsSection as JobsRow } from "@/components/jobs/jobs-dashboard/sections/jobs-section"
import { KindsSection } from "@/components/jobs/jobs-dashboard/sections/kinds-section"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { widgetsShown } from "@/lib/admin-dashboard/overview-widgets"
import {
  getJobsDashboardErrorMessage,
  loadJobsCounts,
  loadJobsDashboardPage,
  loadJobsWidgets,
  lockJobsDashboardPage,
  saveJobsDashboardPage,
  saveJobsDashboardSections,
  saveJobsWidgetLayout,
  setJobsDashboardCover,
  type JobsSections,
} from "@/lib/api/jobs/jobs-dashboard"
import { JOBS_WIDGET_OFFER } from "@/lib/jobs/jobs-dashboard-page"
import {
  JOBS_SECTION_LABELS,
  jobsSectionOf,
  jobsSectionSearch,
  type JobsSearch,
  type JobsSection,
} from "@/lib/jobs/jobs-dashboard-search"
import {
  JOBS_DASHBOARD_LAYOUT_KEY,
  JOBS_OVERVIEW_LAYOUT_KEY,
  JOBS_PAGE_READ,
  JOBS_PLACE_KEY,
} from "@/lib/jobs/jobs-panel-keys"
import { useLoad } from "@/lib/hooks/use-load"
import type { StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const PAGE_API: DashboardPageApi = {
  save: saveJobsDashboardPage,
  lock: lockJobsDashboardPage,
  setCover: setJobsDashboardCover,
  message: getJobsDashboardErrorMessage,
}

const WIDGETS: WidgetStore = {
  load: loadJobsWidgets,
  save: saveJobsWidgetLayout,
  message: getJobsDashboardErrorMessage,
}

/**
 * Admin → Jobs as one three-panel dashboard (task jobs/01, Part 1; Tyler,
 * 21 Dec 2026: "create a new content type called "Jobs" using the 3 panel
 * design"), laid out piece for piece as the Events dashboard is.
 *
 * - **Left:** the site's page of blocks. Its fixed Dashboards block picks the
 *   row (Overview, Jobs, Applications, Kinds, Custom fields) and counts each
 *   one. Needs you lists what waits for an answer, and Kinds narrows Jobs to
 *   one. Its ⋮ holds General (cover, Lock the notes) and Widgets. The + adds
 *   a job.
 * - **Middle:** Overview's widgets straight on the dashboard, taking the
 *   right panel's room too; or a row's one header and table.
 * - **Right:** the record open (`?open=`). The first row opens on arrival, and
 *   the dashboard goes back to where it was.
 */
export function JobsDashboard({ loaded, search }: { loaded: JobsLoaded; search: JobsSearch }) {
  const navigate = useNavigate({ from: "/admin/jobs" })
  const router = useRouter()
  const section = jobsSectionOf(search)
  const overview = section === "overview"

  const pageRead = useLoad(loadJobsDashboardPage, getJobsDashboardErrorMessage, { remember: JOBS_PAGE_READ })
  const leftPage = pageRead.data?.page ?? null
  const setLeftPage = (next: StoredPage) => pageRead.setData((current) => (current ? { ...current, page: next } : current))

  // Every change reads the counts, Needs you and the kinds again, so a
  // pill on the left never disagrees with the list beside it.
  const setPageRead = pageRead.setData
  const countsAsked = React.useRef(0)
  const refreshCounts = React.useCallback(() => {
    const asked = ++countsAsked.current
    loadJobsCounts()
      .then((next) => {
        if (asked !== countsAsked.current) return
        setPageRead((current) => (current ? { ...current, ...next } : current))
      })
      .catch(() => undefined)
  }, [setPageRead])
  const onChanged = React.useCallback(async () => {
    // `sync` waits for the list. Without it the router reads the list behind the
    // scenes and answers at once, so a deleted record could be opened again as
    // the old list's first row. Real estate's dashboard does the same.
    await router.invalidate({ sync: true })
  }, [router])
  const firstLoad = React.useRef(loaded)
  React.useEffect(() => {
    if (loaded === firstLoad.current) return
    refreshCounts()
  }, [loaded, refreshCounts])

  const sections: JobsSections = pageRead.data?.sections ?? { hidden: [], order: [] }
  const changeSections = (next: JobsSections) => {
    const was = sections
    pageRead.setData((current) => (current ? { ...current, sections: next } : current))
    saveJobsDashboardSections(next).catch((error: unknown) => {
      pageRead.setData((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(getJobsDashboardErrorMessage(error))
    })
  }

  const widgets = useWidgetLayout(WIDGETS, null)
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  const goTo = (next: JobsSearch) => void navigate({ search: next })
  const counts = pageRead.data?.counts

  const blocks: JobsBlocks = {
    section,
    onPickSection: (next: JobsSection) => goTo(jobsSectionSearch(next)),
    hiddenSections: sections.hidden,
    sectionOrder: sections.order,
    onSectionsChange: changeSections,
    counts: {
      overview: widgets.layout ? widgetsShown(widgets.layout) : null,
      jobs: counts?.jobs ?? null,
      applications: counts?.applications ?? null,
      kinds: counts?.kinds ?? null,
      fields: counts?.fields ?? null,
    },
    needs: pageRead.data?.needs ?? null,
    onOpenNeed: (id: string) => goTo({ tab: "waiting", open: id }),
    kinds: pageRead.data?.kinds ?? [],
    activeKind: section === "jobs" ? (search.kind ?? "") : "",
    onKind: (kindId: string) =>
      goTo(
        section === "jobs"
          ? { ...search, kind: kindId || undefined, open: undefined, page: undefined }
          : { kind: kindId || undefined }
      ),
  }

  const { place, frame, setRightSpot } = useCrmFrame<JobsSection>(section)
  const props = { search, frame, onChanged }

  let middle: React.ReactNode
  if (loaded.section !== section) {
    // The address moved on and its row is still being read.
    middle = null
  } else if (loaded.section === "jobs") {
    middle = <JobsRow key="jobs" {...props} data={loaded} />
  } else if (loaded.section === "applications") {
    middle = <ApplicationsSection key="applications" {...props} data={loaded} />
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="job" {...props} data={loaded.sections} />
  } else {
    middle = widgets.layout ? (
      <JobsOverview layout={widgets.layout} onChange={widgets.change} />
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  }

  const recordLabel = place?.rightLabel || "Job"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={leftPage?.coverUrl ?? null}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            layoutKey={overview ? JOBS_OVERVIEW_LAYOUT_KEY : JOBS_DASHBOARD_LAYOUT_KEY}
            place={{
              key: JOBS_PLACE_KEY,
              search,
              ids: place?.ids ?? [],
              ready: overview || place !== null,
              section,
            }}
            showMiddleFor={`${section}|${place?.showMiddleFor ?? ""}`}
            showRightFor={place?.showRightFor}
            reopenInHeader={!overview}
            left={{
              label: "Page",
              showLabel: "Show the page",
              content: (
                <DashboardPagePanel
                  title="Jobs"
                  page={leftPage}
                  error={pageRead.error}
                  onRetry={pageRead.retry}
                  api={PAGE_API}
                  appBlocks={JOBS_APP_BLOCKS}
                  blocks={(children) => <JobsBlocksProvider value={blocks}>{children}</JobsBlocksProvider>}
                  sectionsBlock={<JobsSectionsBlock />}
                  menuState={leftMenu}
                  onPageChange={setLeftPage}
                  actions={<NewJobDropdown left />}
                  widgets={
                    <WidgetSettings
                      offer={JOBS_WIDGET_OFFER}
                      layout={widgets.layout}
                      error={widgets.error}
                      onRetry={widgets.retry}
                      onChange={widgets.change}
                    />
                  }
                />
              ),
            }}
            middle={{
              label: JOBS_SECTION_LABELS[section],
              bare: overview,
              content: (
                <div
                  className={cn(
                    "@container flex h-full min-h-0 flex-col overflow-hidden [&_td[colspan]]:whitespace-normal",
                    !overview && ["bg-card", middleGutterClassName]
                  )}
                >
                  {middle}
                </div>
              ),
            }}
            right={
              overview
                ? undefined
                : {
                    label: recordLabel,
                    showLabel: place?.rightShowLabel || `Show the ${recordLabel.toLowerCase()}`,
                    content: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
                  }
            }
          />
        </ManageWidgetsProvider>
      </RightCoverProvider>
    </div>
  )
}
