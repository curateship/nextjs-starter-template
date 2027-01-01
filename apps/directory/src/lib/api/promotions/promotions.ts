import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { ListingHours } from "@/lib/directory/listing-details"
import { LISTING_STATUS_FILTERS, type ListingViewRange, viewRangeInput } from "@/lib/directory/listing-sort"
import { timeZoneLabel } from "@/lib/events/event-time"
import {
  MAX_PROMOTION_CODE,
  MAX_PROMOTION_DESCRIPTION,
  MAX_PROMOTION_SMALL_PRINT,
  MAX_PROMOTION_TITLE,
} from "@/lib/promotions/deal-limits"
import {
  PROMOTION_SORT_COLUMNS,
  type PromotionSortColumn,
} from "@/lib/promotions/promotion-sort"
import { bulkIdsInput, statusChangeInput } from "@/lib/api/bulk-change-input"
import { type BulkChange } from "@/lib/bulk-change"
import { statusOnly, type BulkRecordChange } from "@/lib/directory/bulk-record-change"
import {
  activeDealSpot,
  prepareFeaturedDealsForDeletion,
} from "@/server/directory/featured"
import { siteTimeZone } from "@/server/directory/settings"
import { adminGet, adminPost } from "@/server/guards"
import {
  createPromotion,
  deletePromotions,
  duplicatePromotion,
  findPromotion,
  listingHoursForDeal,
  listPromotions,
  matchingPromotionIds,
  movePromotion,
  promotionFilterCounts,
  type PromotionForEdit,
  type PromotionInput,
  type PromotionStatus,
  type PromotionSummary,
  reopenPromotion,
  setPromotionsStatus,
  type SitePromotion,
  updatePromotion,
} from "@/server/promotions/promotions"
import { listClaims, type DealClaim } from "@/server/promotions/claims"
import { sellsMemberships } from "@/server/promotions/members"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getListingErrorMessage } from "../directory/listings"

export type { PromotionForEdit, PromotionInput, PromotionSummary }

/**
 * Admin → Promotions' doors. All admin-only, and all work on the site the
 * admin has open, read on the server rather than sent by the page. The
 * server's refusals are sentences about what the admin typed, so they pass
 * through.
 */
export const getPromotionErrorMessage = getListingErrorMessage

export type PromotionsPage = {
  promotions: PromotionSummary[]
  total: number
  page: number
  pageSize: number
  /** The site's wall clock, "2026-09-24T16:30", so a row can say it has ended. */
  now: string
}

const idInput = z.string().min(1).max(36)

/** A blank title, the listing, the type and headline and the days are checked by the server, which says what is wrong in words. */
const promotionInput = z.object({
  title: z.string().max(MAX_PROMOTION_TITLE),
  slug: z.string().max(160).optional(),
  listingId: z.string().max(36),
  description: z.string().max(MAX_PROMOTION_DESCRIPTION),
  coverImage: z.string().max(600),
  startDate: z.string().max(10),
  endDate: z.string().max(10).nullable(),
  code: z.string().max(MAX_PROMOTION_CODE),
  smallPrint: z.string().max(MAX_PROMOTION_SMALL_PRINT),
  // Longer than the columns on purpose: the server refuses in words.
  dealType: z.string().max(20),
  amount: z.string().max(20),
  headline: z.string().max(100),
  // A listing's hours shape, which `cleanDealTimes` checks and names in words.
  times: z.unknown().optional(),
  takesClaims: z.boolean().optional(),
  // Read by the server in words, so a little longer than any real number.
  claimLimit: z.string().max(20).optional(),
  membersOnly: z.boolean().optional(),
  status: z.enum(["draft", "published"]),
  featured: z.boolean().optional(),
})

const loadPromotionsPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      status: z.enum(LISTING_STATUS_FILTERS).optional(),
      sort: z.enum(PROMOTION_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      days: viewRangeInput,
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<PromotionsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const { promotions, total, now } = await listPromotions(site, {
      search: data.search,
      status: data.status,
      sort: data.sort,
      direction: data.direction,
      viewDays: data.days,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })
    return { promotions, total, page, pageSize, now }
  })

export function loadPromotionsPage(input: {
  search?: string
  status?: PromotionStatus
  sort?: PromotionSortColumn
  direction?: "asc" | "desc"
  days?: ListingViewRange
  page?: number
  limit?: number
}) {
  return loadPromotionsPageFn({ data: input })
}

const matchingInput = z.object({
  search: z.string().max(120).optional(),
  status: z.enum(LISTING_STATUS_FILTERS).optional(),
})
type MatchingInput = z.input<typeof matchingInput>

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => matchingPromotionIds(await workspaceIdForRequest(context.user.id), data))

/** Every deal these find, over all the pages. */
export function loadMatchingPromotions(input: MatchingInput) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => promotionFilterCounts(await workspaceIdForRequest(context.user.id), data))

/** How many deals each of Filter's choices would leave. */
export function loadPromotionFilterCounts(input: MatchingInput) {
  return filterCountsFn({ data: input })
}

/**
 * The deal window's whole load: the deal, its listing, its writer, who
 * claimed it, and the owner's paid featured spot running on it, if any.
 */
export type PromotionWindowData = PromotionForEdit & {
  claims: DealClaim[]
  paidSpot: { endsAt: Date; buyerEmail: string } | null
  /** The site sells a paid plan, so the window shows the "Members only" tick. */
  sellsMemberships: boolean
  /** The site's time zone in words, "Eastern Time", for the Days card. */
  zone: string
}

const loadPromotionForEditFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: idInput }))
  .handler(
    async ({
      data,
      context,
    }): Promise<PromotionWindowData | null> => {
      const site = await workspaceIdForRequest(context.user.id)
      const [found, claims, paidSpot, sells, timeZone] = await Promise.all([
        findPromotion(site, data.id),
        listClaims(site, data.id),
        activeDealSpot(site, data.id),
        sellsMemberships(),
        siteTimeZone(site),
      ])
      return found
        ? { ...found, claims, paidSpot, sellsMemberships: sells, zone: timeZoneLabel(timeZone) }
        : null
    }
  )

export function loadPromotionForEdit(id: string) {
  return loadPromotionForEditFn({ data: { id } })
}

const createPromotionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(promotionInput)
  .handler(async ({ data, context }): Promise<SitePromotion> => {
    const site = await workspaceIdForRequest(context.user.id)
    return createPromotion(site, context.user.id, data)
  })

export function saveNewPromotion(input: PromotionInput) {
  return createPromotionFn({ data: input })
}

const updatePromotionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(promotionInput.omit({ slug: true }).extend({ id: idInput }))
  .handler(async ({ data, context }): Promise<SitePromotion> => {
    const { id, ...rest } = data
    return updatePromotion(
      await workspaceIdForRequest(context.user.id),
      id,
      rest
    )
  })

export function savePromotion(input: Omit<PromotionInput, "slug"> & { id: string }) {
  return updatePromotionFn({ data: input })
}

const movePromotionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, slug: z.string().max(160) }))
  .handler(async ({ data, context }): Promise<SitePromotion> =>
    movePromotion(await workspaceIdForRequest(context.user.id), data.id, data.slug)
  )

/** Saves a deal's address on its own, so one that is taken never stops the rest. */
export function savePromotionAddress(input: { id: string; slug: string }) {
  return movePromotionFn({ data: input })
}

const duplicatePromotionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<SitePromotion> =>
    duplicatePromotion(await workspaceIdForRequest(context.user.id), context.user.id, data.id)
  )

/** A draft copy of a deal, for the Promotions row's Duplicate. */
export function copyPromotion(id: string) {
  return duplicatePromotionFn({ data: { id } })
}

const deletePromotionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(idInput).min(1).max(500) }))
  .handler(
    async ({ data, context }): Promise<{ done: string[]; kept: string[] }> => {
      const site = await workspaceIdForRequest(context.user.id)
      // An open featured checkout holds its deal, so it is settled with
      // Stripe first: a paid one becomes a spot and stops the delete to say
      // so, and one still open stops it until it finishes or expires.
      await prepareFeaturedDealsForDeletion(site, data.ids)
      try {
        return await deletePromotions(site, data.ids)
      } catch (error) {
        if (isOpenDealCheckout(error)) {
          throw new Error(
            "A featured checkout started before deleting finished. Try again after it finishes or expires."
          )
        }
        throw error
      }
    }
  )

/** The database's last guard: a checkout begun between the check and the delete. */
function isOpenDealCheckout(error: unknown) {
  const constraint =
    typeof error === "object" && error !== null && "constraint" in error
      ? String(error.constraint)
      : ""
  const message = error instanceof Error ? error.message : String(error)
  const name = "directory_featured_checkouts_promotion_id_fkey"
  return constraint === name || message.includes(name)
}

/** One request for the whole selection; the result counts honestly. */
export function removePromotions(ids: string[]) {
  return deletePromotionsFn({ data: { ids } })
}

const loadListingHoursFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ listingId: idInput }))
  .handler(async ({ data, context }): Promise<ListingHours | null> => {
    return listingHoursForDeal(
      await workspaceIdForRequest(context.user.id),
      data.listingId
    )
  })

/** A listing's opening hours, for "Same as the listing's hours". */
export function loadListingHoursForDeal(listingId: string) {
  return loadListingHoursFn({ data: { listingId } })
}

const reopenFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<void> => {
    await reopenPromotion(await workspaceIdForRequest(context.user.id), data.id)
  })

/** Undoes "End now", at once. */
export function reopenEndedPromotion(id: string) {
  return reopenFn({ data: { id } })
}

/**
 * Admin → Promotions' action bar. A deal has no categories and no free featured
 * flag, so publishing and unpublishing are the whole of it.
 */
const changePromotionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput, change: statusChangeInput }))
  .handler(async ({ data, context }): Promise<BulkChange> => {
    return setPromotionsStatus(
      await workspaceIdForRequest(context.user.id),
      data.ids,
      data.change.status
    )
  })

export function changePromotions(
  ids: string[],
  change: BulkRecordChange
): Promise<BulkChange> {
  return changePromotionsFn({ data: { ids, change: statusOnly(change) } })
}
