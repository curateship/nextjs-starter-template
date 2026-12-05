import { describe, expect, it } from "vitest"

import {
  decideRenewal,
  FEATURED_GRACE_MS,
  type SavedRenewal,
  type SubscriptionFacts,
} from "@/lib/directory/featured-renewal"

const DAY = 24 * 60 * 60 * 1000
const jan1 = new Date("2027-01-01T00:00:00Z")
const feb1 = new Date("2027-02-01T00:00:00Z")
const mar1 = new Date("2027-03-01T00:00:00Z")

function saved(changes: Partial<SavedRenewal> = {}): SavedRenewal {
  return {
    status: "active",
    renewal: "on",
    paidThrough: feb1,
    endsAt: new Date(feb1.getTime() + FEATURED_GRACE_MS),
    ...changes,
  }
}

function facts(changes: Partial<SubscriptionFacts> = {}): SubscriptionFacts {
  return {
    status: "active",
    periodStart: jan1,
    periodEnd: feb1,
    cancelAtPeriodEnd: false,
    latestInvoice: { id: "in_1", status: "paid", amountPaid: 4900 },
    ...changes,
  }
}

describe("a monthly featured spot", () => {
  it("moves a paid month forward and counts its money once", () => {
    const paid = facts({
      periodStart: feb1,
      periodEnd: mar1,
      latestInvoice: { id: "in_2", status: "paid", amountPaid: 4900 },
    })
    const next = decideRenewal(saved(), paid, new Date(feb1.getTime() + DAY))
    expect(next).toMatchObject({ renewal: "on", paidThrough: mar1, addCents: 4900, cancelNow: false })
    expect(next.endsAt).toEqual(new Date(mar1.getTime() + 3 * DAY))

    // The same news a second time adds nothing.
    const again = decideRenewal(saved({ paidThrough: mar1, endsAt: next.endsAt }), paid, new Date(feb1.getTime() + DAY))
    expect(again.addCents).toBe(0)
  })

  it("stays up while a new month is waiting to be charged", () => {
    const waiting = facts({
      periodStart: feb1,
      periodEnd: mar1,
      latestInvoice: { id: "in_2", status: "draft", amountPaid: 0 },
    })
    const next = decideRenewal(saved(), waiting, new Date(feb1.getTime() + 60 * 60 * 1000))
    expect(next).toMatchObject({ renewal: "on", paidThrough: feb1, cancelNow: false, endedUnpaid: false })
    expect(next.endsAt.getTime()).toBe(feb1.getTime() + 3 * DAY)
  })

  it("keeps a declined card's spot for three days, then ends it and stops Stripe", () => {
    const declined = facts({
      status: "past_due",
      periodStart: feb1,
      periodEnd: mar1,
      latestInvoice: { id: "in_2", status: "open", amountPaid: 0 },
    })
    const dayTwo = decideRenewal(saved(), declined, new Date(feb1.getTime() + 2 * DAY))
    expect(dayTwo).toMatchObject({ renewal: "on", cancelNow: false, endedUnpaid: false })

    const at = new Date(feb1.getTime() + 3 * DAY + 1000)
    const over = decideRenewal(saved(), declined, at)
    expect(over).toMatchObject({ renewal: "ended", cancelNow: true, endedUnpaid: true, addCents: 0 })
    expect(over.endsAt.getTime()).toBeLessThanOrEqual(at.getTime())
  })

  it("runs a cancelled month to its paid end with no grace", () => {
    const next = decideRenewal(saved(), facts({ cancelAtPeriodEnd: true }), new Date(jan1.getTime() + 10 * DAY))
    expect(next).toMatchObject({ renewal: "cancelled", paidThrough: feb1, endsAt: feb1, cancelNow: false })
  })

  it("ends quietly when the owner's cancel reaches the end of the month", () => {
    const next = decideRenewal(saved({ renewal: "cancelled", endsAt: feb1 }), facts({ status: "canceled", cancelAtPeriodEnd: true }), feb1)
    expect(next).toMatchObject({ renewal: "ended", endsAt: feb1, cancelNow: false, endedUnpaid: false })
  })

  it("tells the owner when Stripe gave up on the card before the grace ran out", () => {
    const gaveUp = facts({
      status: "canceled",
      periodStart: feb1,
      periodEnd: mar1,
      latestInvoice: { id: "in_2", status: "open", amountPaid: 0 },
    })
    const at = new Date(feb1.getTime() + DAY)
    const next = decideRenewal(saved(), gaveUp, at)
    expect(next).toMatchObject({ renewal: "ended", endedUnpaid: true, cancelNow: false })
    expect(next.endsAt).toEqual(at)
  })

  it("stops the charge on a revoked spot and changes nothing else", () => {
    const before = saved({ status: "revoked" })
    const next = decideRenewal(before, facts(), new Date(jan1.getTime() + DAY))
    expect(next).toMatchObject({ renewal: "ended", cancelNow: true, endedUnpaid: false, endsAt: before.endsAt })
  })

  it("never sends a second email once the spot has ended", () => {
    const next = decideRenewal(
      saved({ renewal: "ended" }),
      facts({ status: "canceled", latestInvoice: { id: "in_2", status: "void", amountPaid: 0 } }),
      mar1
    )
    expect(next).toMatchObject({ renewal: "ended", cancelNow: false, endedUnpaid: false })
  })
})
