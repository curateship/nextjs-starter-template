import { and, desc, eq } from "drizzle-orm"

import { PRICE_DROP_LOOK_BACK_DAYS } from "@/lib/real-estate/real-estate-fields"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { isAProperty } from "@/server/real-estate/lister"
import { realEstatePriceChanges, realEstateUnits, siteRealEstate } from "@/server/real-estate/schema"

/**
 * Price drops, worked out by the site (task real-estate/01, Part 30). Nobody
 * fills anything in: every price an active property has had is kept with its
 * day, and a new price that is below every price of the 30 days before it is
 * a drop. A price raised and put back is therefore not one.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Changes this close together are one change. A record saves itself while it
 * is being typed in, so "849000" can reach the server as "849" on the way.
 * Without this the half-typed number would be a price the property had, and
 * no later price could be below it for a month.
 */
const SETTLES_AFTER_MS = 10 * 60 * 1000

/** More changes than any property makes in a month. Older ones cannot matter to the 30 days. */
const HISTORY_READ = 200

type PriceChange = { id: string; priceCents: number; changedAt: Date }

/**
 * What the property says about its price, from its history alone, newest
 * first: the price it came down from and when, or nothing. The newest change
 * is a drop only when it is below every price the property had in the 30 days
 * before it: the changes made inside them, and the price it came into them
 * with.
 */
export function priceDropOf(history: readonly Omit<PriceChange, "id">[]): { priceWasCents: number; priceDroppedAt: Date } | null {
  const [last, ...earlier] = history
  // The first price is where the history starts, not a change.
  if (!last || !earlier.length) return null
  const since = last.changedAt.getTime() - PRICE_DROP_LOOK_BACK_DAYS * DAY_MS
  const inside = earlier.filter((change) => change.changedAt.getTime() >= since)
  const cameInWith = earlier.find((change) => change.changedAt.getTime() < since)
  const recent = [...inside, ...(cameInWith ? [cameInWith] : [])].map((change) => change.priceCents)
  return last.priceCents < Math.min(...recent) ? { priceWasCents: earlier[0].priceCents, priceDroppedAt: last.changedAt } : null
}

/**
 * Called after anything that can put a property up or change an active one's
 * price. It writes the price down when it is new, and marks the property as
 * reduced or not. A draft, a waiting property and a building are left alone: a
 * building's price is its cheapest free unit's, which moves whenever a unit is
 * rented.
 */
export async function noteRealEstatePrice(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const here = and(eq(siteRealEstate.id, id), eq(siteRealEstate.workspaceId, workspaceId), isAProperty)
  const [[property], [unit], history] = await Promise.all([
    database
      .select({
        status: siteRealEstate.status,
        priceCents: siteRealEstate.priceCents,
        priceWasCents: siteRealEstate.priceWasCents,
      })
      .from(siteRealEstate)
      .where(here)
      .limit(1),
    database.select({ id: realEstateUnits.id }).from(realEstateUnits).where(eq(realEstateUnits.propertyId, id)).limit(1),
    database
      .select({
        id: realEstatePriceChanges.id,
        priceCents: realEstatePriceChanges.priceCents,
        changedAt: realEstatePriceChanges.changedAt,
      })
      .from(realEstatePriceChanges)
      .where(eq(realEstatePriceChanges.propertyId, id))
      .orderBy(desc(realEstatePriceChanges.changedAt), desc(realEstatePriceChanges.id))
      .limit(HISTORY_READ),
  ])
  if (!property || property.status !== "active" || property.priceCents === null) return
  if (unit) {
    // A property that became a building stops saying it was reduced.
    if (property.priceWasCents !== null) {
      await database.update(siteRealEstate).set({ priceWasCents: null, priceDroppedAt: null }).where(here)
      clearPublicDirectoryCache(workspaceId)
    }
    return
  }
  const [latest, before] = history
  if (latest?.priceCents === property.priceCents) return

  let next: Omit<PriceChange, "id">[]
  if (latest && at.getTime() - latest.changedAt.getTime() < SETTLES_AFTER_MS) {
    // Still the same change. Typed back to what it was, the change never happened.
    if (before?.priceCents === property.priceCents) {
      await database.delete(realEstatePriceChanges).where(eq(realEstatePriceChanges.id, latest.id))
      next = history.slice(1)
    } else {
      await database
        .update(realEstatePriceChanges)
        .set({ priceCents: property.priceCents })
        .where(eq(realEstatePriceChanges.id, latest.id))
      next = [{ ...latest, priceCents: property.priceCents }, ...history.slice(1)]
    }
  } else {
    const change = { priceCents: property.priceCents, changedAt: at }
    await database.insert(realEstatePriceChanges).values({ id: uuid(), workspaceId, propertyId: id, ...change })
    next = [change, ...history]
  }

  await database
    .update(siteRealEstate)
    .set(priceDropOf(next) ?? { priceWasCents: null, priceDroppedAt: null })
    // Only while the price is still the one that was read.
    .where(and(here, eq(siteRealEstate.priceCents, property.priceCents)))
  clearPublicDirectoryCache(workspaceId)
}
