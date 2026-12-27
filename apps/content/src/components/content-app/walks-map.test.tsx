// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { WalksMap } from "@/components/content-app/walks-map"
import { SideTogglesProvider } from "@/components/shared/three-panels"
import type { ProjectRoute } from "@/lib/api/video/route"

/** What a click on each line Google drew calls, in the order the lines were drawn. */
const lines = vi.hoisted(() => ({ clicks: [] as (() => void)[] }))
vi.mock("@/lib/video/google-maps", () => ({
  loadGoogleMaps: async () => ({
    Map: class {
      fitBounds() {}
    },
    LatLngBounds: class {
      extend() {}
    },
    Polyline: class {
      setOptions() {}
      setMap() {}
      addListener(_type: string, click: () => void) {
        lines.clicks.push(click)
      }
    },
  }),
}))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  lines.clicks = []
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const ROUTES = ["harbour", "market"].map((id) => ({ videoId: id, name: id, points: [{ lat: 1, lng: 1 }] })) as unknown as ProjectRoute[]

/** Tyler, 27 Dec 2026: "the right panel should open up and not stay hidden". */
describe("a press on a walk", () => {
  async function draw(rightCollapsed: boolean) {
    const onPick = vi.fn()
    const openRight = vi.fn()
    await act(async () =>
      root.render(
        <SideTogglesProvider value={{ left: () => {}, right: openRight, leftCollapsed: false, rightCollapsed }}>
          <WalksMap routes={ROUTES} mapsKey="key" pickedId="harbour" onPick={onPick} />
        </SideTogglesProvider>
      )
    )
    const [harbour, market] = host.querySelectorAll("button")
    return { onPick, openRight, harbour, market, line: (index: number) => act(() => lines.clicks.slice(-2)[index]()) }
  }

  it("opens a shut right panel for the walk already picked, from its name and from its line", async () => {
    const { onPick, openRight, harbour, line } = await draw(true)
    act(() => harbour.click())
    expect(openRight).toHaveBeenCalledTimes(1)
    line(0)
    expect(openRight).toHaveBeenCalledTimes(2)
    expect(onPick).not.toHaveBeenCalled()
  })

  it("picks any other walk, and leaves the picked one to its editor while the panel is open", async () => {
    const shut = await draw(true)
    act(() => shut.market.click())
    expect(shut.onPick).toHaveBeenCalledWith("market")
    expect(shut.openRight).not.toHaveBeenCalled()
    const open = await draw(false)
    open.line(0)
    expect(open.onPick).toHaveBeenCalledWith("harbour")
    expect(open.openRight).not.toHaveBeenCalled()
  })
})
