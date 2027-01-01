// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  saveCustomSection: vi.fn(),
  saveNewCustomSection: vi.fn(),
  saveCustomSectionOrder: vi.fn(),
  loadCustomFieldsRemovalImpact: vi.fn(),
  removeCustomSection: vi.fn(),
  loadCustomSections: vi.fn(),
  loadCustomSectionDeleteImpact: vi.fn(),
}))
vi.mock("@/lib/api/directory/custom-sections", () => ({ ...api, getCustomSectionErrorMessage: () => "It was not saved." }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => vi.fn(),
  useOpenRecord: () => vi.fn(),
}))

import type * as React from "react"

import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cleanCustomFields, type CustomField } from "@/lib/directory/custom-fields"

/** A Choice field's answers stay as typed while the section saves itself (task polish/38, Part 21). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const FIELDS = [
  {
    id: "f1",
    key: "seating",
    label: "Seating",
    type: "select",
    options: [{ id: "o1", value: "outdoor_patio", label: "Outdoor patio" }],
    filter: false,
  },
  {
    id: "f2",
    key: "classes",
    label: "Classes",
    type: "repeater",
    fields: [{ id: "r1", key: "class", label: "Class", type: "text", options: [], filter: false }],
  },
] as CustomField[]

let root: Root
let host: HTMLDivElement
type Sent = { fields: CustomField[] }
beforeEach(async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  window.localStorage.clear()
  // Answers as the server does: what was sent, cleaned.
  api.saveCustomSection.mockImplementation(async (sent: Sent) => ({ fields: cleanCustomFields(JSON.parse(JSON.stringify(sent.fields))) }))
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <FieldsSection
          kind="listing"
          data={[{ id: "s1", kind: "listing", name: "The room", slug: "the_room", layout: "stack", displayOrder: 0, used: 0, fields: FIELDS }] as unknown as React.ComponentProps<typeof FieldsSection>["data"]}
          search={{ open: "s1" }}
          frame={(panels) => <>{panels.right?.content}</>}
          onChanged={async () => undefined}
        />
      </TooltipProvider>
    )
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

const labelled = (label: string) => document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)
const choices = () => [...document.querySelectorAll<HTMLInputElement>('input[aria-label^="Choice "]')].map((each) => each.value)
const wait = (ms = 1000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
/** A field's row in the section, or a line of its Details. */
const openRow = (name: string) =>
  act(async () =>
    [...document.querySelectorAll<HTMLElement>("ol li button, [data-slot=property-rows] button")]
      .find((each) => !each.getAttribute("aria-label") && each.textContent?.startsWith(name))!
      .click()
  )
const press = (name: string) =>
  act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === name)!.click())
const type = (label: string, words: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(labelled(label), words)
    labelled(label)!.dispatchEvent(new Event("input", { bubbles: true }))
  })
const sentOptions = () => {
  const field = (api.saveCustomSection.mock.lastCall![0] as Sent).fields[0]!
  return field.type === "select" ? field.options.map(({ label, value }) => ({ label, value })) : []
}

it("keeps a new empty choice, saves it once it has words, and keeps its stored name when reworded", async () => {
  await openRow("Seating")
  await press("Add choice")
  await wait(5000)
  expect(choices()).toEqual(["Outdoor patio", ""])
  expect(api.saveCustomSection).not.toHaveBeenCalled()

  await type("Choice 2", "Patio")
  await wait()
  expect(choices()).toEqual(["Outdoor patio", "Patio"])
  expect(sentOptions().map((option) => option.label)).toEqual(["Outdoor patio", "Patio"])

  await type("Choice 2", "Terrace")
  await wait()
  expect(sentOptions()).toEqual([
    { label: "Outdoor patio", value: "outdoor_patio" },
    { label: "Terrace", value: "patio" },
  ])
  // Taking the stored names is not an edit, so it saved twice and no more.
  expect(api.saveCustomSection).toHaveBeenCalledTimes(2)
})

it("keeps what is typed while a save is on its way, and files it under the name that save made", async () => {
  let answer: () => void = () => undefined
  api.saveCustomSection.mockImplementationOnce(
    (sent: Sent) => new Promise((resolve) => (answer = () => resolve({ fields: cleanCustomFields(sent.fields) })))
  )
  await openRow("Seating")
  await press("Add choice")
  await type("Choice 2", "Pat")
  await wait()
  await type("Choice 2", "Patio")
  await wait()
  await act(async () => answer())
  await wait()
  expect(choices()).toEqual(["Outdoor patio", "Patio"])
  expect(sentOptions()[1]).toEqual({ label: "Patio", value: "pat" })
})

it("holds the save while an old choice has no words", async () => {
  await openRow("Seating")
  await type("Choice 1", "")
  await wait(5000)
  expect(labelled("Choice 1")!.value).toBe("")
  expect(labelled("Choice 1")!.getAttribute("aria-invalid")).toBe("true")
  expect(document.body.textContent).toContain("Give every choice a name to save")
  expect(api.saveCustomSection).not.toHaveBeenCalled()

  await type("Choice 1", "Garden")
  await wait()
  expect(sentOptions()).toEqual([{ label: "Garden", value: "outdoor_patio" }])
})

it("marks the second of two choices with the same words", async () => {
  await openRow("Seating")
  await press("Add choice")
  await type("Choice 2", "outdoor PATIO ")
  await wait()
  expect(labelled("Choice 1")!.getAttribute("aria-invalid")).toBeNull()
  expect(labelled("Choice 2")!.getAttribute("aria-invalid")).toBe("true")
  expect(api.saveCustomSection).not.toHaveBeenCalled()
})

it("keeps a new empty row field, and holds the save while an old one has no name", async () => {
  await openRow("Classes")
  await press("Add to a row")
  await wait(5000)
  expect(labelled("Row field 2 name")!.value).toBe("")
  expect(api.saveCustomSection).not.toHaveBeenCalled()
  await type("Row field 2 name", "Teacher")
  await wait()
  expect(api.saveCustomSection).toHaveBeenCalledTimes(1)

  await type("Row field 1 name", "")
  await wait()
  expect(labelled("Row field 1 name")!.getAttribute("aria-invalid")).toBe("true")
  expect(api.saveCustomSection).toHaveBeenCalledTimes(1)
})

it("opens a new field's box, and the red words open the field that stops the save (task polish/40, Part 72)", async () => {
  await press("Add field")
  await wait()
  const box = document.querySelector<HTMLInputElement>("[role=dialog] input")!
  expect(document.activeElement).toBe(box)
  await openRow("No name")
  await wait(300)
  expect(document.querySelector("[role=dialog] input")).toBeNull()
  await openRow("Changes")
  expect(document.querySelector<HTMLInputElement>("[role=dialog] input")!.value).toBe("")
  expect(api.saveCustomSection).not.toHaveBeenCalled()
})

it("moves a field with its arrows, and asks before one that is filled in goes (task polish/40, Part 73)", async () => {
  api.loadCustomFieldsRemovalImpact.mockResolvedValue({ removed: [{ used: 3 }] })
  await act(async () => document.querySelector<HTMLElement>("[aria-label='Move Classes up']")!.click())
  await wait()
  expect((api.saveCustomSection.mock.lastCall![0] as Sent).fields.map((field) => [field.label, field.key])).toEqual([
    ["Classes", "classes"],
    ["Seating", "seating"],
  ])
  await act(async () => document.querySelector<HTMLElement>("[aria-label='Remove Seating']")!.click())
  await wait()
  expect(document.body.textContent).toContain("3 listings lose what was filled in for it.")
  await press("Remove the field")
  await wait()
  expect((api.saveCustomSection.mock.lastCall![0] as Sent).fields.map((field) => field.label)).toEqual(["Classes"])
})
