// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const drawn = vi.hoisted(() => ({ layoutKey: "", panel: null as null | Record<string, unknown> }))
vi.mock("@/components/shared/three-panels", () => ({
  middleGutterClassName: "",
  ThreePanels: ({ layoutKey, left }: { layoutKey: string; left: { content: React.ReactNode } }) => {
    drawn.layoutKey = layoutKey
    return <>{left.content}</>
  },
}))
vi.mock("@/components/shared/three-panel/page-panel", () => ({
  DashboardPagePanel: (props: Record<string, unknown>) => {
    drawn.panel = props
    return null
  },
}))

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ invalidate: () => undefined }),
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me" }, workspaces: { workspaces: [] } }) }),
}))

import { ThreePanelDashboard, useDashboard } from "@/components/shared/three-panel/dashboard"
import type { DashboardsBlockRows } from "@/components/shared/three-panel/dashboards-block"
import { panelLayoutKey } from "@/lib/layout/panel-layout"

/** What a dashboard that has its own widths, no count on Overview or no signal changes in the shared frame. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (props: Partial<React.ComponentProps<typeof ThreePanelDashboard>> = {}, section = "trips") =>
  act(async () =>
    root.render(
      <ThreePanelDashboard
        dash={
          {
            section,
            showing: true,
            search: {},
            api: { page: {} },
            read: { page: { coverUrl: null }, sections: { hidden: [], order: [] } },
            widgets: { layout: { top: { columns: 2, spots: ["a", "b"] }, bottom: { columns: 0, spots: [] } }, error: null, change: () => undefined, retry: () => undefined },
            menu: { openAt: () => undefined },
            place: null,
            changeSections: () => undefined,
            setRightSpot: () => undefined,
            recall: () => ({}),
          } as never
        }
        title="Trips"
        placeKey="trips-place"
        sectionLabel="Trips"
        rows={[{ key: "trips", label: "Trips", count: 1 }]}
        onPick={() => undefined}
        add={null}
        addLabel="New trip"
        offer={[] as never}
        appBlocks={[]}
        overview={() => null}
        recordLabel="Trip"
        {...props}
      >
        {null}
      </ThreePanelDashboard>
    )
  )
const block = () => drawn.panel!.dashboards as DashboardsBlockRows

it("shares one saved width, counts Overview and can be arranged, unless told otherwise", async () => {
  await draw()
  expect(drawn.layoutKey).toBe(panelLayoutKey.dashboards)
  expect(block().rows[0].count).not.toBeNull()
  expect(block().onHide && block().onReorder).toBeTruthy()
  await draw({}, "overview")
  expect(drawn.layoutKey).toBe(panelLayoutKey.dashboardsOverview)
})

it("keeps a dashboard's own widths, and leaves Overview's count out", async () => {
  const layoutKeys = { lists: "trips-1", overview: "trips-overview-1" }
  await draw({ layoutKeys, countOverview: false })
  expect(drawn.layoutKey).toBe("trips-1")
  expect(block().rows.map((row) => row.count)).toEqual([null, 1])
  await draw({ layoutKeys }, "overview")
  expect(drawn.layoutKey).toBe("trips-overview-1")
})

it("hides and moves no row while it is read only", async () => {
  await draw({ readOnly: true })
  expect(block().onHide ?? block().onReorder).toBeUndefined()
  expect(drawn.panel!.readOnly).toBe(true)
})

it("puts a count right straight away, for a list that reads itself", async () => {
  const api = {
    remember: "trips-counts-test",
    load: async () => ({ page: { coverUrl: null }, sections: { hidden: [], order: [] }, saved: 1 }),
    counts: async () => ({}),
    saveSections: async () => undefined,
    page: { message: () => "No" },
    widgets: { load: async () => null, save: async () => undefined },
  }
  const loaded = { section: "trips" }
  let dash!: ReturnType<typeof useDashboard<never, Record<string, unknown>>>
  function Held() {
    dash = useDashboard(api as never, { section: "trips", loaded, search: {}, filters: [], filterName: "trips" })
    return null
  }
  await act(async () => root.render(<Held />))
  const counted = () => dash.read as unknown as { saved: number; page: object }
  const { page } = counted()
  await act(async () => dash.setCounts({ saved: 2 } as never))
  expect(counted()).toMatchObject({ saved: 2, page })
  // The same number again draws nothing again.
  const same = dash.read
  await act(async () => dash.setCounts({ saved: 2 } as never))
  expect(dash.read).toBe(same)
})
