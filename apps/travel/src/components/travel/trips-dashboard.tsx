import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

// The dashboard's own page folds sections too, so the old list moves before either reads it.
import "@/components/travel/old-folds"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { ActivityTypesRow } from "@/components/travel/activity-types-menu"
import { ArrangedTravel } from "@/components/travel/arranged-travel"
import { NewTrip } from "@/components/travel/new-trip"
import { NoSignalLine } from "@/components/travel/no-signal-line"
import { PlacesSection } from "@/components/travel/places-section"
import { TRIPS_APP_BLOCKS, TripsBlocksProvider, type TripsBlocks } from "@/components/travel/trips-blocks"
import { TripTagQuestions, type TagAsked } from "@/components/travel/trip-tag-questions"
import { TripsOverview } from "@/components/travel/trips-overview"
import { TripsTableSection } from "@/components/travel/trips-table-section"
import { useHeldPage } from "@/components/travel/use-held-page"
import { useTripRefresh } from "@/components/travel/use-trip-refresh"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { fillPlaceCitiesNow, fillTripCountriesNow, type TripsPage } from "@/lib/api/travel/trips"
import {
  loadTripsPage,
  loadTripsWidgets,
  lockTripsPage,
  saveTripsPage,
  saveTripsPageSections,
  saveTripsWidgetLayout,
  setTripsPageCoverPhoto,
} from "@/lib/api/travel/trips-dashboard"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { TRIPS_DASHBOARD_LAYOUT_KEY, TRIPS_OVERVIEW_LAYOUT_KEY, TRIPS_PLACE_KEY } from "@/lib/travel/panel-keys"
import { tabOf, usualCurrency } from "@/lib/travel/trips-lists"
import { sectionOf, sectionSearch, TRIPS_SECTION_LABELS, type TripsSearch, type TripsSection } from "@/lib/travel/trips-search"
import { TRIPS_WIDGET_OFFER } from "@/lib/travel/trips-widgets"

const API: DashboardApi<Awaited<ReturnType<typeof loadTripsPage>>> = {
  remember: "trips-page",
  load: loadTripsPage,
  // Nothing to read again: the trips come with the route, and Places says its own count.
  counts: async () => ({}),
  saveSections: saveTripsPageSections,
  page: { save: saveTripsPage, lock: lockTripsPage, setCover: setTripsPageCoverPhoto, message: getTravelErrorMessage },
  // Overview's layout is each person's own, kept with their Trips page.
  widgets: { load: loadTripsWidgets, save: saveTripsWidgetLayout, message: getTravelErrorMessage },
}

/** A section opens as a fresh start, so no filter is kept between visits to one. */
const NO_FILTERS: readonly (keyof TripsSearch)[] = []

const LAYOUT_KEYS = { lists: TRIPS_DASHBOARD_LAYOUT_KEY, overview: TRIPS_OVERVIEW_LAYOUT_KEY }

/**
 * The Trips dashboard (Tyler, 12 Nov 2026: "We need to consolidate and
 * reorganize the trips dashboard. It needs to be one cohesive 3 panel
 * design. The left panel can have the dashboard block that list Overview
 * widgets, trips, places"), drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`).
 *
 * - **Left:** the person's own page of blocks. Dashboards picks the section
 *   and Tags narrows Trips. The + adds a trip, or a place while Places shows.
 * - **Middle:** Overview's widgets, the Trips table or the Places list.
 * - **Right:** the trip or place picked (`?open=`).
 */
export function TripsDashboard({ page, search, userId }: { page: TripsPage; search: TripsSearch; userId: string }) {
  const navigate = useNavigate({ from: "/trips/" })
  const setListSearch = useListSearchNavigate()
  const readOnly = useTravelOffline()
  const section = sectionOf(search)
  // Every section reads from what the route already has, so the one picked always shows at once.
  const loaded = React.useMemo(() => ({ section }), [section])
  const dash = useDashboard(API, { section, loaded, search, filters: NO_FILTERS, filterName: "travel-trips-filter" })
  const held = useHeldPage(userId, dash.setPage)

  // Trips with no country looked up yet get theirs once a visit, behind the table (Travel features 8, part 1). One
  // that can't be looked up now waits for the next visit, with nothing said: a flag is a nice extra.
  const refresh = useTripRefresh("/_authenticated/trips/")
  const countriesAsked = React.useRef(false)
  React.useEffect(() => {
    if (!page.countriesDue || readOnly || countriesAsked.current) return
    countriesAsked.current = true
    fillTripCountriesNow()
      .then(({ filled }) => (filled ? refresh() : undefined))
      .catch(() => undefined)
  }, [page.countriesDue, readOnly, refresh])
  // Older places get their city recorded the same way. Nothing on the page changes, so nothing is read again.
  const citiesAsked = React.useRef(false)
  React.useEffect(() => {
    if (!page.citiesDue || readOnly || citiesAsked.current) return
    citiesAsked.current = true
    fillPlaceCitiesNow().catch(() => undefined)
  }, [page.citiesDue, readOnly])

  // Read with the page, then kept in step by Places as it adds and deletes.
  const { setCounts } = dash
  const setSavedCount = React.useCallback((savedCount: number) => setCounts({ savedCount }), [setCounts])
  // Places draws its own New place in here, since it holds the list the place goes into.
  const [placeSpot, setPlaceSpot] = React.useState<HTMLElement | null>(null)

  const goTo = (next: TripsSearch) => void navigate({ search: next })
  const tagCounts = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const trip of page.trips) {
      if (tabOf(trip) === "bin") continue
      for (const tag of trip.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }))
  }, [page.trips])

  const [tagAsked, setTagAsked] = React.useState<TagAsked | null>(null)
  const blocks: TripsBlocks = {
    tags: tagCounts,
    activeTag: section === "trips" ? (search.tag ?? "") : "",
    // On Trips the table narrows in place; anywhere else Trips opens on that tag.
    onTag: (tag: string) =>
      section === "trips" ? setListSearch({ tag: tag || undefined }) : goTo(sectionSearch("trips", { tag: tag || undefined })),
    onAskTag: readOnly ? null : setTagAsked,
  }

  const onPlaces = section === "places"
  return (
    <ArrangedTravel>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {readOnly ? <NoSignalLine /> : null}
        <ThreePanelDashboard
          dash={dash}
          title="Trips"
          placeKey={TRIPS_PLACE_KEY}
          layoutKeys={LAYOUT_KEYS}
          sectionLabel={TRIPS_SECTION_LABELS[section]}
          rows={[
            { key: "trips", label: "Trips", count: page.trips.filter((trip) => tabOf(trip) === "upcoming").length },
            { key: "places", label: "Places", count: dash.read?.savedCount },
          ]}
          // Its widgets counted beside "Trips 1" read as seven trips (Travel polish part 26).
          countOverview={false}
          onPick={(row) => goTo(sectionSearch(row as TripsSection))}
          add={onPlaces ? <span ref={setPlaceSpot} className="contents" /> : <NewTrip left usualCurrency={usualCurrency(page.trips)} />}
          addLabel={onPlaces ? "New place" : "New trip"}
          settings={<ActivityTypesRow />}
          offer={TRIPS_WIDGET_OFFER}
          appBlocks={TRIPS_APP_BLOCKS}
          blocks={(children) => <TripsBlocksProvider value={blocks}>{children}</TripsBlocksProvider>}
          overview={(layout, onChange) => <TripsOverview trips={page.trips} layout={layout} onChange={onChange} />}
          recordLabel={onPlaces ? "Place" : "Trip"}
          readOnly={readOnly}
          held={held}
        >
          {onPlaces ? (
            <PlacesSection key="places" trips={page.trips} search={search} frame={dash.frame} addSpot={placeSpot} onSavedCount={setSavedCount} />
          ) : (
            <TripsTableSection key="trips" trips={page.trips} search={search} frame={dash.frame} />
          )}
        </ThreePanelDashboard>
        <TripTagQuestions
          trips={page.trips}
          asked={tagAsked}
          activeTag={blocks.activeTag}
          onTag={blocks.onTag}
          refresh={refresh}
          onClose={() => setTagAsked(null)}
        />
      </div>
    </ArrangedTravel>
  )
}
