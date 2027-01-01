import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { ALL_TAB, filledInput, oneTab, type OrAll } from "@/lib/directory/all-tab"
import {
  LISTING_SORT_COLUMNS,
  type ListingSortColumn,
  type ListingViewRange,
  viewRangeInput,
} from "@/lib/directory/listing-sort"
import {
  DIRECTORY_LISTING_STATUSES,
  type ListingStatus,
} from "@/lib/directory/listing-status"
import {
  bulkIdsInput,
  categoryChangeInput,
  statusChangeInput,
  typeChangeInput,
} from "@/lib/api/bulk-change-input"
import { type BulkChange } from "@/lib/bulk-change"
import { withoutFeatured, type BulkRecordChange } from "@/lib/directory/bulk-record-change"
import { db } from "@/server/db"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"
import { claimImpactForListings } from "@/server/directory/claims"
import {
  featuredImpactForListings,
  pendingFeaturedImpactForListings,
  prepareFeaturedListingsForDeletion,
} from "@/server/directory/featured"
import { stopFeaturedRenewalsForListings } from "@/server/directory/featured-renewals"
import { saveImpactForListings } from "@/server/directory/saves"
import { listingPanelSettings } from "@/server/directory/settings"
import { placesOfListings } from "@/server/city-tracker/places"
import { peopleImpactForListings } from "@/server/directory-people/listing-people"
import { jobsAtListings } from "@/server/jobs/jobs"
import { realEstateAtListings } from "@/server/real-estate/real-estate"
import { dealImpactForListings } from "@/server/promotions/promotions"
import {
  categoriesForListing,
  createListing,
  deleteListings,
  type DirectoryListing,
  duplicateListing,
  fileListingsUnderCategory,
  findListing,
  listingDeleteImpact,
  listingFilterCounts,
  listingStatusCounts,
  type ListingSummary,
  listListings,
  matchingListingIds,
  saveListingAsAdmin,
  setListingCategories,
  setListingsStatus,
  setListingsType,
} from "@/server/directory/listings"
import {
  isListingRating,
  LISTING_RATING_ERROR,
} from "@/lib/directory/listing-rating"

import { describeAuthError } from "../error-message"
import { LISTING_SLUG_MAX, LISTING_TITLE_MAX } from "@/lib/directory/field-lengths"
import { NEEDS_WORK_PICKS } from "@/lib/directory/needs-work"

export type { DirectoryListing, ListingSummary }

/**
 * The listings dashboard's and edit form's doors. All admin-only: the public
 * read that the visitor-facing directory pages will use arrives with those
 * pages (task 03), so today every door here is guarded.
 *
 * The server's refusals are already sentences an admin can act on — "Another
 * listing already uses the address joes-diner" — so they pass through rather
 * than being flattened into one generic line.
 */
export function getListingErrorMessage(error: unknown) {
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : ""
  return (
    describeAuthError(message) ??
    (message || "That could not be done. Please try again.")
  )
}

export type ListingsPage = {
  listings: ListingSummary[]
  total: number
  page: number
  pageSize: number
  /** How many listings each status tab holds, for the search and category in view. */
  statusCounts: Record<ListingStatus, number>
}

const loadListingsPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      status: z.enum([...DIRECTORY_LISTING_STATUSES, ALL_TAB]).optional(),
      sort: z.enum(LISTING_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      days: viewRangeInput,
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
      categoryId: z.string().min(1).max(36).optional(),
      typeId: z.string().min(1).max(36).optional(),
      nobodyLinked: z.boolean().optional(),
      gap: z.enum(NEEDS_WORK_PICKS).optional(),
      filled: filledInput,
    })
  )
  .handler(async ({ data, context }): Promise<ListingsPage> => {
    const pageSize = data.limit ?? 50
    const site = await workspaceIdForRequest(context.user.id)
    // One tab at a time, Published unless another is asked for (Tyler, 18
    // Nov 2026: "Add tabs to the listing in the header seperated by
    // Published, Draft and Closed"). The counts are every tab's, for their
    // labels.
    const status = oneTab(data.status ?? "published")
    const page = data.page ?? 1
    const [{ listings, total }, statusCounts] = await Promise.all([
      listListings(site, {
        search: data.search,
        status,
        sort: data.sort,
        direction: data.direction,
        viewDays: data.days,
        categoryId: data.categoryId,
        typeId: data.typeId,
        nobodyLinked: data.nobodyLinked,
        gap: data.gap,
        filled: data.filled,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      listingStatusCounts(site, { search: data.search, categoryId: data.categoryId, typeId: data.typeId, nobodyLinked: data.nobodyLinked, gap: data.gap, filled: data.filled }),
    ])
    return { listings, total, page, pageSize, statusCounts }
  })

export function loadListingsPage(input: {
  search?: string
  status?: OrAll<ListingStatus>
  sort?: ListingSortColumn
  direction?: "asc" | "desc"
  days?: ListingViewRange
  page?: number
  limit?: number
  categoryId?: string
  typeId?: string
  nobodyLinked?: boolean
  gap?: (typeof NEEDS_WORK_PICKS)[number]
  filled?: string
}) {
  return loadListingsPageFn({ data: input })
}

const matchingInput = z.object({
  search: z.string().max(120).optional(),
  status: z.enum([...DIRECTORY_LISTING_STATUSES, ALL_TAB]),
  categoryId: z.string().min(1).max(36).optional(),
  typeId: z.string().min(1).max(36).optional(),
  nobodyLinked: z.boolean().optional(),
  gap: z.enum(NEEDS_WORK_PICKS).optional(),
  filled: filledInput,
})
type MatchingInput = z.input<typeof matchingInput>

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => matchingListingIds(await workspaceIdForRequest(context.user.id), { ...data, status: oneTab(data.status) }))

/** Every listing these find, over all the pages. */
export function loadMatchingListings(input: MatchingInput) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => listingFilterCounts(await workspaceIdForRequest(context.user.id), { ...data, status: oneTab(data.status) }))

/** How many listings on this tab each of Filter's choices would leave. */
export function loadListingFilterCounts(input: MatchingInput) {
  return filterCountsFn({ data: input })
}

/** One listing in a category's Listings card. */
export type CategoryListing = {
  id: string
  title: string
  slug: string
  status: ListingStatus
  featuredImage: string
  categories: string[]
}

const loadCategoryListingsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      categoryId: z.string().min(1).max(36),
      limit: z.number().int().min(1).max(200),
    })
  )
  .handler(async ({ data, context }): Promise<{ listings: CategoryListing[]; total: number }> => {
    const site = await workspaceIdForRequest(context.user.id)
    // Every status, by name, unlike the Listings row's one tab at a time.
    const { listings, total } = await listListings(site, {
      categoryId: data.categoryId,
      sort: "title",
      direction: "asc",
      limit: data.limit,
    })
    return {
      listings: listings.map((listing) => ({
        id: listing.id,
        title: listing.title,
        slug: listing.slug,
        status: listing.status,
        featuredImage: listing.featuredImage,
        categories: listing.categories,
      })),
      total,
    }
  })

/**
 * The listings filed under a category, every status, A to Z: the first
 * `limit` of them and how many there are in all.
 */
export function loadCategoryListings(input: { categoryId: string; limit: number }) {
  return loadCategoryListingsFn({ data: input })
}

/** The edit form's whole load: the listing plus which categories it is in. */
export type ListingForEdit = {
  listing: DirectoryListing
  categoryIds: string[]
  primaryCategoryId: string | null
  /** The site settings its lines are read against. */
  site: Awaited<ReturnType<typeof listingPanelSettings>>
}

const loadListingForEditFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: z.string().min(1).max(36) }))
  .handler(async ({ data, context }): Promise<ListingForEdit | null> => {
    const site = await workspaceIdForRequest(context.user.id)
    // All reads at once. One after the other made opening the edit window
    // cost a round trip each for no reason — no answer depends on another.
    const [listing, links, settings] = await Promise.all([
      findListing(site, data.id),
      categoriesForListing(site, data.id),
      listingPanelSettings(site),
    ])
    if (!listing) return null
    return {
      listing,
      categoryIds: links.map((link) => link.categoryId),
      primaryCategoryId:
        links.find((link) => link.isPrimary)?.categoryId ?? null,
      site: settings,
    }
  })

export function loadListingForEdit(id: string) {
  return loadListingForEditFn({ data: { id } })
}

const createListingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      title: z.string().min(1).max(LISTING_TITLE_MAX),
      slug: z.string().max(LISTING_SLUG_MAX).optional(),
      typeId: z.string().min(1).max(36).nullable().optional(),
      categoryId: z.string().min(1).max(36).nullable().optional(),
    })
  )
  .handler(async ({ data: { typeId, categoryId, ...data }, context }): Promise<DirectoryListing> => {
    const site = await workspaceIdForRequest(context.user.id)
    // All of it or none, or a type that has just been deleted would leave a listing nobody asked for.
    return db.transaction(async (tx) => {
      const listing = await createListing(site, data, tx)
      if (typeId) await setListingsType(site, [listing.id], typeId, tx)
      if (categoryId) await setListingCategories(site, listing.id, [categoryId], null, tx)
      return listing
    })
  })

/** A new draft. The type and the category are the ones its list is filtered to. */
export function saveNewListing(input: { title: string; slug?: string; typeId?: string | null; categoryId?: string | null }) {
  return createListingFn({ data: input })
}

const updateListingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: z.string().min(1).max(36),
      title: z.string().min(1).max(LISTING_TITLE_MAX).optional(),
      slug: z.string().max(LISTING_SLUG_MAX).optional(),
      metaDescription: z.string().max(300).optional(),
      rating: z
        .number()
        .nullable()
        .refine((value) => value === null || isListingRating(value), {
          message: LISTING_RATING_ERROR,
        })
        .optional(),
      status: z.enum(DIRECTORY_LISTING_STATUSES).optional(),
      displayOrder: z.number().int().min(-1_000_000).max(1_000_000).optional(),
      featuredImage: z.string().max(600).optional(),
      gallery: z.unknown().optional(),
      hours: z.unknown().optional(),
      latitude: z.number().nullable().optional(),
      longitude: z.number().nullable().optional(),
      // Checked by their own cleaners on the server — these are trees whose
      // rule is "keep only what is allowed", which a cleaner says better than
      // a schema. Anything may arrive; only the allowed shapes survive.
      contactLinks: z.unknown().optional(),
      body: z.unknown().optional(),
      customValues: z.unknown().optional(),
      categoryIds: z.array(z.string().min(1).max(36)).max(50).optional(),
      primaryCategoryId: z.string().min(1).max(36).nullable().optional(),
      typeId: z.string().min(1).max(36).nullable().optional(),
    })
  )
  .handler(async ({ data, context }): Promise<DirectoryListing> => {
    const { id, categoryIds, primaryCategoryId, ...rest } = data
    const site = await workspaceIdForRequest(context.user.id)
    const listing = await saveListingAsAdmin(site, id, rest, context.user.id)
    if (categoryIds !== undefined) {
      await setListingCategories(
        site,
        id,
        categoryIds,
        primaryCategoryId ?? null
      )
    }
    return listing
  })

export function saveListing(input: {
  id: string
  title?: string
  slug?: string
  metaDescription?: string
  rating?: number | null
  status?: ListingStatus
  displayOrder?: number
  featuredImage?: string
  gallery?: unknown
  hours?: unknown
  latitude?: number | null
  longitude?: number | null
  contactLinks?: unknown
  body?: unknown
  customValues?: unknown
  categoryIds?: string[]
  primaryCategoryId?: string | null
  typeId?: string | null
}) {
  return updateListingFn({ data: input })
}

const duplicateListingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: z.string().min(1).max(36) }))
  .handler(async ({ data, context }): Promise<DirectoryListing> => {
    return duplicateListing(
      await workspaceIdForRequest(context.user.id),
      data.id
    )
  })

export function copyListing(id: string) {
  return duplicateListingFn({ data: { id } })
}

const listingDeleteImpactFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({ ids: z.array(z.string().min(1).max(36)).min(1).max(500) })
  )
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    // Composed here rather than inside `listingDeleteImpact`, on purpose: that
    // function lives beside `updateListing`, which the claims module already
    // calls, and having it call back into claims would make the two modules
    // import each other.
    const [listings, claims, saves, featured, pendingFeatured, deals, jobs, properties, people, trackerPlaces] =
      await Promise.all([
        listingDeleteImpact(site, data.ids),
        claimImpactForListings(site, data.ids),
        saveImpactForListings(site, data.ids),
        featuredImpactForListings(site, data.ids),
        pendingFeaturedImpactForListings(site, data.ids),
        dealImpactForListings(site, data.ids),
        jobsAtListings(site, data.ids),
        realEstateAtListings(site, data.ids),
        peopleImpactForListings(site, data.ids),
        placesOfListings(site, data.ids),
      ])
    return {
      ...listings,
      ...claims,
      ...saves,
      ...featured,
      ...pendingFeatured,
      ...deals,
      ...jobs,
      properties,
      ...people,
      trackerPlaces,
    }
  })

/** What deleting these would take with it, for the confirmation to say. */
export function loadListingDeleteImpact(ids: string[]) {
  return listingDeleteImpactFn({ data: { ids } })
}

const deleteListingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ ids: z.array(z.string().min(1).max(36)).min(1).max(500) })
  )
  .handler(
    async ({ data, context }): Promise<{ done: string[]; kept: string[] }> => {
      const site = await workspaceIdForRequest(context.user.id)
      await prepareFeaturedListingsForDeletion(site, data.ids)
      // Before the delete, which takes the spots and with them the record of
      // which monthly charges to stop.
      await stopFeaturedRenewalsForListings(site, data.ids)
      try {
        return await deleteListings(site, data.ids)
      } catch (error) {
        const constraint =
          typeof error === "object" && error !== null && "constraint" in error
            ? String(error.constraint)
            : ""
        const message = error instanceof Error ? error.message : String(error)
        // The listing's own checkout, or one on a deal at it, which the
        // listing's delete takes with it.
        const open = [
          "directory_featured_checkouts_listing_id_fkey",
          "directory_featured_checkouts_promotion_id_fkey",
        ]
        if (open.some((name) => constraint === name || message.includes(name))) {
          throw new Error(
            "A featured checkout started before deletion finished. Try again after it finishes or expires."
          )
        }
        throw error
      }
    }
  )

/** One request for the whole selection; the result counts honestly. */
export function removeListings(ids: string[]) {
  return deleteListingsFn({ data: { ids } })
}

/**
 * The Listings screen's action bar: one request for the whole selection, one
 * field changed on every record in it, and an honest count back.
 *
 * Splitting the change into its own object rather than a flag per action keeps
 * the four dashboards asking the same shape, and means a category change cannot
 * be sent without saying whether it adds or replaces.
 */
const changeListingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      ids: bulkIdsInput,
      change: z.discriminatedUnion("kind", [
        statusChangeInput,
        categoryChangeInput,
        typeChangeInput,
      ]),
    })
  )
  .handler(async ({ data, context }): Promise<BulkChange> => {
    const site = await workspaceIdForRequest(context.user.id)
    if (data.change.kind === "status") {
      return setListingsStatus(site, data.ids, data.change.status)
    }
    if (data.change.kind === "type") {
      return setListingsType(site, data.ids, data.change.typeId)
    }
    return fileListingsUnderCategory(
      site,
      data.ids,
      data.change.categoryId,
      data.change.mode
    )
  })

export function changeListings(
  ids: string[],
  change: BulkRecordChange
): Promise<BulkChange> {
  return changeListingsFn({ data: { ids, change: withoutFeatured(change) } })
}
