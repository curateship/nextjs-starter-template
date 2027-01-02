// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const nav = vi.hoisted(() => ({ search: vi.fn(), open: vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => nav.search,
  useOpenRecord: () => nav.open,
}))

import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { SideTogglesProvider } from "@/components/shared/three-panels"
import { TooltipProvider } from "@/components/ui/tooltip"

/** A list as cards, and a list whose records a double click goes into. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
Element.prototype.scrollTo = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// A row opens its record straight away, with no bar to wait for.
window.matchMedia = ((query: string) => ({
  matches: query.includes("reduced-motion"),
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
})) as never

const ROWS = [
  { id: "a", name: "Bar", kind: "one" },
  { id: "b", name: "Cafe", kind: "two" },
  { id: "c", name: "Museum", kind: "two" },
]
let root: Root
beforeEach(() => {
  window.localStorage.clear()
  nav.open.mockClear()
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

type Options = { withGrid?: boolean; onEnter?: (id: string) => void; grouped?: boolean; rightShut?: boolean }

function Places({ withGrid = true, onEnter, grouped }: Options) {
  const work = useRecordWork({ describeError: String, refresh: async () => undefined })
  const list = useRecordsList({ noun: { one: "place", many: "places" }, rows: ROWS, openId: "a", filterKey: "", listKey: "", work, describeError: String })
  const [layout, onLayout] = useListLayout("places-layout", "grid")
  return (
    <RecordsList
      name="places"
      list={list}
      rows={ROWS}
      heading={{ icon: () => null, label: "Places" } as never}
      search={null}
      main={{ key: "name", label: "Name", cell: (row) => ({ name: row.name }) }}
      columns={[]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      groups={grouped ? [{ key: "two", label: "Twos", has: (row) => row.kind === "two" }, { key: "one", label: "Ones", has: () => true }] : undefined}
      bulk={{ actions: [] }}
      empty="None yet."
      grid={withGrid ? { layout, onLayout, card: (row) => <b>{row.name}</b> } : undefined}
      onEnter={onEnter}
    />
  )
}

const draw = ({ rightShut, ...options }: Options) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <SideTogglesProvider value={{ left: () => {}, right: () => {}, leftCollapsed: false, rightCollapsed: Boolean(rightShut) }}>
          <Places {...options} />
        </SideTogglesProvider>
      </TooltipProvider>
    )
  )
const cards = () => [...document.querySelectorAll<HTMLElement>("[data-list-card]")]
const row = (name: string) => [...document.querySelectorAll<HTMLElement>("tr[data-list-row]")].find((each) => each.textContent?.includes(name))!
const button = (label: string) => document.querySelector<HTMLElement>(`button[aria-label="${label}"]`)
const send = (target: Element, type: string, detail: number) =>
  act(async () => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail })))
const doubleClick = async (target: Element) => {
  await send(target, "click", 1)
  await send(target, "click", 2)
  await send(target, "dblclick", 2)
}

describe("a list shown as cards", () => {
  it("has no Grid until a list asks for it", async () => {
    await draw({ withGrid: false })
    expect(cards()).toHaveLength(0)
    expect(button("Show as a grid")).toBeNull()
    expect(row("Cafe")).toBeTruthy()
  })

  it("shows a card for each record, and keeps the look last picked", async () => {
    await draw({})
    expect(cards().map((card) => card.textContent)).toEqual(["Bar", "Cafe", "Museum"])
    await act(async () => button("Show as a list")!.click())
    expect(cards()).toHaveLength(0)
    expect(row("Cafe")).toBeTruthy()
    expect(window.localStorage.getItem("places-layout")).toBe("list")
  })

  it("opens a card on one click, and ticks it while Select is on", async () => {
    await draw({})
    await send(cards()[1]!, "click", 1)
    expect(nav.open).toHaveBeenCalledWith("b")
    nav.open.mockClear()
    await act(async () => button("Select")!.click())
    await send(cards()[2]!, "click", 1)
    expect(nav.open).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-label="Tick Museum"]')?.getAttribute("aria-checked")).toBe("true")
    expect(document.body.textContent).toContain("Select all places")
  })

  it("stands the cards under their groups, which fold", async () => {
    await draw({ grouped: true })
    expect(cards().map((card) => card.textContent)).toEqual(["Cafe", "Museum", "Bar"])
    const twos = [...document.querySelectorAll<HTMLElement>("button[aria-expanded]")].find((each) => each.textContent?.startsWith("Twos"))!
    await act(async () => twos.click())
    expect(cards().map((card) => card.textContent)).toEqual(["Bar"])
  })

  it("has one stop for Tab, and the arrow keys move it", async () => {
    await draw({})
    expect(cards().map((card) => card.tabIndex)).toEqual([0, -1, -1])
    cards()[0]!.focus()
    await act(async () => void cards()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })))
    expect(document.activeElement).toBe(cards()[1])
    expect(cards().map((card) => card.tabIndex)).toEqual([-1, 0, -1])
  })
})

describe("a list whose records a double click goes into", () => {
  for (const look of ["rows", "cards"] as const) {
    const withGrid = look === "cards"
    const at = (name: string) => (withGrid ? cards().find((card) => card.textContent === name)! : row(name).querySelector("td")!)

    it(`${look}: one click opens it on the right, two go in once`, async () => {
      const entered: string[] = []
      await draw({ withGrid, onEnter: (id) => entered.push(id) })
      await send(at("Cafe"), "click", 1)
      expect(entered).toEqual([])
      expect(nav.open).toHaveBeenCalledWith("b")
      await doubleClick(at("Museum"))
      expect(entered).toEqual(["c"])
    })

    it(`${look}: one click on the open one goes in, unless the right panel is shut`, async () => {
      const entered: string[] = []
      await draw({ withGrid, onEnter: (id) => entered.push(id) })
      await send(at("Bar"), "click", 1)
      expect(entered).toEqual(["a"])
      await draw({ withGrid, rightShut: true, onEnter: (id) => entered.push(id) })
      await send(at("Bar"), "click", 1)
      expect(entered).toEqual(["a"])
    })

    it(`${look}: only ticks while Select is on`, async () => {
      const entered: string[] = []
      await draw({ withGrid, onEnter: (id) => entered.push(id) })
      await act(async () => button("Select")!.click())
      await doubleClick(at("Cafe"))
      await send(at("Bar"), "click", 1)
      expect(entered).toEqual([])
    })
  }

  it("goes in on Enter on the open row, and only shows any other", async () => {
    const entered: string[] = []
    await draw({ withGrid: false, onEnter: (id) => entered.push(id) })
    const enter = (name: string) =>
      act(async () => void row(name).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
    await enter("Cafe")
    expect(entered).toEqual([])
    expect(nav.open).toHaveBeenCalledWith("b")
    await enter("Bar")
    expect(entered).toEqual(["a"])
  })

  it("has no cog on a row, whether or not a double click goes in", async () => {
    await draw({ withGrid: false, onEnter: () => {} })
    expect(button("Open Cafe")).toBeNull()
    await draw({ withGrid: false })
    expect(button("Open Cafe")).toBeNull()
  })
})
