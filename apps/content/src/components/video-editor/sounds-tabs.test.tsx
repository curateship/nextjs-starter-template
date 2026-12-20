// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import { SoundsTabActions, SoundsTabsHeader } from "@/components/video-editor/sounds-tabs"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Tabs } from "@/components/ui/tabs"
import { SoundsActionsSlotContext, type SoundsTab } from "@/lib/video/sounds-tabs"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
})

function Panel() {
  const [tab, setTab] = React.useState<SoundsTab>("voiceovers")
  const [slot, setSlot] = React.useState<HTMLDivElement | null>(null)
  return (
    <Tabs value={tab}>
      <SoundsTabsHeader tab={tab} onTabChange={setTab} slotRef={setSlot} />
      <SoundsActionsSlotContext.Provider value={slot}>
        <SoundsTabActions key={tab}>
          <button type="button">{`Add to ${tab}`}</button>
        </SoundsTabActions>
      </SoundsActionsSlotContext.Provider>
    </Tabs>
  )
}

describe("the Sounds panel's header", () => {
  it("keeps the line under the tabs when the tab changes, so it can slide, and swaps the buttons", async () => {
    const host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root?.render(<TooltipProvider><Panel /></TooltipProvider>))
    const line = document.querySelector("[data-slot=dashboard-tab-line]")
    expect(line).not.toBeNull()
    expect(document.body.textContent).toContain("Add to voiceovers")

    const music = [...document.querySelectorAll<HTMLElement>("[role=tab]")].find((tab) => tab.textContent === "Music")!
    await act(async () => music.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))

    expect(music.getAttribute("data-state")).toBe("active")
    expect(document.querySelector("[data-slot=dashboard-tab-line]")).toBe(line)
    expect(document.body.textContent).toContain("Add to music")
    expect(document.body.textContent).not.toContain("Add to voiceovers")
  })
})
