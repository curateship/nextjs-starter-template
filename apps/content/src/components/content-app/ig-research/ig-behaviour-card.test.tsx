// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))
vi.mock("@/components/settings/collapsible-settings-card", () => ({ CollapsibleSettingsCard: ({ children }: { children: React.ReactNode }) => <section>{children}</section> }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => undefined }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
const api = vi.hoisted(() => ({
  loadIgReaders: vi.fn(),
  saveIgPostsPerDayFn: vi.fn(),
  saveIgTrackerPostsPerDayFn: vi.fn(),
  saveSignedOutPostsPerDayFn: vi.fn(),
}))
vi.mock("@/lib/api/content-app/ig-research", () => ({ ...api, addIgReaderFn: vi.fn(), removeIgReaderFn: vi.fn(), saveSignedOutProxyFn: vi.fn(), getIgResearchErrorMessage: (error: Error) => error.message }))

import { TooltipProvider } from "@/components/ui/tooltip"
import { showErrorToast } from "@/lib/toast/error-toast"

import { IgBehaviourCard } from "./ig-behaviour-card"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root
let host: HTMLElement
const open = async () => {
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  await act(async () => root.render(<TooltipProvider><IgBehaviourCard profiles={[]} /></TooltipProvider>))
}
const leave = async () => {
  await act(async () => root.unmount())
  host.remove()
}
beforeEach(() => {
  vi.clearAllMocks()
  api.loadIgReaders.mockResolvedValue({
    readers: [],
    postsPerDay: 200,
    trackerPostsPerDay: 100,
    signedOut: { proxy: "none", proxies: [], postsPerDay: 500, postsToday: 0, stoppedReason: null },
  })
  for (const save of [api.saveIgPostsPerDayFn, api.saveIgTrackerPostsPerDayFn, api.saveSignedOutPostsPerDayFn]) save.mockImplementation(async (next: number) => next)
})
afterEach(() => host.remove())

const box = (id: string) => host.querySelector<HTMLInputElement>(`#content-instagram-${id}`)!
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })

/** The three numbers in the ⋮ of Projects, under Behaviour's Instagram card save when you leave (Polish/21 Part 5). */
describe("Instagram's numbers", () => {
  it.each([
    ["posts-per-day", "saveIgPostsPerDayFn", 200],
    ["tracker-posts-per-day", "saveIgTrackerPostsPerDayFn", 100],
    ["signed-out-posts-per-day", "saveSignedOutPostsPerDayFn", 500],
  ] as const)("%s is saved on leaving, and a refused one is not shown again", async (id, save, before) => {
    await open()
    await type(id, "90")
    expect(api[save]).not.toHaveBeenCalled()
    await leave()
    expect(api[save]).toHaveBeenCalledExactlyOnceWith(90)

    await open()
    api[save].mockRejectedValueOnce(new Error("Refused."))
    await type(id, "80")
    await leave()
    expect(showErrorToast).toHaveBeenCalledWith("Refused.")
    // Coming back draws at once from what is held, before the server answers.
    api.loadIgReaders.mockImplementation(() => new Promise(() => undefined))
    await open()
    expect(box(id).value).toBe(String(before))
    await leave()
  })

  it("saves two numbers typed one after the other, and nothing outside the limits", async () => {
    await open()
    await type("posts-per-day", "150")
    await type("tracker-posts-per-day", "70")
    await type("signed-out-posts-per-day", "99999999")
    await leave()
    expect(api.saveIgPostsPerDayFn).toHaveBeenCalledExactlyOnceWith(150)
    expect(api.saveIgTrackerPostsPerDayFn).toHaveBeenCalledExactlyOnceWith(70)
    expect(api.saveSignedOutPostsPerDayFn).not.toHaveBeenCalled()
  })
})
