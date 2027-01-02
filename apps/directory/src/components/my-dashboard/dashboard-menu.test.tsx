// @vitest-environment jsdom
import { act } from "react"
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router"
import { HouseIcon } from "lucide-react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { DashboardColumns, type MenuEntry } from "@/components/my-dashboard/dashboard-menu"

/** On the real router, whose links mark themselves as open. A stand-in link hid that Overview was marked on every page. */

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal("scrollTo", () => {})
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function openAt(path: string) {
  const entries: MenuEntry[] = [
    { label: "Overview", to: "/my", icon: HouseIcon },
    { label: "Saved", to: "/my/saved", icon: HouseIcon },
    { label: "Profile", to: "/my/profile", icon: HouseIcon },
  ]
  const frame = () => (
    <DashboardColumns label="Your account" entries={entries}>
      {null}
    </DashboardColumns>
  )
  const router = createRouter({
    routeTree: createRootRoute({ component: frame, notFoundComponent: () => null }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  await act(async () => root.render(<RouterProvider router={router as never} />))
  return [...host.querySelectorAll('[aria-current="page"]')].map((link) => link.textContent)
}

it.each([
  ["/my", ["Overview"]],
  ["/my/profile", ["Profile"]],
  ["/my/profile?account=billing", ["Profile"]],
  ["/my/saved/", ["Saved"]],
  // A page with no entry of its own, such as Help before one is written.
  ["/my/help", []],
])("at %s marks only its own entry", async (path, marked) => {
  expect(await openAt(path)).toEqual(marked)
})
