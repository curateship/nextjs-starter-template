import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm"

import {
  cleanContactLinks,
  type ContactLinks,
} from "@/lib/directory/contact-links"
import {
  cleanCustomValues,
  type CustomSection,
  type CustomValues,
} from "@/lib/directory/custom-fields"
import { copyName } from "@/lib/directory/copy-name"
import { categoryBranch, categoryTree, TREE_ID, TREE_TOP } from "@/server/directory/category-tree"
import { listCustomSections } from "@/server/directory/custom-sections"
import { filledIn } from "@/server/directory/custom-sections"
import { LISTING_ADDRESS_SQL, pinListingFromAddress } from "@/server/directory/listing-pin"
import { requireListingType } from "@/server/directory/listing-types"
import { LISTING_META_DESCRIPTION_MAX } from "@/lib/directory/field-lengths"
import { slugFromTitle, slugProblem } from "@/lib/directory/slugs"
import {
  readListingStatus,
  type ListingStatus,
} from "@/lib/directory/listing-status"
import {
  isListingRating,
  LISTING_RATING_ERROR,
} from "@/lib/directory/listing-rating"
import {
  cleanListingCoordinates,
  cleanListingGallery,
  cleanListingHours,
  requireListingCoordinates,
  type ListingHours,
} from "@/lib/directory/listing-details"
import {
  firstFreeSlug as firstFreeSlugRule,
  requireFreeSlug as requireFreeSlugRule,
} from "@/server/directory/slug-rules"
import { listingGaps, NEEDS_WORK_PICKS, type NeedsWorkGap } from "@/lib/directory/needs-work"
import { listingMisses } from "@/server/directory/needs-work"
import type {
  ListingSortColumn,
  ListingViewRange,
} from "@/lib/directory/listing-sort"
import {
  cleanWrittenPageBody,
  emptyWrittenPageBody,
  type WrittenPageNode,
} from "@/lib/pages/written-page-body"
import {
  countBulkChange,
  noBulkChange,
  type BulkChange,
} from "@/lib/bulk-change"
import { db, type CustomShellDb } from "@/server/db"
import { now, uuid } from "@/server/auth/security"
import {
  categories,
  categoryRelationships,
  directoryListings,
  LISTING_CONTENT_TYPE,
  type DirectoryListingRow,
} from "@/server/directory/schema"
import {
  listingViewCounts,
  listingViewJoin,
  listingViewTotal,
} from "@/server/directory/views"
import { categoriesFor, fileContentUnderCategory } from "@/server/directory/content-categories"
import {
  forgetAddressesOf,
  releaseAddress,
  saveKeepingOldAddress,
} from "@/server/directory/old-addresses"
import { forgetDealAddressesAtListings } from "@/server/promotions/promotions"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { endFeaturedSpotsOfClosedListing } from "@/server/directory/featured"
import { keepListingPlaceOnEvents } from "@/server/events/events"
import {
  closeJobsAtListings,
  forgetJobAddressesAtListings,
} from "@/server/jobs/jobs"
import {
  endRealEstateAtListings,
  forgetRealEstateAddressesAtListings,
} from "@/server/real-estate/real-estate"
import { closeOpenCheckouts } from "@/server/real-estate/posting-fee"
import { LISTING_TITLE_MAX } from "@/lib/directory/field-lengths"
import { customShellTrafficDailyFacts } from "@/server/schema"

/**
 * Directory listings: a page per business or place. A listing is a plain
 * record — fixed columns, contact links, one written body — edited with a
 * normal form. The refusals here are sentences on purpose: every one is about
 * something an admin typed, and the form shows it straight back.
 */

export type { ListingStatus }

export type DirectoryListing = {
  id: string
  title: string
  slug: string
  metaDescription: string
  rating: number | null
  status: ListingStatus
  displayOrder: number
  featuredImage: string
  gallery: string[]
  hours: ListingHours
  latitude: number | null
  longitude: number | null
  contactLinks: ContactLinks
  body: WrittenPageNode
  /** Answers to the fields this site invented. Empty when it has invented none. */
  customValues: CustomValues
  /** What kind of place it is, one of the site's types, or null for none. */
  typeId: string | null
  createdAt: Date
  updatedAt: Date
}

/** A dashboard row: the listing without its body, plus its category names. */
export type ListingSummary = Omit<
  DirectoryListing,
  | "body"
  | "contactLinks"
  | "customValues"
  | "gallery"
  | "hours"
  | "latitude"
  | "longitude"
> & {
  categories: string[]
  categoryIds: string[]
  primaryCategoryId: string | null
  views: number
  /** What it is missing, for Needs work in Filter. None on a draft or a closed listing. */
  gaps: NeedsWorkGap[]
}

/**
 * `sections` is what the site currently defines. It is an argument rather than
 * a lookup because the list reads fifty rows at once and has no use for the
 * answers at all — passing none is how it says so.
 */
function toListing(
  row: DirectoryListingRow,
  sections: CustomSection[] = []
): DirectoryListing {
  const coordinates = cleanListingCoordinates(row.latitude, row.longitude)
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    metaDescription: row.metaDescription,
    rating: row.rating,
    status: readListingStatus(row.status),
    displayOrder: row.displayOrder,
    featuredImage: row.featuredImage,
    gallery: cleanListingGallery(row.gallery),
    hours: cleanListingHours(row.hours),
    latitude: coordinates?.latitude ?? null,
    longitude: coordinates?.longitude ?? null,
    // Cleaned on the way out as well as in: a row edited straight in the
    // database is still only allowed to hand a page safe shapes.
    contactLinks: cleanContactLinks(row.contactLinks),
    body: cleanWrittenPageBody(row.body),
    customValues: cleanCustomValues(sections, row.customValues),
    typeId: row.typeId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

async function slugIsTaken(
  workspaceId: string,
  slug: string,
  exceptId: string | null,
  database: CustomShellDb
): Promise<boolean> {
  const [row] = await database
    .select({ id: directoryListings.id })
    .from(directoryListings)
    // **Taken on this site.** Another site using the address is not a clash —
    // that is the whole point of the unique index moving.
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        eq(directoryListings.slug, slug),
        exceptId ? ne(directoryListings.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

const LISTING_NOUN = { one: "listing", many: "listings" }

/** The address a new or copied listing gets, numbered past any clash. */
function firstFreeSlug(
  workspaceId: string,
  wanted: string,
  database: CustomShellDb
) {
  return firstFreeSlugRule(
    wanted,
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    LISTING_NOUN
  )
}

/** Refuses a hand-picked address that is taken, rather than renaming it. */
function requireFreeSlug(
  workspaceId: string,
  slug: string,
  exceptId: string | null,
  database: CustomShellDb
) {
  return requireFreeSlugRule(
    slug,
    (candidate) => slugIsTaken(workspaceId, candidate, exceptId, database),
    LISTING_NOUN
  )
}

function cleanTitle(raw: string): string {
  const title = raw.trim().slice(0, LISTING_TITLE_MAX)
  if (!title) throw new Error("A listing needs a title.")
  return title
}

/** The category names for each of these listings, for the dashboard rows. */
/**
 * Which listings a list shows: the site's own, always, then the words typed,
 * the status and the category.
 *
 * The words match the title, the address part, the street address and the
 * name of any category the listing is in (Tyler's polish pick, 18 Nov 2026:
 * "Listing search also matches the street address and category names").
 */
function listingListWhere(
  workspaceId: string,
  options: { search?: string; status?: ListingStatus; categoryId?: string; typeId?: string; nobodyLinked?: boolean; gap?: NeedsWorkGap | "any"; filled?: string }
) {
  // The site's own listings, always. This is the whole boundary for the list:
  // take it out and every site's listings appear on every other's screen.
  const filters = [eq(directoryListings.workspaceId, workspaceId)]
  const search = options.search?.trim()
  if (search) {
    const pattern = `%${search}%`
    const searchFilter = or(
      ilike(directoryListings.title, pattern),
      ilike(directoryListings.slug, pattern),
      sql`${directoryListings.contactLinks} ->> 'address' ilike ${pattern}`,
      sql`exists (
        select 1 from ${categoryRelationships}
        inner join ${categories} on ${categories.id} = ${categoryRelationships.categoryId}
        where ${categoryRelationships.workspaceId} = ${workspaceId}
          and ${categoryRelationships.contentType} = ${LISTING_CONTENT_TYPE}
          and ${categoryRelationships.contentId} = ${directoryListings.id}
          and ${categories.name} ilike ${pattern}
      )`
    )
    if (searchFilter) filters.push(searchFilter)
  }
  if (options.status) {
    filters.push(eq(directoryListings.status, options.status))
  }
  // A parent finds what is filed under any of its own too, as its number says.
  if (options.categoryId) {
    filters.push(sql`exists (
      select 1 from ${categoryRelationships}
      where ${categoryRelationships.workspaceId} = ${workspaceId}
        and ${categoryRelationships.contentType} = ${LISTING_CONTENT_TYPE}
        and ${categoryRelationships.contentId} = ${directoryListings.id}
        and ${categoryRelationships.categoryId} in ${categoryBranch(workspaceId, options.categoryId)}
    )`)
  }
  if (options.typeId) filters.push(eq(directoryListings.typeId, options.typeId))
  // Somebody whose page is a draft is somebody (task people/01, Part 12).
  if (options.nobodyLinked) {
    filters.push(sql`not exists (
      select 1 from directory_person_places spot where spot.listing_id = ${directoryListings.id}
    )`)
  }
  if (options.gap) filters.push(listingMisses(options.gap)!)
  if (options.filled) filters.push(filledIn(directoryListings.customValues, options.filled))
  return and(...filters)
}

/**
 * How many listings each status tab holds, for the words, status-free
 * filters and category the list is showing, so a tab counts every
 * listing under it and not only the page in view.
 */
export async function listingStatusCounts(
  workspaceId: string,
  options: { search?: string; categoryId?: string; typeId?: string; nobodyLinked?: boolean; gap?: NeedsWorkGap | "any"; filled?: string } = {},
  database: CustomShellDb = db
): Promise<Record<ListingStatus, number>> {
  const rows = await database
    .select({
      status: directoryListings.status,
      count: sql<number>`count(*)::int`,
    })
    .from(directoryListings)
    .where(listingListWhere(workspaceId, options))
    .groupBy(directoryListings.status)
  const counts: Record<ListingStatus, number> = { published: 0, draft: 0, closed: 0 }
  for (const row of rows) {
    const status = readListingStatus(row.status)
    counts[status] += row.count
  }
  return counts
}

type ListingNarrowing = Omit<Parameters<typeof listingListWhere>[1], "status">

/** Every listing the tab, the search and the filters find, over all the pages, for Select. */
export async function matchingListingIds(
  workspaceId: string,
  query: ListingNarrowing & { status?: ListingStatus },
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database.select({ id: directoryListings.id }).from(directoryListings).where(listingListWhere(workspaceId, query))
  return rows.map((row) => row.id)
}

/** How many listings on this tab each of Filter's choices would leave, with the other filters kept on. */
export async function listingFilterCounts(
  workspaceId: string,
  query: ListingNarrowing & { status?: ListingStatus },
  database: CustomShellDb = db
): Promise<Record<"category" | "type" | "people" | "gap", Record<string, number>>> {
  const how = (found: SQL | undefined) => sql<number>`count(*) filter (where ${found})`.mapWith(Number)
  const total = sql<number>`count(*)`.mapWith(Number)
  const [filed, types, [linked], [gaps]] = await Promise.all([
    database
      .select({ id: TREE_TOP, total: sql<number>`count(distinct ${directoryListings.id})`.mapWith(Number) })
      .from(categoryRelationships)
      .innerJoin(categoryTree(workspaceId), eq(TREE_ID, categoryRelationships.categoryId))
      .innerJoin(directoryListings, eq(directoryListings.id, categoryRelationships.contentId))
      .where(
        and(
          listingListWhere(workspaceId, { ...query, categoryId: undefined }),
          eq(categoryRelationships.workspaceId, workspaceId),
          eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE)
        )
      )
      .groupBy(TREE_TOP),
    database
      .select({ id: directoryListings.typeId, total })
      .from(directoryListings)
      .where(listingListWhere(workspaceId, { ...query, typeId: undefined }))
      .groupBy(directoryListings.typeId),
    database.select({ none: total }).from(directoryListings).where(listingListWhere(workspaceId, { ...query, nobodyLinked: true })),
    database
      .select(Object.fromEntries(NEEDS_WORK_PICKS.map((gap) => [gap, how(listingMisses(gap))])))
      .from(directoryListings)
      .where(listingListWhere(workspaceId, { ...query, gap: undefined })),
  ])
  return {
    category: Object.fromEntries(filed.map((row) => [row.id, row.total])),
    type: Object.fromEntries(types.map((row) => [row.id ?? "", row.total])),
    people: linked ?? {},
    gap: gaps ?? {},
  }
}

export async function listListings(
  workspaceId: string,
  options: {
    search?: string
    status?: ListingStatus
    sort?: ListingSortColumn
    direction?: "asc" | "desc"
    viewDays?: ListingViewRange
    /** Only listings in this category, picked in the dashboard's Categories block. */
    categoryId?: string
    /** Only listings of this type. */
    typeId?: string
    /** Only listings with no person linked to them. */
    nobodyLinked?: boolean
    /** Only listings missing this, or missing anything. */
    gap?: NeedsWorkGap | "any"
    filled?: string
    limit?: number
    offset?: number
  } = {},
  database: CustomShellDb = db
): Promise<{ listings: ListingSummary[]; total: number }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const where = listingListWhere(workspaceId, options)
  const sortsByViews = options.sort === "views"
  const views = listingViewTotal()

  // Ordered here rather than in the browser: the page only ever holds one
  // page of listings, so sorting what already arrived would shuffle those
  // rows and leave the rest of the list where it was.
  const order = options.direction === "asc" ? asc : desc
  const column = {
    title: directoryListings.title,
    views,
    created: directoryListings.createdAt,
    updated: directoryListings.updatedAt,
  }[options.sort ?? "created"]

  const rowsQuery = sortsByViews
    ? database
        .select({ ...getTableColumns(directoryListings), views })
        .from(directoryListings)
        .leftJoin(
          customShellTrafficDailyFacts,
          listingViewJoin(workspaceId, options.viewDays ?? "all")
        )
        .where(where)
        .groupBy(directoryListings.id)
        // The id breaks ties, so a page boundary cannot land mid-tie and show
        // the same listing twice or skip one.
        .orderBy(order(views), asc(directoryListings.id))
        .limit(limit)
        .offset(offset)
    : database
        .select({
          ...getTableColumns(directoryListings),
          views: sql<number>`0`.mapWith(Number),
        })
        .from(directoryListings)
        .where(where)
        .orderBy(order(column), asc(directoryListings.id))
        .limit(limit)
        .offset(offset)

  const [rows, [countRow]] = await Promise.all([
    rowsQuery,
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(directoryListings)
      .where(where),
  ])

  const listingIds = rows.map((row) => row.id)
  const [filed, counts] = await Promise.all([
    categoriesFor(workspaceId, LISTING_CONTENT_TYPE, listingIds, database),
    sortsByViews
      ? new Map(rows.map((row) => [row.id, row.views]))
      : listingViewCounts(
          workspaceId,
          listingIds,
          options.viewDays ?? "all",
          database
        ),
  ])

  return {
    listings: rows.map((row) => {
      const listing = toListing(row)
      const {
        body: _body,
        contactLinks: _links,
        customValues: _customValues,
        gallery: _gallery,
        hours: _hours,
        latitude: _latitude,
        longitude: _longitude,
        ...rest
      } = listing
      const categories = filed.get(row.id) ?? []
      return {
        ...rest,
        categories: categories.map((category) => category.name),
        categoryIds: categories.map((category) => category.id),
        primaryCategoryId: categories.find((category) => category.isPrimary)?.id ?? null,
        gaps: listingGaps({ ...listing, categories: categories.length }),
        views: counts.get(row.id) ?? 0,
      }
    }),
    total: countRow?.total ?? 0,
  }
}

/** One listing with everything the edit form holds, or null when it is gone. */
export async function findListing(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db,
  /** The site's field definitions, when the caller already has them. */
  known?: CustomSection[]
): Promise<DirectoryListing | null> {
  // Both at once: the answers mean nothing without the definitions to read
  // them against, and neither read depends on the other.
  const [[row], sections] = await Promise.all([
    database
      .select()
      .from(directoryListings)
      // The site is part of the lookup rather than checked after: an id from
      // another site is simply not found, which is both the safe answer and
      // the honest one.
      .where(
        and(
          eq(directoryListings.id, id),
          eq(directoryListings.workspaceId, workspaceId)
        )
      )
      .limit(1),
    known ?? listCustomSections(workspaceId, database),
  ])
  return row ? toListing(row, sections) : null
}

/**
 * A new listing: a title, a free address derived from it, and everything else
 * at its blank default. Born a draft on purpose — publishing is its own
 * decision, made on the edit form once there is something to publish.
 */
export async function createListing(
  workspaceId: string,
  input: { title: string; slug?: string },
  database: CustomShellDb = db
): Promise<DirectoryListing> {
  const title = cleanTitle(input.title)
  const chosen = input.slug?.trim()

  const wanted = chosen || slugFromTitle(title)
  const problem = slugProblem(wanted)
  if (problem) throw new Error(problem)

  let slug: string
  if (chosen) {
    // Hand-picked, so a clash is refused out loud rather than quietly renamed
    // into something the person did not ask for.
    await requireFreeSlug(workspaceId, wanted, null, database)
    slug = wanted
  } else {
    slug = await firstFreeSlug(workspaceId, wanted, database)
  }

  const at = now()
  const [row] = await database
    .insert(directoryListings)
    .values({
      id: uuid(),
      workspaceId,
      title,
      slug,
      contactLinks: cleanContactLinks(null),
      body: emptyWrittenPageBody(),
      createdAt: at,
      updatedAt: at,
    })
    .returning()

  if (!row) throw new Error("The listing was not created.")
  await releaseAddress(database, workspaceId, "listing", [row.slug])
  clearPublicDirectoryCache(workspaceId)
  return toListing(row)
}

/** The first time it goes up is kept, so taking it down and putting it back doesn't make it new again. */
const firstPublishedNow = () => sql`coalesce(${directoryListings.firstPublishedAt}, ${now().toISOString()}::timestamptz)`

export async function updateListing(
  workspaceId: string,
  id: string,
  input: {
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
    typeId?: string | null
  },
  database: CustomShellDb = db
): Promise<DirectoryListing> {
  const values: Record<string, unknown> = { updatedAt: now() }
  // Loaded whether or not the form sent answers, because the row that comes
  // back is read against them either way.
  const sections = await listCustomSections(workspaceId, database)

  if (input.title !== undefined) values.title = cleanTitle(input.title)
  if (input.slug !== undefined) {
    const slug = input.slug.trim()
    await requireFreeSlug(workspaceId, slug, id, database)
    values.slug = slug
  }
  if (input.metaDescription !== undefined) {
    values.metaDescription = input.metaDescription
      .trim()
      .slice(0, LISTING_META_DESCRIPTION_MAX)
  }
  if (input.rating !== undefined) {
    if (input.rating !== null && !isListingRating(input.rating)) {
      throw new Error(LISTING_RATING_ERROR)
    }
    values.rating = input.rating
  }
  if (input.status !== undefined) values.status = input.status
  if (input.status === "published") values.firstPublishedAt = firstPublishedNow()
  if (input.displayOrder !== undefined) {
    values.displayOrder = Math.trunc(input.displayOrder)
  }
  if (input.featuredImage !== undefined) {
    values.featuredImage = input.featuredImage.trim().slice(0, 600)
  }
  if (input.gallery !== undefined) {
    values.gallery = cleanListingGallery(input.gallery)
  }
  if (input.hours !== undefined) values.hours = cleanListingHours(input.hours)
  if (input.latitude !== undefined || input.longitude !== undefined) {
    const coordinates = requireListingCoordinates(
      input.latitude,
      input.longitude
    )
    values.latitude = coordinates?.latitude ?? null
    values.longitude = coordinates?.longitude ?? null
  }
  if (input.contactLinks !== undefined) {
    values.contactLinks = cleanContactLinks(input.contactLinks)
  }
  if (values.latitude !== undefined) {
    // Placed by hand, so its address never moves it. Taken off by hand, its
    // address counts as looked up, so the next save does not put it back.
    const address = values.contactLinks ? (values.contactLinks as ContactLinks).address.trim().slice(0, 300) : LISTING_ADDRESS_SQL
    values.locatedFor = values.latitude === null ? address : null
  }
  if (input.body !== undefined) values.body = cleanWrittenPageBody(input.body)
  if (input.customValues !== undefined) {
    values.customValues = cleanCustomValues(sections, input.customValues)
  }
  if (input.typeId !== undefined) {
    values.typeId = await requireListingType(workspaceId, input.typeId, database)
  }

  const thisListing = and(
    eq(directoryListings.id, id),
    eq(directoryListings.workspaceId, workspaceId)
  )
  // A new address leaves the old one forwarding to it, in the same save.
  const row = await saveKeepingOldAddress(
    database,
    {
      siteId: workspaceId,
      kind: "listing",
      changesAddress: values.slug !== undefined,
    },
    async (tx) => {
      const [before] = await tx
        .select({ slug: directoryListings.slug })
        .from(directoryListings)
        .where(thisListing)
      return before?.slug ?? null
    },
    async (tx) => {
      const [updated] = await tx
        .update(directoryListings)
        .set(values)
        .where(thisListing)
        .returning()
      return updated
    }
  )

  if (!row) throw new Error("That listing no longer exists.")
  clearPublicDirectoryCache(workspaceId)
  return toListing(row, sections)
}

/**
 * The listing window's save, by an admin. Saved as closed, the listing's paid
 * spots end in the same transaction: a listing that closed while its spot kept
 * running would be paying for a place in lists it is no longer in. Tyler's
 * call on 17 Oct 2026, and the window warns before the save. Its open jobs
 * close too: nobody can start work at a place that has shut. And its active
 * properties end, because whoever listed them is gone.
 *
 * `alongside` is what else has to happen with this save or not at all, such as
 * the closed place joining City tracker.
 */
export async function saveListingAsAdmin(
  workspaceId: string,
  id: string,
  input: Parameters<typeof updateListing>[2],
  adminId: string,
  database: CustomShellDb = db,
  alongside?: (tx: CustomShellDb) => Promise<void>
): Promise<DirectoryListing> {
  // Before the save: a Stripe page left open for one of its properties is
  // closed, so nobody pays for a property the closing is about to turn down.
  if (input.status === "closed") await closeOpenCheckouts(workspaceId, { listingIds: [id] }, { database })
  const listing = await database.transaction(async (tx) => {
    const saved = await updateListing(workspaceId, id, input, tx)
    if (saved.status === "closed") {
      await endFeaturedSpotsOfClosedListing(workspaceId, id, adminId, tx)
      await closeJobsAtListings(workspaceId, [id], tx)
      await endRealEstateAtListings(workspaceId, [id], tx)
    }
    await alongside?.(tx)
    return saved
  })
  // Again after the commit: a page read between the clear inside the save and
  // the commit would have cached the listing as it was.
  clearPublicDirectoryCache(workspaceId)
  const pin = await pinListingFromAddress(workspaceId, id, database)
  return pin ? { ...listing, ...pin } : listing
}

/**
 * A copy to start from: same content, "(copy)" after its title, the next free numbered
 * address, and always a draft — a duplicate that published itself would put a
 * twin page live before anyone touched it.
 */
export async function duplicateListing(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<DirectoryListing> {
  const sections = await listCustomSections(workspaceId, database)
  // Handed the definitions rather than left to fetch its own: `findListing`
  // reads them too, and asking twice for the same twelve rows is one query
  // this path does not need.
  const source = await findListing(workspaceId, id, database, sections)
  if (!source) throw new Error("That listing no longer exists.")

  const title = copyName(source.title, LISTING_TITLE_MAX)
  const slug = await firstFreeSlug(workspaceId, slugFromTitle(title), database)

  const at = now()
  // The copy and its categories together: a copy that lost its categories on
  // the way would look like a listing somebody had untagged on purpose.
  const row = await database.transaction(async (tx) => {
    const [created] = await tx
      .insert(directoryListings)
      .values({
        id: uuid(),
        workspaceId,
        title,
        slug,
        metaDescription: source.metaDescription,
        rating: source.rating,
        status: "draft",
        displayOrder: source.displayOrder,
        featuredImage: source.featuredImage,
        gallery: source.gallery,
        hours: source.hours,
        latitude: source.latitude,
        longitude: source.longitude,
        locatedFor: sql`(select "located_for" from "directory_listings" where "id" = ${id})`,
        contactLinks: source.contactLinks,
        body: source.body,
        customValues: source.customValues,
        typeId: source.typeId,
        createdAt: at,
        updatedAt: at,
      })
      .returning()

    if (!created) throw new Error("The listing was not copied.")
    await releaseAddress(tx, workspaceId, "listing", [created.slug])

    const links = await categoriesForListing(workspaceId, id, tx)
    if (links.length) {
      // The write half directly: these ids came out of the database a moment
      // ago, so there is nothing to check, and the public function would open
      // a transaction inside this one.
      await writeListingCategories(
        workspaceId,
        created.id,
        links.map((link) => link.categoryId),
        links.find((link) => link.isPrimary)?.categoryId ?? null,
        tx
      )
    }
    return created
  })

  clearPublicDirectoryCache(workspaceId)
  return toListing(row, sections)
}

/**
 * What deleting these would take with it, for the confirmation to say out
 * loud before anything happens.
 */
export async function listingDeleteImpact(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ listings: number; categoryLinks: number }> {
  if (ids.length === 0) return { listings: 0, categoryLinks: 0 }

  const [[listingRow], [linkRow]] = await Promise.all([
    database
      .select({ count: sql<number>`count(*)::int` })
      .from(directoryListings)
      .where(
        and(
          eq(directoryListings.workspaceId, workspaceId),
          inArray(directoryListings.id, ids)
        )
      ),
    database
      .select({ count: sql<number>`count(*)::int` })
      .from(categoryRelationships)
      .where(
        and(
          eq(categoryRelationships.workspaceId, workspaceId),
          eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
          inArray(categoryRelationships.contentId, ids)
        )
      ),
  ])

  return {
    listings: listingRow?.count ?? 0,
    categoryLinks: linkRow?.count ?? 0,
  }
}

/**
 * One request for the whole selection. `kept` is what did not go — today that
 * can only mean a row somebody else already deleted — so the toast can count
 * honestly instead of saying "deleted" about things that were not.
 */
export async function deleteListings(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<{ done: string[]; kept: string[] }> {
  if (ids.length === 0) return { done: [], kept: [] }

  // A Stripe page left open for one of their properties is closed first, so
  // nobody pays for a property that is about to go with its listing.
  await closeOpenCheckouts(workspaceId, { listingIds: ids }, { database })

  // Both statements or neither. The relationship table is polymorphic, so it
  // has no foreign key to follow and the database will not tidy up after a
  // deleted listing — a failure between the two would leave rows pointing at
  // something that is gone, which every later impact summary would count.
  const done = await database.transaction(async (tx) => {
    // An event held at one of these keeps its name and address as text.
    await keepListingPlaceOnEvents(workspaceId, ids, tx)
    // Their deals go with them by cascade, and so do the deals' old addresses.
    await forgetDealAddressesAtListings(workspaceId, ids, tx)
    // And so do their jobs, with everybody who applied.
    await forgetJobAddressesAtListings(workspaceId, ids, tx)
    // And their properties, with their units.
    await forgetRealEstateAddressesAtListings(workspaceId, ids, tx)
    const deleted = await tx
      .delete(directoryListings)
      .where(
        and(
          eq(directoryListings.workspaceId, workspaceId),
          inArray(directoryListings.id, ids)
        )
      )
      .returning({ id: directoryListings.id, slug: directoryListings.slug })
    const removed = deleted.map((row) => row.id)
    // A deleted listing's old addresses stop forwarding, so they show the
    // page-not-found page like the listing's own address does.
    await forgetAddressesOf(
      tx,
      workspaceId,
      "listing",
      deleted.map((row) => row.slug)
    )

    if (removed.length) {
      await tx
        .delete(categoryRelationships)
        .where(
          and(
            eq(categoryRelationships.workspaceId, workspaceId),
            eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
            inArray(categoryRelationships.contentId, removed)
          )
        )
    }
    return removed
  })

  const doneSet = new Set(done)
  if (done.length) clearPublicDirectoryCache(workspaceId)
  return { done, kept: ids.filter((id) => !doneSet.has(id)) }
}

/** Which categories this listing is in, primary first. */
export async function categoriesForListing(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb = db
): Promise<{ categoryId: string; isPrimary: boolean }[]> {
  const rows = await database
    .select({
      categoryId: categoryRelationships.categoryId,
      isPrimary: categoryRelationships.isPrimary,
    })
    .from(categoryRelationships)
    .where(
      and(
        eq(categoryRelationships.workspaceId, workspaceId),
        eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
        eq(categoryRelationships.contentId, listingId)
      )
    )
    .orderBy(desc(categoryRelationships.isPrimary))
  return rows
}

/**
 * Makes the listing's category rows match the form: rows for these ids and no
 * others, with `primaryId` the one primary. A primary that is not in the list
 * is a form bug said out loud rather than silently added.
 */
export async function setListingCategories(
  workspaceId: string,
  listingId: string,
  categoryIds: string[],
  primaryId: string | null,
  database: CustomShellDb = db
): Promise<void> {
  const wanted = [...new Set(categoryIds)].slice(0, 50)
  if (primaryId && !wanted.includes(primaryId)) {
    throw new Error("The primary category has to be one of the chosen ones.")
  }

  // Only real categories get rows; an id that stopped existing between the
  // form loading and saving is dropped rather than failing the whole save.
  const existing = wanted.length
    ? await database
        .select({ id: categories.id })
        .from(categories)
        // A category from another site is not one of this listing's choices —
        // dropped here rather than refused, the same as one that stopped
        // existing between the form loading and the save.
        .where(
          and(
            eq(categories.workspaceId, workspaceId),
            inArray(categories.id, wanted)
          )
        )
    : []
  const keep = existing.map((row) => row.id)
  const keepSet = new Set(keep)
  const primary = primaryId && keepSet.has(primaryId) ? primaryId : null

  await database.transaction((tx) =>
    writeListingCategories(workspaceId, listingId, keep, primary, tx)
  )
  clearPublicDirectoryCache(workspaceId)
}

/**
 * The write half of the above, already inside a transaction — all of it or
 * none of it.
 *
 * These four statements only make sense together: drop the categories that
 * went, add the ones that arrived, take the primary marker off everything,
 * put it back on one. Failing between any two of them leaves a listing in a
 * state the form can never produce — tagged with a category nobody chose, or
 * with two primaries, or none.
 *
 * Separate from the public function so a caller that is already in a
 * transaction (copying a listing) can use it without opening a second one.
 * `keep` is trusted here: the caller has already checked those categories
 * exist.
 */
async function writeListingCategories(
  workspaceId: string,
  listingId: string,
  keep: string[],
  primary: string | null,
  tx: CustomShellDb
): Promise<void> {
  const listingRows = [
    eq(categoryRelationships.workspaceId, workspaceId),
    eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
    eq(categoryRelationships.contentId, listingId),
  ]

  await tx
    .delete(categoryRelationships)
    .where(
      and(
        ...listingRows,
        ...(keep.length
          ? [notInArray(categoryRelationships.categoryId, keep)]
          : [])
      )
    )

  const current = await categoriesForListing(workspaceId, listingId, tx)
  const currentIds = new Set(current.map((row) => row.categoryId))

  const at = now()
  const missing = keep.filter((id) => !currentIds.has(id))
  if (missing.length) {
    await tx.insert(categoryRelationships).values(
      missing.map((categoryId) => ({
        id: uuid(),
        workspaceId,
        categoryId,
        contentType: LISTING_CONTENT_TYPE,
        contentId: listingId,
        isPrimary: false,
        createdAt: at,
      }))
    )
  }

  await tx
    .update(categoryRelationships)
    .set({ isPrimary: false })
    .where(and(...listingRows))
  if (primary) {
    await tx
      .update(categoryRelationships)
      .set({ isPrimary: true })
      .where(and(...listingRows, eq(categoryRelationships.categoryId, primary)))
  }
}

/**
 * Publishes or unpublishes a whole selection from the Listings screen's action
 * bar. Listings already on that status are read and left alone, so the result
 * can tell an admin the difference between "changed" and "was already like
 * that".
 */
export async function setListingsStatus(
  workspaceId: string,
  ids: string[],
  status: ListingStatus,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()

  const found = await database
    .select({ id: directoryListings.id, status: directoryListings.status })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        inArray(directoryListings.id, ids)
      )
    )
  const same = found.filter((row) => row.status === status).map((row) => row.id)
  const toChange = found
    .filter((row) => row.status !== status)
    .map((row) => row.id)

  const changed = toChange.length
    ? await database
        .update(directoryListings)
        .set({
          status,
          updatedAt: now(),
          ...(status === "published" ? { firstPublishedAt: firstPublishedNow() } : {}),
        })
        .where(
          and(
            eq(directoryListings.workspaceId, workspaceId),
            inArray(directoryListings.id, toChange)
          )
        )
        .returning({ id: directoryListings.id })
    : []
  if (changed.length) clearPublicDirectoryCache(workspaceId)
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

/**
 * Sets one type, or none, on a whole selection from Select's Set a type
 * (Tyler, 21 Dec 2026). A listing that already has it is counted as unchanged.
 */
export async function setListingsType(
  workspaceId: string,
  ids: string[],
  typeId: string | null,
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()
  const type = await requireListingType(workspaceId, typeId, database)

  const asked = and(
    eq(directoryListings.workspaceId, workspaceId),
    inArray(directoryListings.id, ids)
  )
  const found = await database
    .select({ id: directoryListings.id, typeId: directoryListings.typeId })
    .from(directoryListings)
    .where(asked)
  const same = found.filter((row) => row.typeId === type).map((row) => row.id)
  const changed =
    found.length > same.length
      ? await database
          .update(directoryListings)
          .set({ typeId: type, updatedAt: now() })
          .where(
            and(asked, sql`${directoryListings.typeId} is distinct from ${type}`)
          )
          .returning({ id: directoryListings.id })
      : []
  return countBulkChange(
    ids,
    changed.map((row) => row.id),
    same
  )
}

/**
 * Files a whole selection under one category, added to the ones each listing
 * already has or in place of them. A listing already filed that way is counted
 * as unchanged.
 */
export async function fileListingsUnderCategory(
  workspaceId: string,
  ids: string[],
  categoryId: string,
  mode: "add" | "replace",
  database: CustomShellDb = db
): Promise<BulkChange> {
  if (ids.length === 0) return noBulkChange()

  const found = await database
    .select({ id: directoryListings.id })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        inArray(directoryListings.id, ids)
      )
    )
  const { done, same } = await fileContentUnderCategory({
    workspaceId,
    contentType: LISTING_CONTENT_TYPE,
    contentIds: found.map((row) => row.id),
    categoryId,
    mode,
    // A listing's category rows carry a primary marker; a post's and an
    // event's do not.
    markPrimary: true,
    database,
  })
  return countBulkChange(ids, done, same)
}
