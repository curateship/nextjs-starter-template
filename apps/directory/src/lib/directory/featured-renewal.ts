/**
 * What a monthly featured spot should look like, given what Stripe says about
 * its subscription. Pure, so every case can be checked without Stripe or a
 * database. `src/server/directory/featured-renewals.ts` reads Stripe, calls
 * this, and writes the answer.
 *
 * `workspace/docs/featured-spot-that-renews-monthly.md` has the rules in
 * plain words.
 */

export const FEATURED_GRACE_DAYS = 3
const DAY_MS = 24 * 60 * 60 * 1000
export const FEATURED_GRACE_MS = FEATURED_GRACE_DAYS * DAY_MS

export type FeaturedRenewalState = "on" | "cancelled" | "ended"

/** The parts of a Stripe subscription the rules read. */
export type SubscriptionFacts = {
  /** Stripe's own status: active, past_due, canceled and so on. */
  status: string
  periodStart: Date | null
  periodEnd: Date | null
  /** The owner asked it to stop at the end of the month already paid. */
  cancelAtPeriodEnd: boolean
  latestInvoice: { id: string; status: string | null; amountPaid: number } | null
}

/** The parts of the saved spot the rules read. */
export type SavedRenewal = {
  status: "active" | "revoked" | string
  renewal: FeaturedRenewalState
  paidThrough: Date
  endsAt: Date
}

export type RenewalDecision = {
  renewal: FeaturedRenewalState
  paidThrough: Date
  endsAt: Date
  /** Money a newly paid month adds to the spot's total, in cents. */
  addCents: number
  /** Cancel the subscription in Stripe now, so it can never charge again. */
  cancelNow: boolean
  /** The owner's card never paid: the spot ended for that, and they are told. */
  endedUnpaid: boolean
}

/** Statuses after which Stripe will never charge for the subscription again. */
const OVER = new Set(["canceled", "incomplete_expired"])

/** Whether Stripe can still charge for this subscription. */
export function subscriptionIsLive(facts: Pick<SubscriptionFacts, "status">) {
  return !OVER.has(facts.status)
}

export function decideRenewal(
  saved: SavedRenewal,
  facts: SubscriptionFacts,
  at: Date
): RenewalDecision {
  const paid = facts.latestInvoice?.status === "paid"
  // The current month counts as paid only once its invoice is. Until then the
  // spot is paid up to the moment the month began.
  const fromStripe = paid ? facts.periodEnd : facts.periodStart
  const paidThrough =
    fromStripe && fromStripe.getTime() > saved.paidThrough.getTime()
      ? fromStripe
      : saved.paidThrough
  const addCents =
    paid && paidThrough.getTime() > saved.paidThrough.getTime()
      ? (facts.latestInvoice?.amountPaid ?? 0)
      : 0
  const live = subscriptionIsLive(facts)

  // Already over on our side: a revoked spot, or one we ended. Nothing moves,
  // and a subscription still running in Stripe is stopped.
  if (saved.status === "revoked" || saved.renewal === "ended") {
    return {
      renewal: "ended",
      paidThrough: saved.paidThrough,
      endsAt: saved.endsAt,
      addCents: 0,
      cancelNow: live,
      endedUnpaid: false,
    }
  }

  // Stripe has stopped it: the owner's cancel reached the end of the month,
  // or Stripe gave up on the card before our grace ran out.
  if (!live) {
    return {
      renewal: "ended",
      paidThrough,
      endsAt: minDate(saved.endsAt, paidThrough.getTime() > at.getTime() ? paidThrough : at),
      addCents,
      cancelNow: false,
      endedUnpaid: !paid && saved.renewal === "on",
    }
  }

  const graceOver = at.getTime() >= paidThrough.getTime() + FEATURED_GRACE_MS
  // The month ran out, the grace ran out, and the card never paid.
  if (!paid && graceOver) {
    return {
      renewal: "ended",
      paidThrough,
      endsAt: minDate(saved.endsAt, at),
      addCents: 0,
      cancelNow: true,
      endedUnpaid: !facts.cancelAtPeriodEnd,
    }
  }

  // Cancelled by the owner: it runs to the end of the month paid, no grace.
  if (facts.cancelAtPeriodEnd) {
    return {
      renewal: "cancelled",
      paidThrough,
      endsAt: paidThrough,
      addCents,
      cancelNow: false,
      endedUnpaid: false,
    }
  }

  // Still renewing: the spot stays up for the grace days past the month paid,
  // so the hour between Stripe starting the month and taking the money, and a
  // declined card's retries, never take it off the page.
  return {
    renewal: "on",
    paidThrough,
    endsAt: new Date(paidThrough.getTime() + FEATURED_GRACE_MS),
    addCents,
    cancelNow: false,
    endedUnpaid: false,
  }
}

function minDate(a: Date, b: Date) {
  return a.getTime() <= b.getTime() ? a : b
}
