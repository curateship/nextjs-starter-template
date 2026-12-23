import { and, eq, notInArray } from "drizzle-orm"

import { buildingPriceCents, type RealEstateStatus } from "@/lib/real-estate/real-estate-fields"
import type { RealEstateUnitInput } from "@/lib/real-estate/real-estate-input"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { isAProperty } from "@/server/real-estate/lister"
import { findRealEstate, REAL_ESTATE_ERRORS, thisRealEstate, type SiteRealEstate } from "@/server/real-estate/real-estate"
import { realEstateUnits, siteRealEstate } from "@/server/real-estate/schema"

/**
 * A building's units (task real-estate/01, Part 8). A building is one
 * property for rent with units under it: each has its own rent, rooms, size,
 * free day, and Available or Rented.
 *
 * The units are saved as one list, the way the Units window shows them. The
 * building's own price is its cheapest free unit's rent, written here in the
 * same transaction, so the Properties list and the Real estate page sort and
 * check one column whether a property is a house or a building.
 */

const UNIT_ERRORS = {
  sale: "Units are for a building for rent. Make the property for rent first.",
  waiting: "This property is waiting for an answer, so its units can't be changed here.",
} as const

const EDITABLE: readonly RealEstateStatus[] = ["draft", "active", "ended"]

/** Why this list of units cannot be saved on a property of this kind, or null. */
export function unitsProblem(units: readonly RealEstateUnitInput[], deal: string): string | null {
  if (units.length && deal !== "rent") return UNIT_ERRORS.sale
  const twice = sameNameTwice(units)
  return twice ? `Two units are both called ${twice}. Give each its own name or number.` : null
}

/**
 * Gives a property exactly these units, in this order, as new rows. For a
 * poster's send, where the whole list arrives with the property. Run inside
 * the transaction that writes the property.
 */
export async function replaceUnits(
  tx: CustomShellDb,
  workspaceId: string,
  propertyId: string,
  units: readonly RealEstateUnitInput[],
  at: Date
): Promise<void> {
  await tx.delete(realEstateUnits).where(eq(realEstateUnits.propertyId, propertyId))
  if (!units.length) return
  await tx.insert(realEstateUnits).values(
    units.map((unit, index) => ({
      id: uuid(),
      workspaceId,
      propertyId,
      name: unit.name.replace(/\s+/g, " ").trim(),
      rentCents: unit.rentCents,
      beds: unit.beds,
      baths: unit.baths,
      sizeSqft: unit.sizeSqft,
      freeFrom: unit.freeFrom,
      rented: unit.rented,
      displayOrder: index,
      createdAt: at,
      updatedAt: at,
    }))
  )
}

/** Two units cannot share a name: an enquiry names the unit it is about. */
function sameNameTwice(units: readonly RealEstateUnitInput[]): string | null {
  const seen = new Set<string>()
  for (const unit of units) {
    const name = unit.name.trim().toLowerCase()
    if (seen.has(name)) return unit.name.trim()
    seen.add(name)
  }
  return null
}

/**
 * Saves a building's whole list of units, in the order given. A unit with an
 * id is changed, one without is new, and one left out is deleted. An empty
 * list makes the building a single property again, which keeps the price it
 * had.
 */
export async function saveRealEstateUnits(
  workspaceId: string,
  propertyId: string,
  units: RealEstateUnitInput[],
  database: CustomShellDb = db
): Promise<SiteRealEstate> {
  const twice = sameNameTwice(units)
  if (twice) throw new Error(`Two units are both called ${twice}. Give each its own name or number.`)
  const at = now()
  const saved = await database.transaction(async (tx) => {
    // The property is held first, so two saves of one building take turns.
    const [property] = await tx
      .select({ deal: siteRealEstate.deal, status: siteRealEstate.status })
      .from(siteRealEstate)
      .where(and(thisRealEstate(workspaceId, propertyId), isAProperty))
      .for("update")
    if (!property) throw new Error(REAL_ESTATE_ERRORS.gone)
    if (!EDITABLE.includes(property.status as RealEstateStatus)) throw new Error(UNIT_ERRORS.waiting)
    if (units.length && property.deal !== "rent") throw new Error(UNIT_ERRORS.sale)

    const ofThis = eq(realEstateUnits.propertyId, propertyId)
    const existing = await tx.select({ id: realEstateUnits.id }).from(realEstateUnits).where(ofThis)
    const known = new Set(existing.map((row) => row.id))
    const kept = units.flatMap((unit) => (unit.id && known.has(unit.id) ? [unit.id] : []))
    await tx.delete(realEstateUnits).where(kept.length ? and(ofThis, notInArray(realEstateUnits.id, kept)) : ofThis)

    for (const [index, unit] of units.entries()) {
      const values = {
        name: unit.name.replace(/\s+/g, " ").trim(),
        rentCents: unit.rentCents,
        beds: unit.beds,
        baths: unit.baths,
        sizeSqft: unit.sizeSqft,
        freeFrom: unit.freeFrom,
        rented: unit.rented,
        displayOrder: index,
        updatedAt: at,
      }
      if (unit.id && known.has(unit.id)) {
        await tx
          .update(realEstateUnits)
          .set(values)
          .where(and(ofThis, eq(realEstateUnits.id, unit.id)))
      } else {
        await tx.insert(realEstateUnits).values({ ...values, id: uuid(), workspaceId, propertyId, createdAt: at })
      }
    }
    const price = buildingPriceCents(units)
    await tx
      .update(siteRealEstate)
      .set({ ...(price === null ? {} : { priceCents: price }), updatedAt: at })
      .where(thisRealEstate(workspaceId, propertyId))
    return (await findRealEstate(workspaceId, propertyId, tx))!
  })
  clearPublicDirectoryCache(workspaceId)
  return saved
}
