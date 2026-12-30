import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { DashboardPagePanel, type DashboardPageApi } from "@/components/directory/listings-dashboard/dashboard-page-panel"
import type { TrackerLoaded } from "@/components/city-tracker/tracker-dashboard/load-section"
import { NewPlaceDropdown } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import {
  TRACKER_APP_BLOCKS,
  TrackerBlocksProvider,
  TrackerSectionsBlock,
  type TrackerBlocks,
} from "@/components/city-tracker/tracker-dashboard/tracker-blocks"
import { TrackerOverview } from "@/components/city-tracker/tracker-dashboard/tracker-overview"
import { KindsSection } from "@/components/city-tracker/tracker-dashboard/sections/kinds-section"
import { PlacesSection } from "@/components/city-tracker/tracker-dashboard/sections/places-section"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { PickGroup, RowButton } from "@/components/shared/notes/pick-rows"
import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { widgetsShown } from "@/lib/admin-dashboard/overview-widgets"
import {
  getTrackerDashboardErrorMessage,
  loadTrackerCounts,
  loadTrackerDashboardPage,
  loadTrackerWidgets,
  lockTrackerDashboardPage,
  saveTrackerDashboardPage,
  saveTrackerDashboardSections,
  saveTrackerWidgetLayout,
  setTrackerDashboardCover,
  type TrackerSections,
} from "@/lib/api/city-tracker/tracker-dashboard"
import { TRACKER_WIDGET_OFFER } from "@/lib/city-tracker/tracker-dashboard-page"
import {
  TRACKER_SECTION_LABELS,
  trackerSectionOf,
  trackerSectionSearch,
  type TrackerSearch,
  type TrackerSection,
} from "@/lib/city-tracker/tracker-dashboard-search"
import {
  TRACKER_DASHBOARD_LAYOUT_KEY,
  TRACKER_OVERVIEW_LAYOUT_KEY,
  TRACKER_PAGE_READ,
  TRACKER_PLACE_KEY,
} from "@/lib/city-tracker/tracker-panel-keys"
import { useLoad } from "@/lib/hooks/use-load"
import type { StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const PAGE_API: DashboardPageApi = {
  save: saveTrackerDashboardPage,
  lock: lockTrackerDashboardPage,
  setCover: setTrackerDashboardCover,
  message: getTrackerDashboardErrorMessage,
}

const WIDGETS: WidgetStore = {
  load: loadTrackerWidgets,
  save: saveTrackerWidgetLayout,
  message: getTrackerDashboardErrorMessage,
}

/**
 * Admin → City tracker as one three-panel dashboard (task city-tracker/01, Part 1), laid
 * out piece for piece as the People dashboard is.
 *
 * - **Left:** the site's page of blocks. Its fixed Dashboards block picks the
 *   row (Overview, Places, Custom fields) and counts each one. The + adds a
 *   place. The ⋮ holds Kinds, the cover, Lock the notes and Widgets.
 * - **Middle:** Overview's widgets straight on the dashboard, taking the
 *   right panel's room too; or a row's one header and table. Places has its
 *   four tabs in that header.
 * - **Right:** the record open (`?open=`). The first row opens on arrival, and
 *   the dashboard goes back to where it was.
 */
export function TrackerDashboard({ loaded, search }: { loaded: TrackerLoaded; search: TrackerSearch }) {
  const navigate = useNavigate({ from: "/admin/city-tracker" })
  const router = useRouter()
  const section = trackerSectionOf(search)
  const overview = section === "overview"

  const pageRead = useLoad(loadTrackerDashboardPage, getTrackerDashboardErrorMessage, { remember: TRACKER_PAGE_READ })
  const leftPage = pageRead.data?.page ?? null
  const setLeftPage = (next: StoredPage) => pageRead.setData((current) => (current ? { ...current, page: next } : current))

  // Every change reads the counts again, so a pill on the left never
  // disagrees with the list beside it.
  const setPageRead = pageRead.setData
  const countsAsked = React.useRef(0)
  const refreshCounts = React.useCallback(() => {
    const asked = ++countsAsked.current
    loadTrackerCounts()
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

  const sections: TrackerSections = pageRead.data?.sections ?? { hidden: [], order: [] }
  const changeSections = (next: TrackerSections) => {
    const was = sections
    pageRead.setData((current) => (current ? { ...current, sections: next } : current))
    saveTrackerDashboardSections(next).catch((error: unknown) => {
      pageRead.setData((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(getTrackerDashboardErrorMessage(error))
    })
  }

  const widgets = useWidgetLayout(WIDGETS, null)
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  const goTo = (next: TrackerSearch) => void navigate({ search: next })
  const counts = pageRead.data?.counts

  const blocks: TrackerBlocks = {
    section,
    onPickSection: (next) => goTo(trackerSectionSearch(next)),
    hiddenSections: sections.hidden,
    sectionOrder: sections.order,
    onSectionsChange: (next) => changeSections(next),
    counts: {
      overview: widgets.layout ? widgetsShown(widgets.layout) : null,
      places: counts?.places ?? null,
      fields: counts?.fields ?? null,
    },
  }

  const { place, frame, setRightSpot } = useCrmFrame<TrackerSection>(section)
  const props = { search, frame, onChanged }

  let middle: React.ReactNode
  if (loaded.section !== section) {
    // The address moved on and its row is still being read.
    middle = null
  } else if (loaded.section === "places") {
    middle = <PlacesSection key="places" {...props} data={loaded} />
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="tracker" {...props} data={loaded.sections} audience={{ key: "kinds", options: loaded.kinds }} />
  } else {
    middle = widgets.layout ? (
      <TrackerOverview layout={widgets.layout} onChange={widgets.change} />
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  }

  const recordLabel = place?.rightLabel || "Place"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={leftPage?.coverUrl ?? null}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            layoutKey={overview ? TRACKER_OVERVIEW_LAYOUT_KEY : TRACKER_DASHBOARD_LAYOUT_KEY}
            place={{
              key: TRACKER_PLACE_KEY,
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
                  title="City tracker"
                  page={leftPage}
                  error={pageRead.error}
                  onRetry={pageRead.retry}
                  api={PAGE_API}
                  appBlocks={TRACKER_APP_BLOCKS}
                  blocks={(children) => <TrackerBlocksProvider value={blocks}>{children}</TrackerBlocksProvider>}
                  sectionsBlock={<TrackerSectionsBlock />}
                  menuState={leftMenu}
                  onPageChange={setLeftPage}
                  actions={<NewPlaceDropdown left />}
                  general={
                    <PickGroup title="City tracker">
                      <RowButton
                        label="Kinds"
                        value={pageRead.data ? pageRead.data.kinds.toLocaleString() : ""}
                        open={section === "kinds"}
                        onClick={() => {
                          leftMenu.onOpenChange(false)
                          goTo(trackerSectionSearch("kinds"))
                        }}
                      />
                    </PickGroup>
                  }
                  widgets={
                    <WidgetSettings
                      offer={TRACKER_WIDGET_OFFER}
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
              label: TRACKER_SECTION_LABELS[section],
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
