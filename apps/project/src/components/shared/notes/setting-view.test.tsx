// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import { SettingFooterButtons, SettingView } from "@/components/shared/notes/setting-view"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

it("draws a setting's own buttons in the footer, over the Changes line", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  const test = vi.fn()
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  await act(async () =>
    root.render(
      <TooltipProvider>
        <DropdownViews open onOpenChange={() => undefined}>
          <DropdownViewsContent aria-label="Map">
            <SettingView title="Map" state="saved" onLeave={() => undefined}>
              <p data-body="">The key</p>
              <SettingFooterButtons>
                <button type="button" onClick={test}>Test this key</button>
              </SettingFooterButtons>
            </SettingView>
          </DropdownViewsContent>
        </DropdownViews>
      </TooltipProvider>
    )
  )
  const button = [...document.querySelectorAll("button")].find((one) => one.textContent === "Test this key")!
  const changes = document.querySelector("[role=status]")!
  expect(button.parentElement!.nextElementSibling).toBe(changes)
  expect(document.querySelector("[data-body]")!.parentElement!.contains(button)).toBe(false)
  await act(async () => button.click())
  expect(test).toHaveBeenCalledTimes(1)
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})
