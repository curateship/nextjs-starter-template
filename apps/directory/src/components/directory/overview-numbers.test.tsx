// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

const navigate = vi.hoisted(() => vi.fn())
const reads = vi.hoisted(() => ({
  listings: { revenue: [{ currency: "usd", amount: 12000, purchases: 3 }, { currency: "cad", amount: 5000, purchases: 1 }], running: 4, plansOffered: 2, plans: 3, mostSaved: [], sends: [] },
  events: { comingThisWeek: 1200, signUpsThisWeek: 5, waitingSuggestions: 0, mostViewed: [], filling: [] },
}))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => navigate }))
vi.mock("@/lib/api/directory/listings-dashboard", () => ({ loadListingsOverview: async () => reads.listings, getListingsDashboardErrorMessage: String }))
vi.mock("@/lib/api/events/events-dashboard", () => ({ loadEventsOverview: async () => reads.events, getEventsDashboardErrorMessage: String }))
vi.mock("@/components/shared/widgets/widget-card", () => ({ WidgetCard: ({ children }: { children: React.ReactNode }) => <section>{children}</section> }))
vi.mock("@/components/shared/widgets/widget-menus", () => ({ WidgetMenu: () => null }))
vi.mock("@/components/shared/widgets/widget-grid", () => ({
  WidgetGrid: ({ offer, drawWidget }: { offer: { choices: readonly { id: string }[] }; drawWidget: (id: string) => React.ReactNode }) => <>{offer.choices.map((widget) => <div key={widget.id}>{drawWidget(widget.id)}</div>)}</>,
}))

import type * as React from "react"

import { ListingsOverview } from "@/components/directory/listings-dashboard/listings-overview"
import { EventsOverview } from "@/components/events/events-dashboard/events-overview"

/** Every big number on the two Overviews opens the list it counts (task polish/21, Part 17). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

async function pressed(node: React.ReactNode) {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(node))
  const opened: [string, unknown][] = []
  for (const button of host.querySelectorAll("button")) {
    navigate.mockReset()
    await act(async () => button.click())
    opened.push([[...button.children].map((each) => each.textContent).join(" | "), navigate.mock.calls[0]?.[0]])
  }
  await act(async () => root.unmount())
  host.remove()
  return opened
}

it("opens the row each Listings number counts", async () => {
  expect(await pressed(<ListingsOverview layout={{} as never} onChange={vi.fn()} />)).toEqual([
    [expect.stringContaining("From 3 purchases"), { to: "/admin/listings", search: { section: "placements" } }],
    [expect.stringContaining("From 1 purchase"), { to: "/admin/listings", search: { section: "placements" } }],
    ["4 | Featured placements running now", { to: "/admin/listings", search: { section: "placements" } }],
    ["2 | 2 of 3 plans on sale.", { to: "/admin/listings", search: { section: "overview", menu: "plans" } }],
  ])
})

it("opens the row each Events number counts", async () => {
  expect(await pressed(<EventsOverview layout={{} as never} onChange={vi.fn()} />)).toEqual([
    ["1,200 | Published events today or in the next six days", { to: "/admin/events", search: {} }],
    ["5 | People who signed up in the last seven days", { to: "/admin/events", search: { section: "signups" } }],
    ["0 | Nothing waiting in Event suggestions", { to: "/admin/event-submissions" }],
  ])
})
