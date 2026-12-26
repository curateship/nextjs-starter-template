// @vitest-environment jsdom

import { SparklesIcon, TrendingUpIcon } from "lucide-react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))
vi.mock("@/lib/api/admin-dashboard", () => ({
  getAdminErrorMessage: (error: unknown) => String(error),
  loadOverviewWidgets: vi.fn(() => Promise.reject(new Error("the board store must not be read"))),
  saveOverviewWidgets: vi.fn(() => Promise.reject(new Error("the board store must not be written"))),
}))

import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

const offer: WidgetOffer = {
  choices: [
    { id: "pnl", label: "PnL Graph", icon: TrendingUpIcon },
    { id: "bots", label: "Running bots", icon: SparklesIcon },
  ],
}

const seed: WidgetLayout = {
  top: { columns: 2, spots: ["pnl", null] },
  bottom: { columns: 0, spots: [] },
}

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function Board({ store }: { store: WidgetStore }) {
  const widgets = useWidgetLayout(store, null)
  if (!widgets.layout) return <p>{widgets.error ?? "Reading"}</p>
  return (
    <WidgetGrid
      offer={offer}
      layout={widgets.layout}
      onChange={widgets.change}
      drawWidget={(id) => <section data-widget={id}>{id}</section>}
    />
  )
}

/** A grid an app feeds with its own widgets and its own store (Trade, 8 Nov 2026). */
describe("an app's own widget grid", () => {
  it("reads its own store and draws its own widgets, with an empty spot to add one", async () => {
    const store: WidgetStore = {
      load: vi.fn(async () => seed),
      save: vi.fn(async (layout: WidgetLayout) => layout),
      message: String,
    }
    await act(async () => root.render(<Board store={store} />))

    expect(store.load).toHaveBeenCalledTimes(1)
    expect(host.querySelector('[data-widget="pnl"]')?.textContent).toBe("pnl")
    expect(host.textContent).toContain("Add a widget")
  })

  it("says what its own store's failed read was", async () => {
    const store: WidgetStore = {
      load: () => Promise.reject(new Error("no answer")),
      save: async (layout) => layout,
      message: () => "Your widgets could not be read.",
    }
    await act(async () => root.render(<Board store={store} />))

    expect(host.textContent).toContain("Your widgets could not be read.")
  })
})

/** Dragging a top widget's bottom edge (Tyler, 26 Dec 2026: "just that widget"). */
describe("a widget's height", () => {
  const two: WidgetLayout = {
    top: { columns: 2, spots: ["pnl", "bots"] },
    bottom: { columns: 2, spots: [null, null] },
  }
  const onChange = vi.fn()

  beforeEach(() => {
    onChange.mockReset()
    // jsdom lays nothing out: a grid 1000px tall, its top widgets at half.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return { height: this.hasAttribute("data-widget-grid") ? 1000 : 500 } as DOMRect
    })
    HTMLElement.prototype.setPointerCapture = vi.fn()
  })
  afterEach(() => vi.restoreAllMocks())

  function show(layout: WidgetLayout) {
    act(() =>
      root.render(
        <WidgetGrid
          offer={offer}
          layout={layout}
          onChange={onChange}
          drawWidget={(id) => <section data-widget={id}>{id}</section>}
        />
      )
    )
  }
  const handles = () => [...host.querySelectorAll<HTMLElement>('[role="separator"]')]
  const grid = () => host.querySelector<HTMLElement>("[data-widget-grid]")!
  const heights = () => [0, 1].map((index) => grid().style.getPropertyValue(`--widget-top-${index}`))
  function pointer(target: HTMLElement, type: string, clientY: number) {
    act(() => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientY }))
    })
  }
  function key(target: HTMLElement, type: "keydown" | "keyup", name: string) {
    act(() => {
      target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, key: name }))
    })
  }

  it("makes only the widget dragged taller, and saves once when it is let go", () => {
    show(two)
    const [, bots] = handles()
    expect(bots.getAttribute("aria-label")).toBe("Height of Running bots")

    pointer(bots, "pointerdown", 500)
    pointer(bots, "pointermove", 600)
    pointer(bots, "pointermove", 700)
    expect(heights()).toEqual(["0.5", "0.7"])
    expect(onChange).not.toHaveBeenCalled()

    pointer(bots, "pointerup", 700)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ ...two, topShares: [50, 70] })
  })

  it("saves nothing for a click that did not move", () => {
    show(two)
    pointer(handles()[0], "pointerdown", 500)
    pointer(handles()[0], "pointerup", 500)
    expect(onChange).not.toHaveBeenCalled()
  })

  it("puts the height back when the drag is broken off", () => {
    show({ ...two, topShares: [60, 50] })
    const [pnl] = handles()
    pointer(pnl, "pointerdown", 500)
    pointer(pnl, "pointermove", 700)
    key(pnl, "keydown", "Escape")
    pointer(pnl, "pointermove", 800)
    pointer(pnl, "pointerup", 800)
    expect(heights()).toEqual(["0.6", "0.5"])
    expect(onChange).not.toHaveBeenCalled()
  })

  it("puts the height back when the browser takes the drag away, and stops following the pointer", () => {
    show(two)
    const [pnl] = handles()
    pointer(pnl, "pointerdown", 500)
    pointer(pnl, "pointermove", 700)
    pointer(pnl, "lostpointercapture", 700)
    pointer(pnl, "pointermove", 800)
    expect(heights()).toEqual(["0.5", "0.5"])
    expect(onChange).not.toHaveBeenCalled()
  })

  it("moves with the arrow keys, saving when the key is let go, and goes back to half on a double-click", () => {
    show({ ...two, topShares: [60, 50] })
    const [pnl] = handles()
    key(pnl, "keydown", "ArrowDown")
    key(pnl, "keydown", "ArrowDown")
    key(pnl, "keyup", "ArrowDown")
    expect(onChange.mock.calls).toEqual([[{ ...two, topShares: [64, 50] }]])

    pointer(pnl, "dblclick", 500)
    expect(onChange).toHaveBeenLastCalledWith(two)
  })

  it("moves the whole row when the rows have different numbers of columns", () => {
    show({ ...two, bottom: { columns: 3, spots: [null, null, null] } })
    pointer(handles()[1], "pointerdown", 500)
    pointer(handles()[1], "pointermove", 700)
    pointer(handles()[1], "pointerup", 700)
    expect(onChange.mock.calls[0][0].topShares).toEqual([70])
  })

  it("has nothing to drag with one row", () => {
    show(seed)
    expect(handles()).toHaveLength(0)
  })
})
