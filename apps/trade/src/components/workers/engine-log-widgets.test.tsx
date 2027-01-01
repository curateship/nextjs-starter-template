// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/lib/api/trade/trading-engine-settings", () => ({
  loadEngineDowntime: vi.fn(),
  loadEngineErrors: vi.fn(),
  getEngineDowntimeErrorMessage: () => "Could not read the downtime",
  getEngineErrorsErrorMessage: () => "Could not read the errors",
}))

import { TooltipProvider } from "@/components/ui/tooltip"
import { EngineDowntimeWidget, EngineErrorsWidget } from "@/components/workers/engine-log-widgets"
import { loadEngineDowntime, loadEngineErrors } from "@/lib/api/trade/trading-engine-settings"
import type { EngineErrorRow } from "@/lib/trade/engine-errors"

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  vi.useRealTimers()
})

const draw = (widget: React.ReactNode) => act(async () => root.render(<TooltipProvider>{widget}</TooltipProvider>))
const lines = () => [...host.querySelectorAll("tbody tr")].map((line) => line.textContent ?? "")

function row(over: Partial<EngineErrorRow> = {}): EngineErrorRow {
  return {
    id: crypto.randomUUID(),
    kind: "error",
    source: "ladder-worker",
    message: "Ladder loop failed: fetch failed",
    times: 1,
    firstSeenAt: "2026-09-05T03:12:00.000Z",
    lastSeenAt: "2026-09-05T03:12:00.000Z",
    ...over,
  }
}

// The first read of each is kept for the tab, so the failed one comes first.
it("says the downtime could not be read, and Try again reads it", async () => {
  vi.mocked(loadEngineDowntime).mockRejectedValueOnce(new Error("offline"))
  await draw(<EngineDowntimeWidget />)
  expect(host.textContent).toContain("Could not read the downtime")
  vi.mocked(loadEngineDowntime).mockResolvedValue({ outages: [], totalDowntimeMs: 0, checkedAt: "2026-09-06T12:00:00.000Z" })
  await act(async () => [...host.querySelectorAll("button")].find((one) => one.textContent === "Try again")!.click())
  // Says what was recorded, never that the engine was up the whole time.
  expect(host.textContent).toContain("No outages recorded in the last 30 days.")
})

it("lists each time the engine was down, the newest first, with the total", async () => {
  vi.mocked(loadEngineDowntime).mockResolvedValue({
    checkedAt: "2026-09-06T12:00:00.000Z",
    totalDowntimeMs: 150_000,
    outages: [
      { startedAt: "2026-09-05T12:00:00.000Z", endedAt: "2026-09-05T12:01:30.000Z", durationMs: 90_000 },
      { startedAt: "2026-09-06T11:59:00.000Z", endedAt: null, durationMs: 60_000 },
    ],
  })
  await draw(<EngineDowntimeWidget />)
  expect(lines()).toHaveLength(2)
  expect(lines()[0]).toContain("Still down")
  expect(lines()[0]).toContain("1 minute")
  expect(lines()[1]).toContain("1.5 minutes")
  expect(host.textContent).toContain("2.5 minutes in all, last 30 days")
})

it("lists the errors newest first, with the place, the repeats and a warning named in words", async () => {
  vi.mocked(loadEngineErrors).mockResolvedValue([
    row({ message: "Older", kind: "warning", lastSeenAt: "2026-09-05T01:00:00.000Z" }),
    row({ message: "Newer", times: 12, lastSeenAt: "2026-09-05T04:00:00.000Z" }),
  ])
  await draw(<EngineErrorsWidget />)
  expect(lines()[0]).toContain("Newer")
  expect(lines()[0]).toContain("ladder-worker, 12 times")
  expect(lines()[0]).toContain("2026")
  expect(lines()[1]).toContain("WarningOlder")
})

it("says a long outage in days", async () => {
  vi.mocked(loadEngineDowntime).mockResolvedValue({
    checkedAt: "2027-01-01T12:00:00.000Z",
    totalDowntimeMs: 3 * 3_600_000,
    outages: [{ startedAt: "2026-12-06T12:00:00.000Z", endedAt: null, durationMs: 25.7 * 86_400_000 }],
  })
  await draw(<EngineDowntimeWidget />)
  expect(lines()[0]).toContain("25.7 days")
  expect(host.textContent).toContain("3 hours in all, last 30 days")
})

it("opens the whole of an error with one click", async () => {
  vi.mocked(loadEngineErrors).mockResolvedValue([row()])
  await draw(<EngineErrorsWidget />)
  const message = host.querySelector<HTMLButtonElement>("tbody button")!
  expect(message.getAttribute("aria-expanded")).toBe("false")
  await act(async () => message.click())
  expect(message.getAttribute("aria-expanded")).toBe("true")
})

it("reads again once a minute, and not while the tab is out of view", async () => {
  vi.useFakeTimers()
  vi.mocked(loadEngineErrors).mockResolvedValue([])
  const view = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible")
  await draw(<EngineErrorsWidget />)
  expect(host.textContent).toContain("No errors recorded. The last 500 are kept.")
  await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)))
  expect(loadEngineErrors).toHaveBeenCalledTimes(2)
  view.mockReturnValue("hidden")
  await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)))
  expect(loadEngineErrors).toHaveBeenCalledTimes(2)
  view.mockRestore()
})
