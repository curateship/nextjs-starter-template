// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useTripRefresh } from "@/components/travel/use-trip-refresh"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
/** What the server holds, and the reads still on their way, each with what it read. */
let server: string
let reads: (() => void)[]
let refresh: () => Promise<void>
let router: { navigate: (to: never) => Promise<void> }

const settle = () => act(async () => await new Promise((resolve) => setTimeout(resolve, 0)))
const arrive = async () => {
  act(() => reads.shift()!())
  await settle()
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal("scrollTo", () => {})
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  server = "old"
  reads = []
  const rootRoute = createRootRoute()
  const route = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    validateSearch: (search: Record<string, unknown>) => ({ open: search.open as string | undefined }),
    loader: () => {
      const read = server
      return new Promise<string>((resolve) => reads.push(() => resolve(read)))
    },
    component: function Page() {
      refresh = useTripRefresh("/")
      return <p>{route.useLoaderData() as string}</p>
    },
  })
  const made = createRouter({ routeTree: rootRoute.addChildren([route]), history: createMemoryHistory({ initialEntries: ["/"] }) })
  router = made as never
  await act(async () => root.render(<RouterProvider router={made as never} />))
  await arrive()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

/** Starts a refresh and notes what the page shows when it says it's done. */
function ask() {
  const done: { shows: string | null } = { shows: null }
  act(() => void refresh().then(() => (done.shows = host.textContent)))
  return done
}

it("is done only once the new data has arrived", async () => {
  server = "new"
  const first = ask()
  await settle()
  expect(first.shows).toBeNull()
  await arrive()
  expect(first.shows).not.toBeNull()
  expect(host.textContent).toBe("new")
})

it("reads again for a save made while a reload was on its way, once for all of them", async () => {
  server = "first save"
  ask()
  await settle()
  server = "second save"
  const second = ask()
  const third = ask()
  await settle()
  expect(reads).toHaveLength(1)
  await arrive()
  expect(second.shows).toBeNull()
  expect(reads).toHaveLength(1)
  await arrive()
  expect(host.textContent).toBe("second save")
  expect([second.shows, third.shows]).not.toContain(null)
  expect(reads).toHaveLength(0)
  server = "third save"
  ask()
  await settle()
  await arrive()
  expect(host.textContent).toBe("third save")
})

it("still brings the new data when another card is opened meanwhile", async () => {
  server = "new"
  const first = ask()
  await settle()
  await act(async () => void router.navigate({ to: "/", search: { open: "tea" } } as never))
  while (reads.length) await arrive()
  await settle()
  expect(host.textContent).toBe("new")
  expect(first.shows).not.toBeNull()
})
