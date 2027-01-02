import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm"
import type Stripe from "stripe"

import { daysUntil, reminderDue } from "@/lib/directory/featured"
import { FEATURED_GRACE_MS } from "@/lib/directory/featured-renewal"
import { DEFAULT_SPOT_SORT, type SpotFilter, type SpotSort, spotSortDirection } from "@/lib/directory/featured-spots"
import { cleanListingHours } from "@/lib/directory/listing-details"
import { eventEndMoment } from "@/lib/events/calendar-file"
import {
  eventHasEnded,
  eventMomentText,
  toClock,
  wallClockAt,
  type EventWhen,
} from "@/lib/events/event-time"
import { dealEndsAt, dealStage, type TimedDeal } from "@/lib/promotions/deal-times"
import { appUrlFor } from "@/server/app-url"
import { now, uuid } from "@/server/auth/security"
import { stripe } from "@/server/billing/stripe"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import {
  featuredSubscriptionStripe,
  stripeIdOf,
  subscriptionFacts,
  type FeaturedSubscriptionStripe,
} from "@/server/directory/featured-subscriptions"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import {
  categories,
  categoryRelationships,
  directoryClaims,
  directoryFeaturedCheckouts,
  directoryFeaturedEntitlements,
  directoryFeaturedPlans,
  directoryListings,
  LISTING_CONTENT_TYPE,
  type FeaturedRenewal,
} from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { eventSubmissions, siteEvents } from "@/server/events/schema"
import { directoryPeople, directoryPersonClaims } from "@/server/directory-people/schema"
import { sitePromotions } from "@/server/promotions/schema"
import { siteNeighbourhoods } from "@/server/real-estate/neighbourhoods"
import { siteRealEstate } from "@/server/real-estate/schema"
import { customShellUsers } from "@/server/schema"

const DAY_MS = 24 * 60 * 60 * 1000
const FEATURED_METADATA_KIND = "cms_directory_featured"

type FeaturedCheckoutStripe = {
  create(
    params: Stripe.Checkout.SessionCreateParams,
    idempotencyKey: string
  ): Promise<Stripe.Checkout.Session>
  retrieve(id: string): Promise<Stripe.Checkout.Session>
}

async function featuredCheckoutStripe(): Promise<FeaturedCheckoutStripe> {
  const client = await stripe()
  return {
    create: (params, idempotencyKey) =>
      client.checkout.sessions.create(params, { idempotencyKey }),
    retrieve: (id) => client.checkout.sessions.retrieve(id),
  }
}

type FeaturedCheckoutReservation =
  typeof directoryFeaturedCheckouts.$inferSelect

/**
 * What Stripe keeps on the session. A listing's names the listing and the
 * days; an event's names the event and has no days, because its spot ends
 * when the event does; a deal's names the deal and the days, because its
 * spot ends after them or with the deal, whichever comes first, and a
 * property's does the same. A person's names their own claim instead of a
 * listing's.
 */
function featuredCheckoutMetadata(reservation: FeaturedCheckoutReservation) {
  return {
    kind: FEATURED_METADATA_KIND,
    workspaceId: reservation.workspaceId,
    ...(reservation.eventId
      ? { eventId: reservation.eventId }
      : reservation.promotionId
        ? { promotionId: reservation.promotionId }
        : reservation.propertyId
          ? { propertyId: reservation.propertyId }
          : reservation.personId
            ? { personId: reservation.personId }
            : { listingId: reservation.listingId ?? "" }),
    ...(reservation.personClaimId ? { personClaimId: reservation.personClaimId } : { claimId: reservation.claimId ?? "" }),
    planId: reservation.planId,
    userId: reservation.buyerUserId,
    priceCents: String(reservation.priceCents),
    currency: reservation.currency,
    ...(reservation.durationDays === null
      ? {}
      : { durationDays: String(reservation.durationDays) }),
    ...(reservation.renewsMonthly ? { renews: "monthly" } : {}),
    // Only on a category spot. Left out entirely for a whole-directory one,
    // so an older session with no key at all still reads as whole-directory.
    ...(reservation.categoryId ? { categoryId: reservation.categoryId } : {}),
  }
}

async function sessionForFeaturedCheckout(
  reservation: FeaturedCheckoutReservation,
  checkoutClient: FeaturedCheckoutStripe
) {
  if (reservation.stripeSessionId) {
    return checkoutClient.retrieve(reservation.stripeSessionId)
  }

  const metadata = featuredCheckoutMetadata(reservation)
  if (reservation.renewsMonthly) {
    return checkoutClient.create(
      {
        mode: "subscription",
        line_items: [
          {
            price_data: {
              currency: reservation.currency,
              unit_amount: reservation.priceCents,
              recurring: { interval: "month" },
              product_data: { name: reservation.productName },
            },
            quantity: 1,
          },
        ],
        customer_email: reservation.customerEmail,
        client_reference_id: reservation.buyerUserId,
        metadata,
        // Never a `userId` key here. The shell's own webhook reads that key on
        // a subscription as "this member's plan", so a featured spot carrying
        // it could be written over the owner's membership.
        subscription_data: {
          metadata: {
            kind: FEATURED_METADATA_KIND,
            workspaceId: reservation.workspaceId,
            listingId: reservation.listingId ?? "",
            checkoutId: reservation.id,
            buyerUserId: reservation.buyerUserId,
          },
        },
        success_url: reservation.successUrl,
        cancel_url: reservation.cancelUrl,
      },
      `cms-directory-featured-${reservation.id}`
    )
  }
  return checkoutClient.create(
    {
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: reservation.currency,
            unit_amount: reservation.priceCents,
            product_data: { name: reservation.productName },
          },
          quantity: 1,
        },
      ],
      customer_email: reservation.customerEmail,
      client_reference_id: reservation.buyerUserId,
      metadata,
      payment_intent_data: { metadata },
      success_url: reservation.successUrl,
      cancel_url: reservation.cancelUrl,
    },
    `cms-directory-featured-${reservation.id}`
  )
}

/** What a plan sells spots on. */
export type FeaturedPlanKind = "listing" | "event" | "deal" | "property" | "person"

/** A stored kind, read the one way every read reads it. Anything unknown is a listing's, the default. */
function planKindOf(kind: string): FeaturedPlanKind {
  return kind === "event" || kind === "deal" || kind === "property" || kind === "person" ? kind : "listing"
}

export type FeaturedPlan = {
  id: string
  kind: FeaturedPlanKind
  name: string
  description: string
  priceCents: number
  currency: string
  /**
   * A listing, deal, property or person plan's days. Null on an event plan, which
   * lasts until the event ends. A deal's spot also ends when the deal does,
   * and a property's when the property does, if sooner.
   */
  durationDays: number | null
  /**
   * The one category this plan sells the top of, or null for the whole
   * directory. On a property plan it is one of the site's neighbourhoods, or
   * null for the top of the Real estate page's tabs.
   */
  categoryId: string | null
  /**
   * That category's name, or null when the plan has no category. Also null
   * when the category has been deleted, which is how a plan nobody can buy
   * any more is told apart from a whole-directory plan.
   */
  categoryName: string | null
  /** How many spots the category sells at once. Null when there is no category. */
  categorySpots: number | null
  priority: number
  active: boolean
  /** Charges every month until the owner cancels. `durationDays` is null on one. */
  renewsMonthly: boolean
}

/** A plan as an owner's Feature window sees it: the plan, plus what is left. */
export type FeaturedPlanOffer = FeaturedPlan & {
  /**
   * Spots still free in this plan's category, or null for a whole-directory
   * plan, which has no limit. Zero is sold out.
   */
  spotsLeft: number | null
}

export type FeaturedEntitlement = {
  id: string
  kind: FeaturedPlanKind
  /** The listing it features, or null when it features something else. */
  listingId: string | null
  eventId: string | null
  promotionId: string | null
  propertyId: string | null
  personId: string | null
  planId: string
  /** The listing's, the event's, the deal's or the property's title, or the person's name. */
  title: string
  buyerEmail: string
  planName: string
  amountTotal: number
  currency: string
  status: "active" | "expired" | "revoked"
  startsAt: Date
  endsAt: Date
  revokedAt: Date | null
  revokeNote: string
  /** Where a monthly spot's renewal stands, or null on a one-off spot. */
  renewal: FeaturedRenewal | null
  /** When a monthly spot's last paid month runs out. Null on a one-off spot. */
  paidThrough: Date | null
}

function planFrom(
  row: typeof directoryFeaturedPlans.$inferSelect,
  categoryName: string | null = null
): FeaturedPlan {
  return {
    id: row.id,
    kind: planKindOf(row.kind),
    name: row.name,
    description: row.description,
    priceCents: row.priceCents,
    currency: row.currency,
    durationDays: row.durationDays,
    categoryId: row.categoryId,
    categoryName,
    categorySpots: row.categorySpots,
    priority: row.priority,
    active: row.active,
    renewsMonthly: row.renewsMonthly,
  }
}

export async function listFeaturedPlans(
  workspaceId: string,
  options: { activeOnly?: boolean; kind?: FeaturedPlanKind } = {},
  database: CustomShellDb = db
) {
  // Left-joined on the site as well as the id, so one site's plan can never
  // print another site's category name. A deleted category simply comes back
  // null, and the screens read that as "this plan cannot be bought".
  const rows = await database
    .select({
      plan: directoryFeaturedPlans,
      categoryName: categories.name,
    })
    .from(directoryFeaturedPlans)
    .leftJoin(
      categories,
      and(
        eq(categories.id, directoryFeaturedPlans.categoryId),
        eq(categories.workspaceId, directoryFeaturedPlans.workspaceId)
      )
    )
    .where(
      and(
        eq(directoryFeaturedPlans.workspaceId, workspaceId),
        options.activeOnly ? eq(directoryFeaturedPlans.active, true) : undefined,
        options.kind ? eq(directoryFeaturedPlans.kind, options.kind) : undefined
      )
    )
    .orderBy(desc(directoryFeaturedPlans.active), desc(directoryFeaturedPlans.priority), asc(directoryFeaturedPlans.name))
  return rows.map((row) => planFrom(row.plan, row.categoryName))
}

export async function saveFeaturedPlan(
  workspaceId: string,
  input: {
    id?: string
    /** Only read when the plan is made. A saved plan keeps its kind. */
    kind?: FeaturedPlanKind
    name: string
    description?: string
    priceCents: number
    currency: string
    /** A listing, deal, property or person plan's days. Ignored on an event plan. */
    durationDays?: number | null
    /** The one category to sell the top of, or null. A property plan's must be a neighbourhood. */
    categoryId?: string | null
    /** How many spots that category sells. Required with a category. */
    categorySpots?: number | null
    priority?: number
    active?: boolean
    /** Charges every month instead of once. Left out on a saved plan, it keeps what it was. */
    renewsMonthly?: boolean
  },
  database: CustomShellDb = db
) {
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 120)
  const currency = input.currency.trim().toLowerCase()
  if (!name) throw new Error("A featured plan needs a name.")
  if (!Number.isInteger(input.priceCents) || input.priceCents < 1) {
    throw new Error("The price must be at least one cent.")
  }
  if (!/^[a-z]{3}$/.test(currency)) throw new Error("Use a three-letter currency code.")

  // A plan that was sold as one kind stays that kind, so an old purchase
  // never changes what it bought.
  let kind: FeaturedPlanKind = input.kind ?? "listing"
  let renewsMonthly = input.renewsMonthly ?? false
  if (input.id) {
    const [saved] = await database
      .select({
        kind: directoryFeaturedPlans.kind,
        renewsMonthly: directoryFeaturedPlans.renewsMonthly,
      })
      .from(directoryFeaturedPlans)
      .where(
        and(
          eq(directoryFeaturedPlans.id, input.id),
          eq(directoryFeaturedPlans.workspaceId, workspaceId)
        )
      )
      .limit(1)
    if (!saved) throw new Error("That featured plan no longer exists.")
    kind = planKindOf(saved.kind)
    renewsMonthly = input.renewsMonthly ?? saved.renewsMonthly
  }
  // An event's spot ends with the event, and a deal's or a property's with
  // its days or the thing itself, so none of those plans ever renews. A
  // monthly plan has no days: each month lasts as long as Stripe's does.
  if (kind !== "listing") renewsMonthly = false
  const days = renewsMonthly || kind === "event" ? null : (input.durationDays ?? null)
  if (
    kind !== "event" &&
    !renewsMonthly &&
    (days === null || !Number.isInteger(days) || days < 1 || days > 3650)
  ) {
    throw new Error("The period must be between 1 and 3650 days.")
  }

  // An event's spot is the top of the Events page and a deal's the top of the
  // Deals page, and neither page has category spots, so those plans drop any
  // category they were sent. A property plan may name a neighbourhood, whose
  // own page of properties it then sells the top of.
  const categoryId = kind === "listing" || kind === "property" ? (input.categoryId ?? null) : null
  const categorySpots = categoryId ? (input.categorySpots ?? 0) : null
  let categoryName: string | null = null
  if (categoryId && kind === "property") {
    const neighbourhoods = await siteNeighbourhoods(workspaceId, database)
    if (!neighbourhoods.some((each) => each.id === categoryId)) {
      throw new Error("A property plan can only sell the top of one of the site's neighbourhoods.")
    }
  }
  if (categoryId) {
    if (
      !Number.isInteger(categorySpots) ||
      categorySpots! < 1 ||
      categorySpots! > 100
    ) {
      throw new Error("The number of spots must be between 1 and 100.")
    }
    // Checked against this site's own tree. Without this an admin could post
    // another site's category id and sell the top of a page they do not own.
    const [category] = await database
      .select({ name: categories.name })
      .from(categories)
      .where(
        and(
          eq(categories.id, categoryId),
          eq(categories.workspaceId, workspaceId)
        )
      )
      .limit(1)
    if (!category) throw new Error("That category is not on this site.")
    categoryName = category.name
  }

  const at = now()
  const values = {
    categoryId,
    categorySpots,
    name,
    description: (input.description ?? "").trim().slice(0, 500),
    priceCents: input.priceCents,
    currency,
    durationDays: days,
    renewsMonthly,
    // Events sit soonest first among themselves and deals in the Deals page's
    // own order, so only a listing plan has a rank.
    priority:
      kind === "listing"
        ? Math.max(-10_000, Math.min(10_000, Math.trunc(input.priority ?? 0)))
        : 0,
    active: input.active ?? true,
    updatedAt: at,
  }

  if (input.id) {
    const [updated] = await database
      .update(directoryFeaturedPlans)
      .set(values)
      .where(
        and(
          eq(directoryFeaturedPlans.id, input.id),
          eq(directoryFeaturedPlans.workspaceId, workspaceId)
        )
      )
      .returning()
    if (!updated) throw new Error("That featured plan no longer exists.")
    return planFrom(updated, categoryName)
  }

  const [created] = await database
    .insert(directoryFeaturedPlans)
    .values({ id: uuid(), workspaceId, kind, ...values, createdAt: at })
    .returning()
  if (!created) throw new Error("The featured plan was not created.")
  return planFrom(created, categoryName)
}

/** Which of these plans somebody has bought or started to, so they can't be deleted. */
async function plansSold(workspaceId: string, planIds: string[], database: CustomShellDb): Promise<string[]> {
  if (!planIds.length) return []
  const [bought, started] = await Promise.all([
    database
      .selectDistinct({ id: directoryFeaturedEntitlements.planId })
      .from(directoryFeaturedEntitlements)
      .where(
        and(
          eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
          inArray(directoryFeaturedEntitlements.planId, planIds)
        )
      ),
    database
      .selectDistinct({ id: directoryFeaturedCheckouts.planId })
      .from(directoryFeaturedCheckouts)
      .where(
        and(
          eq(directoryFeaturedCheckouts.workspaceId, workspaceId),
          inArray(directoryFeaturedCheckouts.planId, planIds)
        )
      ),
  ])
  return [...new Set([...bought, ...started].map((row) => row.id))]
}

export async function deleteFeaturedPlan(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
) {
  if ((await plansSold(workspaceId, [id], database)).length) {
    throw new Error("Archive this plan instead because a checkout or purchase already uses it.")
  }

  const [deleted] = await database
    .delete(directoryFeaturedPlans)
    .where(
      and(
        eq(directoryFeaturedPlans.workspaceId, workspaceId),
        eq(directoryFeaturedPlans.id, id)
      )
    )
    .returning({ id: directoryFeaturedPlans.id })
  if (!deleted) throw new Error("That featured plan no longer exists.")
  return deleted.id
}

/** A person's name in the spots' list, empty on every other spot. */
const featuredPersonName = sql<string>`trim(concat(${directoryPeople.firstName}, ' ', ${directoryPeople.lastName}))`

/** What a spot features. Exactly one of the five ids is set. */
const entitlementKind = sql<FeaturedPlanKind>`case when ${directoryFeaturedEntitlements.eventId} is not null then 'event' when ${directoryFeaturedEntitlements.promotionId} is not null then 'deal' when ${directoryFeaturedEntitlements.propertyId} is not null then 'property' when ${directoryFeaturedEntitlements.personId} is not null then 'person' else 'listing' end`

const derivedStatus = sql<"active" | "expired" | "revoked">`
  case
    when ${directoryFeaturedEntitlements.status} = 'revoked' then 'revoked'
    when ${directoryFeaturedEntitlements.endsAt} <= now() then 'expired'
    else 'active'
  end
`

/**
 * Everything the admin screen draws: the plans, one page of placements, and
 * the money.
 *
 * **The plans come back whole and the placements come back a page at a time**,
 * and the difference is how they grow. A site offers a handful of plans and an
 * admin creates them by hand, so paging that in the browser costs nothing and
 * keeps the counts above it honest. Placements are one row per purchase, for
 * as long as the site sells them, so they have to page on the server or the
 * screen eventually draws every sale the site has ever made.
 */
export async function featuredAdminOverview(
  workspaceId: string,
  options: {
    /** Matches the listing's, event's or deal's title, or the buyer's email. */
    search?: string
    /** Only the spots running now. Left out, the ended ones too. */
    spots?: SpotFilter
    sort?: SpotSort
    direction?: "asc" | "desc"
    limit?: number
    offset?: number
  } = {},
  database: CustomShellDb = db
) {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const search = options.search?.trim()

  // The site's own placements, always. The search narrows what is already
  // inside that boundary — it never replaces it.
  const filters = [eq(directoryFeaturedEntitlements.workspaceId, workspaceId)]
  if (search) {
    const pattern = `%${search}%`
    const searchFilter = or(
      ilike(directoryListings.title, pattern),
      ilike(siteEvents.title, pattern),
      ilike(sitePromotions.title, pattern),
      ilike(siteRealEstate.title, pattern),
      ilike(featuredPersonName, pattern),
      ilike(customShellUsers.email, pattern)
    )
    if (searchFilter) filters.push(searchFilter)
  }
  const isRunning = sql`(${directoryFeaturedEntitlements.status} <> 'revoked' and ${directoryFeaturedEntitlements.endsAt} > now())`
  if (options.spots === "running") filters.push(isRunning)
  const where = and(...filters)
  const title = sql<string>`coalesce(${directoryListings.title}, ${siteEvents.title}, ${sitePromotions.title}, ${siteRealEstate.title}, nullif(${featuredPersonName}, ''), '')`
  const sort = options.sort ?? DEFAULT_SPOT_SORT
  const way = (options.direction ?? spotSortDirection(sort)) === "asc" ? { on: asc, back: desc } : { on: desc, back: asc }
  // As `pageOfSpots` orders the other Featured lists: running first, the one
  // ending next on top and the ended ones from the latest. A monthly spot that
  // renews ends when its owner says so, after the ones with a last day.
  const order = {
    name: [way.on(sql`lower(${title})`)],
    plan: [way.on(sql`lower(${directoryFeaturedPlans.name})`)],
    paid: [way.on(directoryFeaturedEntitlements.amountTotal)],
    ends: [
      desc(isRunning),
      asc(sql`case when ${isRunning} and ${directoryFeaturedEntitlements.renewal} = 'on' then 1 else 0 end`),
      way.on(sql`case when ${isRunning} then ${directoryFeaturedEntitlements.endsAt} end`),
      way.back(sql`coalesce(${directoryFeaturedEntitlements.revokedAt}, ${directoryFeaturedEntitlements.endsAt})`),
    ],
  }[sort]

  const [plans, [newest], rows, [countRow], [activeRow], revenueRows] = await Promise.all([
    listFeaturedPlans(workspaceId, {}, database),
    database
      .select({ currency: directoryFeaturedPlans.currency })
      .from(directoryFeaturedPlans)
      .where(eq(directoryFeaturedPlans.workspaceId, workspaceId))
      .orderBy(desc(directoryFeaturedPlans.createdAt))
      .limit(1),
    database
      .select({
        id: directoryFeaturedEntitlements.id,
        kind: entitlementKind,
        listingId: directoryFeaturedEntitlements.listingId,
        eventId: directoryFeaturedEntitlements.eventId,
        promotionId: directoryFeaturedEntitlements.promotionId,
        propertyId: directoryFeaturedEntitlements.propertyId,
        personId: directoryFeaturedEntitlements.personId,
        planId: directoryFeaturedEntitlements.planId,
        title,
        buyerEmail: customShellUsers.email,
        planName: directoryFeaturedPlans.name,
        amountTotal: directoryFeaturedEntitlements.amountTotal,
        currency: directoryFeaturedEntitlements.currency,
        status: derivedStatus,
        startsAt: directoryFeaturedEntitlements.startsAt,
        endsAt: directoryFeaturedEntitlements.endsAt,
        revokedAt: directoryFeaturedEntitlements.revokedAt,
        revokeNote: directoryFeaturedEntitlements.revokeNote,
        renewal: directoryFeaturedEntitlements.renewal,
        paidThrough: directoryFeaturedEntitlements.paidThrough,
      })
      .from(directoryFeaturedEntitlements)
      .leftJoin(directoryListings, eq(directoryListings.id, directoryFeaturedEntitlements.listingId))
      .leftJoin(siteEvents, eq(siteEvents.id, directoryFeaturedEntitlements.eventId))
      .leftJoin(sitePromotions, eq(sitePromotions.id, directoryFeaturedEntitlements.promotionId))
      .leftJoin(siteRealEstate, eq(siteRealEstate.id, directoryFeaturedEntitlements.propertyId))
      .leftJoin(directoryPeople, eq(directoryPeople.id, directoryFeaturedEntitlements.personId))
      .innerJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
      .innerJoin(directoryFeaturedPlans, eq(directoryFeaturedPlans.id, directoryFeaturedEntitlements.planId))
      .where(where)
      // The id breaks ties so a page boundary cannot land mid-tie and show the
      // same placement twice or skip one.
      .orderBy(...order, asc(directoryFeaturedEntitlements.id))
      .limit(limit)
      .offset(offset),
    // The same joins as the page above it, because the search reaches the
    // titles and the buyer's email. Count without them and the footer counts
    // a different set from the one on screen.
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(directoryFeaturedEntitlements)
      .leftJoin(directoryListings, eq(directoryListings.id, directoryFeaturedEntitlements.listingId))
      .leftJoin(siteEvents, eq(siteEvents.id, directoryFeaturedEntitlements.eventId))
      .leftJoin(sitePromotions, eq(sitePromotions.id, directoryFeaturedEntitlements.promotionId))
      .leftJoin(siteRealEstate, eq(siteRealEstate.id, directoryFeaturedEntitlements.propertyId))
      .leftJoin(directoryPeople, eq(directoryPeople.id, directoryFeaturedEntitlements.personId))
      .innerJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
      .where(where),
    // "Active now" is the whole site's figure, not this page's. Counting the
    // rows on screen would have made the card fall as somebody paged.
    database
      .select({
        active: sql<number>`count(*) filter (where ${directoryFeaturedEntitlements.status} <> 'revoked' and ${directoryFeaturedEntitlements.endsAt} > now())::int`,
      })
      .from(directoryFeaturedEntitlements)
      .where(eq(directoryFeaturedEntitlements.workspaceId, workspaceId)),
    database
      .select({
        currency: directoryFeaturedEntitlements.currency,
        amount: sql<number>`coalesce(sum(${directoryFeaturedEntitlements.amountTotal}), 0)::int`,
        purchases: sql<number>`count(*)::int`,
      })
      .from(directoryFeaturedEntitlements)
      .where(eq(directoryFeaturedEntitlements.workspaceId, workspaceId))
      .groupBy(directoryFeaturedEntitlements.currency),
  ])
  // Each plan's spots taken, for "2 of 3 spots taken" on its row (Tyler's
  // polish pick, 18 Nov 2026). A category plan counts the spots its category
  // has sold or is holding for a checkout, the same count that greys a sold
  // out plan; a plan with no spot limit counts the placements running on it.
  const [categoryTaken, neighbourhoodTaken, runningRows, soldPlanIds] = await Promise.all([
    categorySpotsTaken(
      workspaceId,
      plans.flatMap((plan) => (plan.categoryId && plan.kind === "listing" ? [plan.categoryId] : [])),
      database
    ),
    neighbourhoodSpotsTaken(
      workspaceId,
      plans.flatMap((plan) => (plan.categoryId && plan.kind === "property" ? [plan.categoryId] : [])),
      database
    ),
    database
      .select({
        planId: directoryFeaturedEntitlements.planId,
        running: sql<number>`count(*)::int`,
      })
      .from(directoryFeaturedEntitlements)
      .where(
        and(
          eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
          ne(directoryFeaturedEntitlements.status, "revoked"),
          sql`${directoryFeaturedEntitlements.endsAt} > now()`
        )
      )
      .groupBy(directoryFeaturedEntitlements.planId),
    plansSold(workspaceId, plans.map((plan) => plan.id), database),
  ])
  const running = new Map(runningRows.map((row) => [row.planId, row.running]))
  const spotsTaken: Record<string, number> = {}
  for (const plan of plans) {
    spotsTaken[plan.id] = plan.categoryId
      ? ((plan.kind === "property" ? neighbourhoodTaken : categoryTaken).get(plan.categoryId) ?? 0)
      : (running.get(plan.id) ?? 0)
  }
  return {
    plans,
    /** The currency of the plan made last, which the next one starts with. */
    lastCurrency: newest?.currency ?? null,
    entitlements: rows as FeaturedEntitlement[],
    entitlementsTotal: countRow?.total ?? 0,
    activeCount: activeRow?.active ?? 0,
    revenue: revenueRows,
    /** Per plan id: the spots its category has taken, or the placements running on a plan with no limit. */
    spotsTaken,
    /** The plans bought, or being paid for, which can't be deleted. */
    soldPlanIds,
  }
}

export async function revokeFeaturedEntitlement(
  workspaceId: string,
  entitlementId: string,
  adminId: string,
  note: string,
  database: CustomShellDb = db
) {
  const at = now()
  const [updated] = await database
    .update(directoryFeaturedEntitlements)
    .set({
      status: "revoked",
      revokedByUserId: adminId,
      revokedAt: at,
      revokeNote: note.trim().slice(0, 500),
      updatedAt: at,
    })
    .where(
      and(
        eq(directoryFeaturedEntitlements.id, entitlementId),
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.status, "active")
      )
    )
    .returning({ id: directoryFeaturedEntitlements.id })
  if (!updated) throw new Error("That spot is no longer active.")
  // The Events and Deals pages and the listing sorts are cached, and the
  // badge should go now rather than when the cache runs out.
  clearPublicDirectoryCache(workspaceId)
  return updated.id
}

/**
 * Which spots a page counts, as a filter on `directory_featured_entitlements
 * fe`.
 *
 * A whole-directory spot counts on every page. A category spot counts only on
 * its own category's page, which is the whole point of the cheaper plan: the
 * bakery leads the Bakeries page and sorts normally everywhere else.
 */
function spotsVisibleOn(categoryId: string | null) {
  return categoryId
    ? sql`(fe.category_id is null or fe.category_id = ${categoryId})`
    : sql`fe.category_id is null`
}

/**
 * SQL value used before every public sort: active placements first, strongest
 * priority first. `categoryId` is the category page being drawn, or null
 * everywhere else.
 */
export function featuredPriorityFor(
  workspaceId: string,
  categoryId: string | null = null
) {
  return sql<number>`coalesce((
    select max(fp.priority)
    from directory_featured_entitlements fe
    inner join directory_featured_plans fp on fp.id = fe.plan_id
    inner join directory_claims fc
      on fc.id = fe.claim_id
      and fc.status = 'approved'
      and fc.user_id = fe.buyer_user_id
      and fc.listing_id = fe.listing_id
    where fe.workspace_id = ${workspaceId}
      and fe.listing_id = ${directoryListings.id}
      and fe.status = 'active'
      and fe.starts_at <= now()
      and fe.ends_at > now()
      and ${spotsVisibleOn(categoryId)}
  ), -2147483648)`
}

/**
 * Which of these listings have a paid spot running now.
 *
 * `scope` says which spots count. Left out, every spot does, which is what
 * the owner's Feature window and the guard against buying twice both want.
 * `{ categoryId }` is what a public page wants: the badge has to mean the
 * same thing as the order it appears in, so a Bakeries spot badges the
 * Bakeries page and nothing else.
 */
export async function activeFeaturedForListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db,
  scope?: { categoryId: string | null }
) {
  if (listingIds.length === 0) return new Set<string>()
  const rows = await database
    .select({ listingId: directoryFeaturedEntitlements.listingId })
    .from(directoryFeaturedEntitlements)
    .innerJoin(
      directoryClaims,
      and(
        eq(directoryClaims.id, directoryFeaturedEntitlements.claimId),
        eq(directoryClaims.status, "approved"),
        eq(directoryClaims.userId, directoryFeaturedEntitlements.buyerUserId),
        eq(directoryClaims.listingId, directoryFeaturedEntitlements.listingId)
      )
    )
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        inArray(directoryFeaturedEntitlements.listingId, listingIds),
        eq(directoryFeaturedEntitlements.status, "active"),
        lte(directoryFeaturedEntitlements.startsAt, now()),
        gt(directoryFeaturedEntitlements.endsAt, now()),
        scope
          ? scope.categoryId
            ? or(
                isNull(directoryFeaturedEntitlements.categoryId),
                eq(directoryFeaturedEntitlements.categoryId, scope.categoryId)
              )
            : isNull(directoryFeaturedEntitlements.categoryId)
          : undefined
      )
    )
  return new Set(rows.map((row) => row.listingId))
}

/**
 * How long an unfinished checkout keeps holding a category's spot.
 *
 * A Stripe Checkout session expires 24 hours after it is made, so an older
 * reservation can no longer turn into a payment and must stop blocking the
 * next buyer. The row itself is cleared the next time its own listing starts
 * a checkout, or when an admin deletes the listing.
 */
const CHECKOUT_HOLDS_SPOT_MS = 24 * 60 * 60 * 1000

/**
 * How many spots are taken in each of these categories: the paid spots
 * running now, plus the checkouts still young enough to be paid.
 *
 * Counting the open checkouts is what stops a category overselling while two
 * people are both on Stripe's page. The count under the lock in
 * `createFeaturedCheckout` is the one that decides a sale; this same count
 * read without the lock is what greys a sold-out plan out beforehand.
 */
export async function categorySpotsTaken(
  workspaceId: string,
  categoryIds: string[],
  database: CustomShellDb = db
): Promise<Map<string, number>> {
  const wanted = [...new Set(categoryIds)].filter(Boolean)
  const taken = new Map<string, number>()
  if (wanted.length === 0) return taken

  const at = now()
  const [sold, holding] = await Promise.all([
    database
      .select({
        categoryId: directoryFeaturedEntitlements.categoryId,
        count: sql<number>`count(*)::int`,
      })
      .from(directoryFeaturedEntitlements)
      .innerJoin(
        directoryClaims,
        and(
          eq(directoryClaims.id, directoryFeaturedEntitlements.claimId),
          eq(directoryClaims.status, "approved"),
          eq(directoryClaims.userId, directoryFeaturedEntitlements.buyerUserId),
          eq(directoryClaims.listingId, directoryFeaturedEntitlements.listingId)
        )
      )
      .where(
        and(
          eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
          inArray(directoryFeaturedEntitlements.categoryId, wanted),
          eq(directoryFeaturedEntitlements.status, "active"),
          lte(directoryFeaturedEntitlements.startsAt, at),
          gt(directoryFeaturedEntitlements.endsAt, at)
        )
      )
      .groupBy(directoryFeaturedEntitlements.categoryId),
    database
      .select({
        categoryId: directoryFeaturedCheckouts.categoryId,
        count: sql<number>`count(*)::int`,
      })
      .from(directoryFeaturedCheckouts)
      .where(
        and(
          eq(directoryFeaturedCheckouts.workspaceId, workspaceId),
          inArray(directoryFeaturedCheckouts.categoryId, wanted),
          // A property's checkout holds a spot on its neighbourhood's own
          // page of properties, which is counted by `neighbourhoodSpotsTaken`.
          isNull(directoryFeaturedCheckouts.propertyId),
          gt(
            directoryFeaturedCheckouts.createdAt,
            new Date(at.getTime() - CHECKOUT_HOLDS_SPOT_MS)
          )
        )
      )
      .groupBy(directoryFeaturedCheckouts.categoryId),
  ])

  for (const row of [...sold, ...holding]) {
    if (!row.categoryId) continue
    taken.set(row.categoryId, (taken.get(row.categoryId) ?? 0) + row.count)
  }
  return taken
}

export async function featuredPurchaseState(
  userId: string,
  listingId: string,
  database: CustomShellDb = db
) {
  const [owned] = await database
    .select({ workspaceId: directoryClaims.workspaceId })
    .from(directoryClaims)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
    .where(
      and(
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.listingId, listingId),
        eq(directoryClaims.status, "approved"),
        eq(directoryListings.status, "published")
      )
    )
    .limit(1)
  if (!owned) throw new Error("You do not look after that listing.")

  const [plans, active, listingCategories] = await Promise.all([
    listFeaturedPlans(owned.workspaceId, { activeOnly: true, kind: "listing" }, database),
    activeFeaturedForListings(owned.workspaceId, [listingId], database),
    categoriesOfListing(owned.workspaceId, listingId, database),
  ])
  return {
    plans: await offersFor(owned.workspaceId, plans, listingCategories, database),
    active: active.has(listingId),
  }
}

/**
 * Whether a plan is on offer to a record in these categories: one for the
 * whole site is, and one for a category only to a record in it. A plan whose
 * category has been deleted is for nobody.
 */
function planIsFor(plan: FeaturedPlan, categoryIds: ReadonlySet<string>) {
  return !plan.categoryId || (plan.categoryName !== null && categoryIds.has(plan.categoryId))
}

/** A property's plans go by its neighbourhood, the one category it has. */
function neighbourhoodOf(property: { neighbourhoodId: string | null }): ReadonlySet<string> {
  return new Set(property.neighbourhoodId ? [property.neighbourhoodId] : [])
}

/** What an account could buy a featured spot for, so the business dashboard offers it only there. */
export type FeaturedOnSale = {
  /** Its listings with a plan they can buy, by id. */
  listingIds: string[]
  /** Its properties with a plan they can buy, by id. */
  propertyIds: string[]
  /** Its claimed people with a plan it can buy, by id. */
  personIds: string[]
  /**
   * The sites selling an event plan, and a deal plan. Neither kind ever names
   * a category, so one on sale is on sale to every event or deal there.
   */
  eventSiteIds: string[]
  dealSiteIds: string[]
}

/**
 * Where the business dashboard shows a Feature button: only where the window it opens
 * has a plan in it. Read once with the page. A plan whose spots are all taken
 * still counts, because the window lists it as sold out.
 */
export async function featuredOnSaleFor(
  userId: string,
  database: CustomShellDb = db
): Promise<FeaturedOnSale> {
  const listings = await database
    .select({ id: directoryListings.id, workspaceId: directoryClaims.workspaceId, status: directoryListings.status })
    .from(directoryClaims)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
    .where(and(eq(directoryClaims.userId, userId), eq(directoryClaims.status, "approved")))
  const people = await database
    .select({ id: directoryPeople.id, workspaceId: directoryPeople.workspaceId })
    .from(directoryPersonClaims)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
    .where(
      and(
        eq(directoryPersonClaims.userId, userId),
        eq(directoryPersonClaims.status, "approved"),
        eq(directoryPeople.status, "published")
      )
    )
  const siteIds = [...new Set([...listings, ...people].map((each) => each.workspaceId))]
  const plans = new Map(
    await Promise.all(
      siteIds.map(async (id) => [id, await listFeaturedPlans(id, { activeOnly: true }, database)] as const)
    )
  )
  const selling = (siteId: string, kind: FeaturedPlanKind) =>
    (plans.get(siteId) ?? []).filter((plan) => plan.kind === kind)
  const sitesSelling = (kind: FeaturedPlanKind) => siteIds.filter((id) => selling(id, kind).length > 0)

  const published = listings.filter(
    (listing) => listing.status === "published" && selling(listing.workspaceId, "listing").length > 0
  )
  const propertySites = sitesSelling("property")
  const [filedUnder, properties] = await Promise.all([
    published.length
      ? database
          .select({ listingId: categoryRelationships.contentId, categoryId: categoryRelationships.categoryId })
          .from(categoryRelationships)
          .where(
            and(
              inArray(categoryRelationships.workspaceId, siteIds),
              eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
              inArray(
                categoryRelationships.contentId,
                published.map((listing) => listing.id)
              )
            )
          )
      : [],
    propertySites.length
      ? database
          .select({
            id: siteRealEstate.id,
            workspaceId: siteRealEstate.workspaceId,
            neighbourhoodId: siteRealEstate.neighbourhoodId,
          })
          .from(siteRealEstate)
          .where(
            and(
              eq(siteRealEstate.ownerUserId, userId),
              inArray(siteRealEstate.workspaceId, propertySites),
              isNull(siteRealEstate.changesPropertyId)
            )
          )
      : [],
  ])
  const categoriesOf = (listingId: string) =>
    new Set(filedUnder.filter((row) => row.listingId === listingId).map((row) => row.categoryId))
  return {
    listingIds: published
      .filter((listing) => {
        const categoryIds = categoriesOf(listing.id)
        return selling(listing.workspaceId, "listing").some((plan) => planIsFor(plan, categoryIds))
      })
      .map((listing) => listing.id),
    propertyIds: properties
      .filter((property) =>
        selling(property.workspaceId, "property").some((plan) => planIsFor(plan, neighbourhoodOf(property)))
      )
      .map((property) => property.id),
    personIds: people.filter((person) => selling(person.workspaceId, "person").length > 0).map((person) => person.id),
    eventSiteIds: sitesSelling("event"),
    dealSiteIds: sitesSelling("deal"),
  }
}

/** The spots still free on each of these plans, by plan. Null on one with no limit. */
export async function spotsLeftOnPlans(
  workspaceId: string,
  plans: FeaturedPlan[],
  database: CustomShellDb = db
): Promise<Map<string, number | null>> {
  const categoriesOf = (kind: FeaturedPlanKind) =>
    plans.flatMap((plan) => (plan.kind === kind && plan.categoryId ? [plan.categoryId] : []))
  const [inCategories, inNeighbourhoods] = await Promise.all([
    categorySpotsTaken(workspaceId, categoriesOf("listing"), database),
    neighbourhoodSpotsTaken(workspaceId, categoriesOf("property"), database),
  ])
  return new Map(
    plans.map((plan) => [
      plan.id,
      plan.categoryId && plan.categorySpots !== null
        ? Math.max(0, plan.categorySpots - ((plan.kind === "property" ? inNeighbourhoods : inCategories).get(plan.categoryId) ?? 0))
        : null,
    ])
  )
}

/** Every featured plan an owner could buy on one site, and for which of their records. */
export type OwnerSpotOffers = {
  plans: FeaturedPlanOffer[]
  /** The plans each of their published listings can buy, by listing id. */
  forListing: Record<string, string[]>
  /** The plans each of their properties can buy, by property id. */
  forProperty: Record<string, string[]>
}

/**
 * What Promote lists (task directory/52, Part 14). A plan for a category or a
 * neighbourhood is there only when one of theirs is in it, the same rule the
 * Feature windows follow. An event plan and a deal plan never name one, so
 * they are there while the site sells them.
 */
export async function ownerSpotOffers(
  userId: string,
  workspaceId: string,
  database: CustomShellDb = db
): Promise<OwnerSpotOffers> {
  const plans = (await listFeaturedPlans(workspaceId, { activeOnly: true }, database)).filter((plan) => plan.kind !== "person")
  if (!plans.length) return { plans: [], forListing: {}, forProperty: {} }
  const listings = await database
    .select({ id: directoryListings.id, status: directoryListings.status })
    .from(directoryClaims)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
    .where(
      and(
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.workspaceId, workspaceId),
        eq(directoryClaims.status, "approved")
      )
    )
  const published = listings.filter((listing) => listing.status === "published").map((listing) => listing.id)
  const [filedUnder, properties, left] = await Promise.all([
    published.length
      ? database
          .select({ listingId: categoryRelationships.contentId, categoryId: categoryRelationships.categoryId })
          .from(categoryRelationships)
          .where(
            and(
              eq(categoryRelationships.workspaceId, workspaceId),
              eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
              inArray(categoryRelationships.contentId, published)
            )
          )
      : [],
    database
      .select({ id: siteRealEstate.id, neighbourhoodId: siteRealEstate.neighbourhoodId })
      .from(siteRealEstate)
      .where(
        and(
          eq(siteRealEstate.ownerUserId, userId),
          eq(siteRealEstate.workspaceId, workspaceId),
          isNull(siteRealEstate.changesPropertyId)
        )
      ),
    spotsLeftOnPlans(workspaceId, plans, database),
  ])
  const plansFor = (kind: FeaturedPlanKind, categoryIds: ReadonlySet<string>) =>
    plans.filter((plan) => plan.kind === kind && planIsFor(plan, categoryIds)).map((plan) => plan.id)
  const forListing = Object.fromEntries(
    published.map((id) => [
      id,
      plansFor("listing", new Set(filedUnder.filter((row) => row.listingId === id).map((row) => row.categoryId))),
    ])
  )
  const forProperty = Object.fromEntries(properties.map((property) => [property.id, plansFor("property", neighbourhoodOf(property))]))
  const theirs = new Set([...Object.values(forListing), ...Object.values(forProperty)].flat())
  return {
    plans: plans
      .filter((plan) => plan.kind === "event" || plan.kind === "deal" || theirs.has(plan.id))
      .map((plan) => ({ ...plan, spotsLeft: left.get(plan.id) ?? null })),
    forListing,
    forProperty,
  }
}

/** A featured spot somebody paid for, with what it was for. */
export type BoughtSpot = {
  id: string
  kind: FeaturedPlanKind
  /** The listing it was bought through, or null on a person's own page. */
  listingId: string | null
  title: string
  slug: string
  planName: string
  amountTotal: number
  currency: string
  status: "active" | "expired" | "revoked"
  boughtAt: Date
  startsAt: Date
  /** When it came off the page, or will. */
  endsAt: Date
  renewal: FeaturedRenewal | null
}

/** Every spot this account paid for on one site, newest first. Its own alone, whoever owns the listing now. */
export async function spotsBoughtBy(userId: string, workspaceId: string, database: CustomShellDb = db): Promise<BoughtSpot[]> {
  const rows = await database
    .select({
      id: directoryFeaturedEntitlements.id,
      kind: entitlementKind,
      listingId: directoryClaims.listingId,
      title: sql<string>`coalesce(${directoryListings.title}, ${siteEvents.title}, ${sitePromotions.title}, ${siteRealEstate.title}, nullif(${featuredPersonName}, ''), '')`,
      slug: sql<string>`coalesce(${directoryListings.slug}, ${siteEvents.slug}, ${sitePromotions.slug}, ${siteRealEstate.slug}, ${directoryPeople.slug}, '')`,
      planName: directoryFeaturedPlans.name,
      amountTotal: directoryFeaturedEntitlements.amountTotal,
      currency: directoryFeaturedEntitlements.currency,
      status: derivedStatus,
      boughtAt: directoryFeaturedEntitlements.createdAt,
      startsAt: directoryFeaturedEntitlements.startsAt,
      endsAt: directoryFeaturedEntitlements.endsAt,
      revokedAt: directoryFeaturedEntitlements.revokedAt,
      renewal: directoryFeaturedEntitlements.renewal,
    })
    .from(directoryFeaturedEntitlements)
    .leftJoin(directoryClaims, eq(directoryClaims.id, directoryFeaturedEntitlements.claimId))
    .leftJoin(directoryListings, eq(directoryListings.id, directoryFeaturedEntitlements.listingId))
    .leftJoin(siteEvents, eq(siteEvents.id, directoryFeaturedEntitlements.eventId))
    .leftJoin(sitePromotions, eq(sitePromotions.id, directoryFeaturedEntitlements.promotionId))
    .leftJoin(siteRealEstate, eq(siteRealEstate.id, directoryFeaturedEntitlements.propertyId))
    .leftJoin(directoryPeople, eq(directoryPeople.id, directoryFeaturedEntitlements.personId))
    .innerJoin(directoryFeaturedPlans, eq(directoryFeaturedPlans.id, directoryFeaturedEntitlements.planId))
    .where(
      and(
        eq(directoryFeaturedEntitlements.buyerUserId, userId),
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId)
      )
    )
    .orderBy(desc(directoryFeaturedEntitlements.createdAt), asc(directoryFeaturedEntitlements.id))
    .limit(100)
  return rows.map(({ revokedAt, ...row }) => ({ ...row, endsAt: revokedAt && revokedAt < row.endsAt ? revokedAt : row.endsAt }))
}

/** Which categories a listing is filed under, as a set of ids. */
async function categoriesOfListing(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb
) {
  const rows = await database
    .select({ categoryId: categoryRelationships.categoryId })
    .from(categoryRelationships)
    .where(
      and(
        eq(categoryRelationships.workspaceId, workspaceId),
        eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
        eq(categoryRelationships.contentId, listingId)
      )
    )
  return new Set(rows.map((row) => row.categoryId))
}

/**
 * The plans one listing may actually buy, with how many spots are left.
 *
 * A category plan for a category this listing is not in is left out of the
 * list entirely rather than greyed, because it is not an offer this owner can
 * ever take: it belongs to somebody else's page. A plan whose category has
 * been deleted goes for the same reason. Sold out is different and stays on
 * screen with zero left, so an owner can see the spot exists and come back
 * when it frees up.
 */
async function offersFor(
  workspaceId: string,
  plans: FeaturedPlan[],
  listingCategories: ReadonlySet<string>,
  database: CustomShellDb
): Promise<FeaturedPlanOffer[]> {
  const buyable = plans.filter((plan) => planIsFor(plan, listingCategories))
  const taken = await categorySpotsTaken(
    workspaceId,
    buyable.flatMap((plan) => (plan.categoryId ? [plan.categoryId] : [])),
    database
  )
  return buyable.map((plan) => ({
    ...plan,
    spotsLeft:
      plan.categoryId && plan.categorySpots !== null
        ? Math.max(0, plan.categorySpots - (taken.get(plan.categoryId) ?? 0))
        : null,
  }))
}

/**
 * Reserves a checkout and hands back where to pay, for a listing or an event.
 *
 * `pending` finds the one open reservation for the thing being featured.
 * `reserve` is only asked when there is none, and returns the new row, or
 * throws with words for the owner.
 *
 * **`reserve` runs in the same transaction as the insert**, and is handed
 * that transaction. A category plan uses it to lock its category, count the
 * spots taken and write the reservation without letting go, so two people
 * racing for the last spot on the Bakeries page are served one after the
 * other and the second one is refused.
 */
async function openFeaturedCheckout(
  userId: string,
  pending: SQL | undefined,
  reserve: (
    tx: CustomShellDb
  ) => Promise<typeof directoryFeaturedCheckouts.$inferInsert>,
  database: CustomShellDb,
  checkoutClient: FeaturedCheckoutStripe
) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let [reservation] = await database
      .select()
      .from(directoryFeaturedCheckouts)
      .where(pending)
      .limit(1)

    if (!reservation) {
      const [created] = await database.transaction(async (tx) =>
        tx
          .insert(directoryFeaturedCheckouts)
          .values(await reserve(tx))
          .onConflictDoNothing()
          .returning()
      )
      reservation = created
      if (!reservation) {
        const [concurrent] = await database
          .select()
          .from(directoryFeaturedCheckouts)
          .where(pending)
          .limit(1)
        reservation = concurrent
      }
    }
    if (!reservation || reservation.buyerUserId !== userId) {
      throw new Error("CHECKOUT_ALREADY_STARTED")
    }

    let session: Stripe.Checkout.Session
    try {
      session = await sessionForFeaturedCheckout(reservation, checkoutClient)
    } catch (error) {
      if (error instanceof Error && error.message.includes("BILLING_NOT_CONFIGURED")) {
        throw error
      }
      throw new Error("CHECKOUT_FAILED")
    }

    await database
      .update(directoryFeaturedCheckouts)
      .set({ stripeSessionId: session.id, updatedAt: now() })
      .where(eq(directoryFeaturedCheckouts.id, reservation.id))

    if (session.payment_status === "paid") {
      await activateFeaturedSession(userId, session, database)
      return { url: appUrlFor(`/my/business/promote?featured_session=${session.id}`) }
    }
    if (session.status === "expired") {
      await database
        .delete(directoryFeaturedCheckouts)
        .where(eq(directoryFeaturedCheckouts.id, reservation.id))
      continue
    }
    if (session.status === "complete") throw new Error("CHECKOUT_PAYMENT_PROCESSING")
    if (!session.url) throw new Error("Stripe did not return a checkout address.")

    return { url: session.url }
  }
  throw new Error("CHECKOUT_FAILED")
}

/**
 * Takes one of a category's spots, or throws with words for the owner.
 *
 * **The lock is on the category row, not the plan.** Two plans can name the
 * same category, and both of them sell the same page, so locking the plan
 * would let a Bakeries plan and a Bakeries Plus plan each hand out the last
 * spot. The category row is the one thing every buyer of that page has in
 * common, and nothing in a purchase ever writes to it, so waiting on it costs
 * nothing except when two people really are racing.
 *
 * It runs inside `openFeaturedCheckout`'s transaction, so the lock is still
 * held when the reservation is written a moment later.
 */
async function reserveCategorySpot(
  workspaceId: string,
  listingId: string,
  categoryId: string,
  categorySpots: number | null,
  tx: CustomShellDb
) {
  const [category] = await tx
    .select({ name: categories.name })
    .from(categories)
    .where(
      and(eq(categories.id, categoryId), eq(categories.workspaceId, workspaceId))
    )
    .for("update")
  // A plan whose category has been deleted sells the top of a page that is
  // not there any more, so it sells nothing.
  if (!category) {
    throw new Error("That featured plan is not available for this listing.")
  }

  const filed = await categoriesOfListing(workspaceId, listingId, tx)
  if (!filed.has(categoryId)) {
    throw new Error(
      `This listing is not in ${category.name}, so it cannot buy the top of that page.`
    )
  }

  // The database check keeps these two together, so a category with no limit
  // is a hand-edited row. It is not sold out, it is broken, and saying "every
  // spot is taken" about it would send the owner away to wait for nothing.
  if (categorySpots === null) {
    throw new Error("That featured plan is not available for this listing.")
  }

  const taken = (await categorySpotsTaken(workspaceId, [categoryId], tx)).get(categoryId) ?? 0
  if (taken >= categorySpots) {
    throw new Error(
      `Every featured spot on ${category.name} is taken. Try again once one ends.`
    )
  }
}

const FEATURED_SUCCESS_URL = "/my/business/promote?featured_session={CHECKOUT_SESSION_ID}"
const FEATURED_CANCEL_URL = "/my/business/promote?featured_checkout=cancelled"

export async function createFeaturedCheckout(
  user: { id: string; email: string },
  input: { listingId: string; planId: string },
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  const [owned] = await database
    .select({
      workspaceId: directoryClaims.workspaceId,
      claimId: directoryClaims.id,
      listingTitle: directoryListings.title,
    })
    .from(directoryClaims)
    .innerJoin(
      directoryListings,
      and(
        eq(directoryListings.id, directoryClaims.listingId),
        eq(directoryListings.workspaceId, directoryClaims.workspaceId)
      )
    )
    .where(
      and(
        eq(directoryClaims.userId, user.id),
        eq(directoryClaims.listingId, input.listingId),
        eq(directoryClaims.status, "approved"),
        eq(directoryListings.status, "published")
      )
    )
    .limit(1)
  if (!owned) throw new Error("That featured plan is not available for this listing.")
  if ((await activeFeaturedForListings(owned.workspaceId, [input.listingId], database)).size) {
    throw new Error("This listing already has an active featured placement.")
  }

  return openFeaturedCheckout(
    user.id,
    and(
      eq(directoryFeaturedCheckouts.workspaceId, owned.workspaceId),
      eq(directoryFeaturedCheckouts.listingId, input.listingId)
    ),
    async (tx) => {
      const [plan] = await tx
        .select()
        .from(directoryFeaturedPlans)
        .where(
          and(
            eq(directoryFeaturedPlans.id, input.planId),
            eq(directoryFeaturedPlans.workspaceId, owned.workspaceId),
            eq(directoryFeaturedPlans.kind, "listing"),
            eq(directoryFeaturedPlans.active, true)
          )
        )
        .limit(1)
      if (!plan) throw new Error("That featured plan is not available for this listing.")
      if (plan.categoryId) {
        await reserveCategorySpot(
          owned.workspaceId,
          input.listingId,
          plan.categoryId,
          plan.categorySpots,
          tx
        )
      }
      const at = now()
      return {
        id: uuid(),
        workspaceId: owned.workspaceId,
        listingId: input.listingId,
        claimId: owned.claimId,
        buyerUserId: user.id,
        planId: plan.id,
        priceCents: plan.priceCents,
        currency: plan.currency,
        durationDays: plan.durationDays,
        categoryId: plan.categoryId,
        renewsMonthly: plan.renewsMonthly,
        productName: `${owned.listingTitle}: ${plan.name}`,
        customerEmail: user.email,
        successUrl: appUrlFor(FEATURED_SUCCESS_URL),
        cancelUrl: appUrlFor(FEATURED_CANCEL_URL),
        createdAt: at,
        updatedAt: at,
      }
    },
    database,
    stripeCheckout ?? (await featuredCheckoutStripe())
  )
}

/**
 * Whether an event is featured, for any read that selects from `events`: its
 * main event is switched on in Admin → Events, or has a paid spot running
 * whose buyer still looks after the listing. A date of a repeating event
 * follows its main event, so every date is featured or none is.
 */
export const eventIsFeatured = sql<boolean>`exists (
  select 1 from events fm
  where fm.id = coalesce(${siteEvents.seriesId}, ${siteEvents.id})
    and (fm.featured or exists (
      select 1
      from directory_featured_entitlements fe
      inner join directory_claims fc
        on fc.id = fe.claim_id
        and fc.status = 'approved'
        and fc.user_id = fe.buyer_user_id
      where fe.event_id = fm.id
        and fe.status = 'active'
        and fe.starts_at <= now()
        and fe.ends_at > now()
    ))
)`

/** Which of these events are featured now, by either kind of spot. */
export async function featuredEventIds(
  eventIds: string[],
  database: CustomShellDb = db
): Promise<Set<string>> {
  const unique = [...new Set(eventIds)].filter(Boolean)
  if (unique.length === 0) return new Set()
  const rows = await database
    .select({ id: siteEvents.id })
    .from(siteEvents)
    .where(and(inArray(siteEvents.id, unique), eventIsFeatured))
  return new Set(rows.map((row) => row.id))
}

/** The paid spot running on an event now, or null. The buyer must still look after the listing. */
export async function activeEventSpot(
  workspaceId: string,
  eventId: string,
  database: CustomShellDb = db
): Promise<{ endsAt: Date; buyerEmail: string } | null> {
  const [row] = await database
    .select({
      endsAt: directoryFeaturedEntitlements.endsAt,
      buyerEmail: customShellUsers.email,
    })
    .from(directoryFeaturedEntitlements)
    .innerJoin(
      directoryClaims,
      and(
        eq(directoryClaims.id, directoryFeaturedEntitlements.claimId),
        eq(directoryClaims.status, "approved"),
        eq(directoryClaims.userId, directoryFeaturedEntitlements.buyerUserId)
      )
    )
    .innerJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.eventId, eventId),
        eq(directoryFeaturedEntitlements.status, "active"),
        lte(directoryFeaturedEntitlements.startsAt, now()),
        gt(directoryFeaturedEntitlements.endsAt, now())
      )
    )
    .limit(1)
  return row ?? null
}

/**
 * An event this account sent in from the business dashboard, approved, while the account
 * still looks after the listing it was sent for. Found by the account on both
 * the suggestion and the claim, so another owner's event is simply not found.
 */
async function ownedEvent(
  userId: string,
  eventId: string,
  database: CustomShellDb
) {
  const [row] = await database
    .select({
      workspaceId: siteEvents.workspaceId,
      claimId: directoryClaims.id,
      title: siteEvents.title,
      status: siteEvents.status,
      visibility: siteEvents.visibility,
      featured: siteEvents.featured,
      startDate: siteEvents.startDate,
      startTime: siteEvents.startTime,
      endDate: siteEvents.endDate,
      endTime: siteEvents.endTime,
    })
    .from(eventSubmissions)
    .innerJoin(
      siteEvents,
      and(
        eq(siteEvents.id, eventSubmissions.eventId),
        eq(siteEvents.workspaceId, eventSubmissions.workspaceId)
      )
    )
    .innerJoin(
      directoryClaims,
      and(
        eq(directoryClaims.listingId, eventSubmissions.listingId),
        eq(directoryClaims.workspaceId, eventSubmissions.workspaceId),
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved")
      )
    )
    .where(
      and(
        eq(eventSubmissions.eventId, eventId),
        eq(eventSubmissions.ownerUserId, userId),
        eq(eventSubmissions.fromOwner, true),
        eq(eventSubmissions.status, "approved")
      )
    )
    .limit(1)
  if (!row) return null
  const when: EventWhen = {
    startDate: row.startDate,
    startTime: toClock(row.startTime),
    endDate: row.endDate,
    endTime: row.endTime ? toClock(row.endTime) : null,
  }
  return { ...row, when }
}

/**
 * Why an owner cannot pay to feature this event now, in words for them, or
 * null when they can. The Events page is the only place a featured event
 * shows, so an event that cannot be on it cannot be featured.
 */
async function eventFeatureProblem(
  event: NonNullable<Awaited<ReturnType<typeof ownedEvent>>>,
  database: CustomShellDb
): Promise<string | null> {
  if (event.status !== "published") return "Only a published event can be featured."
  if (event.visibility !== "public") {
    return "A private event is not on the Events page, so it cannot be featured."
  }
  const [visibility, timeZone] = await Promise.all([
    readPageVisibility(event.workspaceId, "/events", database),
    siteTimeZone(event.workspaceId, database),
  ])
  if (visibility === "off") return "This site has its Events page switched off."
  if (eventHasEnded(event.when, timeZone, new Date())) return "This event is over."
  return null
}

/**
 * What the owner's Feature button offers for one of their events: the site's
 * event plans, whether it is featured already, and why it cannot be, if so.
 */
export async function eventFeaturedPurchaseState(
  userId: string,
  eventId: string,
  database: CustomShellDb = db
): Promise<{
  plans: FeaturedPlanOffer[]
  active: boolean
  problem: string | null
}> {
  const event = await ownedEvent(userId, eventId, database)
  if (!event) throw new Error("That event is not one you sent in.")
  const [plans, spot, problem] = await Promise.all([
    listFeaturedPlans(event.workspaceId, { activeOnly: true, kind: "event" }, database),
    activeEventSpot(event.workspaceId, eventId, database),
    eventFeatureProblem(event, database),
  ])
  // An event plan can never name a category, so nothing is ever sold out.
  return {
    plans: plans.map((plan) => ({ ...plan, spotsLeft: null })),
    active: event.featured || spot !== null,
    problem,
  }
}

/** Starts the owner's payment for a featured spot on their own event. */
export async function createEventFeaturedCheckout(
  user: { id: string; email: string },
  input: { eventId: string; planId: string },
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  const event = await ownedEvent(user.id, input.eventId, database)
  if (!event) throw new Error("That event is not one you sent in.")
  const problem = await eventFeatureProblem(event, database)
  if (problem) throw new Error(problem)
  if (event.featured || (await activeEventSpot(event.workspaceId, input.eventId, database))) {
    throw new Error("This event is already featured.")
  }

  return openFeaturedCheckout(
    user.id,
    and(
      eq(directoryFeaturedCheckouts.workspaceId, event.workspaceId),
      eq(directoryFeaturedCheckouts.eventId, input.eventId)
    ),
    async (tx) => {
      const [plan] = await tx
        .select()
        .from(directoryFeaturedPlans)
        .where(
          and(
            eq(directoryFeaturedPlans.id, input.planId),
            eq(directoryFeaturedPlans.workspaceId, event.workspaceId),
            eq(directoryFeaturedPlans.kind, "event"),
            eq(directoryFeaturedPlans.active, true)
          )
        )
        .limit(1)
      if (!plan) throw new Error("That featured plan is not available for this event.")
      const at = now()
      return {
        id: uuid(),
        workspaceId: event.workspaceId,
        eventId: input.eventId,
        claimId: event.claimId,
        buyerUserId: user.id,
        planId: plan.id,
        priceCents: plan.priceCents,
        currency: plan.currency,
        durationDays: null,
        productName: `${event.title}: ${plan.name}`,
        customerEmail: user.email,
        successUrl: appUrlFor(FEATURED_SUCCESS_URL),
        cancelUrl: appUrlFor(FEATURED_CANCEL_URL),
        createdAt: at,
        updatedAt: at,
      }
    },
    database,
    stripeCheckout ?? (await featuredCheckoutStripe())
  )
}

/**
 * Moves a paid spot's end with its event, so "until the event ends" stays
 * true when an admin changes the event's day or time.
 */
export async function moveEventSpotEnd(
  workspaceId: string,
  eventId: string,
  when: EventWhen,
  database: CustomShellDb = db
) {
  const endsAt = eventEndMoment(when, await siteTimeZone(workspaceId, database))
  await database
    .update(directoryFeaturedEntitlements)
    .set({ endsAt, updatedAt: now() })
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.eventId, eventId),
        eq(directoryFeaturedEntitlements.status, "active")
      )
    )
}

/**
 * Whether a deal is featured now, for any read that selects from
 * `promotions`: an admin switched Featured on in its window, or it has a paid
 * spot running whose buyer still looks after the deal's listing. A deal moved
 * to another listing, or a listing that changed hands, loses the paid spot.
 */
export const dealIsFeatured = sql<boolean>`(${sitePromotions.featured} or exists (
  select 1
  from directory_featured_entitlements fe
  inner join directory_claims fc
    on fc.id = fe.claim_id
    and fc.status = 'approved'
    and fc.user_id = fe.buyer_user_id
    and fc.listing_id = ${sitePromotions.listingId}
  where fe.promotion_id = ${sitePromotions.id}
    and fe.status = 'active'
    and fe.starts_at <= now()
    and fe.ends_at > now()
))`

/** Which of these deals are featured now, by either kind of spot. */
export async function featuredDealIds(
  promotionIds: string[],
  database: CustomShellDb = db
): Promise<Set<string>> {
  const unique = [...new Set(promotionIds)].filter(Boolean)
  if (unique.length === 0) return new Set()
  const rows = await database
    .select({ id: sitePromotions.id })
    .from(sitePromotions)
    .where(and(inArray(sitePromotions.id, unique), dealIsFeatured))
  return new Set(rows.map((row) => row.id))
}

/**
 * The paid spot running on a deal now, or null. The buyer must still look
 * after the deal's listing.
 */
export async function activeDealSpot(
  workspaceId: string,
  promotionId: string,
  database: CustomShellDb = db
): Promise<{ endsAt: Date; buyerEmail: string } | null> {
  const [row] = await database
    .select({
      endsAt: directoryFeaturedEntitlements.endsAt,
      buyerEmail: customShellUsers.email,
    })
    .from(directoryFeaturedEntitlements)
    .innerJoin(sitePromotions, eq(sitePromotions.id, directoryFeaturedEntitlements.promotionId))
    .innerJoin(
      directoryClaims,
      and(
        eq(directoryClaims.id, directoryFeaturedEntitlements.claimId),
        eq(directoryClaims.status, "approved"),
        eq(directoryClaims.userId, directoryFeaturedEntitlements.buyerUserId),
        eq(directoryClaims.listingId, sitePromotions.listingId)
      )
    )
    .innerJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.promotionId, promotionId),
        eq(directoryFeaturedEntitlements.status, "active"),
        lte(directoryFeaturedEntitlements.startsAt, now()),
        gt(directoryFeaturedEntitlements.endsAt, now())
      )
    )
    .limit(1)
  return row ?? null
}

/**
 * A deal this account sent from the business dashboard, while the account still looks
 * after the listing it is at. `ownerUserId` is set only when an admin
 * approved the owner's deal, so an admin's own deal, another owner's deal and
 * the old owner's deal after a listing changes hands are simply not found.
 */
async function ownedDeal(
  userId: string,
  promotionId: string,
  database: CustomShellDb
) {
  const [row] = await database
    .select({
      workspaceId: sitePromotions.workspaceId,
      claimId: directoryClaims.id,
      title: sitePromotions.title,
      status: sitePromotions.status,
      featured: sitePromotions.featured,
      listingStatus: directoryListings.status,
      startDate: sitePromotions.startDate,
      endDate: sitePromotions.endDate,
      times: sitePromotions.times,
      endedAt: sitePromotions.endedAt,
    })
    .from(sitePromotions)
    .innerJoin(
      directoryListings,
      and(
        eq(directoryListings.id, sitePromotions.listingId),
        eq(directoryListings.workspaceId, sitePromotions.workspaceId)
      )
    )
    .innerJoin(
      directoryClaims,
      and(
        eq(directoryClaims.listingId, sitePromotions.listingId),
        eq(directoryClaims.workspaceId, sitePromotions.workspaceId),
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved")
      )
    )
    .where(
      and(
        eq(sitePromotions.id, promotionId),
        eq(sitePromotions.ownerUserId, userId)
      )
    )
    .limit(1)
  if (!row) return null
  const deal: TimedDeal = {
    startDate: row.startDate,
    endDate: row.endDate,
    times: cleanListingHours(row.times),
    endedAt: row.endedAt,
  }
  return { ...row, deal }
}

/**
 * The moment a deal is over, or null for a deal with no end that nobody has
 * ended: the earlier of End now and the end of its last day by the site's
 * clock, with the last night's stretch when it runs past midnight. The same
 * moment the Deals page drops it.
 */
export function dealEndMoment(deal: TimedDeal, timeZone: string): Date | null {
  const local = dealEndsAt(deal)
  const byDays = local
    ? new Date(eventMomentText(local.slice(0, 10), local.slice(11), timeZone))
    : null
  const endedAt = deal.endedAt ? new Date(deal.endedAt) : null
  if (byDays && endedAt) return byDays < endedAt ? byDays : endedAt
  return byDays ?? endedAt
}

/**
 * Why an owner cannot pay to feature this deal now, in words for them, or
 * null when they can. The Deals page is the only place a featured deal shows,
 * so a deal that cannot be on it cannot be featured.
 */
async function dealFeatureProblem(
  deal: NonNullable<Awaited<ReturnType<typeof ownedDeal>>>,
  database: CustomShellDb
): Promise<string | null> {
  if (deal.status !== "published") return "Only a published deal can be featured."
  if (deal.listingStatus !== "published") {
    return "Its listing is not on the site, so the deal is not on the Deals page."
  }
  const [visibility, timeZone] = await Promise.all([
    readPageVisibility(deal.workspaceId, "/deals", database),
    siteTimeZone(deal.workspaceId, database),
  ])
  if (visibility === "off") return "This site has its Deals page switched off."
  if (dealStage(deal.deal, wallClockAt(timeZone, now())) === "ended") {
    return "This deal is over."
  }
  return null
}

/**
 * What the owner's Feature button offers for one of their deals: the site's
 * deal plans, whether it is featured already, and why it cannot be, if so.
 */
export async function dealFeaturedPurchaseState(
  userId: string,
  promotionId: string,
  database: CustomShellDb = db
): Promise<{
  plans: FeaturedPlanOffer[]
  active: boolean
  problem: string | null
}> {
  const deal = await ownedDeal(userId, promotionId, database)
  if (!deal) throw new Error("That deal is not one you sent.")
  const [plans, spot, problem] = await Promise.all([
    listFeaturedPlans(deal.workspaceId, { activeOnly: true, kind: "deal" }, database),
    activeDealSpot(deal.workspaceId, promotionId, database),
    dealFeatureProblem(deal, database),
  ])
  // A deal plan can never name a category, so nothing is ever sold out.
  return {
    plans: plans.map((plan) => ({ ...plan, spotsLeft: null })),
    active: deal.featured || spot !== null,
    problem,
  }
}

/** Starts the owner's payment for a featured spot on their own deal. */
export async function createDealFeaturedCheckout(
  user: { id: string; email: string },
  input: { promotionId: string; planId: string },
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  const deal = await ownedDeal(user.id, input.promotionId, database)
  if (!deal) throw new Error("That deal is not one you sent.")
  const problem = await dealFeatureProblem(deal, database)
  if (problem) throw new Error(problem)
  if (deal.featured || (await activeDealSpot(deal.workspaceId, input.promotionId, database))) {
    throw new Error("This deal is already featured.")
  }

  return openFeaturedCheckout(
    user.id,
    and(
      eq(directoryFeaturedCheckouts.workspaceId, deal.workspaceId),
      eq(directoryFeaturedCheckouts.promotionId, input.promotionId)
    ),
    async (tx) => {
      const [plan] = await tx
        .select()
        .from(directoryFeaturedPlans)
        .where(
          and(
            eq(directoryFeaturedPlans.id, input.planId),
            eq(directoryFeaturedPlans.workspaceId, deal.workspaceId),
            eq(directoryFeaturedPlans.kind, "deal"),
            eq(directoryFeaturedPlans.active, true)
          )
        )
        .limit(1)
      if (!plan || !plan.durationDays) {
        throw new Error("That featured plan is not available for this deal.")
      }
      const at = now()
      return {
        id: uuid(),
        workspaceId: deal.workspaceId,
        promotionId: input.promotionId,
        claimId: deal.claimId,
        buyerUserId: user.id,
        planId: plan.id,
        priceCents: plan.priceCents,
        currency: plan.currency,
        durationDays: plan.durationDays,
        productName: `${deal.title}: ${plan.name}`,
        customerEmail: user.email,
        successUrl: appUrlFor(FEATURED_SUCCESS_URL),
        cancelUrl: appUrlFor(FEATURED_CANCEL_URL),
        createdAt: at,
        updatedAt: at,
      }
    },
    database,
    stripeCheckout ?? (await featuredCheckoutStripe())
  )
}

/**
 * Fits a deal's paid spots to the deal again: each ends when its paid days
 * run out or when the deal ends, whichever comes first. Called by every save
 * that can move a deal's end: an admin's edit, an owner's approved change,
 * End now, and Start it again. A deal whose end moves later gets back the
 * days that were paid for; one ended early stops at that moment. A spot an
 * admin revoked stays revoked.
 */
export async function fitDealSpotsToDeal(
  workspaceId: string,
  promotionId: string,
  database: CustomShellDb = db
) {
  const [deal] = await database
    .select({
      startDate: sitePromotions.startDate,
      endDate: sitePromotions.endDate,
      times: sitePromotions.times,
      endedAt: sitePromotions.endedAt,
    })
    .from(sitePromotions)
    .where(
      and(
        eq(sitePromotions.id, promotionId),
        eq(sitePromotions.workspaceId, workspaceId)
      )
    )
    .limit(1)
  if (!deal) return
  const end = dealEndMoment(
    { ...deal, times: cleanListingHours(deal.times) },
    await siteTimeZone(workspaceId, database)
  )
  const fitted = await database
    .update(directoryFeaturedEntitlements)
    .set({
      // Never before the spot started, so a deal ended while its owner was
      // paying reads as a spot that ran for no time rather than a broken one.
      endsAt: end
        ? sql`greatest(${directoryFeaturedEntitlements.startsAt}, least(${directoryFeaturedEntitlements.paidEndsAt}, ${end.toISOString()}::timestamptz))`
        : sql`${directoryFeaturedEntitlements.paidEndsAt}`,
      updatedAt: now(),
    })
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.promotionId, promotionId),
        eq(directoryFeaturedEntitlements.status, "active")
      )
    )
    .returning({ id: directoryFeaturedEntitlements.id })
  if (fitted.length) clearPublicDirectoryCache(workspaceId)
}

// ---------------------------------------------------------------------------
// Properties (real estate, task real-estate/01, Parts 42 and 43)
// ---------------------------------------------------------------------------

/**
 * Which list a property's spots are being counted for. A spot on the whole
 * Real estate page counts on every list. A neighbourhood's spot counts only
 * on the list narrowed to that neighbourhood: its own page, and the Real
 * estate page with that neighbourhood picked. "any" is every spot, which is
 * what the agent's Feature button and the guard against buying twice want.
 */
type PropertySpotScope = { neighbourhoodId: string | null } | "any"

/**
 * Whether a property is featured now, for any read that selects from
 * `real_estate_properties`: an admin switched Featured on, or it has a paid
 * spot running whose buyer is still its agent and still looks after its
 * listing. A property that changed hands loses the paid spot. Callers only
 * ever ask about active properties, which is what ends a spot with its
 * property.
 */
export function propertyIsFeatured(scope: PropertySpotScope) {
  const counts =
    scope === "any"
      ? sql`true`
      : scope.neighbourhoodId
        ? sql`(fe.category_id is null or fe.category_id = ${scope.neighbourhoodId})`
        : sql`fe.category_id is null`
  return sql<boolean>`("real_estate_properties"."featured" or exists (
    select 1
    from directory_featured_entitlements fe
    inner join directory_claims fc
      on fc.id = fe.claim_id
      and fc.status = 'approved'
      and fc.user_id = fe.buyer_user_id
      and fc.listing_id = "real_estate_properties"."listing_id"
    where fe.property_id = "real_estate_properties"."id"
      and fe.buyer_user_id = "real_estate_properties"."owner_user_id"
      and fe.status = 'active'
      and fe.starts_at <= now()
      and fe.ends_at > now()
      and ${counts}
  ))`
}

/**
 * Whether a person is featured now, for any read that selects from
 * `directory_people` (task people/01, Part 55): an admin switched it on, or
 * they have a paid spot running and their page is still theirs. Every read
 * that asks is about somebody in the site's lists, and leaving them ends a
 * paid spot (`endPersonSpots`).
 */
export const personIsFeatured = sql<boolean>`("directory_people"."featured" or exists (
  select 1
  from directory_featured_entitlements fe
  inner join directory_person_claims fc
    on fc.id = fe.person_claim_id
    and fc.status = 'approved'
    and fc.user_id = fe.buyer_user_id
  where fe.person_id = "directory_people"."id"
    and fe.status = 'active'
    and fe.starts_at <= now()
    and fe.ends_at > now()
))`

/** A claimed page of this account's, for buying a spot on it. */
async function ownedPerson(userId: string, personId: string, database: CustomShellDb) {
  const [row] = await database
    .select({
      workspaceId: directoryPeople.workspaceId,
      claimId: directoryPersonClaims.id,
      name: featuredPersonName,
      status: directoryPeople.status,
      featured: personIsFeatured,
    })
    .from(directoryPeople)
    .innerJoin(
      directoryPersonClaims,
      and(
        eq(directoryPersonClaims.personId, directoryPeople.id),
        eq(directoryPersonClaims.userId, userId),
        eq(directoryPersonClaims.status, "approved")
      )
    )
    .where(eq(directoryPeople.id, personId))
    .limit(1)
  return row ?? null
}

const NOT_YOUR_PAGE = "You do not look after that page."

/** Why somebody cannot pay to feature their page now, in words for them, or null when they can. */
async function personFeatureProblem(
  person: { workspaceId: string; status: string },
  database: CustomShellDb
): Promise<string | null> {
  if (person.status !== "published") return "Only a page that is up on the site can be featured."
  if ((await readPageVisibility(person.workspaceId, "/people", database)) === "off") {
    return "This site has its People page switched off."
  }
  return null
}

/** What the Feature button on somebody's own page offers: the site's person plans, and why they can't buy one, if so. */
export async function personFeaturedPurchaseState(
  userId: string,
  personId: string,
  database: CustomShellDb = db
): Promise<{ plans: FeaturedPlanOffer[]; active: boolean; problem: string | null }> {
  const person = await ownedPerson(userId, personId, database)
  if (!person) throw new Error(NOT_YOUR_PAGE)
  const [plans, problem] = await Promise.all([
    listFeaturedPlans(person.workspaceId, { activeOnly: true, kind: "person" }, database),
    personFeatureProblem(person, database),
  ])
  // A person plan can never name a category, so nothing is ever sold out.
  return { plans: plans.map((plan) => ({ ...plan, spotsLeft: null })), active: person.featured, problem }
}

/** Starts somebody's payment for a featured spot on their own page. */
export async function createPersonFeaturedCheckout(
  user: { id: string; email: string },
  input: { personId: string; planId: string },
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  const person = await ownedPerson(user.id, input.personId, database)
  if (!person) throw new Error(NOT_YOUR_PAGE)
  const problem = await personFeatureProblem(person, database)
  if (problem) throw new Error(problem)
  if (person.featured) throw new Error("This page is already featured.")

  return openFeaturedCheckout(
    user.id,
    and(
      eq(directoryFeaturedCheckouts.workspaceId, person.workspaceId),
      eq(directoryFeaturedCheckouts.personId, input.personId)
    ),
    async (tx) => {
      const [plan] = await tx
        .select()
        .from(directoryFeaturedPlans)
        .where(
          and(
            eq(directoryFeaturedPlans.id, input.planId),
            eq(directoryFeaturedPlans.workspaceId, person.workspaceId),
            eq(directoryFeaturedPlans.kind, "person"),
            eq(directoryFeaturedPlans.active, true)
          )
        )
        .limit(1)
      if (!plan || !plan.durationDays) throw new Error("That featured plan is not available for this page.")
      const at = now()
      return {
        id: uuid(),
        workspaceId: person.workspaceId,
        personId: input.personId,
        personClaimId: person.claimId,
        buyerUserId: user.id,
        planId: plan.id,
        priceCents: plan.priceCents,
        currency: plan.currency,
        durationDays: plan.durationDays,
        productName: `${person.name}: ${plan.name}`,
        customerEmail: user.email,
        successUrl: appUrlFor(FEATURED_SUCCESS_URL),
        cancelUrl: appUrlFor(FEATURED_CANCEL_URL),
        createdAt: at,
        updatedAt: at,
      }
    },
    database,
    stripeCheckout ?? (await featuredCheckoutStripe())
  )
}

/** The words an ended spot carries once its person went off the lists. */
export const LEFT_LISTS_REVOKE_NOTE = "Ended because they were taken off the lists. No refund."

/** When this person's paid spot runs out, or null. Said in the window before they are taken off the lists. */
export async function personSpotEndsAt(workspaceId: string, personId: string, database: CustomShellDb = db): Promise<Date | null> {
  const [row] = await database
    .select({ endsAt: directoryFeaturedEntitlements.endsAt })
    .from(directoryFeaturedEntitlements)
    .where(runningPersonSpots(workspaceId, personId))
    .orderBy(desc(directoryFeaturedEntitlements.endsAt))
    .limit(1)
  return row?.endsAt ?? null
}

const runningPersonSpots = (workspaceId: string, personId: string, at = now()) =>
  and(
    eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
    eq(directoryFeaturedEntitlements.personId, personId),
    eq(directoryFeaturedEntitlements.status, "active"),
    gt(directoryFeaturedEntitlements.endsAt, at)
  )

/** Ends a person's paid spots, because they are off every list. No refund, as for a closed listing. */
export async function endPersonSpots(
  workspaceId: string,
  personId: string,
  adminId: string,
  database: Pick<CustomShellDb, "update"> = db
): Promise<void> {
  const at = now()
  await database
    .update(directoryFeaturedEntitlements)
    .set({ status: "revoked", revokedByUserId: adminId, revokedAt: at, revokeNote: LEFT_LISTS_REVOKE_NOTE, updatedAt: at })
    .where(runningPersonSpots(workspaceId, personId, at))
}

/** Which of these properties are featured now, by either kind of spot. */
export async function featuredPropertyIds(
  propertyIds: string[],
  scope: PropertySpotScope,
  database: CustomShellDb = db
): Promise<Set<string>> {
  const unique = [...new Set(propertyIds)].filter(Boolean)
  if (unique.length === 0) return new Set()
  const rows = await database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(and(inArray(siteRealEstate.id, unique), propertyIsFeatured(scope)))
  return new Set(rows.map((row) => row.id))
}

/**
 * How many spots are taken on each of these neighbourhoods' lists of
 * properties: the paid spots running now on a property that is still up and
 * still in that neighbourhood, plus the checkouts still young enough to be
 * paid. A listing's spot in the same category is a different page and is
 * counted by `categorySpotsTaken`.
 */
async function neighbourhoodSpotsTaken(
  workspaceId: string,
  neighbourhoodIds: string[],
  database: CustomShellDb = db
): Promise<Map<string, number>> {
  const wanted = [...new Set(neighbourhoodIds)].filter(Boolean)
  const taken = new Map<string, number>()
  if (wanted.length === 0) return taken

  const at = now()
  const [sold, holding] = await Promise.all([
    database
      .select({
        categoryId: directoryFeaturedEntitlements.categoryId,
        count: sql<number>`count(*)::int`,
      })
      .from(directoryFeaturedEntitlements)
      .innerJoin(
        siteRealEstate,
        and(
          eq(siteRealEstate.id, directoryFeaturedEntitlements.propertyId),
          eq(siteRealEstate.ownerUserId, directoryFeaturedEntitlements.buyerUserId),
          eq(siteRealEstate.neighbourhoodId, directoryFeaturedEntitlements.categoryId),
          eq(siteRealEstate.status, "active"),
          gt(siteRealEstate.endsAt, at)
        )
      )
      .innerJoin(
        directoryClaims,
        and(
          eq(directoryClaims.id, directoryFeaturedEntitlements.claimId),
          eq(directoryClaims.status, "approved"),
          eq(directoryClaims.userId, directoryFeaturedEntitlements.buyerUserId),
          eq(directoryClaims.listingId, siteRealEstate.listingId)
        )
      )
      .where(
        and(
          eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
          inArray(directoryFeaturedEntitlements.categoryId, wanted),
          eq(directoryFeaturedEntitlements.status, "active"),
          lte(directoryFeaturedEntitlements.startsAt, at),
          gt(directoryFeaturedEntitlements.endsAt, at)
        )
      )
      .groupBy(directoryFeaturedEntitlements.categoryId),
    database
      .select({
        categoryId: directoryFeaturedCheckouts.categoryId,
        count: sql<number>`count(*)::int`,
      })
      .from(directoryFeaturedCheckouts)
      .where(
        and(
          eq(directoryFeaturedCheckouts.workspaceId, workspaceId),
          inArray(directoryFeaturedCheckouts.categoryId, wanted),
          isNotNull(directoryFeaturedCheckouts.propertyId),
          gt(directoryFeaturedCheckouts.createdAt, new Date(at.getTime() - CHECKOUT_HOLDS_SPOT_MS))
        )
      )
      .groupBy(directoryFeaturedCheckouts.categoryId),
  ])
  for (const row of [...sold, ...holding]) {
    if (!row.categoryId) continue
    taken.set(row.categoryId, (taken.get(row.categoryId) ?? 0) + row.count)
  }
  return taken
}

/**
 * A property this account posted from the business dashboard, while the account still
 * looks after the listing it was posted through. An admin's own property,
 * another agent's, one from the Post a property form and the old owner's
 * after a listing changes hands are simply not found.
 */
async function ownedProperty(userId: string, propertyId: string, database: CustomShellDb) {
  const [row] = await database
    .select({
      workspaceId: siteRealEstate.workspaceId,
      claimId: directoryClaims.id,
      title: siteRealEstate.title,
      status: siteRealEstate.status,
      endsAt: siteRealEstate.endsAt,
      endedAt: siteRealEstate.endedAt,
      neighbourhoodId: siteRealEstate.neighbourhoodId,
    })
    .from(siteRealEstate)
    .innerJoin(
      directoryClaims,
      and(
        eq(directoryClaims.listingId, siteRealEstate.listingId),
        eq(directoryClaims.workspaceId, siteRealEstate.workspaceId),
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved")
      )
    )
    .where(
      and(
        eq(siteRealEstate.id, propertyId),
        eq(siteRealEstate.ownerUserId, userId),
        // A real property, and not a change to one that is waiting to be read.
        isNull(siteRealEstate.changesPropertyId)
      )
    )
    .limit(1)
  return row ?? null
}

type OwnedProperty = NonNullable<Awaited<ReturnType<typeof ownedProperty>>>

const NOT_YOUR_PROPERTY = "That property is not one of yours."

/** Why an agent cannot pay to feature this property now, in words for them, or null when they can. */
async function propertyFeatureProblem(property: OwnedProperty, database: CustomShellDb): Promise<string | null> {
  if (property.status !== "active" || !property.endsAt || property.endsAt <= now()) {
    return "Only a property that is up on the site can be featured."
  }
  if ((await readPageVisibility(property.workspaceId, "/real-estate", database)) === "off") {
    return "This site has its Real estate page switched off."
  }
  return null
}

/**
 * What the agent's Feature button offers for one of their properties: the
 * plans for the whole Real estate page, the plans for the property's own
 * neighbourhood with how many spots are left, whether it is featured already,
 * and why it cannot be, if so. A plan for another neighbourhood is left out,
 * as a listing's Feature window leaves out another category's.
 */
export async function propertyFeaturedPurchaseState(
  userId: string,
  propertyId: string,
  database: CustomShellDb = db
): Promise<{ plans: FeaturedPlanOffer[]; active: boolean; problem: string | null }> {
  const property = await ownedProperty(userId, propertyId, database)
  if (!property) throw new Error(NOT_YOUR_PROPERTY)
  const [plans, featured, problem] = await Promise.all([
    listFeaturedPlans(property.workspaceId, { activeOnly: true, kind: "property" }, database),
    featuredPropertyIds([propertyId], "any", database),
    propertyFeatureProblem(property, database),
  ])
  const buyable = plans.filter((plan) => planIsFor(plan, neighbourhoodOf(property)))
  const taken = await neighbourhoodSpotsTaken(
    property.workspaceId,
    buyable.flatMap((plan) => (plan.categoryId ? [plan.categoryId] : [])),
    database
  )
  return {
    plans: buyable.map((plan) => ({
      ...plan,
      spotsLeft:
        plan.categoryId && plan.categorySpots !== null
          ? Math.max(0, plan.categorySpots - (taken.get(plan.categoryId) ?? 0))
          : null,
    })),
    active: featured.has(propertyId),
    problem,
  }
}

/**
 * Takes one of a neighbourhood's spots, or throws with words for the agent.
 * It locks the neighbourhood's own row, as `reserveCategorySpot` does and for
 * the same reason, and runs inside `openFeaturedCheckout`'s transaction, so
 * two agents racing for the last spot are served one after the other.
 */
async function reserveNeighbourhoodSpot(
  workspaceId: string,
  propertyId: string,
  neighbourhoodId: string,
  spots: number | null,
  tx: CustomShellDb
) {
  const unavailable = "That featured plan is not available for this property."
  const [neighbourhood] = await tx
    .select({ name: categories.name })
    .from(categories)
    .where(and(eq(categories.id, neighbourhoodId), eq(categories.workspaceId, workspaceId)))
    .for("update")
  if (!neighbourhood || spots === null) throw new Error(unavailable)

  const [property] = await tx
    .select({ neighbourhoodId: siteRealEstate.neighbourhoodId })
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.workspaceId, workspaceId)))
    .limit(1)
  if (property?.neighbourhoodId !== neighbourhoodId) {
    throw new Error(`This property is not in ${neighbourhood.name}, so it cannot buy the top of that page.`)
  }
  const taken = (await neighbourhoodSpotsTaken(workspaceId, [neighbourhoodId], tx)).get(neighbourhoodId) ?? 0
  if (taken >= spots) {
    throw new Error(`Every featured spot on ${neighbourhood.name} is taken. Try again once one ends.`)
  }
}

/** Starts the agent's payment for a featured spot on their own property. */
export async function createPropertyFeaturedCheckout(
  user: { id: string; email: string },
  input: { propertyId: string; planId: string },
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  const property = await ownedProperty(user.id, input.propertyId, database)
  if (!property) throw new Error(NOT_YOUR_PROPERTY)
  const problem = await propertyFeatureProblem(property, database)
  if (problem) throw new Error(problem)
  if ((await featuredPropertyIds([input.propertyId], "any", database)).size) {
    throw new Error("This property is already featured.")
  }

  return openFeaturedCheckout(
    user.id,
    and(
      eq(directoryFeaturedCheckouts.workspaceId, property.workspaceId),
      eq(directoryFeaturedCheckouts.propertyId, input.propertyId)
    ),
    async (tx) => {
      const [plan] = await tx
        .select()
        .from(directoryFeaturedPlans)
        .where(
          and(
            eq(directoryFeaturedPlans.id, input.planId),
            eq(directoryFeaturedPlans.workspaceId, property.workspaceId),
            eq(directoryFeaturedPlans.kind, "property"),
            eq(directoryFeaturedPlans.active, true)
          )
        )
        .limit(1)
      if (!plan || !plan.durationDays) {
        throw new Error("That featured plan is not available for this property.")
      }
      if (plan.categoryId) {
        await reserveNeighbourhoodSpot(property.workspaceId, input.propertyId, plan.categoryId, plan.categorySpots, tx)
      }
      const at = now()
      return {
        id: uuid(),
        workspaceId: property.workspaceId,
        propertyId: input.propertyId,
        claimId: property.claimId,
        buyerUserId: user.id,
        planId: plan.id,
        priceCents: plan.priceCents,
        currency: plan.currency,
        durationDays: plan.durationDays,
        categoryId: plan.categoryId,
        productName: `${property.title}: ${plan.name}`,
        customerEmail: user.email,
        successUrl: appUrlFor(FEATURED_SUCCESS_URL),
        cancelUrl: appUrlFor(FEATURED_CANCEL_URL),
        createdAt: at,
        updatedAt: at,
      }
    },
    database,
    stripeCheckout ?? (await featuredCheckoutStripe())
  )
}

/**
 * Fits every property's paid spots to the property again: each ends when its
 * paid days run out or when the property does, whichever comes first. A
 * property kept up longer, or put back up, gets back the days that were paid
 * for; one that ended stops at that moment. A spot an admin revoked stays
 * revoked.
 *
 * A property's end moves in many places (its days running out, Keep it up,
 * Sold, an admin's End), so the real estate background step calls this
 * once a minute and no save has to remember it. Visitors never wait for it:
 * every public list shows active properties only.
 */
export async function fitPropertySpots(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const propertyEnd = sql`(
    select case when p.status = 'active' then p.ends_at else coalesce(p.ended_at, ${at.toISOString()}::timestamptz) end
    from real_estate_properties p
    where p.id = "directory_featured_entitlements"."property_id"
  )`
  // Never before the spot started, so a property that ended while its agent
  // was paying reads as a spot that ran for no time rather than a broken one.
  const fittedEnd = sql`greatest(${directoryFeaturedEntitlements.startsAt}, least(${directoryFeaturedEntitlements.paidEndsAt}, ${propertyEnd}))`
  const fitted = await database
    .update(directoryFeaturedEntitlements)
    .set({ endsAt: fittedEnd, updatedAt: at })
    .where(
      and(
        isNotNull(directoryFeaturedEntitlements.propertyId),
        isNotNull(directoryFeaturedEntitlements.paidEndsAt),
        eq(directoryFeaturedEntitlements.status, "active"),
        sql`${directoryFeaturedEntitlements.endsAt} is distinct from ${fittedEnd}`
      )
    )
    .returning({ workspaceId: directoryFeaturedEntitlements.workspaceId })
  for (const site of new Set(fitted.map((row) => row.workspaceId))) clearPublicDirectoryCache(site)
  return fitted.length
}

export type CompletedFeaturedSession = Pick<
  Stripe.Checkout.Session,
  "id" | "metadata" | "payment_status" | "payment_intent" | "amount_total" | "currency"
> &
  Partial<Pick<Stripe.Checkout.Session, "subscription">>

/**
 * A paid session that can never become a spot: it names another account, a
 * listing nobody approved, or a price that is not the plan's. For a monthly
 * spot the webhook stops the subscription on this, so it never charges again
 * for a spot that was never given.
 */
export class FeaturedSaleRefused extends Error {}

export async function activateFeaturedSession(
  userId: string,
  session: CompletedFeaturedSession,
  database: CustomShellDb = db,
  subscriptions?: FeaturedSubscriptionStripe
): Promise<{ id: string; kind: FeaturedPlanKind }> {
  if (session.payment_status !== "paid") throw new Error("The payment is not complete yet.")
  const metadata = session.metadata
  if (metadata?.kind !== FEATURED_METADATA_KIND || metadata.userId !== userId) {
    throw new FeaturedSaleRefused("That checkout does not belong to this account.")
  }
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null

  const target = metadata.eventId
    ? await paidEventTarget(userId, metadata, database)
    : metadata.promotionId
      ? await paidDealTarget(userId, metadata, database)
      : metadata.propertyId
        ? await paidPropertyTarget(userId, metadata, database)
        : metadata.personId
          ? await paidPersonTarget(userId, metadata, database)
          : await paidListingTarget(userId, metadata, database)

  // New checkouts carry the server-chosen terms in Stripe's signed session so
  // a later admin edit cannot strand a payment before the buyer returns. Older
  // sessions fall back to the current plan terms.
  const snapshotPrice = Number(metadata.priceCents)
  const hasPriceSnapshot =
    Number.isInteger(snapshotPrice) &&
    snapshotPrice > 0 &&
    /^[a-z]{3}$/.test(metadata.currency ?? "")
  const paidPrice = hasPriceSnapshot ? snapshotPrice : target.priceCents
  const paidCurrency = hasPriceSnapshot ? metadata.currency! : target.currency
  const amountTotal = session.amount_total
  const currency = session.currency
  if (amountTotal !== paidPrice || currency !== paidCurrency) {
    throw new FeaturedSaleRefused("The completed payment does not match the selected plan.")
  }

  // A monthly spot runs to the end of the month Stripe has just been paid
  // for, plus the grace a declined card gets on the next one.
  const monthly = await monthlyTerms(session, metadata, subscriptions)

  const entitlement = await database.transaction(async (tx) => {
    const at = now()
    await tx
      .insert(directoryFeaturedEntitlements)
      .values({
        id: uuid(),
        workspaceId: target.workspaceId,
        listingId: target.listingId,
        eventId: target.eventId,
        promotionId: target.promotionId,
        propertyId: target.propertyId,
        personId: target.personId ?? null,
        paidEndsAt: target.paidEndsAt?.(at) ?? null,
        categoryId: target.categoryId,
        claimId: target.personId ? null : metadata.claimId!,
        personClaimId: target.personId ? metadata.personClaimId! : null,
        buyerUserId: userId,
        planId: metadata.planId!,
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
        amountTotal,
        currency,
        status: "active",
        startsAt: at,
        endsAt: monthly
          ? new Date(monthly.paidThrough.getTime() + FEATURED_GRACE_MS)
          : target.endsAt(at),
        ...(monthly
          ? {
              stripeSubscriptionId: monthly.subscriptionId,
              paidThrough: monthly.paidThrough,
              renewal: "on" as const,
            }
          : {}),
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoNothing()

    const [entitlement] = await tx
      .select({ id: directoryFeaturedEntitlements.id })
      .from(directoryFeaturedEntitlements)
      .where(eq(directoryFeaturedEntitlements.stripeSessionId, session.id))
      .limit(1)
    if (!entitlement) throw new Error("The paid placement could not be confirmed.")

    await tx
      .delete(directoryFeaturedCheckouts)
      .where(
        and(
          eq(directoryFeaturedCheckouts.stripeSessionId, session.id),
          eq(directoryFeaturedCheckouts.buyerUserId, userId)
        )
      )
    return entitlement
  })
  clearPublicDirectoryCache(target.workspaceId)
  return {
    id: entitlement.id,
    kind: target.eventId ? "event" : target.promotionId ? "deal" : target.propertyId ? "property" : target.personId ? "person" : "listing",
  }
}

type FeaturedMetadata = NonNullable<CompletedFeaturedSession["metadata"]>

/** A monthly session's subscription and the end of its first paid month, or null for a one-off. */
async function monthlyTerms(
  session: CompletedFeaturedSession,
  metadata: FeaturedMetadata,
  subscriptions?: FeaturedSubscriptionStripe
) {
  if (metadata.renews !== "monthly") return null
  const subscriptionId = stripeIdOf(session.subscription)
  if (!subscriptionId) {
    throw new Error("Stripe did not say which subscription this payment started.")
  }
  const client = subscriptions ?? (await featuredSubscriptionStripe())
  const facts = subscriptionFacts(await client.retrieve(subscriptionId))
  if (!facts.periodEnd) {
    throw new Error("Stripe did not say when the first paid month ends.")
  }
  return { subscriptionId, paidThrough: facts.periodEnd }
}

/** What a paid session is for, checked again against the database. */
type PaidTarget = {
  workspaceId: string
  listingId: string | null
  eventId: string | null
  promotionId: string | null
  propertyId: string | null
  /** Set only on a person's own spot. */
  personId?: string
  /** The category the spot was bought for, or null for the whole directory. */
  categoryId: string | null
  /** The plan's terms now, for a session too old to carry its own. */
  priceCents: number
  currency: string
  endsAt: (startsAt: Date) => Date
  /** A deal's, a property's or a person's only: when its paid days alone run out. */
  paidEndsAt?: (startsAt: Date) => Date
}

async function paidListingTarget(
  userId: string,
  metadata: FeaturedMetadata,
  database: CustomShellDb
): Promise<PaidTarget> {
  const [valid] = await database
    .select({
      workspaceId: directoryClaims.workspaceId,
      durationDays: directoryFeaturedPlans.durationDays,
      priceCents: directoryFeaturedPlans.priceCents,
      currency: directoryFeaturedPlans.currency,
    })
    .from(directoryClaims)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
    .innerJoin(
      directoryFeaturedPlans,
      and(
        eq(directoryFeaturedPlans.id, metadata.planId ?? ""),
        eq(directoryFeaturedPlans.workspaceId, directoryClaims.workspaceId),
        eq(directoryFeaturedPlans.kind, "listing")
      )
    )
    .where(
      and(
        eq(directoryClaims.id, metadata.claimId ?? ""),
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.listingId, metadata.listingId ?? ""),
        eq(directoryClaims.workspaceId, metadata.workspaceId ?? ""),
        eq(directoryClaims.status, "approved"),
        eq(directoryListings.status, "published")
      )
    )
    .limit(1)
  if (!valid) {
    throw new FeaturedSaleRefused("The paid placement no longer matches an approved listing.")
  }
  const snapshotDays = Number(metadata.durationDays)
  // A monthly spot has no days: its end comes from Stripe's month instead.
  const days =
    metadata.renews === "monthly"
      ? 0
      : Number.isInteger(snapshotDays) && snapshotDays >= 1 && snapshotDays <= 3650
        ? snapshotDays
        : (valid.durationDays ?? 0)
  if (days < 1 && metadata.renews !== "monthly") {
    throw new FeaturedSaleRefused("The paid placement no longer matches an approved listing.")
  }
  return {
    workspaceId: valid.workspaceId,
    listingId: metadata.listingId!,
    eventId: null,
    promotionId: null,
    propertyId: null,
    // The signed session is the only thing that says which category was
    // bought. Never the plan as it stands now: an admin who adds a category
    // to a whole-directory plan mid-payment would otherwise hand the buyer
    // one category page when they paid for the lot. A session with no key is
    // a whole-directory sale, which is also every sale made before categories
    // existed.
    categoryId: metadata.categoryId ?? null,
    priceCents: valid.priceCents,
    currency: valid.currency,
    endsAt: (startsAt) => new Date(startsAt.getTime() + days * DAY_MS),
  }
}

/**
 * An event's paid session. The spot is recorded even if the event ended or
 * was unpublished while the owner was paying, so the payment is never lost
 * from the admin's list; it simply shows as ended there.
 */
async function paidEventTarget(
  userId: string,
  metadata: FeaturedMetadata,
  database: CustomShellDb
): Promise<PaidTarget> {
  const event = await ownedEvent(userId, metadata.eventId ?? "", database)
  if (
    !event ||
    event.claimId !== metadata.claimId ||
    event.workspaceId !== metadata.workspaceId
  ) {
    throw new FeaturedSaleRefused("The paid placement no longer matches an event you sent in.")
  }
  const [plan] = await database
    .select({
      priceCents: directoryFeaturedPlans.priceCents,
      currency: directoryFeaturedPlans.currency,
    })
    .from(directoryFeaturedPlans)
    .where(
      and(
        eq(directoryFeaturedPlans.id, metadata.planId ?? ""),
        eq(directoryFeaturedPlans.workspaceId, event.workspaceId),
        eq(directoryFeaturedPlans.kind, "event")
      )
    )
    .limit(1)
  if (!plan) {
    throw new FeaturedSaleRefused("The paid placement no longer matches an event you sent in.")
  }
  const endsAt = eventEndMoment(
    event.when,
    await siteTimeZone(event.workspaceId, database)
  )
  return {
    workspaceId: event.workspaceId,
    listingId: null,
    eventId: metadata.eventId!,
    promotionId: null,
    propertyId: null,
    categoryId: null,
    priceCents: plan.priceCents,
    currency: plan.currency,
    endsAt: () => endsAt,
  }
}

/**
 * A deal's paid session. The spot is recorded even if the deal ended or was
 * unpublished while the owner was paying, so the payment is never lost from
 * the admin's list; it simply shows as ended there. It runs for the plan's
 * days from the payment, or until the deal ends, whichever comes first.
 */
async function paidDealTarget(
  userId: string,
  metadata: FeaturedMetadata,
  database: CustomShellDb
): Promise<PaidTarget> {
  const refused = "The paid placement no longer matches a deal you sent."
  const deal = await ownedDeal(userId, metadata.promotionId ?? "", database)
  if (
    !deal ||
    deal.claimId !== metadata.claimId ||
    deal.workspaceId !== metadata.workspaceId
  ) {
    throw new FeaturedSaleRefused(refused)
  }
  const [plan] = await database
    .select({
      priceCents: directoryFeaturedPlans.priceCents,
      currency: directoryFeaturedPlans.currency,
      durationDays: directoryFeaturedPlans.durationDays,
    })
    .from(directoryFeaturedPlans)
    .where(
      and(
        eq(directoryFeaturedPlans.id, metadata.planId ?? ""),
        eq(directoryFeaturedPlans.workspaceId, deal.workspaceId),
        eq(directoryFeaturedPlans.kind, "deal")
      )
    )
    .limit(1)
  if (!plan) throw new FeaturedSaleRefused(refused)
  // The days the owner saw when they paid, kept on Stripe's signed session,
  // so an admin's later edit to the plan cannot shorten what was bought.
  const snapshotDays = Number(metadata.durationDays)
  const days =
    Number.isInteger(snapshotDays) && snapshotDays >= 1 && snapshotDays <= 3650
      ? snapshotDays
      : (plan.durationDays ?? 0)
  if (days < 1) throw new FeaturedSaleRefused(refused)
  const dealEnds = dealEndMoment(
    deal.deal,
    await siteTimeZone(deal.workspaceId, database)
  )
  const paidEndsAt = (startsAt: Date) => new Date(startsAt.getTime() + days * DAY_MS)
  return {
    workspaceId: deal.workspaceId,
    listingId: null,
    eventId: null,
    promotionId: metadata.promotionId!,
    propertyId: null,
    categoryId: null,
    priceCents: plan.priceCents,
    currency: plan.currency,
    paidEndsAt,
    endsAt: (startsAt) => {
      const paid = paidEndsAt(startsAt)
      if (!dealEnds || paid <= dealEnds) return paid
      return dealEnds > startsAt ? dealEnds : startsAt
    },
  }
}

/**
 * A property's paid session. The spot is recorded even if the property ended
 * while its agent was paying, so the payment is never lost from the admin's
 * list; it simply shows as ended there. It runs for the plan's days from the
 * payment, or until the property ends, whichever comes first.
 */
async function paidPropertyTarget(
  userId: string,
  metadata: FeaturedMetadata,
  database: CustomShellDb
): Promise<PaidTarget> {
  const refused = "The paid placement no longer matches a property you posted."
  const property = await ownedProperty(userId, metadata.propertyId ?? "", database)
  if (!property || property.claimId !== metadata.claimId || property.workspaceId !== metadata.workspaceId) {
    throw new FeaturedSaleRefused(refused)
  }
  const [plan] = await database
    .select({
      priceCents: directoryFeaturedPlans.priceCents,
      currency: directoryFeaturedPlans.currency,
      durationDays: directoryFeaturedPlans.durationDays,
    })
    .from(directoryFeaturedPlans)
    .where(
      and(
        eq(directoryFeaturedPlans.id, metadata.planId ?? ""),
        eq(directoryFeaturedPlans.workspaceId, property.workspaceId),
        eq(directoryFeaturedPlans.kind, "property")
      )
    )
    .limit(1)
  if (!plan) throw new FeaturedSaleRefused(refused)
  // The days the agent saw when they paid, kept on Stripe's signed session.
  const snapshotDays = Number(metadata.durationDays)
  const days =
    Number.isInteger(snapshotDays) && snapshotDays >= 1 && snapshotDays <= 3650
      ? snapshotDays
      : (plan.durationDays ?? 0)
  if (days < 1) throw new FeaturedSaleRefused(refused)
  const paidEndsAt = (startsAt: Date) => new Date(startsAt.getTime() + days * DAY_MS)
  return {
    workspaceId: property.workspaceId,
    listingId: null,
    eventId: null,
    promotionId: null,
    propertyId: metadata.propertyId!,
    // The signed session says which neighbourhood was bought, never the plan
    // as it stands now, as a listing's category spot does.
    categoryId: metadata.categoryId ?? null,
    priceCents: plan.priceCents,
    currency: plan.currency,
    paidEndsAt,
    endsAt: (startsAt) => {
      const paid = paidEndsAt(startsAt)
      const propertyEnds = property.status === "active" ? property.endsAt : (property.endedAt ?? startsAt)
      if (!propertyEnds || paid <= propertyEnds) return paid
      return propertyEnds > startsAt ? propertyEnds : startsAt
    },
  }
}

/**
 * A person's paid session. The spot is recorded even if they left the lists
 * while paying, so the payment is never lost from the admin's list. It runs
 * for the plan's days from the payment.
 */
async function paidPersonTarget(userId: string, metadata: FeaturedMetadata, database: CustomShellDb): Promise<PaidTarget> {
  const refused = "The paid placement no longer matches a page you look after."
  const person = await ownedPerson(userId, metadata.personId ?? "", database)
  if (!person || person.claimId !== metadata.personClaimId || person.workspaceId !== metadata.workspaceId) {
    throw new FeaturedSaleRefused(refused)
  }
  const [plan] = await database
    .select({
      priceCents: directoryFeaturedPlans.priceCents,
      currency: directoryFeaturedPlans.currency,
      durationDays: directoryFeaturedPlans.durationDays,
    })
    .from(directoryFeaturedPlans)
    .where(
      and(
        eq(directoryFeaturedPlans.id, metadata.planId ?? ""),
        eq(directoryFeaturedPlans.workspaceId, person.workspaceId),
        eq(directoryFeaturedPlans.kind, "person")
      )
    )
    .limit(1)
  if (!plan) throw new FeaturedSaleRefused(refused)
  // The days they saw when they paid, kept on Stripe's signed session.
  const snapshotDays = Number(metadata.durationDays)
  const days =
    Number.isInteger(snapshotDays) && snapshotDays >= 1 && snapshotDays <= 3650 ? snapshotDays : (plan.durationDays ?? 0)
  if (days < 1) throw new FeaturedSaleRefused(refused)
  return {
    workspaceId: person.workspaceId,
    listingId: null,
    eventId: null,
    promotionId: null,
    propertyId: null,
    personId: metadata.personId!,
    categoryId: null,
    priceCents: plan.priceCents,
    currency: plan.currency,
    // Nothing cuts it to fit something else, so `paidEndsAt` stays empty, which the database checks.
    endsAt: (startsAt) => new Date(startsAt.getTime() + days * DAY_MS),
  }
}

export async function confirmFeaturedCheckout(
  userId: string,
  sessionId: string,
  database: CustomShellDb = db
) {
  let session: Stripe.Checkout.Session
  try {
    session = await (await stripe()).checkout.sessions.retrieve(sessionId)
  } catch (error) {
    if (error instanceof Error && error.message.includes("BILLING_NOT_CONFIGURED")) {
      throw error
    }
    throw new Error("CHECKOUT_NOT_FOUND")
  }
  return activateFeaturedSession(userId, session, database)
}

/**
 * The deals at these listings, as a subquery. Deleting a listing deletes its
 * deals, so their paid spots and open checkouts go with it.
 */
function dealsAtListings(workspaceId: string, listingIds: string[], database: CustomShellDb) {
  return database
    .select({ id: sitePromotions.id })
    .from(sitePromotions)
    .where(
      and(
        eq(sitePromotions.workspaceId, workspaceId),
        inArray(sitePromotions.listingId, listingIds)
      )
    )
}

/** The properties posted through these listings, as a subquery. Deleting a listing deletes them too. */
function propertiesAtListings(workspaceId: string, listingIds: string[], database: CustomShellDb) {
  return database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.workspaceId, workspaceId), inArray(siteRealEstate.listingId, listingIds)))
}

/** The paid spots deleting these listings would end: their own, their deals' and their properties'. */
export async function featuredImpactForListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db
) {
  if (listingIds.length === 0) return { activeFeatured: 0 }
  const [row] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        or(
          inArray(directoryFeaturedEntitlements.listingId, listingIds),
          inArray(
            directoryFeaturedEntitlements.promotionId,
            dealsAtListings(workspaceId, listingIds, database)
          ),
          inArray(
            directoryFeaturedEntitlements.propertyId,
            propertiesAtListings(workspaceId, listingIds, database)
          )
        ),
        eq(directoryFeaturedEntitlements.status, "active"),
        lte(directoryFeaturedEntitlements.startsAt, now()),
        gt(directoryFeaturedEntitlements.endsAt, now())
      )
    )
  return { activeFeatured: row?.count ?? 0 }
}

/** The words a closed listing's ended spot carries on Admin → Featured. */
export const CLOSED_LISTING_REVOKE_NOTE =
  "Ended because the listing was marked permanently closed. No refund."

/**
 * When this listing's paid spot runs out, or null when it holds none.
 *
 * Read for the listing window, which says before the save that closing the
 * listing ends the spot. A spot bought to start later counts too, because
 * closing ends that one as well.
 */
export async function featuredSpotEndsAt(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb = db
): Promise<Date | null> {
  const [row] = await database
    .select({
      endsAt: sql<Date | null>`max(${directoryFeaturedEntitlements.endsAt})`,
    })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.listingId, listingId),
        eq(directoryFeaturedEntitlements.status, "active"),
        gt(directoryFeaturedEntitlements.endsAt, now())
      )
    )
  return row?.endsAt ? new Date(row.endsAt) : null
}

/** A listing's running spot, for the Featured line of the open listing. */
type RunningFeaturedSpot = {
  id: string
  /** It charges again on `at`. Otherwise it ends then. */
  renews: boolean
  at: Date
}

/**
 * The paid spot this listing holds right now, the longest one when it holds
 * two, or null. A monthly spot that renews says the day its paid month runs
 * out, as the Placements row does: its stored end is three days later, to
 * cover a declined card (`workspace/docs/featured-spot-that-renews-monthly.md`).
 */
export async function runningFeaturedSpot(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb = db
): Promise<RunningFeaturedSpot | null> {
  const [row] = await database
    .select({
      id: directoryFeaturedEntitlements.id,
      renewal: directoryFeaturedEntitlements.renewal,
      paidThrough: directoryFeaturedEntitlements.paidThrough,
      endsAt: directoryFeaturedEntitlements.endsAt,
    })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.listingId, listingId),
        eq(directoryFeaturedEntitlements.status, "active"),
        lte(directoryFeaturedEntitlements.startsAt, now()),
        gt(directoryFeaturedEntitlements.endsAt, now())
      )
    )
    .orderBy(desc(directoryFeaturedEntitlements.endsAt), asc(directoryFeaturedEntitlements.id))
    .limit(1)
  if (!row) return null
  const renews = row.renewal === "on"
  return { id: row.id, renews, at: renews && row.paidThrough ? row.paidThrough : row.endsAt }
}

/**
 * Ends every paid spot a listing holds, because it has closed for good.
 *
 * A closed listing is in no list, so a spot left running would keep charging
 * for a place nobody can see. Tyler's call on 17 Oct 2026: it ends with no
 * refund, and the admin is told in the listing window before saving. The
 * spot stays on Admin → Featured as revoked, with this note on it.
 */
export async function endFeaturedSpotsOfClosedListing(
  workspaceId: string,
  listingId: string,
  adminId: string,
  database: CustomShellDb = db
): Promise<number> {
  const at = now()
  const ended = await database
    .update(directoryFeaturedEntitlements)
    .set({
      status: "revoked",
      revokedByUserId: adminId,
      revokedAt: at,
      revokeNote: CLOSED_LISTING_REVOKE_NOTE,
      updatedAt: at,
    })
    .where(
      and(
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        eq(directoryFeaturedEntitlements.listingId, listingId),
        eq(directoryFeaturedEntitlements.status, "active"),
        gt(directoryFeaturedEntitlements.endsAt, at)
      )
    )
    .returning({ id: directoryFeaturedEntitlements.id })
  if (ended.length) clearPublicDirectoryCache(workspaceId)
  return ended.length
}

export async function pendingFeaturedImpactForListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db
) {
  if (listingIds.length === 0) return { pendingFeatured: 0 }
  const [row] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(directoryFeaturedCheckouts)
    .where(openCheckoutsAtListings(workspaceId, listingIds, database))
  return { pendingFeatured: row?.count ?? 0 }
}

/** The open checkouts for these listings, and for the deals and the properties at them. */
function openCheckoutsAtListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb
) {
  return and(
    eq(directoryFeaturedCheckouts.workspaceId, workspaceId),
    or(
      inArray(directoryFeaturedCheckouts.listingId, listingIds),
      inArray(
        directoryFeaturedCheckouts.promotionId,
        dealsAtListings(workspaceId, listingIds, database)
      ),
      inArray(
        directoryFeaturedCheckouts.propertyId,
        propertiesAtListings(workspaceId, listingIds, database)
      )
    )
  )
}

/**
 * Resolves every open payment before a listing delete is allowed to proceed.
 * The foreign key is the final protection if a checkout begins after this
 * check but before the delete reaches the database.
 */
export async function prepareFeaturedListingsForDeletion(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  if (listingIds.length === 0) return
  // The listing's deals and properties go with it, so their open checkouts are settled too:
  // an open one would otherwise stop the delete with nothing to say why.
  await settleOpenCheckouts(
    openCheckoutsAtListings(workspaceId, listingIds, database),
    "A featured payment completed while deleting. Review the updated warning before trying again.",
    database,
    stripeCheckout
  )
}

/** The same for events, before Admin → Events deletes them. */
export async function prepareFeaturedEventsForDeletion(
  workspaceId: string,
  eventIds: string[],
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  if (eventIds.length === 0) return
  await settleOpenCheckouts(
    and(
      eq(directoryFeaturedCheckouts.workspaceId, workspaceId),
      inArray(directoryFeaturedCheckouts.eventId, eventIds)
    ),
    "The listing's owner has just paid to feature this event. Deleting it now deletes that paid spot too, so check with them first.",
    database,
    stripeCheckout
  )
}

/** The same for deals, before Admin → Promotions deletes them. */
export async function prepareFeaturedDealsForDeletion(
  workspaceId: string,
  promotionIds: string[],
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  if (promotionIds.length === 0) return
  await settleOpenCheckouts(
    and(
      eq(directoryFeaturedCheckouts.workspaceId, workspaceId),
      inArray(directoryFeaturedCheckouts.promotionId, promotionIds)
    ),
    "The listing's owner has just paid to feature this deal. Deleting it now deletes that paid spot too, so check with them first.",
    database,
    stripeCheckout
  )
}

/** The same for properties, before Admin → Real estate deletes them. */
export async function prepareFeaturedPropertiesForDeletion(
  workspaceId: string,
  propertyIds: string[],
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  if (propertyIds.length === 0) return
  await settleOpenCheckouts(
    and(
      eq(directoryFeaturedCheckouts.workspaceId, workspaceId),
      inArray(directoryFeaturedCheckouts.propertyId, propertyIds)
    ),
    "The agent has just paid to feature this property. Deleting it now deletes that paid spot too, so check with them first.",
    database,
    stripeCheckout
  )
}

/** The same for people, before Admin → People deletes them. */
export async function prepareFeaturedPeopleForDeletion(
  workspaceId: string,
  personIds: string[],
  database: CustomShellDb = db,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  if (personIds.length === 0) return
  await settleOpenCheckouts(
    and(eq(directoryFeaturedCheckouts.workspaceId, workspaceId), inArray(directoryFeaturedCheckouts.personId, personIds)),
    "This person has just paid to be featured. Deleting them now deletes that paid spot too, so check with them first.",
    database,
    stripeCheckout
  )
}

/**
 * Settles each open checkout with Stripe: a paid one is recorded, an expired
 * one is cleared, and one still open stops the delete. `paidWhileDeleting`
 * is what the admin reads when a payment had landed.
 */
async function settleOpenCheckouts(
  which: SQL | undefined,
  paidWhileDeleting: string,
  database: CustomShellDb,
  stripeCheckout?: FeaturedCheckoutStripe
) {
  const reservations = await database
    .select()
    .from(directoryFeaturedCheckouts)
    .where(which)
  if (reservations.length === 0) return

  const checkoutClient = stripeCheckout ?? (await featuredCheckoutStripe())
  let completed = false
  let open = false

  for (const reservation of reservations) {
    let session: Stripe.Checkout.Session
    try {
      session = await sessionForFeaturedCheckout(reservation, checkoutClient)
    } catch {
      throw new Error(
        "A featured checkout could not be checked with Stripe. Try again before deleting."
      )
    }

    await database
      .update(directoryFeaturedCheckouts)
      .set({ stripeSessionId: session.id, updatedAt: now() })
      .where(eq(directoryFeaturedCheckouts.id, reservation.id))

    if (session.payment_status === "paid") {
      await activateFeaturedSession(
        reservation.buyerUserId,
        session,
        database
      )
      completed = true
      continue
    }
    if (session.status === "expired") {
      await database
        .delete(directoryFeaturedCheckouts)
        .where(eq(directoryFeaturedCheckouts.id, reservation.id))
      continue
    }
    open = true
  }

  if (completed) throw new Error(paidWhileDeleting)
  if (open) {
    throw new Error(
      "A featured checkout is still open. Try deleting again after it finishes or expires."
    )
  }
}

/**
 * Claims due reminders before sending, so overlapping ticker passes cannot
 * send twice. Listings only: the inner join on the listing leaves out an
 * event's spot, which ends with the event and cannot be bought again, and a
 * deal's, which ends with the deal or its days.
 */
export async function runFeaturedRenewalReminders(database: CustomShellDb = db) {
  const at = now()
  const candidates = await database
    .select({
      id: directoryFeaturedEntitlements.id,
      workspaceId: directoryFeaturedEntitlements.workspaceId,
      endsAt: directoryFeaturedEntitlements.endsAt,
      lastSent: directoryFeaturedEntitlements.reminderThresholdDays,
      email: customShellUsers.email,
      title: directoryListings.title,
    })
    .from(directoryFeaturedEntitlements)
    .innerJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
    .innerJoin(directoryListings, eq(directoryListings.id, directoryFeaturedEntitlements.listingId))
    .where(
      and(
        eq(directoryFeaturedEntitlements.status, "active"),
        // One-off spots only. A monthly spot renews by itself, and one the
        // owner cancelled is ending because they chose it.
        isNull(directoryFeaturedEntitlements.stripeSubscriptionId),
        gt(directoryFeaturedEntitlements.endsAt, at),
        lte(directoryFeaturedEntitlements.endsAt, new Date(at.getTime() + 7 * DAY_MS)),
        or(
          isNull(directoryFeaturedEntitlements.reminderClaimedAt),
          lt(directoryFeaturedEntitlements.reminderClaimedAt, new Date(at.getTime() - 10 * 60 * 1000))
        )
      )
    )
    .orderBy(asc(directoryFeaturedEntitlements.endsAt))
    .limit(20)

  for (const candidate of candidates) {
    const threshold = reminderDue(daysUntil(candidate.endsAt, at), candidate.lastSent)
    if (threshold === null) continue
    const [claimed] = await database
      .update(directoryFeaturedEntitlements)
      .set({ reminderClaimedAt: at })
      .where(
        and(
          eq(directoryFeaturedEntitlements.id, candidate.id),
          eq(directoryFeaturedEntitlements.status, "active"),
          or(
            isNull(directoryFeaturedEntitlements.reminderClaimedAt),
            lt(directoryFeaturedEntitlements.reminderClaimedAt, new Date(at.getTime() - 10 * 60 * 1000))
          )
        )
      )
      .returning({ id: directoryFeaturedEntitlements.id })
    if (!claimed) continue

    try {
      await sendDirectoryEmail({
        workspaceId: candidate.workspaceId,
        to: candidate.email,
        subject: `${candidate.title}'s featured placement ends soon`,
        lines: [
          `${candidate.title}'s featured placement ends in ${threshold === 1 ? "about one day" : `about ${threshold} days`}.`,
          "Open your business dashboard if you would like to feature it again after it ends.",
        ],
      }, database)
      await database
        .update(directoryFeaturedEntitlements)
        .set({ reminderThresholdDays: threshold, reminderClaimedAt: null, updatedAt: now() })
        .where(eq(directoryFeaturedEntitlements.id, candidate.id))
    } catch {
      await database
        .update(directoryFeaturedEntitlements)
        .set({ reminderClaimedAt: null })
        .where(eq(directoryFeaturedEntitlements.id, candidate.id))
    }
  }
}
