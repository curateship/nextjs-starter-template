import { createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router"
import { describe, expect, it } from "vitest"

import { readTripsSearch, sectionOf } from "@/lib/travel/trips-search"

/** What the dashboard is handed for an address, by the router itself. */
function searchAt(address: string) {
  const root = createRootRoute()
  const trips = createRoute({ getParentRoute: () => root, path: "/trips", validateSearch: readTripsSearch })
  const router = createRouter({
    routeTree: root.addChildren([trips]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })
  return router.matchRoutes(router.latestLocation).at(-1)!.search as ReturnType<typeof readTripsSearch>
}

describe("the Trips dashboard's address", () => {
  it("opens the section and filters it names", () => {
    expect(searchAt("/trips?section=places&tab=been&group=country&open=a")).toEqual({
      section: "places",
      tab: "been",
      group: "country",
      open: "a",
    })
  })

  it("falls back to the defaults for words it doesn't know, such as a link pasted with its full stop", () => {
    const search = searchAt("/trips?section=overview.&tab=been.&group=country.&show=year")
    expect(search).toEqual({})
    expect(sectionOf(search)).toBe("trips")
  })
})
