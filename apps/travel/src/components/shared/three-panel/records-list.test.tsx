// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const nav = vi.hoisted(() => ({ search: vi.fn(), open: vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => nav.search,
  useOpenRecord: () => nav.open,
}))

import { moveActions, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { ArrangedHereProvider } from "@/components/shared/table-columns"
import { TooltipProvider } from "@/components/ui/tooltip"
import { changeOneAtATime } from "@/lib/bulk-change"

/** A short list whose order is saved: what moves a row, and when nothing can. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
Element.prototype.scrollTo = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const ROWS = [{ id: "a", name: "Bar" }, { id: "b", name: "Cafe" }, { id: "c", name: "Museum" }]
let root: Root
beforeEach(() => {
  window.localStorage.clear()
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

function Types({ words }: { words: string }) {
  const work = useRecordWork({ describeError: String, refresh: async () => undefined })
  const list = useRecordsList({ noun: { one: "type", many: "types" }, rows: ROWS, openId: "a", filterKey: words, listKey: words, work, describeError: String })
  return (
    <RecordsList
      name="types"
      list={list}
      rows={ROWS}
      onOrder={async () => true}
      heading={{ icon: () => null, label: "Types" } as never}
      search={{ value: words, label: "Search types" }}
      main={{ key: "name", label: "Name", sortable: false, cell: (row) => ({ name: row.name }) }}
      columns={[]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      empty="None yet."
    />
  )
}
const draw = (words: string) => act(async () => root.render(<TooltipProvider><Types words={words} /></TooltipProvider>))
const grips = () => document.querySelectorAll("[data-row-grip]").length

it("has a grip on every row, and none while a search hides some of them", async () => {
  await draw("")
  expect(grips()).toBe(3)
  await draw("ca")
  expect(grips()).toBe(0)
})

it("moves a row up or down by one, and offers no way past either end", () => {
  const saved = vi.fn()
  const offered = (id: string) => moveActions(["a", "b", "c"], id, saved)
  expect(offered("a").map((action) => action.label)).toEqual(["Move down"])
  expect(offered("c").map((action) => action.label)).toEqual(["Move up"])
  expect(offered("gone")).toEqual([])
  offered("b")[0]!.act!()
  expect(saved).toHaveBeenCalledWith(["b", "a", "c"])
})

it("changes the rest when one fails, and keeps that one with its reason", async () => {
  const change = await changeOneAtATime(
    ["a", "b", "c"],
    async (id) => {
      if (id === "b") throw new Error("It is in use.")
    },
    (error) => (error as Error).message
  )
  expect(change).toEqual({ done: ["a", "c"], same: [], kept: [{ id: "b", reason: "It is in use" }] })
})

/** Trips, where one went through two countries, each country holding its cities. */
const TRIPS = [
  { id: "a", name: "Kyoto", in: ["Japan"], city: "Kyoto" },
  { id: "b", name: "Two countries", in: ["Japan", "Korea"], city: "Osaka" },
]
type Trip = (typeof TRIPS)[number]
const opened = vi.fn()
function Trips({ folds, body, openId = "a", tick = false }: { folds?: { folded: (key: string) => boolean; toggle: (key: string) => void }; body?: string; openId?: string; tick?: boolean }) {
  const work = useRecordWork({ describeError: String, refresh: async () => undefined })
  const list = useRecordsList({ noun: { one: "trip", many: "trips" }, rows: TRIPS, openId, filterKey: "", listKey: "", work, describeError: String })
  return (
    <ArrangedHereProvider storageKey="arranged:anna">
      <RecordsList
        name="trips"
        list={list}
        rows={TRIPS}
        search={null}
        main={{ key: "name", label: "Name", cell: (row) => ({ name: row.name }) }}
        columns={[{ key: "city", label: "City", cell: (row) => row.city }]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        groups={["Japan", "Korea"].map((country) => ({
          key: country,
          label: country,
          has: (row: Trip) => row.in.includes(country),
          groups: country === "Japan" ? ["Kyoto", "Osaka"].map((city) => ({ key: `${country}|${city}`, label: city, has: (row: Trip) => row.city === city })) : undefined,
        }))}
        repeats
        folds={folds}
        rowButtons={false}
        onOpenAgain={(row) => opened(row.name)}
        bulk={tick ? { actions: [] } : null}
        empty="None yet."
        body={body === undefined ? undefined : <p>{body}</p>}
      />
    </ArrangedHereProvider>
  )
}
const drawTrips = (props: React.ComponentProps<typeof Trips> = {}) => act(async () => root.render(<TooltipProvider><Trips {...props} /></TooltipProvider>))
const lines = () => [...document.querySelectorAll("tbody tr")].map((row) => row.textContent)
const named = (name: string) => [...document.querySelectorAll("button")].find((each) => each.getAttribute("aria-label") === name)!

it("stands a row under each heading that takes it, with a country's cities inside it", async () => {
  await drawTrips()
  expect(lines()).toEqual(["Japan2", "Kyoto1", "KyotoKyoto", "Osaka1", "Two countriesOsaka", "Korea1", "Two countriesOsaka"])
})

it("folds the headings a dashboard remembers, and tells it of a click on one", async () => {
  const toggle = vi.fn()
  await drawTrips({ folds: { folded: (key) => key === "Japan|Osaka" || key === "Korea", toggle } })
  expect(lines()).toEqual(["Japan2", "Kyoto1", "KyotoKyoto", "Osaka1", "Korea1"])
  await act(async () => named("Fold Kyoto").click())
  expect(toggle).toHaveBeenCalledWith("Japan|Kyoto")
})

it("spans a city's heading over the columns shown, and no more once one is hidden", async () => {
  await drawTrips({ tick: true })
  const span = () => document.querySelectorAll<HTMLTableCellElement>("tr[data-slot=table-group-row] td")[1].colSpan
  const heads = () => document.querySelectorAll("th").length
  expect(span()).toBe(heads())
  await act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent?.includes("Select"))!.click())
  expect(span()).toBe(heads())
  localStorage.setItem("arranged:anna", JSON.stringify({ columns: { trips: { order: ["city"], hidden: ["city"] } } }))
  await act(async () => root.render(null))
  await drawTrips()
  expect(document.querySelector("thead")!.textContent).not.toContain("City")
  expect(span()).toBe(heads())
})

it("draws something else in the table's place under the same header", async () => {
  await drawTrips({ body: "The map" })
  expect(document.querySelector("table")).toBeNull()
  expect(document.body.textContent).toContain("The map")
})

it("opens the open row's own page on a click only where the record is in sight", async () => {
  opened.mockClear()
  nav.open.mockClear()
  const beside = vi.fn(() => true)
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("min-width") && beside() }))
  await drawTrips()
  const rows = () => document.querySelectorAll<HTMLElement>("tr[data-list-row]")
  await act(async () => rows()[0].click())
  expect(opened).toHaveBeenCalledWith("Kyoto")
  // On a phone the first click shows it, and the next goes in.
  opened.mockClear()
  beside.mockReturnValue(false)
  await act(async () => rows()[0].click())
  expect(opened).not.toHaveBeenCalled()
  await act(async () => rows()[0].click())
  expect(opened).toHaveBeenCalledWith("Kyoto")
  expect(nav.open).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})
