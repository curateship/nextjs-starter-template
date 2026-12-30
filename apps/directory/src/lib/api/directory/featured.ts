import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { describeAuthError } from "@/lib/api/error-message"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import {
  confirmFeaturedCheckout,
  createDealFeaturedCheckout,
  createEventFeaturedCheckout,
  createFeaturedCheckout,
  createPersonFeaturedCheckout,
  createPropertyFeaturedCheckout,
  dealFeaturedPurchaseState,
  deleteFeaturedPlan,
  eventFeaturedPurchaseState,
  featuredAdminOverview,
  featuredOnSaleFor,
  featuredPurchaseState,
  personFeaturedPurchaseState,
  propertyFeaturedPurchaseState,
  revokeFeaturedEntitlement,
  saveFeaturedPlan,
  type FeaturedPlanKind,
} from "@/server/directory/featured"
import { cancelFeaturedRenewal } from "@/server/directory/featured-renewals"
import { adminGet, adminPost, userGet, userPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export function getFeaturedErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  const known = [
    ["RATE_LIMITED", "Too many payment attempts. Wait a few minutes and try again."],
    ["BILLING_NOT_CONFIGURED", "Stripe is not configured yet."],
    ["CHECKOUT_FAILED", "Stripe could not start checkout. Please try again."],
    ["CHECKOUT_NOT_FOUND", "Stripe could not find that checkout. Please try again from My listings."],
    ["CHECKOUT_ALREADY_STARTED", "Another checkout is already open for this listing, event, deal, property or page."],
    ["CHECKOUT_PAYMENT_PROCESSING", "Stripe is still processing that payment. Try again shortly."],
    ["No such subscription", "Stripe could not find this monthly plan. Please try again."],
  ] as const
  // A refused input arrives as the validator's raw list of problems, which
  // means nothing on screen.
  const refusedInput = message.trimStart().startsWith("[") && message.includes('"code"')
  return (
    describeAuthError(message) ??
    known.find(([code]) => message.includes(code))?.[1] ??
    (refusedInput ? "This couldn't be saved because part of it isn't valid." : null) ??
    (message || "Featured placement is unavailable right now. Please try again.")
  )
}

const id = z.string().uuid()

const loadFeaturedAdminFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const overview = await featuredAdminOverview(
      await workspaceIdForRequest(context.user.id),
      {
        search: data.search,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }
    )
    return { ...overview, page, pageSize }
  })

export function loadFeaturedAdmin(
  input: { search?: string; page?: number; limit?: number } = {}
) {
  return loadFeaturedAdminFn({ data: input })
}

const saveFeaturedPlanFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: id.optional(),
      kind: z.enum(["listing", "event", "deal", "property", "person"]).optional(),
      name: z.string().max(120),
      description: z.string().max(500).optional(),
      priceCents: z.number().int().min(1).max(100_000_000),
      currency: z.string().trim().length(3),
      // An event plan has none: its spot lasts until the event ends. Nor
      // does a monthly plan: each month lasts as long as Stripe's does. A
      // deal plan and a property plan have days, like a listing plan.
      durationDays: z.number().int().min(1).max(3650).nullable(),
      renewsMonthly: z.boolean().optional(),
      // The one category to sell the top of, or null for the whole directory.
      // A property plan's is one of the site's neighbourhoods.
      categoryId: id.nullable().optional(),
      categorySpots: z.number().int().min(1).max(100).nullable().optional(),
      priority: z.number().int().min(-10_000).max(10_000).optional(),
      active: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }) =>
    saveFeaturedPlan(await workspaceIdForRequest(context.user.id), data)
  )

export function saveFeaturedPlanAction(input: {
  id?: string
  kind?: FeaturedPlanKind
  name: string
  description?: string
  priceCents: number
  currency: string
  durationDays: number | null
  categoryId?: string | null
  categorySpots?: number | null
  priority?: number
  active?: boolean
  renewsMonthly?: boolean
}) {
  return saveFeaturedPlanFn({ data: input })
}

const deleteFeaturedPlanFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id }))
  .handler(async ({ data, context }) =>
    deleteFeaturedPlan(await workspaceIdForRequest(context.user.id), data.id)
  )

export function removeFeaturedPlan(idValue: string) {
  return deleteFeaturedPlanFn({ data: { id: idValue } })
}

const revokeFeaturedFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, note: z.string().max(500).optional() }))
  .handler(async ({ data, context }) =>
    revokeFeaturedEntitlement(
      await workspaceIdForRequest(context.user.id),
      data.id,
      context.user.id,
      data.note ?? ""
    )
  )

export function revokeFeatured(idValue: string, note = "") {
  return revokeFeaturedFn({ data: { id: idValue, note } })
}

const loadFeaturedOnSaleFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(({ context }) => featuredOnSaleFor(context.user.id))

/** What this account could buy a featured spot for, read once for My listings. */
export function loadFeaturedOnSale() {
  return loadFeaturedOnSaleFn()
}

const loadFeaturedPurchaseFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ listingId: id }))
  .handler(({ data, context }) => featuredPurchaseState(context.user.id, data.listingId))

export function loadFeaturedPurchase(listingId: string) {
  return loadFeaturedPurchaseFn({ data: { listingId } })
}

const startFeaturedCheckoutFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ listingId: id, planId: id }))
  .handler(async ({ data, context }) => {
    await enforceRateLimit(`directory-featured-start:${context.user.id}`, {
      maxAttempts: 10,
      windowSeconds: 15 * 60,
    })
    return createFeaturedCheckout(context.user, data)
  })

export function startFeaturedCheckout(listingId: string, planId: string) {
  return startFeaturedCheckoutFn({ data: { listingId, planId } })
}

const loadEventFeaturedPurchaseFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ eventId: id }))
  .handler(({ data, context }) =>
    eventFeaturedPurchaseState(context.user.id, data.eventId)
  )

/** The event plans an owner can buy for one of their events, and whether they can now. */
export function loadEventFeaturedPurchase(eventId: string) {
  return loadEventFeaturedPurchaseFn({ data: { eventId } })
}

const startEventFeaturedCheckoutFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ eventId: id, planId: id }))
  .handler(async ({ data, context }) => {
    // The same count as a listing's, so switching between the two buys
    // nobody more attempts.
    await enforceRateLimit(`directory-featured-start:${context.user.id}`, {
      maxAttempts: 10,
      windowSeconds: 15 * 60,
    })
    return createEventFeaturedCheckout(context.user, data)
  })

export function startEventFeaturedCheckout(eventId: string, planId: string) {
  return startEventFeaturedCheckoutFn({ data: { eventId, planId } })
}

const loadDealFeaturedPurchaseFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ promotionId: id }))
  .handler(({ data, context }) =>
    dealFeaturedPurchaseState(context.user.id, data.promotionId)
  )

/** The deal plans an owner can buy for one of their deals, and whether they can now. */
export function loadDealFeaturedPurchase(promotionId: string) {
  return loadDealFeaturedPurchaseFn({ data: { promotionId } })
}

const startDealFeaturedCheckoutFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ promotionId: id, planId: id }))
  .handler(async ({ data, context }) => {
    // The same count as a listing's and an event's, so switching between
    // them buys nobody more attempts.
    await enforceRateLimit(`directory-featured-start:${context.user.id}`, {
      maxAttempts: 10,
      windowSeconds: 15 * 60,
    })
    return createDealFeaturedCheckout(context.user, data)
  })

export function startDealFeaturedCheckout(promotionId: string, planId: string) {
  return startDealFeaturedCheckoutFn({ data: { promotionId, planId } })
}

const loadPropertyFeaturedPurchaseFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ propertyId: id }))
  .handler(({ data, context }) => propertyFeaturedPurchaseState(context.user.id, data.propertyId))

/** The property plans an agent can buy for one of their properties, and whether they can now. */
export function loadPropertyFeaturedPurchase(propertyId: string) {
  return loadPropertyFeaturedPurchaseFn({ data: { propertyId } })
}

const startPropertyFeaturedCheckoutFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ propertyId: id, planId: id }))
  .handler(async ({ data, context }) => {
    // The same count as a listing's, an event's and a deal's, so switching
    // between them buys nobody more attempts.
    await enforceRateLimit(`directory-featured-start:${context.user.id}`, {
      maxAttempts: 10,
      windowSeconds: 15 * 60,
    })
    return createPropertyFeaturedCheckout(context.user, data)
  })

export function startPropertyFeaturedCheckout(propertyId: string, planId: string) {
  return startPropertyFeaturedCheckoutFn({ data: { propertyId, planId } })
}

const loadPersonFeaturedPurchaseFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ personId: id }))
  .handler(({ data, context }) => personFeaturedPurchaseState(context.user.id, data.personId))

/** The person plans somebody can buy for the page they look after, and whether they can now. */
export function loadPersonFeaturedPurchase(personId: string) {
  return loadPersonFeaturedPurchaseFn({ data: { personId } })
}

const startPersonFeaturedCheckoutFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ personId: id, planId: id }))
  .handler(async ({ data, context }) => {
    // The same count as every other kind's, so switching between them buys nobody more attempts.
    await enforceRateLimit(`directory-featured-start:${context.user.id}`, {
      maxAttempts: 10,
      windowSeconds: 15 * 60,
    })
    return createPersonFeaturedCheckout(context.user, data)
  })

export function startPersonFeaturedCheckout(personId: string, planId: string) {
  return startPersonFeaturedCheckoutFn({ data: { personId, planId } })
}

const confirmFeaturedCheckoutFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ sessionId: z.string().trim().regex(/^cs_(?:test_|live_)?[A-Za-z0-9]+$/) }))
  .handler(async ({ data, context }) => {
    await enforceRateLimit(`directory-featured-confirm:${context.user.id}`, {
      maxAttempts: 20,
      windowSeconds: 10 * 60,
    })
    return confirmFeaturedCheckout(context.user.id, data.sessionId)
  })

export function confirmFeatured(sessionId: string) {
  return confirmFeaturedCheckoutFn({ data: { sessionId } })
}

const cancelFeaturedRenewalFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ id }))
  .handler(async ({ data, context }) => {
    await enforceRateLimit(`directory-featured-cancel:${context.user.id}`, {
      maxAttempts: 10,
      windowSeconds: 10 * 60,
    })
    await cancelFeaturedRenewal(context.user.id, data.id)
  })

/** The owner's Cancel renewal: the paid month runs out and is never charged again. */
export function cancelFeaturedMonthly(entitlementId: string) {
  return cancelFeaturedRenewalFn({ data: { id: entitlementId } })
}

export type {
  FeaturedEntitlement,
  FeaturedOnSale,
  FeaturedPlan,
  FeaturedPlanKind,
  FeaturedPlanOffer,
} from "@/server/directory/featured"
