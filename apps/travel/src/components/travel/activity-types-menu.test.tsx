// @vitest-environment jsdom
import * as React from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { showTypes, TypesMenu } from "@/components/travel/types-menu-test-support"
import { useTypesRound } from "@/components/travel/use-types-round"
import { addActivityType, saveActivityType } from "@/lib/api/travel/types"

vi.mock("@/lib/api/travel/types", () => ({
  addActivityType: vi.fn(async () => ({ id: "new", name: "New type", icon: "star", color: "pink", builtin: null, position: 2 })),
  countActivityTypeUse: vi.fn(async () => ({ activities: 0, places: 0 })),
  getActivityTypes: vi.fn(async () => [
    { id: "food", name: "Food", icon: "utensils", color: "orange", builtin: "food", position: 0 },
    { id: "other", name: "Other", icon: "star", color: "slate", builtin: "other", position: 1 },
  ]),
  orderActivityTypes: vi.fn(async () => undefined),
  removeActivityType: vi.fn(async () => undefined),
  saveActivityType: vi.fn(async () => undefined),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn() }))

const act = React.act
let root: Root
let round = 0

function Round() {
  const now = useTypesRound()
  React.useEffect(() => {
    round = now
  })
  return null
}

beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never
  Element.prototype.scrollIntoView ??= () => {}
  vi.clearAllMocks()
  const host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  act(() => root.render(<><Round /><TypesMenu /></>))
  await showTypes()
  await settle()
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
})

const settle = (ms = 0) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))
const button = (name: string) =>
  [...document.body.querySelectorAll("button")].find((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name)
const click = async (name: string) => {
  await act(async () => button(name)!.click())
  await settle()
}
const names = () => [...document.body.querySelectorAll<HTMLInputElement>('input[aria-label="Type name"]')]
const row = () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Activity types"))!
const key = (name: string, code = name) =>
  act(async () => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: name, code, bubbles: true, cancelable: true })))
function type(box: HTMLInputElement, words: string) {
  act(() => {
    box.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, words)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

it("says how many types there are, and the back arrow goes back to the row", async () => {
  expect(names()).toHaveLength(2)
  await click("Activity types")
  expect(names()).toHaveLength(0)
  expect(row().textContent).toBe("Activity types2")
})

it("saves a name left half typed by the back arrow, and throws it away on Escape", async () => {
  type(names()[0], "Meals")
  await key("Escape")
  await settle(800)
  expect(names()).toHaveLength(0)
  expect(saveActivityType).not.toHaveBeenCalled()
  await act(async () => row().click())
  expect(names()[0].value).toBe("Food")
  type(names()[0], "Meals")
  await click("Activity types")
  await settle(800)
  expect(saveActivityType).toHaveBeenCalledExactlyOnceWith({ typeId: "food", name: "Meals" })
})

it("keeps the list open when Escape puts back a row being moved from the keyboard", async () => {
  const handle = button("Move Food")!
  act(() => handle.focus())
  await key(" ", "Space")
  await settle()
  expect(handle.getAttribute("aria-pressed")).toBe("true")
  await key("Escape")
  await settle()
  expect(names()).toHaveLength(2)
  expect(button("Move Food")!.getAttribute("aria-pressed")).not.toBe("true")
  await key("Escape")
  expect(names()).toHaveLength(0)
})

it("tells what draws types to read them again after a save, and not after a refusal", async () => {
  const before = round
  type(names()[0], "Meals")
  await settle(800)
  expect(round).toBe(before + 1)
  vi.mocked(saveActivityType).mockRejectedValueOnce(new Error("no"))
  type(names()[0], "Lunch")
  await settle(800)
  expect(round).toBe(before + 1)
})

it("asks about removing in the same box, and a new type doesn't take the cursor again after it", async () => {
  await click("Add type")
  expect(addActivityType).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(names()[2])
  await click("Remove Food")
  expect(names()).toHaveLength(0)
  expect(document.body.textContent).toContain("No activity uses it.")
  await click("Cancel")
  expect(names()).toHaveLength(3)
  expect(names()).not.toContain(document.activeElement)
})
