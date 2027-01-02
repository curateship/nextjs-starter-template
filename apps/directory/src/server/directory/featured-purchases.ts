import { and, eq, gte, lt, sql } from "drizzle-orm"
import type Stripe from "stripe"

import { NO_RECEIPT } from "@/lib/my-dashboard/sentences"
import { stripe } from "@/server/billing/stripe"
import { db, type CustomShellDb } from "@/server/db"
import { spotsBoughtBy, type BoughtSpot } from "@/server/directory/featured"
import { directoryFeaturedEntitlements } from "@/server/directory/schema"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

/** What an owner bought, what each spot did, and its receipt (task directory/52, Parts 9 and 27). */

const DAY_MS = 24 * 60 * 60 * 1000
/** How many days before a spot its views are weighed against. */
const DAYS_BEFORE = 30

const PAGE_OF: Record<BoughtSpot["kind"], string> = {
  listing: "/directory/",
  event: "/events/",
  deal: "/deals/",
  property: "/real-estate/",
  person: "/people/",
}

export type Purchase = BoughtSpot & {
  /** The page's views while the spot ran, and in the 30 days before it. Null for a page that is gone. */
  views: { during: number; days: number; before: number; daysBefore: number } | null
}

/**
 * Every spot this account bought on one site, each with its page's views. The
 * counts are kept by whole days, so the day a spot started counts as one of
 * its own. They are kept by address too, so views from before a page's address
 * changed are not in either number.
 */
export async function myPurchases(
  userId: string,
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<Purchase[]> {
  const spots = await spotsBoughtBy(userId, workspaceId, database)
  const facts = customShellTrafficDailyFacts
  return Promise.all(
    spots.map(async (spot): Promise<Purchase> => {
      if (!spot.slug) return { ...spot, views: null }
      const last = spot.endsAt < at ? spot.endsAt : at
      const firstDay = trafficDay(spot.startsAt)
      // The day after the last one it ran on.
      const afterDay = trafficDay(new Date(last.getTime() + DAY_MS))
      const beforeDay = trafficDay(new Date(spot.startsAt.getTime() - DAYS_BEFORE * DAY_MS))
      const [row] = await database
        .select({
          during: sql<number>`coalesce(sum(${facts.views}) filter (where ${facts.day} >= ${firstDay}), 0)::int`,
          before: sql<number>`coalesce(sum(${facts.views}) filter (where ${facts.day} < ${firstDay}), 0)::int`,
        })
        .from(facts)
        .where(
          and(
            eq(facts.workspaceId, workspaceId),
            eq(facts.dimension, "path"),
            eq(facts.key, `${PAGE_OF[spot.kind]}${spot.slug}`),
            gte(facts.day, beforeDay),
            lt(facts.day, afterDay)
          )
        )
      const days = Math.max(1, Math.round((Date.parse(afterDay) - Date.parse(firstDay)) / DAY_MS))
      return { ...spot, views: { during: row?.during ?? 0, days, before: row?.before ?? 0, daysBefore: DAYS_BEFORE } }
    })
  )
}

/** The Stripe reads a receipt needs, injectable for tests. */
export type ReceiptStripe = {
  /** The checkout, with its payment's charge and its invoice expanded. */
  session(id: string): Promise<Stripe.Checkout.Session>
  /** The newest paid invoice of a monthly spot. */
  lastPaidInvoice(subscriptionId: string): Promise<Stripe.Invoice | null>
}

async function receiptStripe(): Promise<ReceiptStripe> {
  const client = await stripe()
  return {
    session: (id) => client.checkout.sessions.retrieve(id, { expand: ["payment_intent.latest_charge", "invoice"] }),
    lastPaidInvoice: async (subscription) =>
      (await client.invoices.list({ subscription, status: "paid", limit: 1 })).data[0] ?? null,
  }
}

/**
 * The address of a purchase's receipt, asked from Stripe on each click because
 * none is saved. A monthly spot answers its newest paid month's. Only for the
 * account that paid.
 */
export async function receiptFor(
  userId: string,
  purchaseId: string,
  database: CustomShellDb = db,
  client?: ReceiptStripe
): Promise<string> {
  const [spot] = await database
    .select({
      sessionId: directoryFeaturedEntitlements.stripeSessionId,
      subscriptionId: directoryFeaturedEntitlements.stripeSubscriptionId,
    })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.id, purchaseId),
        eq(directoryFeaturedEntitlements.buyerUserId, userId)
      )
    )
    .limit(1)
  if (!spot) throw new Error(NO_RECEIPT)
  const from = client ?? (await receiptStripe())
  if (spot.subscriptionId) {
    const invoice = await from.lastPaidInvoice(spot.subscriptionId)
    if (invoice?.hosted_invoice_url) return invoice.hosted_invoice_url
  }
  const session = await from.session(spot.sessionId)
  const payment = typeof session.payment_intent === "object" ? session.payment_intent : null
  const charge = payment && typeof payment.latest_charge === "object" ? payment.latest_charge : null
  const invoice = typeof session.invoice === "object" ? session.invoice : null
  const url = charge?.receipt_url ?? invoice?.hosted_invoice_url
  if (!url) throw new Error(NO_RECEIPT)
  return url
}
