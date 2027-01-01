// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { RecordNotice, RecordStatusDot, RecordStatusProvider } from "@/components/shared/record-status"
import { RecordFooter } from "@/components/shared/record-footer"

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

const draw = (ui: React.ReactNode) => act(async () => root.render(ui))
const dot = () => host.querySelector<HTMLElement>("[data-slot=record-status]")
const tip = () => document.querySelector("[data-slot=record-status-tip]")
const PUBLISHED = { label: "Published", dot: "bg-green-600" }

function Record({ gaps, onFix }: { gaps: string | null; onFix?: () => void }) {
  return (
    <RecordStatusProvider>
      <header>
        <RecordStatusDot status={PUBLISHED} />
      </header>
      <main>{gaps ? <RecordNotice onClick={onFix}>{gaps}</RecordNotice> : null}</main>
    </RecordStatusProvider>
  )
}

test("a notice in a record turns its dot orange and shows only once the dot is clicked", async () => {
  await draw(<Record gaps="No photo" />)
  expect(host.querySelector("main")?.textContent).toBe("")
  expect(dot()?.querySelector(".bg-amber-500")).not.toBeNull()
  expect(dot()?.getAttribute("aria-label")).toBe("Status: Published, needs a look")
  await act(async () => dot()?.click())
  expect(tip()?.textContent).toBe("PublishedNo photo")

  // What it lacked was filled in while the tip was open: only the status is left.
  await draw(<Record gaps={null} />)
  expect(dot()?.querySelector(".bg-green-600")).not.toBeNull()
  expect(tip()?.textContent).toBe("Published")
})

test("a notice that goes somewhere shuts the tip and goes there", async () => {
  const onFix = vi.fn()
  await draw(<Record gaps="A change is waiting" onFix={onFix} />)
  await act(async () => dot()?.click())
  await act(async () => tip()?.querySelector("button")?.click())
  expect(onFix).toHaveBeenCalledOnce()
  expect(dot()?.getAttribute("data-state")).toBe("closed")
})

test("a record with no status and nothing to say has no dot, and a form keeps its orange box", async () => {
  await draw(
    <RecordStatusProvider>
      <RecordStatusDot />
    </RecordStatusProvider>
  )
  expect(dot()).toBeNull()
  await draw(<RecordNotice>You may have this place already.</RecordNotice>)
  expect(host.querySelector("[role=note]")?.textContent).toBe("You may have this place already.")
})

test("the footer's ⋮ has an eye for each button and no heading", async () => {
  const act1 = { tick: "page", label: "View the page", icon: () => null, act: () => undefined }
  await draw(
    <RecordFooter
      kind="listing"
      defaults={["page"]}
      label="More for this listing"
      actions={[act1 as never, { ...act1, tick: "copy", label: "Copy link" } as never]}
    />
  )
  await act(async () => host.querySelector<HTMLElement>('[aria-label="More for this listing"]')?.click())
  const box = document.querySelector('[role=dialog][aria-label="More for this listing"]')
  expect(box?.querySelector('[aria-label="Hide View the page from the footer"]')).not.toBeNull()
  expect(box?.querySelector('[aria-label="Show Copy link in the footer"]')).not.toBeNull()
  expect(box?.textContent).toBe("View the pageCopy link")
  expect(box?.querySelector("[role=checkbox]")).toBeNull()
})
