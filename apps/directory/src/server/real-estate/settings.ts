import { and, eq, inArray } from "drizzle-orm"

import type { Deal } from "@/lib/real-estate/real-estate-fields"
import {
  REAL_ESTATE_SETTING_DEFAULTS,
  type RealEstateSettings,
} from "@/lib/real-estate/real-estate-settings"
import { now } from "@/server/auth/security"
import { getActiveStripeConfig } from "@/server/billing/settings"
import { db, type CustomShellDb } from "@/server/db"
import { directoryListings, directoryListingTypes } from "@/server/directory/schema"
import { realEstatePosterTypes, realEstateSettings } from "@/server/real-estate/schema"

/**
 * Properties from owners, in the left ⋮ of Real estate (task real-estate/01, Parts 10 and 12):
 * which listing Types may add properties, how many each listing has free, and
 * what one more costs. One row per site, and a site with no row has the
 * starting answers.
 */

export async function readRealEstateSettings(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<RealEstateSettings> {
  const [[row], types] = await Promise.all([
    database.select().from(realEstateSettings).where(eq(realEstateSettings.workspaceId, workspaceId)).limit(1),
    database
      .select({ typeId: realEstatePosterTypes.typeId })
      .from(realEstatePosterTypes)
      .where(eq(realEstatePosterTypes.workspaceId, workspaceId)),
  ])
  return {
    posterTypeIds: types.map((type) => type.typeId),
    freeProperties: row?.freeProperties ?? REAL_ESTATE_SETTING_DEFAULTS.freeProperties,
    saleFeeCents: row?.saleFeeCents ?? null,
    rentFeeCents: row?.rentFeeCents ?? null,
    currency: row?.currency ?? REAL_ESTATE_SETTING_DEFAULTS.currency,
    mortgageRateBps: row?.mortgageRateBps ?? null,
  }
}

/** The rate the payment estimate starts from, or null when the site has saved none. */
export async function readMortgageRateBps(workspaceId: string, database: CustomShellDb = db): Promise<number | null> {
  const [row] = await database
    .select({ rate: realEstateSettings.mortgageRateBps })
    .from(realEstateSettings)
    .where(eq(realEstateSettings.workspaceId, workspaceId))
    .limit(1)
  return row?.rate ?? null
}

/**
 * Saves the parts that were sent. Types that are not this site's are left
 * out, so a page showing an old list cannot tick another site's Type. A Type
 * that is unticked leaves its properties up until they end.
 */
export async function saveRealEstateSettings(
  workspaceId: string,
  patch: Partial<RealEstateSettings>,
  database: CustomShellDb = db
): Promise<RealEstateSettings> {
  const { posterTypeIds, ...row } = patch
  await database.transaction(async (tx) => {
    if (Object.keys(row).length) {
      const values = { ...row, ...(row.currency ? { currency: row.currency.toLowerCase() } : {}), updatedAt: now() }
      await tx
        .insert(realEstateSettings)
        .values({ workspaceId, ...values })
        .onConflictDoUpdate({ target: realEstateSettings.workspaceId, set: values })
    }
    if (posterTypeIds) {
      const wanted = [...new Set(posterTypeIds)]
      const known = wanted.length
        ? await tx
            .select({ id: directoryListingTypes.id })
            .from(directoryListingTypes)
            .where(and(eq(directoryListingTypes.workspaceId, workspaceId), inArray(directoryListingTypes.id, wanted)))
        : []
      await tx.delete(realEstatePosterTypes).where(eq(realEstatePosterTypes.workspaceId, workspaceId))
      if (known.length) {
        await tx.insert(realEstatePosterTypes).values(known.map((type) => ({ workspaceId, typeId: type.id })))
      }
    }
  })
  return readRealEstateSettings(workspaceId, database)
}

/** Whether this listing's Type is one the admin ticked under "Who can add properties". */
export async function listingMayPostRealEstate(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb = db
): Promise<boolean> {
  const [row] = await database
    .select({ typeId: realEstatePosterTypes.typeId })
    .from(directoryListings)
    .innerJoin(
      realEstatePosterTypes,
      and(
        eq(realEstatePosterTypes.typeId, directoryListings.typeId),
        eq(realEstatePosterTypes.workspaceId, directoryListings.workspaceId)
      )
    )
    .where(and(eq(directoryListings.id, listingId), eq(directoryListings.workspaceId, workspaceId)))
    .limit(1)
  return Boolean(row)
}

/** Of these listings, the ones whose Type is ticked. */
export async function listingsThatMayPost(
  listingIds: string[],
  database: CustomShellDb = db
): Promise<Set<string>> {
  if (!listingIds.length) return new Set()
  const rows = await database
    .select({ id: directoryListings.id })
    .from(directoryListings)
    .innerJoin(
      realEstatePosterTypes,
      and(
        eq(realEstatePosterTypes.typeId, directoryListings.typeId),
        eq(realEstatePosterTypes.workspaceId, directoryListings.workspaceId)
      )
    )
    .where(inArray(directoryListings.id, listingIds))
  return new Set(rows.map((row) => row.id))
}

/** What posting one more property costs on this site, or null when it cannot be bought. */
export function feeFor(settings: RealEstateSettings, deal: Deal): { cents: number; currency: string } | null {
  const cents = deal === "rent" ? settings.rentFeeCents : settings.saleFeeCents
  return cents ? { cents, currency: settings.currency } : null
}

/** Whether a payment can be taken at all: Stripe keys are saved in Settings → Payments. */
export async function paymentsReady(): Promise<boolean> {
  try {
    return Boolean((await getActiveStripeConfig()).secretKey)
  } catch {
    return false
  }
}
