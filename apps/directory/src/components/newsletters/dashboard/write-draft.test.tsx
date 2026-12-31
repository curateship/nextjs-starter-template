// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ write: vi.fn(async () => ({ id: "job" })), arrive: null as (() => void) | null }))
vi.mock("@/lib/api/newsletters/templates", () => ({
  loadNewsletterTemplates: () =>
    new Promise((resolve) => {
      api.arrive = () => resolve([{ id: "weekly", name: "Weekly newsletter", isMain: true }, { id: "friday", name: "Friday roundup", isMain: false }])
    }),
}))
vi.mock("@/lib/api/newsletters/newsletters", () => ({ writeNewsletterDraft: api.write }))
vi.mock("@/lib/api/newsletters/errors", () => ({ getNewsletterErrorMessage: String }))

import { WriteDraftDropdown } from "@/components/newsletters/dashboard/write-draft"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

/** Write a draft (task newsletters/01, Part 28). */
it("lands on the main template when the templates arrive after it was opened", async () => {
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <WriteDraftDropdown onStarted={() => {}} />
      </TooltipProvider>
    )
  )
  await act(async () => container.querySelector("button")!.click())
  const template = () => document.querySelector('[role="combobox"]')!.textContent
  expect(template()).toBe("Reading the templates")

  await act(async () => api.arrive!())
  expect(template()).toBe("Weekly newsletter, the main one")

  await act(async () => [...document.querySelectorAll("button")].find((button) => button.textContent === "Write the draft")!.click())
  expect(api.write).toHaveBeenCalledWith({ templateId: null, chosen: null })
  await act(async () => root.unmount())
})
