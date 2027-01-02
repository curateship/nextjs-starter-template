// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const site = vi.hoisted(() => ({
  config: { styling: { tableColumns: {} as object, recordFooterButtons: {} as object } },
  onConfigChange: vi.fn(),
}))
vi.mock("@/components/shell/shell-layout", () => ({ useOptionalShellRuntime: () => site }))

import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { ArrangedHereProvider, TableColumnsMenu, useTableColumns, withOtherColumns } from "@/components/shared/table-columns"
import { TooltipProvider } from "@/components/ui/tooltip"

/** A dashboard members use keeps its columns and footer buttons in the browser. Every other one saves them for the site. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const COLUMNS = [
  { key: "name", label: "Trip" },
  { key: "days", label: "Days" },
  { key: "status", label: "Status" },
] as const
const icon = (() => null) as unknown as RecordAction["icon"]
const ACTIONS: RecordAction[] = [
  { tick: "copy", label: "Duplicate", icon, act: () => undefined },
  { tick: "archive", label: "Archive", icon, act: () => undefined },
]

function Dashboard() {
  const arranged = useTableColumns("trips", COLUMNS as never)
  return (
    <>
      <i data-shown={arranged.shown.join()} />
      <table>
        <thead>
          <tr>
            <th>
              <TableColumnsMenu name="trips" columns={COLUMNS as never} arranged={arranged} onHide={() => undefined} />
            </th>
          </tr>
        </thead>
      </table>
      <RecordFooter kind="trip" defaults={["copy"]} label="More for this trip" actions={ACTIONS} />
    </>
  )
}

let root: Root
const draw = (storageKey?: string) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        {storageKey ? (
          <ArrangedHereProvider key={storageKey} storageKey={storageKey}>
            <Dashboard />
          </ArrangedHereProvider>
        ) : (
          <Dashboard />
        )}
      </TooltipProvider>
    )
  )
beforeEach(() => {
  window.localStorage.clear()
  site.onConfigChange.mockReset()
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const shown = () => document.querySelector<HTMLElement>("[data-shown]")!.dataset.shown
const inFooter = () =>
  [...document.querySelectorAll("[data-record-footer] > div:first-child button")].map((button) => button.getAttribute("aria-label"))
const press = (name: string) =>
  act(async () => {
    const button = [...document.querySelectorAll("button")].find((each) => each.getAttribute("aria-label") === name || each.textContent === name)!
    button.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }))
    button.click()
  })

it("keeps them for the person, through a reload, and sends nothing to the site", async () => {
  await draw("arranged:anna")
  await press("Choose the columns")
  await press("Days")
  await press("More for this trip")
  await press("Show Archive in the footer")
  expect(shown()).toBe("0,2")
  expect(inFooter()).toEqual(["Duplicate", "Archive", "More for this trip"])
  expect(site.onConfigChange).not.toHaveBeenCalled()

  await act(async () => root.render(null))
  await draw("arranged:anna")
  expect(shown()).toBe("0,2")
  expect(inFooter()).toEqual(["Duplicate", "Archive", "More for this trip"])
})

it("gives the next person on the same browser the usual ones", async () => {
  localStorage.setItem("arranged:anna", JSON.stringify({ columns: { trips: { order: ["days", "status"], hidden: ["days"] } }, footers: { trip: [] } }))
  await draw("arranged:ben")
  expect(shown()).toBe("0,1,2")
  expect(inFooter()).toEqual(["Duplicate", "More for this trip"])
})

it("falls back to the usual ones when what was kept can't be read", async () => {
  for (const kept of ["not json", "[]", '{"columns":{"trips":4},"footers":{"trip":"copy"}}']) {
    localStorage.setItem("arranged:anna", kept)
    await draw("arranged:anna")
    expect(shown()).toBe("0,1,2")
    expect(inFooter()).toEqual(["Duplicate", "More for this trip"])
    await act(async () => root.render(null))
  }
})

it("saves for the whole site on a dashboard that keeps nothing here", async () => {
  await draw()
  await press("Choose the columns")
  await press("Days")
  expect(site.onConfigChange.mock.lastCall![0].styling.tableColumns).toEqual({ trips: { order: ["days", "status"], hidden: ["days"] } })
  await press("More for this trip")
  await press("Hide Duplicate from the footer")
  expect(site.onConfigChange.mock.lastCall![0].styling.recordFooterButtons).toEqual({ trip: [] })
  expect(localStorage.length).toBe(0)
})

it("keeps the columns a tab leaves out where they stood, and hidden if they were", () => {
  const saved = { order: ["type", "views", "ends"], hidden: ["views"] }
  expect(withOtherColumns({ order: ["ends", "type"], hidden: [] }, saved, ["type", "ends"])).toEqual({ order: ["ends", "type", "views"], hidden: ["views"] })
  expect(withOtherColumns({ order: ["ends", "type"], hidden: ["type"] }, undefined, ["type", "ends"])).toEqual({ order: ["ends", "type"], hidden: ["type"] })
})
