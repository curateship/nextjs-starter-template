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
import { RecordsList, shownRowIds, useRecordsList } from "@/components/shared/three-panel/records-list"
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

const GROUPS = [
  { key: "food", label: "Food", has: (row: { id: string }) => row.id !== "c" },
  { key: "rest", label: "The rest", has: () => true },
]

/** A list whose folded headings the dashboard keeps, with something drawn over its table. */
function Grouped({ shut, openId, onToggle }: { shut: string[]; openId?: string; onToggle: (key: string) => void }) {
  const folds = { folded: (key: string) => shut.includes(key), toggle: onToggle }
  const work = useRecordWork({ describeError: String, refresh: async () => undefined })
  const list = useRecordsList({
    noun: { one: "place", many: "places" },
    rows: ROWS,
    shownIds: shownRowIds(ROWS, GROUPS, folds),
    openId,
    filterKey: "",
    listKey: "",
    work,
    describeError: String,
  })
  return (
    <RecordsList
      name="places"
      list={list}
      rows={ROWS}
      search={null}
      main={{ key: "name", label: "Name", sortable: false, cell: (row) => ({ name: row.name }) }}
      columns={[]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      groups={GROUPS}
      folds={folds}
      around={(table) => <section aria-label="Month and list">{table}</section>}
      empty="None yet."
    />
  )
}
const drawGrouped = (props: React.ComponentProps<typeof Grouped>) => act(async () => root.render(<TooltipProvider><Grouped {...props} /></TooltipProvider>))

it("keeps the dashboard's folds, and opens the first row that isn't folded away", async () => {
  nav.search.mockClear()
  const onToggle = vi.fn()
  await drawGrouped({ shut: ["food"], onToggle })
  expect([...document.querySelectorAll("tr[data-list-row]")].map((row) => row.textContent)).toEqual([expect.stringContaining("Museum")])
  expect(nav.search).toHaveBeenCalledWith({ open: "c" })

  await act(async () => document.querySelector<HTMLButtonElement>("button[aria-label='Open Food']")!.click())
  expect(onToggle).toHaveBeenCalledWith("food")
})

it("puts each row under the first heading that takes it, in the order they are drawn", () => {
  const open = { folded: () => false, toggle: () => undefined }
  expect(shownRowIds([ROWS[2]!, ROWS[0]!, ROWS[1]!], GROUPS, open)).toEqual(["a", "b", "c"])
})

it("hands the table to what is drawn around it", async () => {
  await drawGrouped({ shut: [], openId: "a", onToggle: () => undefined })
  expect(document.querySelector("section[aria-label='Month and list'] table")).not.toBeNull()
})

function Sorted({ sort, direction }: { sort: "name" | "city"; direction: "asc" | "desc" }) {
  const work = useRecordWork({ describeError: String, refresh: async () => undefined })
  const list = useRecordsList({ noun: { one: "type", many: "types" }, rows: ROWS, openId: "a", filterKey: "", listKey: "", work, describeError: String })
  return (
    <RecordsList<(typeof ROWS)[number], "name" | "city">
      name="types"
      list={list}
      rows={ROWS}
      search={null}
      main={{ key: "name", label: "Name", cell: (row) => ({ name: row.name }) }}
      columns={[{ key: "city", label: "City", cell: () => "Toronto" }]}
      sort={sort}
      direction={direction}
      onSort={() => undefined}
      usualSort={{ sort: "name", direction: "asc" }}
      empty="None yet."
    />
  )
}

it("clears a sort with the × on its heading, and has no × in the usual order", async () => {
  const cross = () => document.querySelector<HTMLButtonElement>('button[aria-label^="Clear the sort"]')
  const drawSorted = (props: React.ComponentProps<typeof Sorted>) => act(async () => root.render(<TooltipProvider><Sorted {...props} /></TooltipProvider>))
  await drawSorted({ sort: "name", direction: "asc" })
  expect(cross()).toBeNull()
  await drawSorted({ sort: "name", direction: "desc" })
  expect(cross()?.getAttribute("aria-label")).toBe("Clear the sort by Name")
  await drawSorted({ sort: "city", direction: "asc" })
  nav.search.mockClear()
  await act(async () => cross()!.click())
  expect(nav.search).toHaveBeenCalledWith({ sort: undefined, direction: undefined, page: undefined })
  expect(document.activeElement?.textContent).toBe("City")
})
