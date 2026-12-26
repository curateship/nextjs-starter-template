import { describe, expect, it } from "vitest"

import { appendOlderPage, mergeNewestPage } from "@/lib/broadcasts/delivery-list"
import type { BroadcastDeliveryItem } from "@/lib/api/email/broadcasts"

const row = (id: string): BroadcastDeliveryItem => ({
  id,
  toEmail: `${id}@example.test`,
  status: "sent",
  error: null,
  created_at: "2026-12-04T00:00:00.000Z",
})

/**
 * The Sending tab reads its newest page again after every batch. Rows already
 * brought in with Load more must stay, or they vanish mid-send.
 */
describe("the Sending tab's list while a newsletter goes out", () => {
  it("puts the new batch on top and keeps the older rows already loaded", () => {
    const loaded = { rows: [row("c"), row("b"), row("a")], hasMore: false }
    const merged = mergeNewestPage(loaded, { deliveries: [row("d"), row("c")], hasMore: true })
    expect(merged.rows.map((item) => item.id)).toEqual(["d", "c", "b", "a"])
    // The older rows were already loaded to the end, so there is still no more.
    expect(merged.hasMore).toBe(false)
  })

  it("takes the page's own answer when nothing older was loaded", () => {
    const merged = mergeNewestPage({ rows: [], hasMore: false }, { deliveries: [row("a")], hasMore: true })
    expect(merged).toEqual({ rows: [row("a")], hasMore: true })
  })

  it("starts again from the page when more went out than one page holds", () => {
    // Shown: c, b, a. Since then e and d went out, but the page holds only
    // the newest one. Keeping c, b, a under it would hide d.
    const loaded = { rows: [row("c"), row("b"), row("a")], hasMore: false }
    const merged = mergeNewestPage(loaded, { deliveries: [row("e")], hasMore: true })
    expect(merged).toEqual({ rows: [row("e")], hasMore: true })
  })

  it("Load more leaves out rows a new batch pushed back onto its page", () => {
    const loaded = { rows: [row("d"), row("c")], hasMore: true }
    const added = appendOlderPage(loaded, { deliveries: [row("c"), row("b")], hasMore: false })
    expect(added.rows.map((item) => item.id)).toEqual(["d", "c", "b"])
    expect(added.hasMore).toBe(false)
  })
})

