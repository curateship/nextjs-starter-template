import * as React from "react"
import { createFileRoute } from "@tanstack/react-router"

import { routeErrorComponent } from "@/components/shell/route-error"
import { ArrangedTravel } from "@/components/travel/arranged-travel"
import { TripWorkspace } from "@/components/travel/trip-workspace"
import { readOpenTrip } from "@/components/travel/use-caught-up"
import { useHeldNotes } from "@/components/travel/use-held-notes"
import { useMissingKeyNames } from "@/components/travel/use-is-admin"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { pageTitleHead } from "@/lib/travel/page-title"
import { readTripSearch, type TripSearch } from "@/lib/travel/trip-search"

/** One trip: details, the days as a board, and the open activity, side by side. */
export const Route = createFileRoute("/_authenticated/trips/$tripId")({
  validateSearch: readTripSearch,
  // Opening an activity or switching the view must not reload the trip under it.
  loaderDeps: () => ({}),
  // "stay" is the read after a change made on the open trip, which keeps his places unless they may have changed.
  loader: ({ params, cause }) => readOpenTrip(params.tripId, { tripOnly: cause === "stay" }),
  head: ({ loaderData, matches }) => pageTitleHead(loaderData?.page.trip.name ?? "Trip", matches),
  component: TripRoute,
  errorComponent: routeErrorComponent(getTravelErrorMessage),
})

function TripRoute() {
  useMissingKeyNames()
  useHeldNotes()
  const loaded = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearch = React.useCallback(
    (patch: Partial<TripSearch>, { history = false }: { history?: boolean } = {}) =>
      void navigate({
        replace: !history,
        search: (previous) => {
          const next: Record<string, unknown> = { ...previous, ...patch }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          return next as TripSearch
        },
      }),
    [navigate]
  )
  return (
    <ArrangedTravel>
      <TripWorkspace key={loaded.page.trip.id} loaded={loaded} search={search} onSearch={onSearch} />
    </ArrangedTravel>
  )
}
