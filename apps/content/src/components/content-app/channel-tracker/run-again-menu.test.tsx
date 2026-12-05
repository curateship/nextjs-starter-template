// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { RunAgainMenu } from "@/components/content-app/channel-tracker/run-again-menu"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
})

async function mount(node: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(<TooltipProvider>{node}</TooltipProvider>))
}
const button = (name: string) => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === name || each.getAttribute("aria-label") === name) as HTMLElement

describe("Run again on a YT tally (Misc 4)", () => {
  it("offers Get new videos and Refresh everything, and says which was picked", async () => {
    const onRun = vi.fn()
    await mount(<RunAgainMenu running={false} onRun={onRun} />)
    await act(async () => button("Run again").click())
    expect([...document.querySelectorAll('[data-slot="popover-content"] button')].map((each) => each.textContent?.trim())).toEqual(["Get new videos", "Refresh everything"])
    await act(async () => button("Get new videos").click())
    expect(onRun).toHaveBeenLastCalledWith(true)
    await act(async () => button("Run again").click())
    await act(async () => button("Refresh everything").click())
    expect(onRun).toHaveBeenLastCalledWith(false)
  })

  it("reads Running… and can't be pressed while a run goes", async () => {
    await mount(<RunAgainMenu running onRun={() => undefined} />)
    expect(button("Run again").textContent).toContain("Running…")
    expect(button("Run again").hasAttribute("disabled")).toBe(true)
  })
})
