import { and, asc, desc, eq, gt, isNotNull, lte, sql } from "drizzle-orm"

import type { FeaturedPeopleFilter, FeaturedPersonRow, PersonFeaturedState } from "@/lib/directory-people/featured-people"
import { personName } from "@/lib/directory-people/person-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { listedPeopleOnSite } from "@/server/directory-people/access"
import { BY_NAME, rolesOfPeople } from "@/server/directory-people/people"
import { directoryPeople, directoryPersonClaims } from "@/server/directory-people/schema"
import { revokeFeaturedEntitlement } from "@/server/directory/featured"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryFeaturedEntitlements, directoryFeaturedPlans } from "@/server/directory/schema"
import { customShellUsers } from "@/server/schema"

/**
 * Featured people as the People dashboard reads them (task people/01, Part
 * 55): the admin's free switch, and the spots people paid for.
 * `server/directory/featured.ts` holds the plans, the payments and
 * `personIsFeatured`, which is what the public lists ask.
 */

/** The claim a spot was bought through, while whoever paid still looks after the page. Joined from the left. */
const buyersClaim = and(
  eq(directoryPersonClaims.id, directoryFeaturedEntitlements.personClaimId),
  eq(directoryPersonClaims.status, "approved"),
  eq(directoryPersonClaims.userId, directoryFeaturedEntitlements.buyerUserId)
)

/** The rule `personIsFeatured` reads, over the same joins, so the dashboard never calls a spot running that no visitor sees. */
const spotRuns = (at: Date) =>
  and(
    eq(directoryFeaturedEntitlements.status, "active"),
    lte(directoryFeaturedEntitlements.startsAt, at),
    gt(directoryFeaturedEntitlements.endsAt, at),
    eq(directoryPeople.status, "published"),
    isNotNull(directoryPersonClaims.id)
  )

function whyEnded(
  spot: { status: string; revokeNote: string; revokedAt: Date | null; endsAt: Date; listed: boolean },
  at: Date
): { endedWords: string; endedAt: Date | null } {
  if (spot.status === "revoked") return { endedWords: spot.revokeNote || "An admin ended it", endedAt: spot.revokedAt }
  if (spot.endsAt <= at) return { endedWords: "Its days ran out", endedAt: spot.endsAt }
  if (!spot.listed) return { endedWords: "Their page is not on the site", endedAt: null }
  return { endedWords: "Whoever paid no longer looks after the page", endedAt: null }
}

/** The admin's free ones by name, then every spot somebody paid for, the one ending last first. */
export async function featuredPeople(
  workspaceId: string,
  options: { spots: FeaturedPeopleFilter; search?: string; limit: number; offset: number },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ rows: FeaturedPersonRow[]; total: number }> {
  const who = {
    personId: directoryPeople.id,
    firstName: directoryPeople.firstName,
    lastName: directoryPeople.lastName,
    photo: directoryPeople.photo,
  }
  const [admin, paid] = await Promise.all([
    database
      .select(who)
      .from(directoryPeople)
      .where(and(listedPeopleOnSite(workspaceId), eq(directoryPeople.featured, true)))
      .orderBy(...BY_NAME, asc(directoryPeople.id)),
    database
      .select({
        ...who,
        id: directoryFeaturedEntitlements.id,
        listed: sql<boolean>`${directoryPeople.status} = 'published'`,
        running: sql<boolean>`coalesce(${spotRuns(at)}, false)`,
        endsAt: directoryFeaturedEntitlements.endsAt,
        status: directoryFeaturedEntitlements.status,
        revokedAt: directoryFeaturedEntitlements.revokedAt,
        revokeNote: directoryFeaturedEntitlements.revokeNote,
        amount: directoryFeaturedEntitlements.amountTotal,
        currency: directoryFeaturedEntitlements.currency,
        buyerEmail: customShellUsers.email,
        plan: directoryFeaturedPlans.name,
      })
      .from(directoryFeaturedEntitlements)
      .innerJoin(directoryPeople, eq(directoryPeople.id, directoryFeaturedEntitlements.personId))
      .leftJoin(directoryPersonClaims, buyersClaim)
      .leftJoin(customShellUsers, eq(customShellUsers.id, directoryFeaturedEntitlements.buyerUserId))
      .leftJoin(directoryFeaturedPlans, eq(directoryFeaturedPlans.id, directoryFeaturedEntitlements.planId))
      .where(
        and(eq(directoryFeaturedEntitlements.workspaceId, workspaceId), options.spots === "running" ? spotRuns(at) : undefined)
      )
      .orderBy(desc(directoryFeaturedEntitlements.endsAt), asc(directoryFeaturedEntitlements.id)),
  ])
  const words = options.search?.trim().toLowerCase()
  const all = [
    ...admin.map((row) => ({
      id: row.personId,
      kind: "admin" as const,
      personId: row.personId,
      name: personName(row),
      photo: row.photo,
      plan: null,
      endsAt: null,
      running: true,
      endedWords: "",
      endedAt: null,
      amount: null,
      currency: null,
      buyerEmail: null,
    })),
    ...paid.map((row) => ({
      id: row.id,
      kind: "paid" as const,
      personId: row.personId,
      name: personName(row),
      photo: row.photo,
      plan: row.plan,
      endsAt: row.endsAt,
      running: row.running,
      ...(row.running ? { endedWords: "", endedAt: null } : whyEnded(row, at)),
      amount: row.amount,
      currency: row.currency,
      buyerEmail: row.buyerEmail,
    })),
  ].filter((row) => !words || row.name.toLowerCase().includes(words))
  const shown = all.slice(options.offset, options.offset + options.limit)
  const roles = await rolesOfPeople([...new Set(shown.map((row) => row.personId))], database)
  return { rows: shown.map((row) => ({ ...row, role: roles.get(row.personId)?.[0] ?? null })), total: all.length }
}

/** How many spots run now, for the number beside Featured people. */
export async function countFeaturedPeople(workspaceId: string, database: CustomShellDb = db): Promise<number> {
  return (await featuredPeople(workspaceId, { spots: "running", limit: 0, offset: 0 }, database)).total
}

/** The open person's Featured line: the admin's switch, and a paid spot running on them. */
export async function personFeaturedState(
  workspaceId: string,
  personId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PersonFeaturedState> {
  const [[person], [paid]] = await Promise.all([
    database
      .select({ featured: directoryPeople.featured })
      .from(directoryPeople)
      .where(and(eq(directoryPeople.id, personId), eq(directoryPeople.workspaceId, workspaceId)))
      .limit(1),
    database
      .select({ endsAt: directoryFeaturedEntitlements.endsAt, plan: directoryFeaturedPlans.name })
      .from(directoryFeaturedEntitlements)
      .innerJoin(directoryPeople, eq(directoryPeople.id, directoryFeaturedEntitlements.personId))
      .leftJoin(directoryPersonClaims, buyersClaim)
      .leftJoin(directoryFeaturedPlans, eq(directoryFeaturedPlans.id, directoryFeaturedEntitlements.planId))
      .where(and(eq(directoryFeaturedEntitlements.workspaceId, workspaceId), eq(directoryPeople.id, personId), spotRuns(at)))
      .orderBy(desc(directoryFeaturedEntitlements.endsAt))
      .limit(1),
  ])
  return { on: person?.featured ?? false, paid: paid ?? null }
}

/** The admin's free switch. Only somebody on the site can be switched on; anybody can be switched off. */
export async function setPersonFeatured(
  workspaceId: string,
  personId: string,
  on: boolean,
  database: CustomShellDb = db
): Promise<void> {
  const [changed] = await database
    .update(directoryPeople)
    .set({ featured: on, updatedAt: now() })
    .where(
      and(
        eq(directoryPeople.id, personId),
        eq(directoryPeople.workspaceId, workspaceId),
        on ? eq(directoryPeople.status, "published") : undefined
      )
    )
    .returning({ id: directoryPeople.id })
  if (!changed) throw new Error(on ? "Only somebody on the site can be featured." : "That person no longer exists.")
  clearPublicDirectoryCache(workspaceId)
}

/** "End the spot": switches the admin's off, or revokes a paid one with no refund. */
export async function stopFeaturingPerson(
  workspaceId: string,
  spot: { kind: "admin" | "paid"; id: string },
  adminId: string,
  database: CustomShellDb = db
): Promise<void> {
  if (spot.kind === "admin") return setPersonFeatured(workspaceId, spot.id, false, database)
  // Only a person's spot: every other kind is stopped from its own dashboard.
  const [own] = await database
    .select({ id: directoryFeaturedEntitlements.id })
    .from(directoryFeaturedEntitlements)
    .where(
      and(
        eq(directoryFeaturedEntitlements.id, spot.id),
        eq(directoryFeaturedEntitlements.workspaceId, workspaceId),
        isNotNull(directoryFeaturedEntitlements.personId)
      )
    )
    .limit(1)
  if (!own) throw new Error("That placement is no longer active.")
  await revokeFeaturedEntitlement(workspaceId, spot.id, adminId, "", database)
}
