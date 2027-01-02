// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const drawn = vi.hoisted(() => ({ layoutKey: "", bare: false, right: false, panel: null as null | Record<string, unknown>, tabs: null as null | DashboardListTabs }))
vi.mock("@/components/shared/three-panels", () => ({
  middleGutterClassName: "",
  ThreePanels: ({ layoutKey, left, middle, right }: { layoutKey: string; left: { content: React.ReactNode }; middle: { bare: boolean; content: React.ReactNode }; right?: unknown }) => {
    Object.assign(drawn, { layoutKey, bare: middle.bare, right: Boolean(right) })
    return (
      <>
        {left.content}
        {middle.content}
      </>
    )
  },
}))
vi.mock("@/components/shared/three-panel/page-panel", () => ({
  DashboardPagePanel: (props: Record<string, unknown>) => {
    drawn.panel = props
    return null
  },
}))

vi.mock("@/components/shared/three-panel/list-tabs", () => ({
  ListTabsProvider: ({ value }: { value: DashboardListTabs | null }) => {
    drawn.tabs = value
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
import type { DashboardListTabs } from "@/components/shared/three-panel/list-tabs"
import { panelLayoutKey } from "@/lib/layout/panel-layout"

/** What changes in the shared frame: own widths, no count on Overview, no signal, or a list that needs no card or no record beside it. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (props: Partial<React.ComponentProps<typeof ThreePanelDashboard>> = {}, section = "trips", place: { bare: boolean; hasRight: boolean } | null = null) =>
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
            place,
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

it("draws a list on a card beside its record, unless the list says otherwise", async () => {
  const frameOf = async (section: string, place: { bare: boolean; hasRight: boolean } | null, layoutKeys?: { lists: string; overview: string }) => {
    await draw(layoutKeys ? { layoutKeys } : {}, section, place)
    return { layoutKey: drawn.layoutKey, bare: drawn.bare, right: drawn.right }
  }
  const usual = { layoutKey: panelLayoutKey.dashboards, bare: false, right: true }
  expect(await frameOf("flows", null)).toEqual(usual)
  expect(await frameOf("flows", { bare: false, hasRight: true })).toEqual(usual)
  // A flow's builder: its own panels straight on the page, then its node's panel beside them.
  expect(await frameOf("flows", { bare: true, hasRight: true })).toEqual({ ...usual, bare: true })
  expect(await frameOf("flows", { bare: true, hasRight: false })).toEqual({ layoutKey: panelLayoutKey.dashboardsOverview, bare: true, right: false })
  expect(await frameOf("overview", null)).toEqual({ layoutKey: panelLayoutKey.dashboardsOverview, bare: true, right: false })
  // With widths of its own, a list with no record beside it takes Overview's.
  const own = { lists: "own-1", overview: "own-overview-1" }
  expect(await frameOf("flows", { bare: true, hasRight: false }, own)).toEqual({ layoutKey: "own-overview-1", bare: true, right: false })
})

it("keeps the dragged tabs of every row, when more than one row has tabs", async () => {
  const saved: unknown[] = []
  const dash = {
    section: "trips",
    showing: true,
    search: {},
    api: { page: {} },
    read: { page: { coverUrl: null }, sections: { hidden: [], order: [], tabs: ["sounds", "backgrounds", "past", "open"] } },
    widgets: { layout: null, error: null, change: () => undefined, retry: () => undefined },
    menu: { openAt: () => undefined },
    place: null,
    changeSections: (change: unknown) => saved.push(change),
    setRightSpot: () => undefined,
    recall: () => ({}),
  } as never
  const tabs = ["open", "past"].map((key) => ({ key, label: key }))
  await draw({ dash, listTabs: { name: "Trips", tabs, shown: 2, onPick: () => undefined } })
  expect(drawn.tabs!.tabs.map((tab) => tab.key)).toEqual(["past", "open"])
  drawn.tabs!.onReorder!(["open", "past"])
  expect(saved).toEqual([{ tabs: ["sounds", "backgrounds", "open", "past"] }])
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
