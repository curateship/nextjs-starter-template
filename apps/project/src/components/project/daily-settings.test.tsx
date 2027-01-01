// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { DailySettingsDropdown } from "@/components/project/daily-settings"
import { MySettingsMenu } from "@/components/project/my-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { DailyCard } from "@/lib/api/project/daily-card"

/*
 * Tyler, 1 Jan 2027: "Notification should have its own tab. Daily card settings
 * should move to its own block dropdown".
 */

vi.mock("@tanstack/react-router", () => ({
  createLink: (Component: unknown) => Component,
  useRouter: () => ({ invalidate: vi.fn() }),
  getRouteApi: () => ({ useLoaderData: () => ({}) }),
}))

const DAILY = {
  settings: {
    hours: { morning: "05:00", afternoon: "12:00", night: "18:00" },
    city: null,
    reminders: { morning: null, afternoon: null, night: null },
    sections: ["meeting", "routine", "tomorrow"],
    hidden: [],
  },
  admin: { habits: [], retired: [] },
} as unknown as DailyCard

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const draw = (node: React.ReactNode) => act(() => root.render(<TooltipProvider>{node}</TooltipProvider>))
const button = (words: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.trim() === words)!
const escape = () =>
  act(() => {
    ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
  })

it("gives Notifications a tab of its own beside Settings", () => {
  draw(
    <MySettingsMenu
      page={{ cover: { url: null, images: [] }, locked: false, saveCover: vi.fn(), saveLock: vi.fn() }}
      rows={null}
      notices={{ off: [], siteAdmin: true }}
    />
  )
  act(() => document.querySelector<HTMLButtonElement>('[aria-label="My settings"]')!.click())
  expect([...document.querySelectorAll("[role=tab]")].map((tab) => tab.textContent)).toEqual(["Settings", "Notifications"])
  expect(document.body.textContent).not.toContain("Daily card")
})

it("closes a new habit's name box on Escape, and the dropdown on the next", () => {
  const onClose = vi.fn()
  draw(<DailySettingsDropdown shown="habits" daily={DAILY} onClose={onClose} />)
  act(() => button("Add morning habit").click())
  const name = document.querySelector<HTMLInputElement>('[aria-label="New morning habit"]')!
  act(() => name.focus())
  escape()
  expect(onClose).not.toHaveBeenCalled()
  expect(document.querySelector('[aria-label="New morning habit"]')).toBeNull()
  escape()
  expect(onClose).toHaveBeenCalledTimes(1)
})

it("leaves the field being typed in before it shuts, which is what saves it", () => {
  const order: string[] = []
  draw(<DailySettingsDropdown shown="habits" daily={DAILY} onClose={() => order.push("shut")} />)
  const hour = document.querySelector<HTMLInputElement>('[aria-label="Morning starts"]')!
  act(() => hour.focus())
  hour.addEventListener("blur", () => order.push("left"))
  escape()
  expect(order).toEqual(["left", "shut"])
})
