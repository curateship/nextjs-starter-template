import { and, count, eq, inArray, ne, or, sql } from "drizzle-orm"
import type Stripe from "stripe"

import { plural } from "@/lib/format/plural"
import { readDeal, REAL_ESTATE_DAYS, type Deal } from "@/lib/real-estate/real-estate-fields"
import { UNPAID_DAYS, type PostingTerms } from "@/lib/real-estate/real-estate-settings"
import { now } from "@/server/auth/security"
import { stripe } from "@/server/billing/stripe"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { noteRealEstatePrice } from "@/server/real-estate/price-changes"
import { isAProperty } from "@/server/real-estate/lister"
import { siteRealEstate } from "@/server/real-estate/schema"
import { feeFor, paymentsReady, readRealEstateSettings } from "@/server/real-estate/settings"

/**
 * Two free properties, then pay (task real-estate/01, Part 12), and paying to
 * keep a paid one up (Part 7). The payment goes to the site's own Stripe keys,
 * the ones featured spots use.
 *
 * The order: the poster sends a property, an admin approves it, it waits as
 * `unpaid` with its price fixed, and the payment puts it up. **The payment
 * puts it up once**: the write that does it asks for a property still waiting
 * for its payment, so Stripe saying "paid" twice, or the poster's return and
 * Stripe's own message arriving together, change one row one time.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const METADATA_KIND = "cms_real_estate_fee"

/** The statuses that use up one of a listing's free properties: up, or on its way up. */
const COUNTED = ["active", "waiting", "unpaid"] as const

export type PostingStripe = {
  create(params: Stripe.Checkout.SessionCreateParams, idempotencyKey: string): Promise<Stripe.Checkout.Session>
  retrieve(id: string): Promise<Stripe.Checkout.Session>
  expire(id: string): Promise<unknown>
}

async function postingStripe(): Promise<PostingStripe> {
  const client = await stripe()
  return {
    create: (params, idempotencyKey) => client.checkout.sessions.create(params, { idempotencyKey }),
    retrieve: (id) => client.checkout.sessions.retrieve(id),
    expire: (id) => client.checkout.sessions.expire(id),
  }
}

/**
 * What the next property costs whoever sends it. A listing has its free ones
 * first, and an agent's own active and waiting properties both count, so
 * nobody sends ten at once. An admin's properties never count. Somebody with
 * no listing pays from the first (Tyler, 22 Dec 2026: "Pays from the first").
 */
export async function postingTermsFor(
  workspaceId: string,
  who: { listingId: string; exceptId?: string } | "form",
  deal: Deal,
  database: CustomShellDb = db,
  ready: () => Promise<boolean> = paymentsReady
): Promise<PostingTerms> {
  const settings = await readRealEstateSettings(workspaceId, database)
  const fee = feeFor(settings, deal)
  const canPay = fee !== null && (await ready())
  if (who === "form") {
    return canPay
      ? { kind: "pays", feeCents: fee.cents, currency: fee.currency, nth: null }
      : { kind: "full", words: "This site is not taking properties through this form yet." }
  }
  const [row] = await database
    .select({ up: count() })
    .from(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.workspaceId, workspaceId),
        eq(siteRealEstate.listingId, who.listingId),
        eq(siteRealEstate.source, "listing"),
        isAProperty,
        inArray(siteRealEstate.status, [...COUNTED]),
        who.exceptId ? ne(siteRealEstate.id, who.exceptId) : undefined
      )
    )
  const up = row?.up ?? 0
  if (up < settings.freeProperties) return { kind: "free" }
  if (canPay) return { kind: "pays", feeCents: fee.cents, currency: fee.currency, nth: up + 1 }
  return {
    kind: "full",
    words: `You have ${up} ${plural(up, "property", "properties")} up, the most this site allows.`,
  }
}

/**
 * What an approval does with a property its poster pays for: the price is
 * fixed now, so changing it in Settings later moves nobody's bill. With no
 * price left to charge, it goes up free.
 */
export async function feeAtApproval(
  workspaceId: string,
  property: { pays: boolean; deal: Deal },
  database: CustomShellDb = db
): Promise<{ cents: number; currency: string } | null> {
  if (!property.pays) return null
  return feeFor(await readRealEstateSettings(workspaceId, database), property.deal)
}

// ---------------------------------------------------------------------------
// Paying
// ---------------------------------------------------------------------------

type Purpose = "post" | "keep"

const feeRow = {
  id: siteRealEstate.id,
  workspaceId: siteRealEstate.workspaceId,
  title: siteRealEstate.title,
  slug: siteRealEstate.slug,
  deal: siteRealEstate.deal,
  status: siteRealEstate.status,
  endReason: siteRealEstate.endReason,
  endsAt: siteRealEstate.endsAt,
  reviewedAt: siteRealEstate.reviewedAt,
  pays: siteRealEstate.pays,
  feeCents: siteRealEstate.feeCents,
  feeCurrency: siteRealEstate.feeCurrency,
  stripeSessionId: siteRealEstate.stripeSessionId,
  paidSessionId: siteRealEstate.paidSessionId,
}

async function readFeeRow(workspaceId: string, propertyId: string, database: CustomShellDb) {
  const [row] = await database
    .select(feeRow)
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.workspaceId, workspaceId), isAProperty))
    .limit(1)
  return row ?? null
}

/** Whether keeping this property up is paid for, and what it costs today. Null for a free one. */
export async function keepFeeFor(
  workspaceId: string,
  property: { pays: boolean; deal: Deal },
  database: CustomShellDb = db,
  ready: () => Promise<boolean> = paymentsReady
): Promise<{ cents: number; currency: string } | null> {
  if (!property.pays) return null
  const fee = feeFor(await readRealEstateSettings(workspaceId, database), property.deal)
  return fee && (await ready()) ? fee : null
}

export type PostingCheckout =
  /** Where to pay. */
  | { outcome: "pay"; url: string }
  /** It was paid already, and the property is up. */
  | { outcome: "up" }
  | { outcome: "refused"; problem: string }

/**
 * Where the poster pays for a property that was approved, or for another
 * stretch of one that is ending. An open checkout is handed back rather than
 * a second one made, so two clicks pay once.
 */
export async function startPostingCheckout(
  site: { id: string; name: string; url: string },
  propertyId: string,
  purpose: Purpose,
  input: { email: string; cancelUrl: string },
  options: { database?: CustomShellDb; client?: PostingStripe; at?: Date } = {}
): Promise<PostingCheckout> {
  const database = options.database ?? db
  const at = options.at ?? now()
  const row = await readFeeRow(site.id, propertyId, database)
  if (!row) return { outcome: "refused", problem: "That property no longer exists." }
  const deal = readDeal(row.deal)

  let fee: { cents: number; currency: string } | null
  let stamp: number
  let endsAt: Date | null = null
  if (purpose === "post") {
    if (row.status === "active") return { outcome: "up" }
    if (row.status !== "unpaid" || !row.feeCents || !row.feeCurrency) {
      return { outcome: "refused", problem: "That property is not waiting for a payment." }
    }
    fee = { cents: row.feeCents, currency: row.feeCurrency }
    stamp = row.reviewedAt?.getTime() ?? 0
  } else {
    const ranOut = row.status === "ended" && row.endReason === "expired"
    if (!row.endsAt || (row.status !== "active" && !ranOut)) {
      return { outcome: "refused", problem: "That property can't be kept up any more." }
    }
    fee = await keepFeeFor(site.id, { pays: row.pays, deal }, database, async () => true)
    if (!fee) return { outcome: "refused", problem: "Keeping this property up costs nothing. Open the link in your email again." }
    endsAt = row.endsAt
    stamp = row.endsAt.getTime()
  }

  let client: PostingStripe
  try {
    client = options.client ?? (await postingStripe())
  } catch {
    return { outcome: "refused", problem: "This site can't take a payment right now. Please tell its admin." }
  }

  const metadata = {
    kind: METADATA_KIND,
    workspaceId: site.id,
    propertyId: row.id,
    purpose,
    priceCents: String(fee.cents),
    currency: fee.currency,
    ...(endsAt ? { endsAt: endsAt.toISOString() } : {}),
  }
  const mine = (session: Stripe.Checkout.Session) =>
    session.metadata?.kind === METADATA_KIND &&
    session.metadata.propertyId === row.id &&
    session.metadata.purpose === purpose &&
    session.metadata.priceCents === metadata.priceCents &&
    (session.metadata.endsAt ?? "") === (metadata.endsAt ?? "")

  try {
    let retry = ""
    if (row.stripeSessionId) {
      const open = await client.retrieve(row.stripeSessionId).catch(() => null)
      if (open && mine(open)) {
        if (open.payment_status === "paid") {
          await activatePostingSession(open, { database, at })
          return { outcome: "up" }
        }
        if (open.status === "open" && open.url) return { outcome: "pay", url: open.url }
        // Run out or abandoned: the next one needs a key of its own.
        retry = `-${open.id.slice(-10)}`
      }
    }
    const session = await client.create(
      {
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: fee.currency,
              unit_amount: fee.cents,
              product_data: {
                name: `${row.title}: ${REAL_ESTATE_DAYS[deal]} ${purpose === "keep" ? "more " : ""}days on ${site.name}`,
              },
            },
            quantity: 1,
          },
        ],
        customer_email: input.email || undefined,
        metadata,
        payment_intent_data: { metadata },
        success_url: `${site.url}/real-estate/paid?s={CHECKOUT_SESSION_ID}`,
        cancel_url: input.cancelUrl,
      },
      `cms-real-estate-${purpose}-${row.id}-${stamp}-${fee.cents}${retry}`
    )
    await database
      .update(siteRealEstate)
      .set({ stripeSessionId: session.id })
      .where(and(eq(siteRealEstate.id, row.id), eq(siteRealEstate.workspaceId, site.id)))
    if (!session.url) return { outcome: "refused", problem: "Stripe did not say where to pay. Please try again." }
    return { outcome: "pay", url: session.url }
  } catch (error) {
    console.warn(`[directory real estate] a checkout could not be started: ${error instanceof Error ? error.message : String(error)}`)
    return { outcome: "refused", problem: "The payment page could not be opened. Please try again in a minute." }
  }
}

export type PostingPayment =
  /** `fresh` is true for the one call that did it, so one email goes about one payment. */
  | { outcome: "up"; workspaceId: string; propertyId: string; kept: boolean; fresh: boolean }
  /** Stripe has not taken the money yet. */
  | { outcome: "waiting" }
  /** Not one of this app's payments for a property, or not for one that can still go up. */
  | { outcome: "refused" }

type PaidSession = Pick<Stripe.Checkout.Session, "id" | "created" | "metadata" | "payment_status" | "amount_total" | "currency">

/**
 * A finished payment: puts the property up for its days, or adds another
 * stretch to one that was ending. Safe to call any number of times for one
 * payment, from the poster coming back and from Stripe's own message.
 *
 * More days are added to the end the poster was shown. If an admin has moved
 * that day since, they are added to the day it has now, so nobody pays and
 * gets nothing. Such a payment counts only while nothing was paid after its
 * page was opened, which is what stops an old one being counted again.
 */
export async function activatePostingSession(
  session: PaidSession,
  options: { database?: CustomShellDb; at?: Date } = {}
): Promise<PostingPayment> {
  const database = options.database ?? db
  const at = options.at ?? now()
  const metadata = session.metadata
  if (metadata?.kind !== METADATA_KIND || !metadata.workspaceId || !metadata.propertyId) return { outcome: "refused" }
  if (session.payment_status !== "paid") return { outcome: "waiting" }
  const row = await readFeeRow(metadata.workspaceId, metadata.propertyId, database)
  if (!row) return { outcome: "refused" }
  const price = Number(metadata.priceCents)
  if (!Number.isInteger(price) || session.amount_total !== price || session.currency !== metadata.currency) {
    return { outcome: "refused" }
  }
  const here = and(eq(siteRealEstate.id, row.id), eq(siteRealEstate.workspaceId, row.workspaceId), isAProperty)
  const deal = readDeal(row.deal)
  const days = REAL_ESTATE_DAYS[deal] * DAY_MS
  const up = { outcome: "up" as const, workspaceId: row.workspaceId, propertyId: row.id }

  if (metadata.purpose === "keep") {
    const from = new Date(metadata.endsAt ?? "")
    if (Number.isNaN(from.getTime())) return { outcome: "refused" }
    const asShown = sql`${siteRealEstate.endsAt} = ${from.toISOString()}::timestamptz`
    const movedSince = and(
      sql`${siteRealEstate.paidSessionId} is distinct from ${session.id}`,
      sql`(${siteRealEstate.paidAt} is null or ${siteRealEstate.paidAt} < ${new Date(session.created * 1000).toISOString()}::timestamptz)`
    )
    const [kept] = await database
      .update(siteRealEstate)
      .set({
        status: "active",
        // In seconds, since a day is an hour shorter or longer when the clocks change.
        endsAt: sql`${siteRealEstate.endsAt} + make_interval(secs => ${days / 1000})`,
        endedAt: null,
        endReason: null,
        showAsEnded: false,
        paidAt: at,
        paidSessionId: session.id,
        updatedAt: at,
      })
      .where(
        and(
          here,
          or(asShown, movedSince),
          sql`(${siteRealEstate.status} = 'active' or (${siteRealEstate.status} = 'ended' and ${siteRealEstate.endReason} = 'expired'))`
        )
      )
      .returning({ id: siteRealEstate.id })
    if (kept) clearPublicDirectoryCache(row.workspaceId)
    // Asked a second time, the days are already there.
    return kept || row.paidSessionId === session.id ? { ...up, kept: true, fresh: Boolean(kept) } : { outcome: "refused" }
  }

  const already = row.status === "active" && row.paidSessionId === session.id
  // The price it was approved at is the price that was paid.
  if (row.feeCents !== price || !row.pays) return already ? { ...up, kept: false, fresh: false } : { outcome: "refused" }
  const [live] = await database
    .update(siteRealEstate)
    .set({
      status: "active",
      listedAt: at,
      endsAt: new Date(at.getTime() + days),
      endedAt: null,
      endReason: null,
      showAsEnded: false,
      remindedFor: null,
      paidAt: at,
      paidSessionId: session.id,
      updatedAt: at,
    })
    // A draft too: one that went back after its 14 days, paid for a moment
    // later on a payment page that was already open.
    .where(and(here, inArray(siteRealEstate.status, ["unpaid", "draft"])))
    .returning({ id: siteRealEstate.id })
  if (live) {
    clearPublicDirectoryCache(row.workspaceId)
    // The price it goes up at is where its price history starts (Part 30).
    await noteRealEstatePrice(row.workspaceId, row.id, database, at)
    return { ...up, kept: false, fresh: true }
  }
  return already ? { ...up, kept: false, fresh: false } : { outcome: "refused" }
}

/** The poster came back from Stripe: asks Stripe about the payment, on this site only. */
export async function confirmPostingPayment(
  siteId: string,
  sessionId: string,
  options: { database?: CustomShellDb; client?: PostingStripe; at?: Date } = {}
): Promise<PostingPayment> {
  let session: Stripe.Checkout.Session
  try {
    session = await (options.client ?? (await postingStripe())).retrieve(sessionId)
  } catch {
    return { outcome: "refused" }
  }
  if (session.metadata?.workspaceId !== siteId) return { outcome: "refused" }
  return activatePostingSession(session, options)
}

/**
 * Stripe's own message about a finished checkout, when it was for a property:
 * the payment it made, or null for a message about anything else. The poster
 * may have shut the tab on Stripe's page, so this is what puts the property up
 * then.
 */
export async function postingPaymentFromEvent(
  event: Stripe.Event,
  database: CustomShellDb = db,
  at?: Date
): Promise<PostingPayment | null> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return null
  }
  const session = event.data.object as Stripe.Checkout.Session
  if (session.metadata?.kind !== METADATA_KIND) return null
  const result = await activatePostingSession(session, { database, at })
  if (result.outcome === "refused") {
    console.error("[directory real estate] a paid checkout matched no property waiting for it", session.id)
  }
  return result
}

/**
 * Before a property that went unpaid is sent again: its old payment page is
 * closed, so nobody pays for a property that is back in the queue. If that
 * page was paid a moment ago, the property goes up instead, and this answers
 * true.
 */
export async function settleOpenCheckout(
  workspaceId: string,
  propertyId: string,
  options: { database?: CustomShellDb; client?: PostingStripe; at?: Date } = {}
): Promise<boolean> {
  const database = options.database ?? db
  const row = await readFeeRow(workspaceId, propertyId, database)
  if (!row?.stripeSessionId) return false
  try {
    const client = options.client ?? (await postingStripe())
    const open = await client.retrieve(row.stripeSessionId)
    if (open.payment_status === "paid") {
      return (await activatePostingSession(open, { database, at: options.at })).outcome === "up"
    }
    if (open.status === "open") await client.expire(open.id)
  } catch (error) {
    console.warn(`[directory real estate] an old payment page was not closed: ${error instanceof Error ? error.message : String(error)}`)
  }
  return false
}

/**
 * Closes the Stripe pages still open for these properties, before they are
 * deleted or turned down and when they are ended by hand, so nobody pays for
 * a property that is gone. One paid for a moment ago goes up instead, and its
 * id is in the answer.
 *
 * It asks Stripe only about a page nobody has paid on: the one a property
 * waits to be paid for on, and a Keep it up page opened for one that is up.
 * The page a property was paid for on is left alone.
 */
export async function closeOpenCheckouts(
  workspaceId: string,
  which: { ids: string[] } | { listingIds: string[] },
  options: { database?: CustomShellDb; client?: PostingStripe; at?: Date } = {}
): Promise<string[]> {
  const asked = "ids" in which ? which.ids : which.listingIds
  if (!asked.length) return []
  const rows = await (options.database ?? db)
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.workspaceId, workspaceId),
        inArray("ids" in which ? siteRealEstate.id : siteRealEstate.listingId, asked),
        sql`${siteRealEstate.stripeSessionId} IS NOT NULL`,
        sql`${siteRealEstate.stripeSessionId} IS DISTINCT FROM ${siteRealEstate.paidSessionId}`
      )
    )
  const up: string[] = []
  for (const row of rows) {
    if (await settleOpenCheckout(workspaceId, row.id, options)) up.push(row.id)
  }
  return up
}

/**
 * An approved property nobody paid for in 14 days goes back to a draft, and
 * the caller emails its poster. Answers the ones it moved.
 */
export async function returnUnpaidRealEstate(
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ id: string; workspaceId: string; title: string }[]> {
  const before = new Date(at.getTime() - UNPAID_DAYS * DAY_MS)
  return database
    .update(siteRealEstate)
    // The price and the payment page stay on the row, so a payment that
    // arrives a moment late still puts the property up.
    .set({ status: "draft", updatedAt: at })
    .where(and(eq(siteRealEstate.status, "unpaid"), sql`${siteRealEstate.reviewedAt} < ${before.toISOString()}::timestamptz`))
    .returning({ id: siteRealEstate.id, workspaceId: siteRealEstate.workspaceId, title: siteRealEstate.title })
}
