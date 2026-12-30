// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ loadTrackerSettings: vi.fn(), saveTrackerSettingsPart: vi.fn() }))
vi.mock("@/lib/api/city-tracker/settings", () => api)
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

import { TrackerSettingsCard } from "@/components/city-tracker/tracker-settings-card"
import { TooltipProvider } from "@/components/ui/tooltip"
import { TRACKER_SETTING_DEFAULTS, withTrackerAnswers } from "@/lib/city-tracker/tracker-settings"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
beforeEach(async () => {
  // The card starts folded, and remembers that it was opened.
  window.localStorage.clear()
  api.loadTrackerSettings.mockReset().mockResolvedValue(TRACKER_SETTING_DEFAULTS)
  api.saveTrackerSettingsPart.mockReset()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <TrackerSettingsCard />
      </TooltipProvider>
    )
  )
  if (!box("soon")) await act(async () => document.querySelector<HTMLElement>("button[aria-expanded='false']")!.click())
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const box = (status: string) => document.querySelector<HTMLTextAreaElement>(`#tracker-intro-${status}`)!
const type = (status: string, words: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(status), words)
    box(status).dispatchEvent(new Event("input", { bubbles: true }))
  })
const leave = (status: string) => act(async () => void box(status).dispatchEvent(new FocusEvent("focusout", { bubbles: true })))

/** Leaves "Opening soon" with its save still on the way, and starts typing in "Just opened". */
async function typeInTwo() {
  let answer!: { done: (value: unknown) => void; fail: (error: Error) => void }
  api.saveTrackerSettingsPart.mockReturnValueOnce(new Promise((done, fail) => (answer = { done, fail })))
  await type("soon", "On the way.")
  await leave("soon")
  await type("open", "Half a sen")
  return answer
}

it("saving one introduction leaves another that is half typed alone", async () => {
  const answer = await typeInTwo()
  expect(api.saveTrackerSettingsPart).toHaveBeenCalledWith({ intros: { soon: "On the way." } })
  await act(async () => answer.done(withTrackerAnswers(TRACKER_SETTING_DEFAULTS, { intros: { soon: "On the way." } })))
  expect(box("soon").value).toBe("On the way.")
  expect(box("open").value).toBe("Half a sen")
})

it("a refused introduction goes back, and only that one", async () => {
  const answer = await typeInTwo()
  await act(async () => answer.fail(new Error("no")))
  expect(box("soon").value).toBe(TRACKER_SETTING_DEFAULTS.intros.soon)
  expect(box("open").value).toBe("Half a sen")
})
