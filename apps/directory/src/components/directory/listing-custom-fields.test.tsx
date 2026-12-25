// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CustomFieldControl } from "@/components/directory/listing-custom-fields"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { CustomField, CustomFieldValue, CustomRepeaterRow, CustomSection } from "@/lib/directory/custom-fields"

/** The number box of a site's own fields, typed in one letter at a time (task polish/21, Part 11). */

const price = { id: "price", key: "price", label: "Price", type: "number" } as CustomField
const dishes = {
  id: "dishes",
  key: "dishes",
  label: "Dishes",
  type: "repeater",
  fields: [{ id: "cost", key: "cost", label: "Cost", type: "number" }],
} as unknown as CustomField
const section = { id: "s", slug: "extras", name: "Extras", fields: [price, dishes] } as unknown as CustomSection

let root: Root
let saved: CustomFieldValue | undefined
beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

/** Holds the value the way a record's form does. */
function Held({ field, start }: { field: CustomField; start: CustomFieldValue | undefined }) {
  const [value, setValue] = React.useState(start)
  return (
    <CustomFieldControl
      section={section}
      field={field}
      value={value}
      disabled={false}
      onChange={(next) => {
        saved = next
        setValue(next)
      }}
    />
  )
}

async function draw(field: CustomField, start: CustomFieldValue | undefined, record = "one") {
  saved = start
  await act(async () =>
    root.render(
      <TooltipProvider>
        <Held key={record} field={field} start={start} />
      </TooltipProvider>
    )
  )
}

const boxes = () => [...document.querySelectorAll("input")]
const setText = (box: HTMLInputElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, text)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
/** Empties the box, then adds one letter at a time to whatever it shows, as a keyboard does. */
async function typeOver(box: HTMLInputElement, text: string) {
  await act(async () => box.focus())
  await setText(box, "")
  for (const letter of text) await setText(box, box.value + letter)
}
const leave = (box: HTMLInputElement) => act(async () => box.blur())

describe("a number box", () => {
  it.each([
    ["1.5", 1.5],
    ["-3", -3],
    [".5", 0.5],
    ["-0.25", -0.25],
    ["1,500", 1500],
    ["1,234,567.5", 1234567.5],
    ["0", 0],
  ])("keeps %s as typed and saves the number", async (text, number) => {
    await draw(price, undefined)
    const box = boxes()[0]!
    await typeOver(box, text)
    expect(box.value).toBe(text)
    expect(saved).toBe(number)
    await leave(box)
    expect(box.value).toBe(text)
    expect(document.body.textContent).not.toContain("That isn't a number.")
  })

  it.each(["abc", "1,5", "1.5.2", "0x10", "1e5", "-"])("says so on %s, and what was saved stays", async (text) => {
    await draw(price, 20)
    const box = boxes()[0]!
    await typeOver(box, text)
    await leave(box)
    expect(saved).toBe(20)
    expect(box.value).toBe(text)
    expect(box.getAttribute("aria-invalid")).toBe("true")
    expect(document.getElementById(box.getAttribute("aria-describedby")!)?.textContent).toBe("That isn't a number.")
  })

  it("says nothing about a number still being typed", async () => {
    await draw(price, undefined)
    const box = boxes()[0]!
    for (const text of ["-", "1.", "1,5"]) {
      await typeOver(box, text)
      expect(document.body.textContent).not.toContain("That isn't a number.")
    }
  })

  it("empties to nothing", async () => {
    await draw(price, 20)
    await typeOver(boxes()[0]!, "")
    expect(saved).toBeNull()
  })

  it("shows the next record's number", async () => {
    await draw(price, 20)
    await typeOver(boxes()[0]!, "1.5")
    await draw(price, 7, "two")
    expect(boxes()[0]!.value).toBe("7")
  })

  it("keeps its text in a repeating row when another row goes", async () => {
    const rows = [{ cost: 1 }, { cost: 2 }] as unknown as CustomRepeaterRow[]
    await draw(dishes, rows as unknown as CustomFieldValue)
    await typeOver(boxes()[1]!, "2.50")
    const remove = [...document.querySelectorAll("button")].find((button) => button.textContent === "Remove row")!
    await act(async () => remove.click())
    expect(boxes()).toHaveLength(1)
    expect(boxes()[0]!.value).toBe("2.50")
    expect(saved).toEqual([{ cost: 2.5 }])
  })
})
