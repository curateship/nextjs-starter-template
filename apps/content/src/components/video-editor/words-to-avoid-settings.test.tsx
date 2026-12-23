// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

const toasts = vi.hoisted(() => ({ errors: [] as string[] }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: (message: string) => toasts.errors.push(message), dismissErrorToast: () => {}, useErrorToast: () => {} }))
const api = vi.hoisted(() => ({ loadWordsToAvoid: vi.fn(async () => ({ words: ["coming soon"], anyYear: true })), saveWordsToAvoidList: vi.fn(async () => {}) }))
vi.mock("@/lib/api/video/words-to-avoid", () => api)
vi.mock("@/components/settings/collapsible-settings-card", () => ({ CollapsibleSettingsCard: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => {} }))

import WordsToAvoidSettings from "@/components/video-editor/words-to-avoid-settings"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

afterEach(() => {
  document.body.innerHTML = ""
})

// Polish/19 Part 38: the reason used to show only as a red message that fades.
it("keeps the reason under the box from leaving it until the list is right", async () => {
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <WordsToAvoidSettings />
      </TooltipProvider>
    )
  )
  const box = container.querySelector("textarea")!
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!
  const type = (value: string) =>
    act(async () => {
      set.call(box, value)
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
  const reason = () => container.querySelector("#words-to-avoid-problem")

  await type("x".repeat(61))
  expect(reason()).toBeNull()
  await act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
  expect(reason()?.textContent).toBeTruthy()
  expect(box.getAttribute("aria-describedby")).toBe("words-to-avoid-problem")
  expect(toasts.errors).toEqual([])
  expect(api.saveWordsToAvoidList).not.toHaveBeenCalled()

  await type("on now")
  expect(reason()).toBeNull()
  await act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
  expect(api.saveWordsToAvoidList).toHaveBeenCalledWith({ words: ["on now"], anyYear: true })
  act(() => root.unmount())
})
