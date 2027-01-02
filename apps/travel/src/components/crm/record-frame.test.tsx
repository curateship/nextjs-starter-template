// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { RecordFrame } from "@/components/crm/record-frame"
import { TooltipProvider } from "@/components/ui/tooltip"

/** What a record may put at the start of its header, and the row of tabs under it. */

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})
const draw = (frame: Partial<React.ComponentProps<typeof RecordFrame>>) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <RecordFrame avatar="SA" title="Sam" body="The record" hideLabel="Hide the person" {...frame} />
      </TooltipProvider>
    )
  )
const slot = (name: string) => host.querySelector(`[data-slot=${name}]`)

it("draws initials in a circle, a picture at their size, and an icon bare", async () => {
  await draw({})
  expect(slot("avatar")?.textContent).toBe("SA")

  await draw({ avatar: { picture: <img alt="" src="data:," /> } })
  expect(slot("avatar")).toBeNull()
  expect(slot("record-picture")?.className).toContain("size-8")
  expect(slot("record-picture")?.querySelector("img")).not.toBeNull()

  await draw({ avatar: <svg data-icon="" /> })
  expect(slot("record-picture")).toBeNull()
  expect(host.querySelector("[data-icon]")?.parentElement?.className).toContain("size-6")
})

it("has a row for its tabs between the header and the body, and no empty one without them", async () => {
  await draw({})
  expect(slot("record-tabs")).toBeNull()

  await draw({ tabs: <button type="button">Chat</button> })
  const tabs = slot("record-tabs")!
  expect(tabs.textContent).toBe("Chat")
  const after = (earlier: Element, later: Element) => Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING)
  expect(after(slot("dashboard-card-header")!, tabs)).toBe(true)
  expect(after(tabs, host.querySelector("[data-side-panel-body]")!)).toBe(true)
})

it("draws the shared back arrow in the avatar's place, and a click on it goes back", async () => {
  const leave = vi.fn()
  await draw({ back: { label: "Back to the emails", onClick: leave } })
  const arrow = slot("header-back") as HTMLButtonElement
  expect(arrow.getAttribute("aria-label")).toBe("Back to the emails")
  expect(slot("avatar")).toBeNull()
  await act(async () => arrow.click())
  expect(leave).toHaveBeenCalledTimes(1)

  await draw({})
  expect(slot("header-back")).toBeNull()
})
