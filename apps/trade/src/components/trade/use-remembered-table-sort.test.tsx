// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it } from "vitest"

import { useRememberedTableSort } from "@/components/trade/use-remembered-table-sort"

type Column = "name" | "size" | "age"
const COLUMNS: readonly Column[] = ["name", "size", "age"]
const KEY = "trade-table-sort-test-table"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
function Table() {
  const { sort, direction, toggleSort } = useRememberedTableSort<Column>(
    "test-table",
    COLUMNS,
    "size",
    "desc",
    (column) => (column === "name" ? "asc" : "desc")
  )
  return (
    <>
      <p>{`${sort} ${direction}`}</p>
      {COLUMNS.map((column) => (
        <button key={column} type="button" data-column={column} onClick={() => toggleSort(column)} />
      ))}
    </>
  )
}

/** Clicks a column's heading, as the table's own sort button would. */
async function toggle(column: Column) {
  await act(async () =>
    host.querySelector<HTMLButtonElement>(`[data-column="${column}"]`)?.click()
  )
}

async function mount() {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<Table />))
}

async function unmount() {
  await act(async () => root.unmount())
  host.remove()
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  window.localStorage.clear()
})

afterEach(unmount)

it("starts on the table's own sort and keeps a new one for the next visit", async () => {
  await mount()
  expect(host.textContent).toBe("size desc")

  // A new column starts in its natural direction, and a second click flips it.
  await toggle("name")
  expect(host.textContent).toBe("name asc")
  await toggle("name")
  expect(host.textContent).toBe("name desc")
  expect(window.localStorage.getItem(KEY)).toBe("name:desc")

  // The table is drawn again, as after a reload, and opens as it was left.
  await unmount()
  await mount()
  expect(host.textContent).toBe("name desc")
})

it("falls back to the starting sort when the saved column no longer exists", async () => {
  window.localStorage.setItem(KEY, "removed:asc")
  await mount()
  expect(host.textContent).toBe("size desc")
})
