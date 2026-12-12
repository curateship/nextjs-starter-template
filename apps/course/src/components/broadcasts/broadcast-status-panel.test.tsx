// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  loadBroadcastDeliveries: vi.fn(),
  loadBroadcastStats: vi.fn(),
}))
vi.mock("@/lib/api/email/broadcasts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadBroadcastDeliveries: api.loadBroadcastDeliveries,
  loadBroadcastStats: api.loadBroadcastStats,
}))

import { BroadcastStatusPanel } from "@/components/broadcasts/broadcast-status-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { BroadcastDetail } from "@/lib/api/email/broadcasts"
import { DEFAULT_DRIP_CONFIG } from "@/lib/broadcasts/drip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const broadcast: BroadcastDetail = {
  id: "b1",
  name: "December news",
  subject: "A site editor that gives you the code",
  status: "paused",
  totalRecipients: 15060,
  totalSent: 9387,
  totalFailed: 1,
  sent_at: null,
  scheduled_at: null,
  next_batch_at: null,
  batchesSent: 32,
  updated_at: "2026-12-11T00:00:00.000Z",
  preheader: "",
  fromName: null,
  blocks: [],
  audienceFilter: { kind: "all" },
  dripConfig: DEFAULT_DRIP_CONFIG,
  pausedReason: "Paused by hand",
  created_at: "2026-12-04T00:00:00.000Z",
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe("a newsletter's send summary", () => {
  it("draws the counts, the rates and Recent sends under each day's count", async () => {
    const at = new Date(2026, 11, 11, 10, 30).toISOString()
    api.loadBroadcastStats.mockResolvedValue({
      sent: 9387,
      opened: 213,
      clicked: 13,
      bounced: 34,
      sentByDay: { "2026-12-11": 1458 },
    })
    api.loadBroadcastDeliveries.mockResolvedValue({
      hasMore: true,
      deliveries: [{ id: "d1", toEmail: "ann@example.test", status: "sent", error: null, created_at: at }],
    })

    await act(async () => {
      root.render(
        <TooltipProvider>
          <BroadcastStatusPanel broadcast={broadcast} segmentNames={{}} onUpdated={vi.fn()} />
        </TooltipProvider>
      )
    })

    const text = container.textContent ?? ""
    expect(text).toContain("Paused · Everyone subscribed")
    expect(text).toContain("9,387 of 15,060 sent")
    expect(text).toContain("Remaining5,672")
    expect(text).toContain("Batch32")
    expect(text).toContain("213")
    expect(text).toContain("2%")
    expect(text).toContain("· 1,458 sent")
    expect(text).toContain("ann@example.test")
    expect(text).toContain("Load more")
    expect(api.loadBroadcastDeliveries).toHaveBeenCalledWith("b1", { limit: 25 })
  })
})
