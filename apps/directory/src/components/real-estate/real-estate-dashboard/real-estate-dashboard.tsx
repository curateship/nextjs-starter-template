import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { DashboardPagePanel, type DashboardPageApi } from "@/components/directory/listings-dashboard/dashboard-page-panel"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import type { RealEstateLoaded } from "@/components/real-estate/real-estate-dashboard/load-section"
import { NewRealEstateDropdown } from "@/components/real-estate/real-estate-dashboard/new-real-estate-dropdown"
import {
  REAL_ESTATE_APP_BLOCKS,
  RealEstateBlocksProvider,
  RealEstateSectionsBlock,
  type RealEstateBlocks,
} from "@/components/real-estate/real-estate-dashboard/real-estate-blocks"
import { RealEstateOverview } from "@/components/real-estate/real-estate-dashboard/real-estate-overview"
import { EnquiriesSection } from "@/components/real-estate/real-estate-dashboard/sections/enquiries-section"
import { KindsSection } from "@/components/real-estate/real-estate-dashboard/sections/kinds-section"
import { RealEstateListSection } from "@/components/real-estate/real-estate-dashboard/sections/real-estate-list-section"
import { RentalApplicationsSection } from "@/components/real-estate/real-estate-dashboard/sections/rental-applications-section"
import { FeaturedPropertiesSection } from "@/components/real-estate/real-estate-dashboard/sections/featured-properties-section"
import { ViewingsSection } from "@/components/real-estate/real-estate-dashboard/sections/viewings-section"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { widgetsShown } from "@/lib/admin-dashboard/overview-widgets"
import {
  getRealEstateDashboardErrorMessage,
  loadRealEstateCounts,
  loadRealEstateDashboardPage,
  loadRealEstateWidgets,
  lockRealEstateDashboardPage,
  saveRealEstateDashboardPage,
  saveRealEstateDashboardSections,
  saveRealEstateWidgetLayout,
  setRealEstateDashboardCover,
  type RealEstateSections,
} from "@/lib/api/real-estate/real-estate-dashboard"
import { useLoad } from "@/lib/hooks/use-load"
import type { StoredPage } from "@/lib/notes/page-body"
import { REAL_ESTATE_WIDGET_OFFER } from "@/lib/real-estate/real-estate-dashboard-page"
import {
  REAL_ESTATE_SECTION_LABELS,
  realEstateSectionOf,
  realEstateSectionSearch,
  type RealEstateSearch,
  type RealEstateSection,
} from "@/lib/real-estate/real-estate-dashboard-search"
import {
  REAL_ESTATE_DASHBOARD_LAYOUT_KEY,
  REAL_ESTATE_OVERVIEW_LAYOUT_KEY,
  REAL_ESTATE_PAGE_READ,
  REAL_ESTATE_PLACE_KEY,
} from "@/lib/real-estate/real-estate-panel-keys"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const PAGE_API: DashboardPageApi = {
  save: saveRealEstateDashboardPage,
  lock: lockRealEstateDashboardPage,
  setCover: setRealEstateDashboardCover,
  message: getRealEstateDashboardErrorMessage,
}

const WIDGETS: WidgetStore = {
  load: loadRealEstateWidgets,
  save: saveRealEstateWidgetLayout,
  message: getRealEstateDashboardErrorMessage,
}

/**
 * Admin → Real estate as one three-panel dashboard (task real-estate/01, Part
 * 1; Tyler, 22 Dec 2026: "I want a new content type for real estates", "we
 * need to use the 3 panel design patterns"), laid out piece for piece as the
 * Jobs dashboard is.
 *
 * - **Left:** the site's page of blocks. Its fixed Dashboards block picks the
 *   row (Overview, Properties, Enquiries, Viewings, Rental applications,
 *   Kinds, Custom fields) and counts each one.
 *   Needs you lists what waits for an answer, and Kinds narrows Properties
 *   to one. Its ⋮ holds General (cover, Lock the notes) and Widgets. The +
 *   adds a property.
 * - **Middle:** Overview's widgets straight on the dashboard, taking the
 *   right panel's room too; or a row's one header and table.
 * - **Right:** the record open (`?open=`). The first row opens on arrival, and
 *   the dashboard goes back to where it was.
 */
export function RealEstateDashboard({ loaded, search }: { loaded: RealEstateLoaded; search: RealEstateSearch }) {
  const navigate = useNavigate({ from: "/admin/real-estate" })
  const router = useRouter()
  const section = realEstateSectionOf(search)
  const overview = section === "overview"

  const pageRead = useLoad(loadRealEstateDashboardPage, getRealEstateDashboardErrorMessage, { remember: REAL_ESTATE_PAGE_READ })
  const leftPage = pageRead.data?.page ?? null
  const setLeftPage = (next: StoredPage) => pageRead.setData((current) => (current ? { ...current, page: next } : current))

  // Every change reads the counts, Needs you and the kinds again, so a
  // pill on the left never disagrees with the list beside it.
  const setPageRead = pageRead.setData
  const countsAsked = React.useRef(0)
  const refreshCounts = React.useCallback(() => {
    const asked = ++countsAsked.current
    loadRealEstateCounts()
      .then((next) => {
        if (asked !== countsAsked.current) return
        setPageRead((current) => (current ? { ...current, ...next } : current))
      })
      .catch(() => undefined)
  }, [setPageRead])
  const onChanged = React.useCallback(async () => {
    // `sync` waits for the list. Without it the router reads a list it already
    // has behind the scenes and answers at once, so whatever ran next still saw
    // the old rows: a deleted property was opened again as the list's first row.
    await router.invalidate({ sync: true })
  }, [router])
  const firstLoad = React.useRef(loaded)
  React.useEffect(() => {
    if (loaded === firstLoad.current) return
    refreshCounts()
  }, [loaded, refreshCounts])

  const sections: RealEstateSections = pageRead.data?.sections ?? { hidden: [], order: [] }
  const changeSections = (next: RealEstateSections) => {
    const was = sections
    pageRead.setData((current) => (current ? { ...current, sections: next } : current))
    saveRealEstateDashboardSections(next).catch((error: unknown) => {
      pageRead.setData((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(getRealEstateDashboardErrorMessage(error))
    })
  }

  const widgets = useWidgetLayout(WIDGETS, null)
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  const goTo = (next: RealEstateSearch) => void navigate({ search: next })
  const counts = pageRead.data?.counts

  const blocks: RealEstateBlocks = {
    section,
    onPickSection: (next: RealEstateSection) => goTo(realEstateSectionSearch(next)),
    hiddenSections: sections.hidden,
    sectionOrder: sections.order,
    onSectionsChange: changeSections,
    counts: {
      overview: widgets.layout ? widgetsShown(widgets.layout) : null,
      properties: counts?.properties ?? null,
      enquiries: counts?.enquiries ?? null,
      viewings: counts?.viewings ?? null,
      applications: counts?.applications ?? null,
      featured: counts?.featured ?? null,
      kinds: counts?.kinds ?? null,
      fields: counts?.fields ?? null,
    },
    needs: pageRead.data?.needs ?? null,
    onOpenNeed: (row) =>
      row.report
        ? void navigate({ to: "/admin/listings", search: { section: "reports", open: row.id } })
        : goTo({ tab: "waiting", open: row.id }),
    pageOff: pageRead.data?.pageOff ?? false,
    onOpenPageSwitch: () =>
      void navigate({ to: "/admin/dashboard", search: { tab: "pages", group: "system", open: "/real-estate" } }),
    kinds: pageRead.data?.kinds ?? [],
    activeKind: section === "properties" ? (search.kind ?? "") : "",
    onKind: (kindId: string) =>
      goTo(
        section === "properties"
          ? { ...search, kind: kindId || undefined, open: undefined, page: undefined }
          : { kind: kindId || undefined }
      ),
  }

  const { place, frame, setRightSpot } = useCrmFrame<RealEstateSection>(section)
  const props = { search, frame, onChanged }

  let middle: React.ReactNode
  if (loaded.section !== section) {
    // The address moved on and its row is still being read.
    middle = null
  } else if (loaded.section === "properties") {
    middle = <RealEstateListSection key="properties" {...props} data={loaded} />
  } else if (loaded.section === "enquiries") {
    middle = <EnquiriesSection key="enquiries" {...props} data={loaded} />
  } else if (loaded.section === "viewings") {
    middle = <ViewingsSection key="viewings" {...props} data={loaded} />
  } else if (loaded.section === "applications") {
    middle = <RentalApplicationsSection key="applications" {...props} data={loaded} />
  } else if (loaded.section === "featured") {
    middle = <FeaturedPropertiesSection key="featured" {...props} data={loaded} />
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="property" {...props} data={loaded.sections} />
  } else {
    middle = widgets.layout ? (
      <RealEstateOverview layout={widgets.layout} onChange={widgets.change} />
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  }

  const recordLabel = place?.rightLabel || "Property"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={leftPage?.coverUrl ?? null}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            layoutKey={overview ? REAL_ESTATE_OVERVIEW_LAYOUT_KEY : REAL_ESTATE_DASHBOARD_LAYOUT_KEY}
            place={{
              key: REAL_ESTATE_PLACE_KEY,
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
                  title="Real estate"
                  page={leftPage}
                  error={pageRead.error}
                  onRetry={pageRead.retry}
                  api={PAGE_API}
                  appBlocks={REAL_ESTATE_APP_BLOCKS}
                  blocks={(children) => <RealEstateBlocksProvider value={blocks}>{children}</RealEstateBlocksProvider>}
                  sectionsBlock={<RealEstateSectionsBlock />}
                  menuState={leftMenu}
                  onPageChange={setLeftPage}
                  actions={<NewRealEstateDropdown left />}
                  widgets={
                    <WidgetSettings
                      offer={REAL_ESTATE_WIDGET_OFFER}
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
              label: REAL_ESTATE_SECTION_LABELS[section],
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
