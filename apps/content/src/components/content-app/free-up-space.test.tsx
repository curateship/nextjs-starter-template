// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import type { VideoFreeUpPlan } from "@/lib/video/free-up-space"

/** Free up space's window (free-up-space.md): the plan is read, the window asks, and the press goes to the server. */
const calls = vi.hoisted(() => ({ plans: [] as VideoFreeUpPlan[], started: [] as boolean[] }))
vi.mock("@/lib/api/video/free-up-space", () => ({
  loadFreeUpPlans: async () => calls.plans,
  startFreeingUpSpace: async (_scope: unknown, includeShared: boolean) => {
    calls.started.push(includeShared)
  },
  undoFreeingUpSpace: async () => undefined,
  getFreeUpErrorMessage: String,
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

const { useFreeUpSpace } = await import("@/components/content-app/free-up-space")

const GB = 1024 ** 3
let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  root = host = null
  calls.started = []
})

function plan(extra: Partial<VideoFreeUpPlan> = {}): VideoFreeUpPlan {
  return {
    videoId: "v1",
    name: "Rain walk",
    refused: null,
    originals: [],
    exports: [{ exportId: "best", quality: "high", aspect: "16:9", sizeBytes: GB, createdAt: "2026-12-02T10:00:00.000Z", shared: true, archiveCopies: 0, archiveBytes: 0 }],
    savedVersions: 0,
    running: null,
    finishing: false,
    ...extra,
  }
}

function Harness() {
  const { ask, dialog } = useFreeUpSpace()
  return (
    <TooltipProvider>
      <button type="button" onClick={() => ask({ videoIds: ["v1"] })}>
        Ask
      </button>
      {dialog}
    </TooltipProvider>
  )
}

async function openWindow() {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(<Harness />))
  await act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Ask")!.click())
}

const button = (name: RegExp) => [...document.querySelectorAll("button")].find((b) => name.test(b.textContent ?? ""))

describe("the Free up space window (Polish/13 Parts 9 and 38)", () => {
  it("offers to delete the shared exports when only they are left, and its press ticks the box", async () => {
    calls.plans = [plan()]
    await openWindow()
    expect(document.body.textContent).toContain("Only exports with a live share link are left.")
    expect(document.querySelector("#free-up-shared")).toBeNull()
    await act(async () => button(/^Delete the shared exports too, /)!.click())
    expect(calls.started).toEqual([true])
  })

  it("names each original's download, so every link says which file", async () => {
    calls.plans = [plan({ originals: [{ mediaId: "m1", name: "walk.mov", sizeBytes: 20 * GB, skipped: null, needsCopy: false }] })]
    await openWindow()
    const link = document.querySelector<HTMLAnchorElement>('a[aria-label="Download walk.mov"]')
    expect(link?.getAttribute("href")).toBe("/api/v1/video/media/m1/original")
    expect(button(/^Free up about /)).toBeTruthy()
  })
})
