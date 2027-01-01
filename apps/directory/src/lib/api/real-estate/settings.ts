import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  FEE_MAX_CENTS,
  FEE_MIN_CENTS,
  FREE_PROPERTIES_MAX,
  MORTGAGE_RATE_MAX_BPS,
  MORTGAGE_RATE_MIN_BPS,
  type RealEstateSettings,
} from "@/lib/real-estate/real-estate-settings"
import { adminPost } from "@/server/guards"
import { saveRealEstateSettings } from "@/server/real-estate/settings"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * Properties from owners, in the left ⋮ of Real estate (task real-estate/01, Parts 10 and 12).
 * Admin-only, and for the site the admin has open, read on the server.
 */

const fee = z.number().int().min(FEE_MIN_CENTS).max(FEE_MAX_CENTS).nullable()

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z
      .object({
        posterTypeIds: z.array(z.string().min(1).max(36)).max(200),
        freeProperties: z.number().int().min(0).max(FREE_PROPERTIES_MAX),
        saleFeeCents: fee,
        rentFeeCents: fee,
        currency: z
          .string()
          .trim()
          .regex(/^[a-zA-Z]{3}$/),
        mortgageRateBps: z.number().int().min(MORTGAGE_RATE_MIN_BPS).max(MORTGAGE_RATE_MAX_BPS).nullable(),
      })
      .partial()
  )
  .handler(async ({ data, context }): Promise<RealEstateSettings> =>
    saveRealEstateSettings(await workspaceIdForRequest(context.user.id), data)
  )

/** Saves the parts that changed. */
export function saveRealEstateSettingsPart(patch: Partial<RealEstateSettings>) {
  return saveFn({ data: patch })
}
