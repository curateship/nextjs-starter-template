// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { MenuChoiceRow } from "@/components/shared/notes/menu-views"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"

/** A ⋮'s row with a few choices (Tyler, 1 Jan 2027: "does not need open its own panel"). */

let host: HTMLDivElement
let root: Root
const onPick = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = () => {}
  onPick.mockClear()
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  const row = (
    <MenuChoiceRow
      id="around"
      icon={<i />}
      label="Getting around"
      tip="How you get from one place to the next."
      value="Walk"
      options={[{ value: "walk", label: "Walk" }, { value: "drive", label: "Drive" }]}
      selected="walk"
      onPick={onPick}
    />
  )
  await act(async () => root.render(<TabbedMenu label="More" flat tabs={[{ value: "settings", label: "Settings", content: row }]} />))
  await act(async () => host.querySelector<HTMLElement>('[aria-label="More"]')!.click())
  await act(async () => void rowButton().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

const rowButton = () => document.querySelector<HTMLElement>('[data-menu-row="around"]')!
const choices = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]

it("drops its choices at the right edge, with the ⋮ still showing", () => {
  expect(choices().map((each) => each.textContent)).toEqual(["Walk", "Drive"])
  expect(document.querySelector('[data-slot="dropdown-menu-content"]')!.getAttribute("data-align")).toBe("end")
  expect(rowButton().closest(".hidden")).toBeNull()
})

it("picks on one click and keeps the ⋮ open, and the choice it has saves nothing", async () => {
  await act(async () => choices()[1].click())
  expect(onPick.mock.calls).toEqual([["drive"]])
  expect(choices()).toEqual([])
  expect(rowButton()).not.toBeNull()
  await act(async () => void rowButton().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })))
  await act(async () => choices()[0].click())
  expect(onPick).toHaveBeenCalledTimes(1)
})

it("has its i after the name, as a button of its own", () => {
  const tip = document.querySelector('[aria-label="About Getting around"]')!
  expect(tip.closest('[data-menu-row="around"]')).toBeNull()
})
