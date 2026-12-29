// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ loadSavedHere: vi.fn(), loadSaveState: vi.fn(), setSaved: vi.fn(), createSavedList: vi.fn() }))
vi.mock("@/lib/api/directory/saves", () => ({ ...api, getSaveErrorMessage: String }))
vi.mock("@/lib/api/real-estate/saves", () => ({ loadPropertySaveState: vi.fn(), savePropertyTo: vi.fn(), createPropertySavedList: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

import type * as React from "react"

/** The bookmark on a card and a page, empty until saved (task polish/21, Part 16). */

let root: Root
let SaveDropdown: typeof import("@/components/directory/public/save-dropdown").SaveDropdown
let SaveProperty: typeof import("@/components/real-estate/public/save-property").SaveProperty

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Element.prototype.scrollIntoView = () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  for (const each of Object.values(api)) each.mockReset()
  // What the page remembers lasts as long as the page, so each test loads it afresh.
  vi.resetModules()
  ;({ SaveDropdown } = await import("@/components/directory/public/save-dropdown"))
  ;({ SaveProperty } = await import("@/components/real-estate/public/save-property"))
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 5))))
const draw = async (node: React.ReactNode) => {
  await act(async () => root.render(node))
  await settle()
}
const names = () => [...document.querySelectorAll("button")].map((each) => each.getAttribute("aria-label"))
const filled = (name: string) => document.querySelector(`button[aria-label="${name}"] svg`)!.classList.contains("fill-current")
const listing = (id: string) => <SaveDropdown key={id} listingId={id} listingTitle={id} />

it("draws every bookmark empty in the page everybody gets, then asks once for all of them", async () => {
  const page = (
    <>
      {listing("joes")}
      {listing("anas")}
      <SaveProperty words propertyId="house" title="house" />
    </>
  )
  const everybodys = renderToString(page)
  expect(everybodys).not.toContain("Saved")
  expect(everybodys).not.toContain("fill-current")
  expect(api.loadSavedHere).not.toHaveBeenCalled()

  api.loadSavedHere.mockResolvedValue(["anas", "house"])
  await draw(page)
  expect(api.loadSavedHere.mock.calls).toEqual([[["joes", "anas", "house"]]])
  expect(names()).toEqual(["Save joes", "Saved anas", "Saved house"])
  expect([filled("Save joes"), filled("Saved anas"), filled("Saved house")]).toEqual([false, true, true])
  // What keeps a saved one in sight on a card that shows its bookmark on hover.
  expect([...document.querySelectorAll("button")].map((each) => each.dataset.saved)).toEqual([undefined, "true", undefined])
  expect(document.body.textContent).toBe("Saved")
})

it("asks about cards added later, and in parts when there are many", async () => {
  api.loadSavedHere.mockImplementation(async (ids: string[]) => ids.filter((id) => id === "id-0" || id === "id-59" || id === "later"))
  const many = Array.from({ length: 60 }, (_, index) => `id-${index}`)
  await draw(<>{many.map(listing)}</>)
  expect(api.loadSavedHere.mock.calls.map(([ids]) => ids.length)).toEqual([50, 10])
  expect(names().filter((name) => name?.startsWith("Saved"))).toEqual(["Saved id-0", "Saved id-59"])
  await draw(<>{[...many, "later"].map(listing)}</>)
  expect(api.loadSavedHere.mock.calls.slice(2)).toEqual([[["later"]]])
  expect(names()).toContain("Saved later")
})

it("asks once a page for somebody signed out, and again once they have been to sign in", async () => {
  api.loadSavedHere.mockResolvedValue(null)
  await draw(<>{listing("joes")}</>)
  await draw(<>{[listing("joes"), listing("anas")]}</>)
  expect(api.loadSavedHere).toHaveBeenCalledTimes(1)
  expect(names()).toEqual(["Save joes", "Save anas"])

  await draw(<p>Sign in</p>)
  api.loadSavedHere.mockResolvedValue(["joes"])
  await draw(listing("joes"))
  expect(names()).toEqual(["Saved joes"])
})

it("stays empty and quiet when the question fails", async () => {
  api.loadSavedHere.mockRejectedValue(new Error("down"))
  await draw(listing("joes"))
  expect(names()).toEqual(["Save joes"])
})

it("fills as soon as a list is ticked, on every card for that listing, and a slower answer never undoes it", async () => {
  const list = (saved: boolean) => [{ id: "l1", name: "Saved", saved, itemCount: saved ? 1 : 0 }]
  let answer: (ids: string[]) => void = () => {}
  api.loadSavedHere.mockImplementation(() => new Promise((done) => (answer = done)))
  api.loadSaveState.mockResolvedValue(list(false))
  api.setSaved.mockResolvedValueOnce(list(true)).mockResolvedValueOnce(list(false))
  await draw(
    <>
      <SaveDropdown listingId="joes" listingTitle="joes" />
      <SaveDropdown listingId="joes" listingTitle="joes" />
    </>
  )
  const tick = () => act(async () => document.querySelector<HTMLElement>("[role=menuitemcheckbox]")!.click())
  await act(async () => {
    document.querySelector("button")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
  })
  await settle()
  await tick()
  expect(names().slice(0, 2)).toEqual(["Saved joes", "Saved joes"])
  // The page's own question went out before the tick and comes back after it.
  await act(async () => answer([]))
  expect(names().slice(0, 2)).toEqual(["Saved joes", "Saved joes"])
  await tick()
  expect(names().slice(0, 2)).toEqual(["Save joes", "Save joes"])
})

it("says a new list needs a name under its box, and stays open", async () => {
  api.loadSavedHere.mockResolvedValue([])
  api.loadSaveState.mockResolvedValue([])
  await draw(listing("joes"))
  const button = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
  await act(async () => void button("Save joes").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
  await settle()
  await act(async () => button("Create saved list").click())
  const box = document.querySelector<HTMLInputElement>('input[aria-label="New saved list name"]')!
  expect(document.activeElement).toBe(box)
  expect(document.getElementById(box.getAttribute("aria-describedby")!)?.textContent).toBe("Give it a name.")
  expect(api.createSavedList).not.toHaveBeenCalled()
  const { showErrorToast } = await import("@/lib/toast/error-toast")
  expect(showErrorToast).not.toHaveBeenCalled()

  // Opened again, it starts with nothing marked.
  const press = (target: Element, key: string) => act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })))
  await press(document.querySelector("[role=menu]")!, "Escape")
  await settle()
  expect(document.querySelector("[role=menu]")).toBeNull()
  await press(button("Save joes"), "Enter")
  await settle()
  expect(document.querySelector("[role=menu]")).not.toBeNull()
  expect(document.body.textContent).not.toContain("Give it a name.")
})

it("opens the save menu by itself for somebody back from signing in, on the button they can see", async () => {
  api.loadSavedHere.mockResolvedValue([])
  api.loadSaveState.mockResolvedValue([])
  const kept = { kind: "save", id: "joes", page: `${window.location.pathname}${window.location.search}`, at: Date.now() }
  window.sessionStorage.setItem("directory-after-sign-in", JSON.stringify(kept))
  // jsdom lays nothing out, so every button is hidden until told otherwise.
  await draw(listing("joes"))
  expect(document.querySelector("[role=menu]")).toBeNull()
  const seen = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList)
  await draw(<div>{listing("joes")}</div>)
  seen.mockRestore()
  expect(document.querySelector("[role=menu]")).not.toBeNull()
  expect(window.sessionStorage.getItem("directory-after-sign-in")).toBeNull()
})
