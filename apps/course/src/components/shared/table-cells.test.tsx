// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { ChoiceCell, FormCell, TextCell } from "@/components/shared/table-cells"
import { TableCell } from "@/components/ui/table"
import { TooltipProvider } from "@/components/ui/tooltip"

/** A value changed in its table: what a click, a key and a refusal do (Tyler's polish picks, 1 Jan 2027). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
Element.prototype.hasPointerCapture = () => false
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (ui: React.ReactNode) => act(async () => root.render(<TooltipProvider>{ui}</TooltipProvider>))
const named = <T extends HTMLElement>(label: string) => document.querySelector<T>(`[aria-label="${label}"]`)!
const click = (element: Element) => act(async () => (element as HTMLElement).click())
const withWords = (words: string) => [...document.querySelectorAll<HTMLElement>("button, [role=option], [role^=menuitem]")].filter((one) => one.textContent?.trim() === words).at(-1)!
async function type(field: HTMLInputElement, words: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, words)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
const key = (element: Element, name: string) => act(async () => void element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })))

function Prices({ onSave }: { onSave: (id: string, value: string) => Promise<unknown> | void }) {
  const rows = [{ id: "a", price: "10" }, { id: "b", price: "20" }]
  return (
    <CrmTable columns={[{ key: "name", label: "Name", column: "main" }, { key: "price", label: "Price", column: "meta" }]} sort="name" direction="asc" onSort={() => {}}>
      {rows.map((row) => (
        <CrmTableRow key={row.id} open={false} label={row.id} onOpen={() => {}}>
          <MainCell name={row.id} />
          <TableCell column="meta">
            <TextCell name="price" label={`Price of ${row.id}`} value={row.price} onCommit={(value) => onSave(row.id, value)}>
              {(shown) => shown}
            </TextCell>
          </TableCell>
        </CrmTableRow>
      ))}
    </CrmTable>
  )
}

it("saves what was typed on Enter and opens the same value one row down", async () => {
  const save = vi.fn(async () => true)
  await draw(<Prices onSave={save} />)
  await click(named("Price of a"))
  const field = document.querySelector<HTMLInputElement>("input")!
  await type(field, " 15 ")
  await key(field, "Enter")
  expect(save.mock.calls).toEqual([["a", "15"]])
  expect(document.querySelectorAll("input")).toHaveLength(1)
  expect(document.querySelector("input")!.value).toBe("20")
})

it("keeps a refused value open with what was typed", async () => {
  await draw(<Prices onSave={async () => false} />)
  await click(named("Price of a"))
  const field = document.querySelector<HTMLInputElement>("input")!
  await type(field, "15")
  await key(field, "Enter")
  expect(document.querySelector("input")!.value).toBe("15")
  expect(named("Price of a").textContent).toBe("10")
})

const STATUSES = [{ value: "draft", label: "Draft" }, { value: "published", label: "Published" }]
const askToPublish = (value: string) => (value === "published" ? { title: "Publish it?", description: "Followers are emailed.", confirmLabel: "Publish" } : null)

it("asks before a pick that does more than change a value, and shows the pick while it saves", async () => {
  let done = () => {}
  const save = vi.fn(() => new Promise<void>((resolve) => (done = resolve)))
  await draw(
    <ChoiceCell label="Status of Bar" value="draft" options={STATUSES} onPick={save} ask={askToPublish}>
      {(value) => value}
    </ChoiceCell>
  )
  const cell = named("Status of Bar")
  await key(cell, "Enter")
  await click(withWords("Published"))
  expect(save).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("Followers are emailed.")
  await click(withWords("Publish"))
  expect(save).toHaveBeenCalledWith("published")
  expect(named("Status of Bar").textContent).toBe("published")
  expect(named("Status of Bar").getAttribute("aria-disabled")).toBe("true")
  await act(async () => done())
  // The list has not been read again, so the cell is back to what the row says.
  expect(named("Status of Bar").textContent).toBe("draft")
})

it("has a search box from 12 choices on, whose first match Enter picks", async () => {
  const pick = vi.fn()
  const areas = Array.from({ length: 12 }, (_, index) => ({ value: `${index}`, label: `Area ${index}` }))
  await draw(
    <ChoiceCell label="Area of Bar" value="0" options={areas} onPick={pick}>
      {(value) => value}
    </ChoiceCell>
  )
  await click(named("Area of Bar"))
  const search = document.querySelector<HTMLInputElement>("input")!
  await type(search, "area 11")
  await key(search, "Enter")
  expect(pick).toHaveBeenCalledWith("11")
})

it("saves a box of several values once, as it closes, and not at all when nothing changed", async () => {
  const save = vi.fn()
  await draw(
    <FormCell label="Pay of Cook" value={{ from: "10", to: "20" }} onSave={save} box={(draft, update) => <input aria-label="From" value={draft.from} onChange={(event) => update({ from: event.target.value })} />}>
      {({ from, to }) => `${from} to ${to}`}
    </FormCell>
  )
  await click(named("Pay of Cook"))
  await act(async () => document.querySelector("form")!.requestSubmit())
  expect(save).not.toHaveBeenCalled()
  await click(named("Pay of Cook"))
  await type(named<HTMLInputElement>("From"), "12")
  await act(async () => document.querySelector("form")!.requestSubmit())
  expect(save.mock.calls).toEqual([[{ from: "12", to: "20" }]])
})
