import type Stripe from "stripe"

import type { SubscriptionFacts } from "@/lib/directory/featured-renewal"
import { stripe } from "@/server/billing/stripe"

/** The Stripe calls a monthly featured spot makes, injectable for tests. */
export type FeaturedSubscriptionStripe = {
  /** The subscription, with its latest invoice expanded. */
  retrieve(id: string): Promise<Stripe.Subscription>
  /** Stops it at the end of the month already paid. */
  cancelAtPeriodEnd(id: string): Promise<unknown>
  /**
   * Stops it now. Stripe then stops collecting its open and draft invoices
   * by itself, so a declined card is never retried afterwards.
   */
  cancelNow(id: string): Promise<unknown>
  /** Voids an open invoice, so the books do not show a bill nobody will pay. */
  voidInvoice(id: string): Promise<unknown>
}

export async function featuredSubscriptionStripe(): Promise<FeaturedSubscriptionStripe> {
  const client = await stripe()
  return {
    retrieve: (id) =>
      client.subscriptions.retrieve(id, { expand: ["latest_invoice"] }),
    cancelAtPeriodEnd: (id) =>
      client.subscriptions.update(id, { cancel_at_period_end: true }),
    cancelNow: (id) => client.subscriptions.cancel(id),
    voidInvoice: (id) => client.invoices.voidInvoice(id),
  }
}

function seconds(value: number | null | undefined) {
  return typeof value === "number" ? new Date(value * 1000) : null
}

/**
 * What the renewal rules need from a subscription. Stripe keeps the period on
 * the subscription item in current API versions; an older payload still has
 * it on the subscription itself.
 */
export function subscriptionFacts(subscription: Stripe.Subscription): SubscriptionFacts {
  const item = subscription.items?.data?.[0] as
    | { current_period_start?: number; current_period_end?: number }
    | undefined
  const legacy = subscription as unknown as {
    current_period_start?: number
    current_period_end?: number
  }
  const invoice =
    subscription.latest_invoice && typeof subscription.latest_invoice !== "string"
      ? subscription.latest_invoice
      : null
  return {
    status: subscription.status,
    periodStart: seconds(item?.current_period_start ?? legacy.current_period_start),
    periodEnd: seconds(item?.current_period_end ?? legacy.current_period_end),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    latestInvoice: invoice?.id
      ? { id: invoice.id, status: invoice.status, amountPaid: invoice.amount_paid }
      : null,
  }
}

/** A Stripe id that may come back as the id or as the expanded object. */
export function stripeIdOf(value: string | { id: string } | null | undefined) {
  if (!value) return null
  return typeof value === "string" ? value : value.id
}
