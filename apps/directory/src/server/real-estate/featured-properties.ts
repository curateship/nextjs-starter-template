import { and, asc, desc, eq, gt, isNotNull, isNull, lte, or, sql } from "drizzle-orm"

import type { FeaturedPropertyRow, PropertyFeaturedState } from "@/lib/real-estate/real-estate-featured"
import { readDeal } from "@/lib/real-estate/real-estate-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { revokeFeaturedEntitlement } from "@/server/directory/featured"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import {
  categories,
  directoryClaims,
  directoryFeaturedEntitlements,
  directoryFeaturedPlans,
} from "@/server/directory/schema"
import { isAProperty } from "@/server/real-estate/lister"
import { siteRealEstate } from "@/server/real-estate/schema"
import { customShellUsers } from "@/server/schema"

/**
 * Featured properties as the Real estate dashboard reads them (task
 * real-estate/01, Parts 42 and 43): the admin's free switch on an active
 * property, and the spots agents paid for. `server/directory/featured.ts`
 * holds the plans, the payments and `propertyIsFeatured`, which is what the
 * public lists ask. This file is the admin's view of the same spots.
 *
 * **The admin's switch is cleared the moment a property ends**
 * (`endActiveRealEstate`), so one put back up starts with it off. A paid
 * spot ends with its days or its property, whichever is first.
 */

const NOT_ACTIVE = "Only a property that is up on the site can be featured."

const isUp = (at: Date) =>
  and(eq(siteRealEstate.status, "active"), sql`${siteRealEstate.endsAt} > ${at.toISOString()}::timestamptz`)

/**
 * The claim a spot was bought through, while the agent who paid still looks
 * after the property's listing. Joined from the left, so a spot that lost its
 * agent is still read and can say so.
 */
const agentsClaim = and(
  eq(directoryClaims.id, directoryFeaturedEntitlements.claimId),
  eq(directoryClaims.status, "approved"),
  eq(directoryClaims.userId, directoryFeaturedEntitlements.buyerUserId),
  eq(directoryClaims.listingId, siteRealEstate.listingId)
)

/**
 * Whether a paid spot puts its property first now. This is the rule
 * `propertyIsFeatured` reads for the public lists, written over the same
 * joins, so the dashboard never calls a spot running that no visitor sees:
 * active, inside its days, on a property that is up, whose agent is still the
 * one who paid and still looks after its listing. A neighbourhood's spot also
 * needs the property to still be in that neighbourhood.
 */
const spotRuns = (at: Date) =>
  and(
    eq(directoryFeaturedEntitlements.status, "active"),
    lte(directoryFeaturedEntitlements.startsAt, at),
    gt(directoryFeaturedEntitlements.endsAt, at),
    isUp(at),
    eq(siteRealEstate.ownerUserId, directoryFeaturedEntitlements.buyerUserId),
    isNotNull(directoryClaims.id),
    or(
      isNull(directoryFeaturedEntitlements.categoryId),
      eq(directoryFeaturedEntitlements.categoryId, siteRealEstate.neighbourhoodId)
    )
  )

/** Why a paid spot no longer runs, in the admin's words, and when if a moment is known. */
function whyEnded(
  spot: {
    status: string
    revokedAt: Date | null
    endsAt: Date
    paidEndsAt: Date | null
    propertyUp: boolean
    propertyEndedAt: Date | null
    propertyEndsAt: Date | null
    agentHolds: boolean
    neighbourhood: string | null
  },
  at: Date
): { endedWords: string; endedAt: Date | null } {
  if (spot.status === "revoked") return { endedWords: "An admin ended it", endedAt: spot.revokedAt }
  if (spot.endsAt <= at) {
    const early = spot.paidEndsAt !== null && spot.endsAt < spot.paidEndsAt
    return { endedWords: early ? "Its property ended" : "Its days ran out", endedAt: spot.endsAt }
  }
  if (!spot.propertyUp) {
    return { endedWords: "Its property ended", endedAt: spot.propertyEndedAt ?? spot.propertyEndsAt }
  }
  if (!spot.agentHolds) return { endedWords: "Its agent no longer looks after the listing", endedAt: null }
  return { endedWords: `The property is no longer in ${spot.neighbourhood ?? "its neighbourhood"}`, endedAt: null }
}

/**
 * The site's featured properties: the admin's free switch on a property that
 * is up, then every spot an agent paid for, newest first. "running" keeps the
 * paid spots that put their property first now (`spotRuns`).
 */
export async function featuredProperties(
  workspaceId: string,
  options: { spots: "running" | "all"; search?: string; limit: number; offset: number },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ rows: FeaturedPropertyRow[]; total: number }> {
  const [admin, paid] = await Promise.all([
    database
      .select({
        id: siteRealEstate.id,
        title: siteRealEstate.title,
        deal: siteRealEstate.deal,
        propertyEndsAt: siteRealEstate.endsAt,
      })
      .from(siteRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, workspaceId), isAProperty, eq(siteRealEstate.featured, true), isUp(at)))
      .orderBy(asc(siteRealEstate.title), asc(siteRealEstate.id)),
    database
      .select({
        id: directoryFeaturedEntitlements.id,
        propertyId: siteRealEstate.id,
        title: siteRealEstate.title,
        deal: siteRealEstate.deal,
        propertyUp: sql<boolean>`coalesce(${isUp(at)}, false)`,
        propertyEndsAt: siteRealEstate.endsAt,
        propertyEndedAt: siteRealEstate.endedAt,
        agentHolds: sql<boolean>`coalesce(${and(
          eq(siteRealEstate.ownerUserId, directoryFeaturedEntitlements.buyerUserId),
          isNotNull(directoryClaims.id)
        )}, false)`,
        running: sql<boolean>`coalesce(${spotRuns(at)}, false)`,
        endsAt: directoryFeaturedEntitlements.endsAt,
        paidEndsAt: directoryFeaturedEntitlements.paidEndsAt,
        status: directoryFeaturedEntitlements.status,
        revokedAt: directoryFeaturedEntitlements.revokedAt,
        amount: directoryFeaturedEntitlements.amountTotal,
        currency: directoryFeaturedEntitlements.currency,
        buyerEmail: customShellUsers.email,
        neighbourhood: categories.name,
        plan: directoryFeaturedPlans.name,
      })
      .from(directoryFeaturedEntitlements)
      .innerJoin(siteRealEstate, eq(siteRealEstate.id, directoryFeaturedEntitlements.propertyId))
      .leftJoin(directoryClaims, agentsClaim)
      .leftJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
      .leftJoin(categories, eq(categories.id, directoryFeaturedEntitlements.categoryId))
      .leftJoin(directoryFeaturedPlans, eq(directoryFeaturedPlans.id, directoryFeaturedEntitlements.planId))
      .where(
        and(
          eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
          isNotNull(directoryFeaturedEntitlements.propertyId),
          options.spots === "running" ? spotRuns(at) : undefined
        )
      )
      .orderBy(desc(directoryFeaturedEntitlements.endsAt), asc(directoryFeaturedEntitlements.id)),
  ])
  const words = options.search?.trim().toLowerCase()
  const all: FeaturedPropertyRow[] = [
    ...admin.map((row) => ({
      id: row.id,
      kind: "admin" as const,
      propertyId: row.id,
      title: row.title,
      deal: readDeal(row.deal),
      plan: null,
      endsAt: null,
      propertyEndsAt: row.propertyEndsAt,
      neighbourhood: null,
      running: true,
      propertyUp: true,
      endedWords: "",
      endedAt: null,
      amount: null,
      currency: null,
      buyerEmail: null,
    })),
    ...paid.map((row) => ({
      id: row.id,
      kind: "paid" as const,
      propertyId: row.propertyId,
      title: row.title,
      deal: readDeal(row.deal),
      plan: row.plan,
      endsAt: row.endsAt,
      propertyEndsAt: row.propertyEndsAt,
      neighbourhood: row.neighbourhood,
      running: row.running,
      propertyUp: row.propertyUp,
      ...(row.running ? { endedWords: "", endedAt: null } : whyEnded(row, at)),
      amount: row.amount,
      currency: row.currency,
      buyerEmail: row.buyerEmail,
    })),
  ]
  const rows = words ? all.filter((row) => row.title.toLowerCase().includes(words)) : all
  return { rows: rows.slice(options.offset, options.offset + options.limit), total: rows.length }
}

/** How many spots run now, for the row's pill on the left. */
export async function featuredPropertiesRunning(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<number> {
  const { total } = await featuredProperties(workspaceId, { spots: "running", limit: 0, offset: 0 }, database, at)
  return total
}

/** The open property's Featured line: the admin's switch, and a paid spot running on it. */
export async function propertyFeaturedState(
  workspaceId: string,
  propertyId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PropertyFeaturedState> {
  const [[property], [paid]] = await Promise.all([
    database
      .select({ featured: siteRealEstate.featured })
      .from(siteRealEstate)
      .where(and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.workspaceId, workspaceId)))
      .limit(1),
    database
      .select({
        endsAt: directoryFeaturedEntitlements.endsAt,
        neighbourhood: categories.name,
        plan: directoryFeaturedPlans.name,
      })
      .from(directoryFeaturedEntitlements)
      .innerJoin(siteRealEstate, eq(siteRealEstate.id, directoryFeaturedEntitlements.propertyId))
      .leftJoin(directoryClaims, agentsClaim)
      .leftJoin(categories, eq(categories.id, directoryFeaturedEntitlements.categoryId))
      .leftJoin(directoryFeaturedPlans, eq(directoryFeaturedPlans.id, directoryFeaturedEntitlements.planId))
      .where(
        and(
          eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
          eq(directoryFeaturedEntitlements.propertyId, propertyId),
          spotRuns(at)
        )
      )
      .orderBy(desc(directoryFeaturedEntitlements.endsAt))
      .limit(1),
  ])
  return { on: property?.featured ?? false, paid: paid ?? null }
}

/** The admin's free switch. Only a property that is up can be switched on; any can be switched off. */
export async function setRealEstateFeatured(
  workspaceId: string,
  propertyId: string,
  on: boolean,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const [changed] = await database
    .update(siteRealEstate)
    .set({ featured: on, updatedAt: at })
    .where(
      and(
        eq(siteRealEstate.id, propertyId),
        eq(siteRealEstate.workspaceId, workspaceId),
        isAProperty,
        on ? isUp(at) : undefined
      )
    )
    .returning({ id: siteRealEstate.id })
  if (!changed) throw new Error(on ? NOT_ACTIVE : "That property no longer exists.")
  clearPublicDirectoryCache(workspaceId)
}

/**
 * "Stop featuring" on the Featured properties row: switches the admin's off,
 * or revokes a paid spot with no refund, the same as Revoke on the Listings
 * dashboard's Placements row.
 */
export async function stopFeaturingProperty(
  workspaceId: string,
  spot: { kind: "admin" | "paid"; id: string },
  adminId: string,
  database: CustomShellDb = db
): Promise<void> {
  if (spot.kind === "admin") {
    await setRealEstateFeatured(workspaceId, spot.id, false, database)
    return
  }
  // Only a property's spot: a listing's or an event's is stopped from its own dashboard.
  const [own] = await database
    .select({ id: directoryFeaturedEntitlements.id })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.id, spot.id),
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        isNotNull(directoryFeaturedEntitlements.propertyId)
      )
    )
    .limit(1)
  if (!own) throw new Error("That placement is no longer active.")
  await revokeFeaturedEntitlement(workspaceId, spot.id, adminId, "", database)
}
