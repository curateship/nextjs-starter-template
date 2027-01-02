// @vitest-environment jsdom
import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { MenuBand, MenuBoxRow, MenuChoiceRow, MenuSwitchRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { collapseStorageKey } from "@/lib/remembered-choice"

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

/** An address can name one row: the ⋮ opens at it, out of a folded toggle too (Tyler's polish picks, 1 Jan 2027). */
const frames = () => act(async () => void (await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))))))
const onChange = vi.fn()

async function openAsked(asked: string, onAnswered: () => void) {
  localStorage.setItem(collapseStorageKey.settingsCard("asked-band"), "closed")
  const content = (
    <MenuBand storageId="asked-band" icon={<i />} title="Listing pages">
      <MenuSwitchRow id="badges" icon={<i />} label="Badges" tip="Owners can share a badge." on={false} onChange={onChange} />
      <MenuBoxRow id="city" icon={<i />} label="City" value="Toronto">
        <input aria-label="City name" />
      </MenuBoxRow>
      <MenuViewRow id="map" icon={<i />} label="Map" value="Needs a key" missing view={() => <p>The map view</p>} />
    </MenuBand>
  )
  await act(async () =>
    root.render(<TabbedMenu key="asked" label="More" flat open asked={asked} onAnswered={onAnswered} tabs={[{ value: "settings", label: "Settings", content }]} />)
  )
  await frames()
}

it("opens a folded toggle at the view an address asked for", async () => {
  const answered = vi.fn()
  await openAsked("map", answered)
  expect(answered).toHaveBeenCalledTimes(1)
  expect(document.body.textContent).toContain("The map view")
})

it("opens the box of a row asked for, and puts the keyboard on one that is on or off", async () => {
  await openAsked("city", () => {})
  expect(document.querySelector('[aria-label="City name"]')).not.toBeNull()
  await act(async () => root.render(null))
  await openAsked("badges", () => {})
  expect(document.activeElement?.getAttribute("data-menu-row")).toBe("badges")
  expect(onChange).not.toHaveBeenCalled()
})

it("leaves everything folded for a name that is no row", async () => {
  const answered = vi.fn()
  await openAsked("gone", answered)
  expect(answered).not.toHaveBeenCalled()
  expect(document.querySelector('[data-menu-row="map"]')!.closest(".hidden")).not.toBeNull()
})

it("flips an on or off row with one click and says so", async () => {
  await openAsked("badges", () => {})
  const row = document.querySelector<HTMLElement>('[data-menu-row="badges"]')!
  expect(row.textContent).toContain("Off")
  expect(row.getAttribute("aria-checked")).toBe("false")
  await act(async () => row.click())
  expect(onChange).toHaveBeenCalledWith(true)
})

it("draws a box row's name over its box and its footer, says when it shuts, and opens nothing while it is off", async () => {
  const onLeave = vi.fn()
  const told: boolean[] = []
  function CapRow({ disabled = false }: { disabled?: boolean }) {
    const [open, setOpen] = useState(!disabled)
    return (
      <MenuBoxRow
        id="cap"
        icon={<i />}
        label="Cap"
        value="$20"
        title="Monthly cap, in dollars"
        disabled={disabled}
        open={open}
        onOpenChange={setOpen}
        onLeave={onLeave}
        footer={(close) => (
          <button type="button" onClick={close}>
            Done
          </button>
        )}
      >
        {(_close, isOpen) => {
          told.push(isOpen)
          return <input aria-label="Cap in dollars" />
        }}
      </MenuBoxRow>
    )
  }
  const draw = (key: string, content: React.ReactNode) =>
    act(async () => root.render(<TabbedMenu key={key} label="More" flat open tabs={[{ value: "settings", label: "Settings", content }]} />))

  await draw("on", <CapRow />)
  await frames()
  expect(document.querySelector("[data-slot=box-dropdown-title]")?.textContent).toBe("Monthly cap, in dollars")
  expect(told.at(-1)).toBe(true)
  await act(async () => document.querySelector<HTMLElement>("[data-slot=box-dropdown-footer] button")!.click())
  expect(onLeave).toHaveBeenCalledTimes(1)
  expect(told.at(-1)).toBe(false)
  expect(document.querySelector('[aria-label="Cap in dollars"]')).toBeNull()

  await draw("off", <CapRow disabled />)
  await frames()
  const row = document.querySelector<HTMLButtonElement>('[data-menu-row="cap"]')!
  expect(row.disabled).toBe(true)
  await act(async () => row.click())
  expect(document.querySelector('[aria-label="Cap in dollars"]')).toBeNull()
})
