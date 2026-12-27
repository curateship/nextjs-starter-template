// @vitest-environment jsdom
import { act } from "react"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  type AnyRoute,
} from "@tanstack/react-router"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/lib/api/shell", () => ({ loadShellBootstrap: vi.fn() }))
vi.mock("@/components/shell/shell-layout", async () => {
  const { Outlet } = await import("@tanstack/react-router")
  return {
    ShellLayout: ({ user }: { user: { id: string } }) => (
      <div>
        Signed in as {user.id}
        <Outlet />
      </div>
    ),
  }
})
vi.mock("@/components/shell/not-found-page", () => ({
  AuthenticatedNotFound: () => null,
}))
vi.mock("@/components/account/account-dialog", () => ({
  isAccountTab: () => false,
}))

import { loadShellBootstrap } from "@/lib/api/shell"
import { Route } from "@/routes/_authenticated"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal("scrollTo", () => {})
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const signedInAs = (id: string | null) =>
  vi
    .mocked(loadShellBootstrap)
    .mockResolvedValue({ user: id ? { id, role: "member" } : null } as never)

/** The signed-in frame on a real router, with the sign-in page beside it. */
async function openSite() {
  const site = createRootRoute()
  // Typed loosely: the app's own list of routes is what gives this one its types.
  const frame = Route.update({
    id: "/_authenticated",
    getParentRoute: () => site,
  } as never) as unknown as AnyRoute
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/trips"] }),
    routeTree: site.addChildren([
      frame.addChildren([
        createRoute({ getParentRoute: () => frame, path: "/trips" }),
      ]),
      createRoute({
        getParentRoute: () => site,
        path: "/login",
        component: () => <>Sign in</>,
      }),
      createRoute({
        getParentRoute: () => site,
        path: "/pricing",
        component: () => <>Pricing</>,
      }),
    ]),
  })
  // A full page load is the browser's, which a test page doesn't have, so it is caught here.
  const loads: unknown[] = []
  const navigate = router.navigate
  router.navigate = (async (options: { reloadDocument?: boolean; href?: string }) => {
    if (options.reloadDocument) loads.push(options.href)
    else await navigate(options as never)
  }) as never
  await act(async () => root.render(<RouterProvider router={router as never} />))
  await act(async () => await router.load())
  const go = (to: string) =>
    act(async () => await router.navigate({ to } as never))
  /** The session ran out, which the next look at a signed-in page finds. */
  const sessionEnds = async () => {
    signedInAs(null)
    await act(async () => await router.invalidate({ sync: true }))
    expect(host.textContent).toBe("Sign in")
  }
  return { router, loads, go, sessionEnds }
}

it("loads the site again when somebody else signs in, and never draws their pages over the last person's", async () => {
  signedInAs("anna")
  const { loads, go, sessionEnds } = await openSite()
  expect(host.textContent).toBe("Signed in as anna")
  await sessionEnds()
  signedInAs("ben")
  await go("/trips?tab=past#top")
  expect(loads).toHaveLength(1)
  expect(loads[0]).toContain("/trips")
  expect(host.textContent).not.toContain("Signed in as")
})

it.each([
  ["at once", 0],
  ["a few minutes later", 180_000],
])("does the same when the last person had left for a public page, %s", async (_, wait) => {
  signedInAs("anna")
  const { router, loads, go } = await openSite()
  await go("/pricing")
  expect(host.textContent).toBe("Pricing")
  // Her session ran out there, where nothing asks who is signed in, and Ben's answer is slow.
  const now = Date.now()
  vi.spyOn(Date, "now").mockImplementation(() => now + wait)
  let answer = () => {}
  vi.mocked(loadShellBootstrap).mockReturnValue(
    new Promise((resolve) => {
      answer = () => resolve({ user: { id: "ben", role: "member" } } as never)
    })
  )
  let arrived: Promise<void> | undefined
  await act(async () => {
    arrived = router.navigate({ to: "/trips" } as never)
    await new Promise((done) => setTimeout(done, 20))
  })
  expect(host.textContent).toBe("Pricing")
  await act(async () => {
    answer()
    await arrived
  })
  await vi.waitFor(() => expect(loads).toEqual(["/trips"]))
  expect(host.textContent).not.toContain("Signed in as")
})

it("does the same when somebody else signs in from another tab", async () => {
  signedInAs("anna")
  const { router, loads } = await openSite()
  signedInAs("ben")
  await act(async () => await router.invalidate())
  await vi.waitFor(() => expect(loads).toEqual(["/trips"]))
})

it("keeps the page for the same person signing back in", async () => {
  signedInAs("anna")
  const { loads, go, sessionEnds } = await openSite()
  await sessionEnds()
  signedInAs("anna")
  await go("/trips")
  expect(host.textContent).toBe("Signed in as anna")
  expect(loads).toEqual([])
})
