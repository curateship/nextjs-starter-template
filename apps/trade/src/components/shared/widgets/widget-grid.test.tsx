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

const onChange = vi.fn()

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
const grid = () => host.querySelector<HTMLElement>("[data-widget-grid]")!
/** The edges to drag: a widget's height is a horizontal line, a column's width a vertical one. */
const edges = (line: "horizontal" | "vertical") => [
  ...host.querySelectorAll<HTMLElement>(`[role="separator"][aria-orientation="${line}"]`),
]
function mouse(target: HTMLElement, type: string, at: { clientX?: number; clientY?: number }) {
  act(() => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...at }))
  })
}
function key(target: HTMLElement, type: "keydown" | "keyup", name: string) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, key: name }))
  })
}

beforeEach(() => {
  onChange.mockReset()
  HTMLElement.prototype.setPointerCapture = vi.fn()
})
afterEach(() => vi.restoreAllMocks())

/** Dragging a top widget's bottom edge (Tyler, 26 Dec 2026: "just that widget"). */
describe("a widget's height", () => {
  const two: WidgetLayout = {
    top: { columns: 2, spots: ["pnl", "bots"] },
    bottom: { columns: 2, spots: [null, null] },
  }

  beforeEach(() => {
    // jsdom lays nothing out: a grid 1000px tall, each top widget as tall as
    // the grid says it is.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const share = /--widget-top-\d/.exec(this.style.getPropertyValue("--widget-share"))
      const height = share ? 1000 * Number(grid().style.getPropertyValue(share[0])) : 1000
      return { height } as DOMRect
    })
  })

  const handles = () => edges("horizontal")
  const heights = () => [0, 1].map((index) => grid().style.getPropertyValue(`--widget-top-${index}`))
  const pointer = (target: HTMLElement, type: string, clientY: number) => mouse(target, type, { clientY })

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

/** Dragging the gap between two columns (Tyler, 26 Dec 2026: "just make it drag whole col"). */
describe("a column's width", () => {
  const two: WidgetLayout = {
    top: { columns: 2, spots: ["pnl", "bots"] },
    bottom: { columns: 2, spots: [null, null] },
  }
  const owners = () => [...host.querySelectorAll<HTMLElement>("[data-widget-columns]")]
  const widths = (owner: HTMLElement) =>
    [0, 1, 2].map((index) => owner.style.getPropertyValue(`--widget-column-${index}`)).filter(Boolean)
  const pointer = (target: HTMLElement, type: string, clientX: number) => mouse(target, type, { clientX })

  beforeEach(() => {
    // jsdom lays nothing out: 1500px of columns, each as wide as the grid says
    // it is, on a page whose rem is 16px.
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
      if (element === document.documentElement) return { fontSize: "16px" } as CSSStyleDeclaration
      if (!element.hasAttribute("data-widget-columns")) return real(element, pseudo)
      const shares = widths(element as HTMLElement).map(parseFloat)
      return { gridTemplateColumns: shares.map((share) => `${share * 15}px`).join(" ") } as CSSStyleDeclaration
    })
  })

  it("moves one set of columns for both rows, and saves once when it is let go", () => {
    show(two)
    expect(edges("vertical")).toHaveLength(1)
    expect(owners()).toEqual([grid()])
    const [edge] = edges("vertical")
    pointer(edge, "pointerdown", 750)
    pointer(edge, "pointermove", 800)
    pointer(edge, "pointermove", 900)
    expect(widths(grid())).toEqual(["60fr", "40fr"])
    expect(onChange).not.toHaveBeenCalled()

    pointer(edge, "pointerup", 900)
    expect(onChange.mock.calls).toEqual([[{ ...two, columnShares: [[60, 40]] }]])
  })

  it("moves only its own row's columns when the rows have different numbers", () => {
    const uneven: WidgetLayout = { ...two, bottom: { columns: 3, spots: [null, null, null] } }
    show(uneven)
    expect(edges("vertical").map((edge) => edge.getAttribute("aria-label"))).toEqual([
      "Width of column 1 in the top row",
      "Width of column 1 in the bottom row",
      "Width of column 2 in the bottom row",
    ])
    const last = edges("vertical")[2]
    pointer(last, "pointerdown", 1000)
    pointer(last, "pointermove", 1075)
    const [top, bottom] = owners()
    expect(widths(top)).toEqual(["50fr", "50fr"])
    expect(widths(bottom).map((width) => Math.round(parseFloat(width)))).toEqual([33, 38, 28])
    pointer(last, "pointerup", 1075)
    expect(onChange.mock.calls[0][0].columnShares).toEqual([[50, 50], [33.3, 38.3, 28.4]])
  })

  it("works with one row", () => {
    show(seed)
    const [edge] = edges("vertical")
    pointer(edge, "pointerdown", 750)
    pointer(edge, "pointermove", 600)
    pointer(edge, "pointerup", 600)
    expect(onChange.mock.calls).toEqual([[{ ...seed, columnShares: [[40, 60]] }]])
  })

  it("leaves nothing of the drag behind when it ends a pixel from even", () => {
    const thirds: WidgetLayout = { top: { columns: 3, spots: [null, null, null] }, bottom: { columns: 0, spots: [] } }
    show(thirds)
    const before = widths(grid())
    const [edge] = edges("vertical")
    pointer(edge, "pointerdown", 500)
    pointer(edge, "pointermove", 501)
    expect(widths(grid())).not.toEqual(before)
    pointer(edge, "pointerup", 501)
    expect(onChange.mock.calls).toEqual([[thirds]])
    expect(widths(grid())).toEqual(before)
  })

  it("stops at 320px for either column, by mouse and by arrow key", () => {
    show(two)
    const [edge] = edges("vertical")
    pointer(edge, "pointerdown", 750)
    pointer(edge, "pointermove", -500)
    // 320 of 1500px.
    expect(widths(grid())).toEqual(["21.3fr", "78.7fr"])
    key(edge, "keydown", "Escape")
    expect(widths(grid())).toEqual(["50fr", "50fr"])

    for (let press = 0; press < 40; press++) key(edge, "keydown", "ArrowRight")
    key(edge, "keyup", "ArrowRight")
    expect(onChange.mock.calls).toEqual([[{ ...two, columnShares: [[78.7, 21.3]] }]])
  })

  it("goes back to even on a double-click, and leaves the up and down arrows alone", () => {
    show({ ...two, columnShares: [[70, 30]], topShares: [60, 50] })
    const [edge] = edges("vertical")
    key(edge, "keydown", "ArrowDown")
    key(edge, "keyup", "ArrowDown")
    expect(onChange).not.toHaveBeenCalled()
    pointer(edge, "dblclick", 750)
    expect(onChange.mock.calls).toEqual([[{ ...two, topShares: [60, 50] }]])
  })
})
