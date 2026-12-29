// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ showErrorToast: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.showErrorToast, dismissErrorToast: vi.fn() }))

import * as React from "react"

import { ADDRESS_WHY, AddressPartRow, useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { AutoSaveWords, PickGroup, RecordMenu, useAutoSave, useOpenInMenu } from "@/components/directory/listings-dashboard/section-parts"
import { TooltipProvider } from "@/components/ui/tooltip"

/** A refused address is marked and stops nothing else, and the red words lead to it (task polish/38, Parts 3 and 14). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = vi.fn()
Element.prototype.hasPointerCapture = () => false
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const saveRest = vi.fn()
const saveAddress = vi.fn()
let settled: () => Promise<boolean>

function Record() {
  const [title, setTitle] = React.useState("Coffee")
  const auto = useAutoSave({ value: { title }, ready: true, save: saveRest, message: String })
  const address = useAddressPart({
    id: "thing-slug",
    saved: "coffee",
    save: saveAddress,
    message: (error) => (error as Error).message,
  })
  React.useEffect(() => {
    settled = address.settled
  }, [address.settled])
  const { menu, openBox } = useOpenInMenu()
  return (
    <>
      <p id="line">/things/{address.address}</p>
      <input id="title" value={title} onChange={(event) => setTitle(event.target.value)} />
      <RecordMenu
        label="Thing menu"
        menu={menu}
        actions={[]}
        groups={
          <PickGroup title="The thing">
            <AddressPartRow part={address} title={title} hint="Its address." />
          </PickGroup>
        }
      />
      <AutoSaveWords
        state={address.saving ? "saving" : auto.state}
        ready={!address.problem}
        why={ADDRESS_WHY}
        onFix={() => openBox({ row: "thing-slug-row", box: "thing-slug" })}
      />
    </>
  )
}

let root: Root
let host: HTMLDivElement
beforeEach(async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  saveRest.mockResolvedValue({})
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<TooltipProvider><Record /></TooltipProvider>))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

const box = () => document.getElementById("thing-slug") as HTMLInputElement
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (each) => each.getAttribute("aria-label") === name || each.textContent?.trim().startsWith(name)
  )!
async function settle(ms = 0) {
  await act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
}
async function click(target: HTMLElement) {
  await act(async () => target.click())
  await settle(5)
}
async function type(target: HTMLInputElement, words: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(target, words)
    target.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
async function leave(words: string) {
  await click(button("Thing menu"))
  await click(button("Address part"))
  await act(async () => box().focus())
  await type(box(), words)
  await act(async () => box().blur())
  await settle()
}

it("marks an address that is taken, and still saves everything else", async () => {
  saveAddress.mockRejectedValue(new Error("Another category already uses the address tea."))
  await leave("tea")

  expect(saveAddress).toHaveBeenCalledWith("tea")
  expect(box().value).toBe("tea")
  expect(box().getAttribute("aria-invalid")).toBe("true")
  expect(document.getElementById("thing-slug-problem")!.textContent).toBe("Another category already uses the address tea.")
  // The page is still where it was, and nothing popped up.
  expect(document.getElementById("line")!.textContent).toBe("/things/coffee")
  expect(api.showErrorToast).not.toHaveBeenCalled()

  await type(document.getElementById("title") as HTMLInputElement, "Coffee and cake")
  await settle(800)
  expect(saveRest).toHaveBeenCalledWith({ title: "Coffee and cake" })
})

it("opens the ⋮ and the box from the red words, with what was typed still there", async () => {
  saveAddress.mockRejectedValue(new Error("Taken."))
  await leave("tea")
  await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
  await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
  await settle(300)
  expect(box()).toBeNull()

  await click(button(ADDRESS_WHY))
  await settle(20)
  expect(box().value).toBe("tea")
  expect(document.activeElement).toBe(box())
})

it("shows the new address only once the server has taken it", async () => {
  let answer: (slug: string) => void = () => undefined
  saveAddress.mockReturnValue(new Promise<string>((resolve) => (answer = resolve)))
  await leave("tea")
  expect(document.getElementById("line")!.textContent).toBe("/things/coffee")
  await act(async () => answer("tea"))
  expect(document.getElementById("line")!.textContent).toBe("/things/tea")
})

it("says what is wrong with a shape no address can have without asking the server", async () => {
  await leave("Tea House!")
  expect(saveAddress).not.toHaveBeenCalled()
  expect(document.getElementById("thing-slug-problem")!.textContent).toContain("lowercase letters, numbers and dashes")
})

it("saves nothing when the box is left as it was, and makes one from the title when it is emptied", async () => {
  await leave("coffee")
  expect(saveAddress).not.toHaveBeenCalled()
  await act(async () => box().focus())
  await type(box(), "")
  await act(async () => box().blur())
  await settle()
  expect(box().value).toBe("coffee")
  expect(saveAddress).not.toHaveBeenCalled()
})

it("says a refusal that comes after the record closed", async () => {
  let refuse: (error: Error) => void = () => undefined
  saveAddress.mockReturnValue(new Promise<string>((_, reject) => (refuse = reject)))
  await leave("tea")
  await act(async () => root.render(null))
  await act(async () => refuse(new Error("Taken.")))
  expect(api.showErrorToast).toHaveBeenCalledWith("Taken.")
})

it("stops saying Saving when the box was left with a wrong address while one was on its way", async () => {
  let answer: (slug: string) => void = () => undefined
  saveAddress.mockReturnValue(new Promise<string>((resolve) => (answer = resolve)))
  await leave("tea")
  expect(document.body.textContent).toContain("Saving")
  await act(async () => box().focus())
  await type(box(), "Tea House!")
  await act(async () => box().blur())
  await act(async () => answer("tea"))
  expect(document.getElementById("line")!.textContent).toBe("/things/tea")
  // The wrong one stays in the box with its reason.
  expect(box().value).toBe("Tea House!")
  expect(document.getElementById("thing-slug-problem")).not.toBeNull()

  await act(async () => box().focus())
  await type(box(), "tea")
  await act(async () => box().blur())
  await settle()
  expect(document.body.textContent).not.toContain("Saving")
  expect(saveAddress).toHaveBeenCalledTimes(1)
})

it("says a refusal of the address on its way when the box was changed and changed back", async () => {
  let refuse: (error: Error) => void = () => undefined
  saveAddress.mockReturnValue(new Promise<string>((_, reject) => (refuse = reject)))
  await leave("tea")
  for (const words of ["Tea House!", "tea"]) {
    await act(async () => box().focus())
    await type(box(), words)
    await act(async () => box().blur())
  }
  await act(async () => refuse(new Error("Taken.")))
  expect(document.getElementById("thing-slug-problem")!.textContent).toBe("Taken.")
  expect(saveAddress).toHaveBeenCalledTimes(1)
})

it("is settled again once the old address is put back over a refused one", async () => {
  saveAddress.mockRejectedValue(new Error("Taken."))
  await leave("tea")
  expect(await settled()).toBe(false)

  await act(async () => box().focus())
  await type(box(), "coffee")
  await act(async () => box().blur())
  expect(document.getElementById("thing-slug-problem")).toBeNull()
  expect(await settled()).toBe(true)
})

it("is not settled while the box holds a shape no address can have", async () => {
  await leave("Tea House!")
  expect(await settled()).toBe(false)
})

it("waits for the address on its way before it is settled", async () => {
  let answer: (slug: string) => void = () => undefined
  saveAddress.mockReturnValue(new Promise<string>((resolve) => (answer = resolve)))
  await leave("tea")
  let done: boolean | null = null
  void settled().then((ok) => (done = ok))
  await settle()
  expect(done).toBeNull()
  await act(async () => answer("tea"))
  expect(done).toBe(true)
})
