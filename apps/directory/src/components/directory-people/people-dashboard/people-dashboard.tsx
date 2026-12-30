import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { DashboardPagePanel, type DashboardPageApi } from "@/components/directory/listings-dashboard/dashboard-page-panel"
import type { PeopleLoaded } from "@/components/directory-people/people-dashboard/load-section"
import { NewPersonDropdown } from "@/components/directory-people/people-dashboard/new-person-dropdown"
import {
  PEOPLE_APP_BLOCKS,
  PeopleBlocksProvider,
  PeopleSectionsBlock,
  type PeopleBlocks,
} from "@/components/directory-people/people-dashboard/people-blocks"
import { PeopleOverview } from "@/components/directory-people/people-dashboard/people-overview"
import { PeopleTabsProvider } from "@/components/directory-people/people-dashboard/people-tabs"
import { FeaturedPeopleSection } from "@/components/directory-people/people-dashboard/sections/featured-people-section"
import { InvitationsSection } from "@/components/directory-people/people-dashboard/sections/invitations-section"
import { PeopleSection as PeopleRowSection } from "@/components/directory-people/people-dashboard/sections/people-section"
import { PersonClaimsSection } from "@/components/directory-people/people-dashboard/sections/person-claims-section"
import { RolesSection } from "@/components/directory-people/people-dashboard/sections/roles-section"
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
  getPeopleDashboardErrorMessage,
  loadPeopleCounts,
  loadPeopleDashboardPage,
  loadPeopleWidgets,
  lockPeopleDashboardPage,
  savePeopleDashboardPage,
  savePeopleDashboardSections,
  savePeopleWidgetLayout,
  setPeopleDashboardCover,
  type PeopleSections,
} from "@/lib/api/directory-people/people-dashboard"
import { PEOPLE_WIDGET_OFFER } from "@/lib/directory-people/people-dashboard-page"
import {
  PEOPLE_SECTION_LABELS,
  peopleSectionOf,
  peopleSectionSearch,
  peopleTabOrder,
  peopleTabSearch,
  type PeopleSearch,
  type PeopleSection,
} from "@/lib/directory-people/people-dashboard-search"
import {
  PEOPLE_DASHBOARD_LAYOUT_KEY,
  PEOPLE_OVERVIEW_LAYOUT_KEY,
  PEOPLE_PAGE_READ,
  PEOPLE_PLACE_KEY,
} from "@/lib/directory-people/people-panel-keys"
import { useLoad } from "@/lib/hooks/use-load"
import type { StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const PAGE_API: DashboardPageApi = {
  save: savePeopleDashboardPage,
  lock: lockPeopleDashboardPage,
  setCover: setPeopleDashboardCover,
  message: getPeopleDashboardErrorMessage,
}

const WIDGETS: WidgetStore = {
  load: loadPeopleWidgets,
  save: savePeopleWidgetLayout,
  message: getPeopleDashboardErrorMessage,
}

/**
 * Admin → People as one three-panel dashboard (task people/01, Part 1), laid
 * out piece for piece as the Jobs dashboard is.
 *
 * - **Left:** the site's page of blocks. Its fixed Dashboards block picks the
 *   row (Overview, People, Custom fields) and counts each one. The + adds a
 *   person. The ⋮ holds Roles, the cover, Lock the notes and Widgets.
 * - **Middle:** Overview's widgets straight on the dashboard, taking the
 *   right panel's room too; or a row's one header and table. People's header
 *   has its tabs, and a ⋮ with all eight lists, dragged into order.
 * - **Right:** the record open (`?open=`). The first row opens on arrival, and
 *   the dashboard goes back to where it was.
 */
export function PeopleDashboard({ loaded, search }: { loaded: PeopleLoaded; search: PeopleSearch }) {
  const navigate = useNavigate({ from: "/admin/people" })
  const router = useRouter()
  const section = peopleSectionOf(search)
  const overview = section === "overview"

  const pageRead = useLoad(loadPeopleDashboardPage, getPeopleDashboardErrorMessage, { remember: PEOPLE_PAGE_READ })
  const leftPage = pageRead.data?.page ?? null
  const setLeftPage = (next: StoredPage) => pageRead.setData((current) => (current ? { ...current, page: next } : current))

  // Every change reads the counts again, so a pill on the left never
  // disagrees with the list beside it.
  const setPageRead = pageRead.setData
  const countsAsked = React.useRef(0)
  const refreshCounts = React.useCallback(() => {
    const asked = ++countsAsked.current
    loadPeopleCounts()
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

  const sections: PeopleSections = pageRead.data?.sections ?? { hidden: [], order: [], tabs: [] }
  const changeSections = (next: PeopleSections) => {
    const was = sections
    pageRead.setData((current) => (current ? { ...current, sections: next } : current))
    savePeopleDashboardSections(next).catch((error: unknown) => {
      pageRead.setData((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(getPeopleDashboardErrorMessage(error))
    })
  }

  const widgets = useWidgetLayout(WIDGETS, null)
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  const goTo = (next: PeopleSearch) => void navigate({ search: next })
  const counts = pageRead.data?.counts

  const blocks: PeopleBlocks = {
    section,
    onPickSection: (next) => goTo(peopleSectionSearch(next)),
    hiddenSections: sections.hidden,
    sectionOrder: sections.order,
    onSectionsChange: (next) => changeSections({ ...sections, ...next }),
    counts: {
      overview: widgets.layout ? widgetsShown(widgets.layout) : null,
      people: counts?.people ?? null,
      fields: counts?.fields ?? null,
    },
  }

  const { place, frame, setRightSpot } = useCrmFrame<PeopleSection>(section)
  const props = { search, frame, onChanged }

  let middle: React.ReactNode
  if (loaded.section !== section) {
    // The address moved on and its row is still being read.
    middle = null
  } else if (loaded.section === "people") {
    middle = <PeopleRowSection key="people" {...props} data={loaded} />
  } else if (loaded.section === "claims") {
    middle = <PersonClaimsSection key="claims" {...props} data={loaded.page} />
  } else if (loaded.section === "invitations") {
    middle = <InvitationsSection key="invitations" {...props} data={loaded.page} />
  } else if (loaded.section === "featured") {
    middle = <FeaturedPeopleSection key="featured" {...props} data={loaded.page} />
  } else if (loaded.section === "roles") {
    middle = <RolesSection key="roles" {...props} data={loaded.roles} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="person" {...props} data={loaded.sections} audience={{ key: "roles", options: loaded.roles }} />
  } else {
    middle = widgets.layout ? (
      <PeopleOverview layout={widgets.layout} onChange={widgets.change} />
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  }

  const recordLabel = place?.rightLabel || "Person"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={leftPage?.coverUrl ?? null}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            layoutKey={overview ? PEOPLE_OVERVIEW_LAYOUT_KEY : PEOPLE_DASHBOARD_LAYOUT_KEY}
            place={{
              key: PEOPLE_PLACE_KEY,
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
                  title="People"
                  page={leftPage}
                  error={pageRead.error}
                  onRetry={pageRead.retry}
                  api={PAGE_API}
                  appBlocks={PEOPLE_APP_BLOCKS}
                  blocks={(children) => <PeopleBlocksProvider value={blocks}>{children}</PeopleBlocksProvider>}
                  sectionsBlock={<PeopleSectionsBlock />}
                  menuState={leftMenu}
                  onPageChange={setLeftPage}
                  actions={<NewPersonDropdown left />}
                  general={
                    <PickGroup title="People">
                      <RowButton
                        label="Roles"
                        value={pageRead.data ? pageRead.data.roles.toLocaleString() : ""}
                        open={section === "roles"}
                        onClick={() => {
                          leftMenu.onOpenChange(false)
                          goTo(peopleSectionSearch("roles"))
                        }}
                      />
                    </PickGroup>
                  }
                  widgets={
                    <WidgetSettings
                      offer={PEOPLE_WIDGET_OFFER}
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
              label: PEOPLE_SECTION_LABELS[section],
              bare: overview,
              content: (
                <div
                  className={cn(
                    "@container flex h-full min-h-0 flex-col overflow-hidden [&_td[colspan]]:whitespace-normal",
                    !overview && ["bg-card", middleGutterClassName]
                  )}
                >
                  <PeopleTabsProvider
                    value={{
                      counts: pageRead.data?.tabs ?? null,
                      order: peopleTabOrder(sections.tabs),
                      // Not before the site's saved rows are read: saving then
                      // would write empty lists over them.
                      onReorder: pageRead.data ? (order) => changeSections({ ...sections, tabs: order }) : undefined,
                      onPick: (tab) => goTo(peopleTabSearch(tab)),
                    }}
                  >
                    {middle}
                  </PeopleTabsProvider>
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
