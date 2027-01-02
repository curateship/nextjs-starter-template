import { and, eq, inArray, isNull, lt, lte, or } from "drizzle-orm"
import type Stripe from "stripe"

import {
  decideRenewal,
  subscriptionIsLive,
  type SubscriptionFacts,
} from "@/lib/directory/featured-renewal"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  activateFeaturedSession,
  FeaturedSaleRefused,
} from "@/server/directory/featured"
import {
  featuredSubscriptionStripe,
  stripeIdOf,
  subscriptionFacts,
  type FeaturedSubscriptionStripe,
} from "@/server/directory/featured-subscriptions"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import {
  directoryFeaturedCheckouts,
  directoryFeaturedEntitlements,
  directoryListings,
} from "@/server/directory/schema"
import { customShellUsers } from "@/server/schema"

/**
 * Monthly featured spots after the first payment: each paid month, a declined
 * card, the owner's cancel, and stopping the charge when a spot ends early.
 *
 * Stripe is always asked afresh and its answer is the truth. Every way in
 * (the webhook, the background check, the owner's Cancel button) goes through
 * `syncFeaturedSubscription`, so events arriving late, twice or out of order
 * all land on the same answer. `src/lib/directory/featured-renewal.ts` holds
 * the rules, and `workspace/docs/featured-spot-that-renews-monthly.md` says
 * them in plain words.
 */

const FEATURED_METADATA_KIND = "cms_directory_featured"

/** How long the background check waits before asking Stripe about a spot again. */
const RECHECK_MS = 10 * 60 * 1000

const LIVE_RENEWALS = ["on", "cancelled"] as const

/** Stops a subscription now and voids the bill it left open, if any. */
async function stopNow(
  subscriptionId: string,
  facts: SubscriptionFacts,
  client: FeaturedSubscriptionStripe
) {
  if (subscriptionIsLive(facts)) await client.cancelNow(subscriptionId)
  if (facts.latestInvoice?.status === "open") {
    await client.voidInvoice(facts.latestInvoice.id)
  }
}

/**
 * Brings one monthly spot in line with its Stripe subscription.
 *
 * A subscription with no spot is stopped, unless its checkout is still being
 * turned into one: that is the moment between Stripe taking the first payment
 * and the spot being written, and stopping it there would cancel a sale.
 */
export async function syncFeaturedSubscription(
  subscriptionId: string,
  database: CustomShellDb = db,
  client?: FeaturedSubscriptionStripe
) {
  const stripeClient = client ?? (await featuredSubscriptionStripe())
  const subscription = await stripeClient.retrieve(subscriptionId)
  const facts = subscriptionFacts(subscription)

  const [saved] = await database
    .select()
    .from(directoryFeaturedEntitlements)
    .where(eq(directoryFeaturedEntitlements.stripeSubscriptionId, subscriptionId))
    .limit(1)

  if (!saved || !saved.renewal || !saved.paidThrough) {
    const checkoutId = subscription.metadata?.checkoutId
    const [pending] = checkoutId
      ? await database
          .select({ id: directoryFeaturedCheckouts.id })
          .from(directoryFeaturedCheckouts)
          .where(eq(directoryFeaturedCheckouts.id, checkoutId))
          .limit(1)
      : []
    // Its spot is gone: the listing or the account was deleted. Nothing can
    // be featured, so nothing is charged for.
    if (!pending) await stopNow(subscriptionId, facts, stripeClient)
    return
  }

  const at = now()
  const next = decideRenewal(
    {
      status: saved.status,
      renewal: saved.renewal,
      paidThrough: saved.paidThrough,
      endsAt: saved.endsAt,
    },
    facts,
    at
  )

  // Written only if nobody else changed the spot since it was read, so a
  // webhook and the background check running at once write once, and only
  // one of them sends the owner an email.
  const [written] = await database
    .update(directoryFeaturedEntitlements)
    .set({
      renewal: next.renewal,
      paidThrough: next.paidThrough,
      endsAt: next.endsAt,
      amountTotal: saved.amountTotal + next.addCents,
      updatedAt: at,
    })
    .where(
      and(
        eq(directoryFeaturedEntitlements.id, saved.id),
        eq(directoryFeaturedEntitlements.updatedAt, saved.updatedAt)
      )
    )
    .returning({ id: directoryFeaturedEntitlements.id })
  if (!written) return

  if (
    next.renewal !== saved.renewal ||
    next.endsAt.getTime() !== saved.endsAt.getTime()
  ) {
    clearPublicDirectoryCache(saved.workspaceId)
  }
  if (next.cancelNow) await stopNow(subscriptionId, facts, stripeClient)
  if (next.endedUnpaid && saved.renewal !== "ended") {
    await tellOwnerTheSpotEnded(saved.id, database)
  }
}

/** The one email a declined card gets: the spot has ended and why. */
async function tellOwnerTheSpotEnded(entitlementId: string, database: CustomShellDb) {
  const [row] = await database
    .select({
      workspaceId: directoryFeaturedEntitlements.workspaceId,
      email: customShellUsers.email,
      title: directoryListings.title,
    })
    .from(directoryFeaturedEntitlements)
    .innerJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
    .innerJoin(directoryListings, eq(directoryListings.id, directoryFeaturedEntitlements.listingId))
    .where(eq(directoryFeaturedEntitlements.id, entitlementId))
    .limit(1)
  if (!row) return
  try {
    await sendDirectoryEmail(
      {
        workspaceId: row.workspaceId,
        to: row.email,
        subject: `${row.title} is no longer featured`,
        lines: [
          `The card on file was declined for this month's featured placement of ${row.title}, so the placement has ended and the monthly plan is cancelled.`,
          "You will not be charged again. Open your business dashboard to feature it again with another card.",
        ],
      },
      database
    )
  } catch (error) {
    // The spot has ended either way; a lost email is not worth undoing that.
    console.error("featured monthly: the ended email could not be sent", entitlementId, error)
  }
}

/**
 * The background check, on the shell's fifteen-second loop. It is the
 * webhook's safety net and the clock the grace days run on.
 *
 * - **A month that has run out** is checked with Stripe until it is paid or
 *   its grace is over, once every ten minutes.
 * - **A revoked spot still renewing** (an admin ended it, or its listing
 *   closed) has its subscription stopped on the next pass.
 */
export async function runFeaturedRenewalChecks(
  database: CustomShellDb = db,
  client?: FeaturedSubscriptionStripe
) {
  const at = now()
  const due = and(
    inArray(directoryFeaturedEntitlements.renewal, [...LIVE_RENEWALS]),
    or(
      lte(directoryFeaturedEntitlements.paidThrough, at),
      eq(directoryFeaturedEntitlements.status, "revoked")
    ),
    or(
      isNull(directoryFeaturedEntitlements.renewalCheckedAt),
      lt(directoryFeaturedEntitlements.renewalCheckedAt, new Date(at.getTime() - RECHECK_MS))
    )
  )
  const candidates = await database
    .select({
      id: directoryFeaturedEntitlements.id,
      subscriptionId: directoryFeaturedEntitlements.stripeSubscriptionId,
    })
    .from(directoryFeaturedEntitlements)
    .where(due)
    .limit(20)
  if (candidates.length === 0) return

  const stripeClient = client ?? (await featuredSubscriptionStripe())
  for (const candidate of candidates) {
    if (!candidate.subscriptionId) continue
    // Claimed before Stripe is asked, so two overlapping passes ask once.
    const [claimed] = await database
      .update(directoryFeaturedEntitlements)
      .set({ renewalCheckedAt: at })
      .where(and(eq(directoryFeaturedEntitlements.id, candidate.id), due))
      .returning({ id: directoryFeaturedEntitlements.id })
    if (!claimed) continue
    try {
      await syncFeaturedSubscription(candidate.subscriptionId, database, stripeClient)
    } catch (error) {
      // Tried again in ten minutes; one bad spot never holds up the rest.
      console.error("featured monthly: check failed", candidate.id, error)
    }
  }
}

/**
 * The owner's Cancel renewal button. Only the person paying can press it.
 *
 * A paid month runs to its end and is never charged again. A month whose
 * card was declined has nothing paid left, so the spot ends now and the bill
 * is voided rather than retried.
 */
export async function cancelFeaturedRenewal(
  userId: string,
  entitlementId: string,
  database: CustomShellDb = db,
  client?: FeaturedSubscriptionStripe
) {
  const [spot] = await database
    .select({
      subscriptionId: directoryFeaturedEntitlements.stripeSubscriptionId,
    })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.id, entitlementId),
        eq(directoryFeaturedEntitlements.buyerUserId, userId),
        eq(directoryFeaturedEntitlements.status, "active"),
        eq(directoryFeaturedEntitlements.renewal, "on")
      )
    )
    .limit(1)
  if (!spot?.subscriptionId) {
    throw new Error("This featured placement is not renewing any more.")
  }
  const stripeClient = client ?? (await featuredSubscriptionStripe())
  const facts = subscriptionFacts(await stripeClient.retrieve(spot.subscriptionId))
  if (facts.latestInvoice?.status === "paid") {
    await stripeClient.cancelAtPeriodEnd(spot.subscriptionId)
  } else {
    // Marked as the owner's own cancel first, so the sync below reads an
    // unpaid month that ended as their choice and sends no "card declined"
    // email about it.
    await database
      .update(directoryFeaturedEntitlements)
      .set({ renewal: "cancelled", updatedAt: now() })
      .where(eq(directoryFeaturedEntitlements.id, entitlementId))
    await stopNow(spot.subscriptionId, facts, stripeClient)
  }
  await syncFeaturedSubscription(spot.subscriptionId, database, stripeClient)
}

/**
 * Stops every monthly charge on these listings before they are deleted. The
 * delete takes the spots with it, so after it nothing would be left to say
 * which subscriptions to stop. Throws, and so blocks the delete, when Stripe
 * cannot be reached.
 */
export async function stopFeaturedRenewalsForListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db,
  client?: FeaturedSubscriptionStripe
) {
  if (listingIds.length === 0) return
  const spots = await database
    .select({ subscriptionId: directoryFeaturedEntitlements.stripeSubscriptionId })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        inArray(directoryFeaturedEntitlements.listingId, listingIds),
        inArray(directoryFeaturedEntitlements.renewal, [...LIVE_RENEWALS])
      )
    )
  if (spots.length === 0) return
  const stripeClient = client ?? (await featuredSubscriptionStripe())
  try {
    for (const spot of spots) {
      if (!spot.subscriptionId) continue
      const facts = subscriptionFacts(await stripeClient.retrieve(spot.subscriptionId))
      await stopNow(spot.subscriptionId, facts, stripeClient)
    }
  } catch {
    throw new Error(
      "Stripe could not be reached to stop a monthly featured charge on this listing. Try deleting again."
    )
  }
}

/** The subscription a Stripe event is about, when it is a featured spot's. */
function featuredSubscriptionOf(event: Stripe.Event): string | null {
  if (event.type.startsWith("customer.subscription.")) {
    const subscription = event.data.object as Stripe.Subscription
    return subscription.metadata?.kind === FEATURED_METADATA_KIND ? subscription.id : null
  }
  if (event.type.startsWith("invoice.")) {
    const invoice = event.data.object as Stripe.Invoice
    // A webhook endpoint set to an older Stripe version sends these on the
    // invoice itself rather than under `parent`.
    const older = invoice as unknown as {
      subscription?: string | { id: string } | null
      subscription_details?: { metadata?: Record<string, string> | null } | null
    }
    const details = invoice.parent?.subscription_details
    const kind = details?.metadata?.kind ?? older.subscription_details?.metadata?.kind
    return kind === FEATURED_METADATA_KIND
      ? stripeIdOf(details?.subscription ?? older.subscription)
      : null
  }
  return null
}

/**
 * Directory's answer to the shell's `billing.onStripeEvent`: true for any
 * event about a monthly featured spot, which the shell then leaves alone.
 * A one-off featured payment is answered false, so it is handled exactly as
 * it always was.
 */
export async function handleFeaturedStripeEvent(
  event: Stripe.Event,
  database: CustomShellDb = db,
  client?: FeaturedSubscriptionStripe
): Promise<boolean> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session
    if (session.metadata?.kind !== FEATURED_METADATA_KIND || session.mode !== "subscription") {
      return false
    }
    // Paid even if the owner shut the tab on Stripe's page, so the spot is
    // written now rather than whenever they come back to the business dashboard.
    if (session.payment_status !== "paid") return true
    try {
      await activateFeaturedSession(session.metadata.userId ?? "", session, database, client)
    } catch (error) {
      if (!(error instanceof FeaturedSaleRefused)) throw error
      const subscriptionId = stripeIdOf(session.subscription)
      if (subscriptionId) {
        const stripeClient = client ?? (await featuredSubscriptionStripe())
        const facts = subscriptionFacts(await stripeClient.retrieve(subscriptionId))
        await stopNow(subscriptionId, facts, stripeClient)
      }
      console.error("featured monthly: a paid checkout was refused", session.id, error.message)
    }
    return true
  }

  const subscriptionId = featuredSubscriptionOf(event)
  if (!subscriptionId) return false
  await syncFeaturedSubscription(subscriptionId, database, client)
  return true
}
