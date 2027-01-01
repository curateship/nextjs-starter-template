import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { COVER_EVERYWHERE, usePageOffNotice } from "@/components/directory/dashboard-extras"
import { PeopleSettingRows, PeopleToggles } from "@/components/directory/dashboard-settings/small-settings"
import { allTab } from "@/components/directory/filled-filter"
import { FeaturedPlans } from "@/components/directory/listings-dashboard/featured-plans"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import type { PeopleLoaded } from "@/components/directory-people/people-dashboard/load-section"
import { NewPersonDropdown } from "@/components/directory-people/people-dashboard/new-person-dropdown"
import { PeopleOverview } from "@/components/directory-people/people-dashboard/people-overview"
import { FeaturedPeopleSection } from "@/components/directory-people/people-dashboard/sections/featured-people-section"
import { InvitationsSection } from "@/components/directory-people/people-dashboard/sections/invitations-section"
import { PeopleSection as PeopleRowSection } from "@/components/directory-people/people-dashboard/sections/people-section"
import { PersonClaimsSection } from "@/components/directory-people/people-dashboard/sections/person-claims-section"
import { PersonNeedsSection } from "@/components/directory-people/people-dashboard/sections/person-needs-section"
import { RolesSection } from "@/components/directory-people/people-dashboard/sections/roles-section"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadPeopleCounts, loadPeopleDashboardPage } from "@/lib/api/directory-people/people-dashboard"
import { PEOPLE_SECTIONS_NODE, PEOPLE_WIDGET_OFFER } from "@/lib/directory-people/people-dashboard-page"
import {
  ALL_PEOPLE_TABS,
  type AnyPeopleTab,
  isPeopleList,
  PEOPLE_FILTERS,
  PEOPLE_PLACE_KEY,
  PEOPLE_SECTION_LABELS,
  PEOPLE_TABS_SHOWN,
  peopleSectionOf,
  peopleSectionSearch,
  peopleTabSearch,
  type PeopleSearch,
  type PeopleSection,
} from "@/lib/directory-people/people-dashboard-search"
import { PEOPLE_TAB_LABELS } from "@/lib/directory-people/person-sort"

const API: DashboardApi<Awaited<ReturnType<typeof loadPeopleDashboardPage>>> = {
  remember: "directory-people-page",
  load: loadPeopleDashboardPage,
  counts: loadPeopleCounts,
  ...dashboardDoors("people"),
}

const BLOCKS = [dashboardsBlock({ key: "peopleSections", node: PEOPLE_SECTIONS_NODE, kind: "directory-people-sections" })]

/**
 * Admin → People, drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`). What is its own:
 *
 * - The + adds a person. The ⋮ has a Plans toggle with the plans people buy.
 * - People's header has its tabs, and a ⋮ with all eight lists, dragged into order.
 */
export function PeopleDashboard({ loaded, search }: { loaded: PeopleLoaded; search: PeopleSearch }) {
  const navigate = useNavigate({ from: "/admin/people" })
  const section = peopleSectionOf(search)
  const dash = useDashboard(API, { section, loaded, search, filters: PEOPLE_FILTERS, filterName: "directory-people-filter" })
  const { read } = dash
  const goTo = (next: PeopleSearch) => void navigate({ search: next })
  const props = { search, frame: dash.frame, onChanged: dash.onChanged }

  let middle: React.ReactNode = null
  if (loaded.section === "people") {
    middle =
      search.tab === "needs" || search.tab === "waiting" ? (
        <PersonNeedsSection key="needs" {...props} tab={search.tab} data={loaded} />
      ) : (
        <PeopleRowSection key="people" {...props} data={loaded} />
      )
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
  }


  return (
    <ThreePanelDashboard
      dash={dash}
      title="People"
      placeKey={PEOPLE_PLACE_KEY}
      sectionLabel={PEOPLE_SECTION_LABELS[section]}
      rows={[
        { key: "people", label: "People", count: read?.counts.people },
        { key: "roles", label: PEOPLE_SECTION_LABELS.roles, count: read?.counts.roles },
        { key: "fields", label: "Fields", count: read?.counts.fields },
      ]}
      // Everything in the ⋮ of People's header belongs under People.
      current={isPeopleList(section) ? "people" : section}
      onPick={(row, filters) => goTo({ ...peopleSectionSearch(row as PeopleSection), ...filters })}
      add={<NewPersonDropdown left />}
      addLabel="New person"
      settings={<PeopleSettingRows />}
      settingsToggles={
        <>
          <FeaturedPlans kinds={["person"]} onSaved={() => void dash.onChanged()} />
          <PeopleToggles />
        </>
      }
      listTabs={{
        name: "People",
        shown: PEOPLE_TABS_SHOWN,
        tabs: [
          ...ALL_PEOPLE_TABS.map((tab) => ({
            key: tab,
            label: isPeopleList(tab) ? PEOPLE_SECTION_LABELS[tab] : PEOPLE_TAB_LABELS[tab],
            count: read?.tabs[tab],
          })),
          ...allTab(search.tab),
        ],
        onPick: (tab) => goTo(peopleTabSearch(tab as AnyPeopleTab, section === "people" ? search.q : undefined)),
      }}
      offer={PEOPLE_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <PeopleOverview layout={layout} onChange={onChange} />}
      recordLabel="Person"
      notice={usePageOffNotice("/people", "People")}
    >
      {middle}
    </ThreePanelDashboard>
  )
}
