// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

const navigate = vi.hoisted(() => vi.fn())
const reads = vi.hoisted(() => ({
  listings: { waiting: 3, oldestWaiting: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), viewsThisWeek: 1500, viewsWeekBefore: 1294, revenue: [{ currency: "usd", amount: 12000, purchases: 3 }, { currency: "cad", amount: 5000, purchases: 1 }], running: 4, plansOffered: 2, plans: 3, mostSaved: [{ id: "luna", title: "Café Luna", slug: "luna", saves: 1 }], sends: [] },
  events: { waiting: 0, oldestWaiting: null, viewsThisWeek: 7, viewsWeekBefore: 7, comingThisWeek: 1200, signUpsThisWeek: 5, signUpsWeekBefore: 6, mostViewed: [{ id: "old", title: "Old fair", views: 1, tab: "past" }], filling: [] },
}))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => navigate }))
vi.mock("@/lib/api/directory/listings-dashboard", () => ({ loadListingsOverview: async () => reads.listings }))
vi.mock("@/lib/api/events/events-dashboard", () => ({ loadEventsOverview: async () => reads.events }))
vi.mock("@/lib/api/directory/dashboard-pages", () => ({ getDashboardErrorMessage: String }))
vi.mock("@/components/shared/widgets/widget-card", () => ({ WidgetCard: ({ children }: { children: React.ReactNode }) => <section>{children}</section> }))
vi.mock("@/components/shared/widgets/widget-menus", () => ({ WidgetMenu: () => null }))
vi.mock("@/components/shared/widgets/widget-grid", () => ({
  WidgetGrid: ({ offer, drawWidget }: { offer: { choices: readonly { id: string }[] }; drawWidget: (id: string) => React.ReactNode }) => <>{offer.choices.map((widget) => <div key={widget.id}>{drawWidget(widget.id)}</div>)}</>,
}))

import type * as React from "react"

import { ListingsOverview } from "@/components/directory/listings-dashboard/listings-overview"
import { EventsOverview } from "@/components/events/events-dashboard/events-overview"

/** Every number, row and "See all" on an Overview opens what it counts or names (tasks polish/21 and polish/40). */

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

const listings = (search: object) => ({ to: "/admin/listings", search })
const events = (search: object) => ({ to: "/admin/events", search })

it("opens what each Listings card counts", async () => {
  expect(await pressed(<ListingsOverview layout={{} as never} onChange={vi.fn()} />)).toEqual([
    ["3 | Waiting for your answer. The oldest: 4 days.", listings({ section: "needs" })],
    ["1,500 | Last 7 days, up 206 on the week before", listings({ sort: "views", days: 7 })],
    [expect.stringContaining("From 3 purchases"), listings({ section: "placements", spots: "all" })],
    [expect.stringContaining("From 1 purchase"), listings({ section: "placements", spots: "all" })],
    ["4 | Featured listings running now", listings({ section: "placements" })],
    ["2 | 2 of 3 plans on sale.", listings({ section: "overview", menu: "plans" })],
    ["Café Luna | 1 save", listings({ open: "luna" })],
    ["See all", listings({ section: "saved" })],
  ])
})

it("opens what each Events card counts", async () => {
  expect(await pressed(<EventsOverview layout={{} as never} onChange={vi.fn()} />)).toEqual([
    ["0 | Nothing is waiting for your answer", { to: "/admin/event-submissions" }],
    ["7 | Last 7 days, the same as the week before", events({ sort: "views", days: 7 })],
    ["1,200 | Published events today or in the next six days", events({})],
    ["5 | Last 7 days, down 1 on the week before", events({ section: "signups" })],
    ["Old fair | 1 view", events({ open: "old", tab: "past" })],
    ["See all", events({ sort: "views", days: 30 })],
  ])
})
