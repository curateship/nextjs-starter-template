import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { COVER_EVERYWHERE, usePageOffNotice } from "@/components/directory/dashboard-extras"
import { EventsSettings, EventsToggles } from "@/components/directory/dashboard-settings/small-settings"
import { allTab } from "@/components/directory/filled-filter"
import { FeaturedPlans } from "@/components/directory/listings-dashboard/featured-plans"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { EventsOverview } from "@/components/events/events-dashboard/events-overview"
import type { EventsLoaded } from "@/components/events/events-dashboard/load-section"
import { NewEventDropdown } from "@/components/events/events-dashboard/new-event-dropdown"
import { EventsSection as EventsRow } from "@/components/events/events-dashboard/sections/events-section"
import { FeaturedSection } from "@/components/events/events-dashboard/sections/featured-section"
import { FestivalsSection } from "@/components/events/events-dashboard/sections/festivals-section"
import { NeedsSection } from "@/components/events/events-dashboard/sections/needs-section"
import { SignUpsSection } from "@/components/events/events-dashboard/sections/signups-section"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadEventsCounts, loadEventsDashboardPage } from "@/lib/api/events/events-dashboard"
import { EVENTS_SECTIONS_NODE, EVENTS_WIDGET_OFFER } from "@/lib/events/events-dashboard-page"
import {
  EVENT_TAB_LABELS,
  EVENTS_FILTERS,
  EVENTS_PLACE_KEY,
  EVENTS_SECTION_LABELS,
  EVENTS_TABS,
  EVENTS_TABS_SHOWN,
  eventsSectionOf,
  eventsSectionSearch,
  type EventsSearch,
  type EventsSection,
  type EventsTab,
} from "@/lib/events/events-dashboard-search"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const API: DashboardApi<Awaited<ReturnType<typeof loadEventsDashboardPage>>> = {
  remember: "directory-events-page",
  load: loadEventsDashboardPage,
  counts: loadEventsCounts,
  ...dashboardDoors("events"),
}

const BLOCKS = [dashboardsBlock({ key: "eventsSections", node: EVENTS_SECTIONS_NODE, kind: "directory-events-sections" })]

/**
 * Admin → Events, drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`). The + adds an event, and the ⋮ has a
 * Plans toggle with the plans that feature one. Suggested events are the Needs
 * you tab, as on the other dashboards (Tyler's polish pick, 1 Jan 2027).
 */
export function EventsDashboard({ loaded, search }: { loaded: EventsLoaded; search: EventsSearch }) {
  const navigate = useNavigate({ from: "/admin/events" })
  const section = eventsSectionOf(search)
  const dash = useDashboard(API, { section, loaded, search, filters: EVENTS_FILTERS, filterName: "directory-events-filter" })
  const { read } = dash
  const setListSearch = useListSearchNavigate()
  const goTo = (next: EventsSearch) => void navigate({ search: next })
  /** On Events a tab keeps the search and the filters, and starts on its own sort. */
  const pickTab = (picked: EventsTab) => {
    if (picked === "featured" || picked === "needs") return goTo(eventsSectionSearch(picked, dash.recall(picked)))
    const tab = picked === "upcoming" ? undefined : picked
    if (section === "events") setListSearch({ tab, sort: undefined, direction: undefined, page: undefined })
    else goTo({ tab })
  }
  const props = { search, frame: dash.frame, onChanged: dash.onChanged }

  let middle: React.ReactNode = null
  if (loaded.section === "events") {
    middle = <EventsRow key="events" {...props} data={loaded} />
  } else if (loaded.section === "needs") {
    middle = <NeedsSection key="needs" {...props} data={loaded.page} />
  } else if (loaded.section === "festivals") {
    middle = <FestivalsSection key="festivals" {...props} data={loaded} />
  } else if (loaded.section === "signups") {
    middle = <SignUpsSection key="signups" {...props} data={loaded} />
  } else if (loaded.section === "featured") {
    middle = <FeaturedSection key="featured" {...props} data={loaded} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="event" {...props} data={loaded.sections} />
  }


  return (
    <ThreePanelDashboard
      dash={dash}
      title="Events"
      placeKey={EVENTS_PLACE_KEY}
      sectionLabel={EVENTS_SECTION_LABELS[section]}
      rows={[
        { key: "events", label: "Events", count: read?.counts.events },
        { key: "festivals", label: "Festivals", count: read?.counts.festivals },
        { key: "signups", label: "Sign-ups", count: read?.counts.signups },
        { key: "fields", label: "Fields", count: read?.counts.fields },
      ]}
      current={section === "featured" || section === "needs" ? "events" : section}
      onPick={(row, filters) => goTo({ ...eventsSectionSearch(row as EventsSection), ...filters })}
      add={<NewEventDropdown left />}
      addLabel="New event"
      settings={<EventsSettings />}
      settingsToggles={
        <>
          <FeaturedPlans kinds={["event"]} onSaved={() => void dash.onChanged()} />
          <EventsToggles />
        </>
      }
      listTabs={{
        name: "Events",
        shown: EVENTS_TABS_SHOWN,
        tabs: [
          ...EVENTS_TABS.map((tab) => ({
            key: tab,
            label: tab === "featured" || tab === "needs" ? EVENTS_SECTION_LABELS[tab] : EVENT_TAB_LABELS[tab],
            count: read?.tabs[tab],
          })),
          ...allTab(search.tab),
        ],
        onPick: (tab) => pickTab(tab as EventsTab),
      }}
      offer={EVENTS_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <EventsOverview layout={layout} onChange={onChange} />}
      recordLabel="Event"
      notice={usePageOffNotice("/events", "Events")}
    >
      {middle}
    </ThreePanelDashboard>
  )
}
