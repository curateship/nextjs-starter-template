import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  max,
  or,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm"

import {
  formatDirectoryNearPoint,
  type DirectoryNearPoint,
} from "@/lib/directory/public-search"
import {
  DEALS_PAGE_SIZE,
  ENDING_SOON_DAYS,
} from "@/lib/promotions/deals-page"
import { wallClockAt } from "@/lib/events/event-time"
import { cleanListingHours } from "@/lib/directory/listing-details"
import type { DealDays } from "@/lib/promotions/deal-days"
import { shownHeadline } from "@/lib/promotions/deal-headline"
import {
  addDays,
  weekdayOf,
  type DealTimes,
} from "@/lib/promotions/deal-times"
import {
  directoryFilterGroups,
  type DirectoryFilterGroup,
} from "@/lib/directory/filter-groups"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import {
  categoryForCards,
  type PublicCategoryLink,
  type PublicSite,
  type VisitorSite,
} from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { distanceKmFrom } from "@/server/directory/distance"
import { dealIsFeatured } from "@/server/directory/featured"
import {
  categories,
  categoryRelationships,
  directoryListings,
  LISTING_CONTENT_TYPE,
} from "@/server/directory/schema"
import {
  directorySettingsFor,
  siteTimeZone,
} from "@/server/directory/settings"
import { listingOfPromotion, sitePromotions } from "@/server/promotions/schema"

/**
 * What a visitor may read of a site's deals. Every read takes the site from
 * the visited address and goes through `listedDealsOnSite`, so a draft deal,
 * and a deal at a draft listing, is missing rather than hidden.
 * `private.test.ts` fails when a new export here is not proven to leave both
 * out.
 *
 * The Deals page and a deal's page leave the on/off switch to their
 * endpoint, because a members-only switch depends on who is asking and these
 * answers are cached for everyone. Whether a deal is over is worked out by the
 * endpoint too, after the cache, so a cached answer never shows an ended
 * deal's code.
 */

/** A deal as a card on the Deals page. */
export type PublicDealCard = DealDays & {
  id: string
  title: string
  /** "20% off", or empty on a deal made before headlines, shown as "Deal". */
  headline: string
  slug: string
  coverImage: string
  listingTitle: string
  /** The listing's own photo, or empty. */
  listingImage: string
  /** The weekdays and hours it runs. Every day off means all day, every day. */
  times: DealTimes
  /** Kept for the site's paying members; the card and page say "Members only". */
  membersOnly: boolean
  /**
   * How far its listing is from the visitor's chosen point, in kilometres.
   * Only while the Deals page is narrowed to a distance.
   */
  distanceKm?: number
  /**
   * What the place running the deal is filed under, and the neighbourhood it
   * is in. The Deals page's cards print both; a home page row's do not ask
   * for them, so they are absent there rather than null.
   */
  category?: PublicCategoryLink | null
  neighbourhood?: PublicCategoryLink | null
  /**
   * Pinned to the top of the Deals page with the Featured badge. Only the
   * Deals page asks; everywhere else a deal sorts and looks like any other,
   * so this is absent there rather than false.
   */
  featured?: boolean
}

export type PublicDeal = PublicDealCard & {
  /** Set when the deal was ended early; its page then says it has ended. */
  endedAt: Date | null
  /** Each visitor claims their own code, so the deal's shared code is never shown. */
  takesClaims: boolean
  description: string
  code: string
  smallPrint: string
  /** The listing's street address line, or empty. */
  listingAddress: string
  /**
   * The listing's address part, when the directory is open to everyone so a
   * link to it opens. Otherwise the listing's name is plain text.
   */
  listingSlug: string | null
}

export type PublicDealPage = {
  site: PublicSite
  deal: PublicDeal
  /** The zone the deal's days are read in, like 'America/Toronto'. */
  timeZone: string
}

export type DealsList = {
  site: PublicSite
  deals: PublicDealCard[]
  total: number
  page: number
  pageSize: number
}

/**
 * Published, on this site, at one of the site's published listings: what a
 * visitor may see of a deal at all. Every read here goes through this one
 * filter, and joins the listing on `listingOfPromotion` for it to read.
 */
export function listedDealsOnSite(siteId: string) {
  return and(
    eq(sitePromotions.workspaceId, siteId),
    eq(sitePromotions.status, "published"),
    eq(directoryListings.status, "published")
  )
}

/**
 * Which of these addresses open a deal's page, through the one filter every
 * public read uses. Asked when an old address is followed, so a forward never
 * lands on a draft or on a deal at a draft listing.
 */
export async function dealPagesThatExist(
  siteId: string,
  slugs: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  const rows = await database
    .select({ slug: sitePromotions.slug })
    .from(sitePromotions)
    .innerJoin(directoryListings, listingOfPromotion)
    .where(and(listedDealsOnSite(siteId), inArray(sitePromotions.slug, slugs)))
  return rows.map((row) => row.slug)
}

/** Deals still on with these words in their name, for the Link box in a post. None while the Deals page is not open to everyone. */
export async function openDealsByName(
  siteId: string,
  query: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ type: string; title: string; path: string }[]> {
  if ((await readPageVisibility(siteId, "/deals", database)) !== "everyone") return []
  const today = wallClockAt(await siteTimeZone(siteId, database), at).slice(0, 10)
  const rows = await database
    .select({ title: sitePromotions.title, slug: sitePromotions.slug })
    .from(sitePromotions)
    .innerJoin(directoryListings, listingOfPromotion)
    .where(
      and(
        listedDealsOnSite(siteId),
        ilike(sitePromotions.title, siteSearchPattern(query)),
        isNull(sitePromotions.endedAt),
        or(isNull(sitePromotions.endDate), gte(sitePromotions.endDate, today))
      )
    )
    .orderBy(asc(sitePromotions.title), asc(sitePromotions.id))
    .limit(limit)
  return rows.map((row) => ({ type: "Deal", title: row.title, path: `/deals/${row.slug}` }))
}

const dealCardColumns = {
  id: sitePromotions.id,
  title: sitePromotions.title,
  headline: sitePromotions.headline,
  slug: sitePromotions.slug,
  coverImage: sitePromotions.coverImage,
  startDate: sitePromotions.startDate,
  endDate: sitePromotions.endDate,
  listingTitle: directoryListings.title,
  listingImage: directoryListings.featuredImage,
  times: sitePromotions.times,
  membersOnly: sitePromotions.membersOnly,
}

/** A row's stored times, read the one way every read reads them. */
function withTimes<Row extends { times: unknown }>(
  row: Row
): Omit<Row, "times"> & { times: DealTimes } {
  return { ...row, times: cleanListingHours(row.times) }
}

/**
 * Whether this visitor may read the site's deals, and why: "everyone" when
 * the Deals page is open to all, "members" when it is kept for members and
 * they are signed in, and null otherwise. `isSignedIn` is only asked in the
 * members case.
 */
export async function dealsAccessFor(
  siteId: string,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<"everyone" | "members" | null> {
  const visibility = await readPageVisibility(siteId, "/deals", database)
  if (visibility === "everyone") return "everyone"
  if (visibility === "members" && (await isSignedIn())) return "members"
  return null
}

/**
 * Whether a deal whose last day was yesterday is still running its last
 * night: yesterday's stretch runs past midnight and has not closed by `clock`.
 * The same rule as `dealEndsAt`, written for the database.
 */
function lastNightStillOn(yesterday: string, clock: string) {
  const day = sql`${sitePromotions.times} -> ${weekdayOf(yesterday)}::text`
  return and(
    eq(sitePromotions.endDate, yesterday),
    sql`((${day} ->> 'close') <= (${day} ->> 'open') and (${day} ->> 'close') > ${clock})`
  )
}

/**
 * Not over at `now`, the site's "2026-09-24T16:30": not ended early, and its
 * end day is today or later, or was yesterday while that night still runs.
 * Every public list of deals goes through this, the same rule as `dealStage`.
 */
export function dealIsLiveAt(now: string) {
  const today = now.slice(0, 10)
  return and(
    isNull(sitePromotions.endedAt),
    or(
      isNull(sitePromotions.endDate),
      gte(sitePromotions.endDate, today),
      lastNightStillOn(addDays(today, -1), now.slice(11))
    )
  )
}

/**
 * Running at `now`, the site's "2026-10-06T16:30", by the deal's times: the
 * same rule as `dealNowText`'s "On now", written for the database so a list
 * narrowed to it pages and counts right. Inside its days with no times at
 * all; or today's stretch has started and not closed; or last night's runs
 * past midnight and has not closed yet. A stretch that ends at or before its
 * start runs past midnight, and one whose start and end match runs for 24
 * hours.
 */
function runningAt(now: string) {
  const today = now.slice(0, 10)
  const clock = now.slice(11)
  const yesterday = addDays(today, -1)
  const times = sitePromotions.times
  const onDay = (day: string) =>
    sql`(${sitePromotions.startDate} <= ${day}::date and (${sitePromotions.endDate} is null or ${sitePromotions.endDate} >= ${day}::date))`
  const shiftOf = (day: string) => sql`(${times} -> ${weekdayOf(day)}::text)`
  // Started today by now, and not yet closed today or running past midnight.
  const startedToday = (shift: SQL) =>
    sql`((${shift} ->> 'open') <= ${clock} and ((${shift} ->> 'close') <= (${shift} ->> 'open') or ${clock} < (${shift} ->> 'close')))`
  // Began last night, runs past midnight, and not closed yet.
  const fromLastNight = (shift: SQL) =>
    sql`((${shift} ->> 'close') <= (${shift} ->> 'open') and ${clock} < (${shift} ->> 'close'))`
  const noTimes = sql`not exists (select 1 from jsonb_each(${times}) as day(key, value) where day.value <> 'null'::jsonb)`
  return sql`(
    (${noTimes} and ${onDay(today)})
    or (not ${noTimes} and ${onDay(today)} and ${startedToday(shiftOf(today))})
    or (not ${noTimes} and ${onDay(yesterday)} and ${fromLastNight(shiftOf(yesterday))})
  )`
}

/**
 * At a listing filed directly under this category, not one of its children.
 * A list of categories means any of them, which is what two boxes ticked in
 * one group on the Deals page asks for.
 */
function atListingIn(
  siteId: string,
  category: string | string[] | SQLWrapper,
  database: CustomShellDb
) {
  return exists(
    database
      .select({ one: sql`1` })
      .from(categoryRelationships)
      .where(
        and(
          eq(categoryRelationships.workspaceId, siteId),
          eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
          eq(categoryRelationships.contentId, sitePromotions.listingId),
          Array.isArray(category)
            ? inArray(categoryRelationships.categoryId, category)
            : eq(categoryRelationships.categoryId, category)
        )
      )
  )
}

/**
 * The typed words against a deal: its own name, its headline, and the name of
 * the place running it. The small print and the description are left out,
 * because a match a visitor cannot see on the card reads as a wrong result.
 */
function matchesDealText(query: string) {
  const pattern = siteSearchPattern(query)
  return or(
    ilike(sitePromotions.title, pattern),
    ilike(sitePromotions.headline, pattern),
    ilike(directoryListings.title, pattern)
  )
}

/** What the Deals page can be narrowed to. Every part is optional. */
type DealsFilter = {
  /** The typed words from the band. */
  q?: string
  /**
   * The ticked boxes, gathered into one list per group, as category ids. Two
   * ticks in one group means either of them, and two groups means both, the
   * same rule as the directory's.
   */
  categoryGroups?: string[][]
  /**
   * Running right now, ending within three days by the site's calendar, or
   * kept for members.
   */
  on?: "now" | "ending" | "members"
  /** Only deals at listings with a pin this close, in kilometres. */
  near?: DirectoryNearPoint
  radius?: number
}

/**
 * Everything the Deals page narrows by except the "when" chips: the site, the
 * deals that are not over, the typed words, the ticked boxes and a distance.
 * The list and the numbers on the chips both build on this one filter, so a
 * new way of narrowing can never reach one and miss the other and leave a chip
 * promising deals the list will not show.
 *
 * The query has to join `directoryListings` on `listingOfPromotion`.
 */
function dealsNarrowedBy(
  siteId: string,
  now: string,
  only: DealsFilter,
  distanceKm: SQL<number> | null,
  radius: number | null,
  database: CustomShellDb
) {
  return and(
    listedDealsOnSite(siteId),
    dealIsLiveAt(now),
    only.q ? matchesDealText(only.q) : undefined,
    ...(only.categoryGroups ?? []).map((ids) =>
      atListingIn(siteId, ids, database)
    ),
    // A listing with no pin measures as null, never within the radius.
    distanceKm ? sql`${distanceKm} <= ${radius}` : undefined
  )
}

/** The "when" chip as a condition, or nothing at all for Any time. */
function dealIsOnChip(
  on: DealsFilter["on"],
  now: string
): SQL | undefined {
  if (on === "now") return runningAt(now)
  if (on === "ending") {
    return lte(
      sitePromotions.endDate,
      addDays(now.slice(0, 10), ENDING_SOON_DAYS - 1)
    )
  }
  if (on === "members") return eq(sitePromotions.membersOnly, true)
  return undefined
}

/**
 * One page of the deals not over at `now`, the site's "2026-09-24T16:30":
 * the featured ones first, by an admin's switch or an owner's paid spot, then
 * the rest. Within each, the ones inside their days first, ending soonest
 * first with no end day last, then the ones starting on a later day, soonest
 * first. A deal is over at
 * midnight after its last day, or when that night's stretch closes if it runs
 * past midnight. `now` is part of the cache's key, so a deal that has just
 * ended is gone the next time the page is read, with no job to hide it.
 */
export function readDeals(
  site: VisitorSite,
  page: number,
  now: string,
  database: CustomShellDb = db,
  only: DealsFilter = {}
): Promise<DealsList> {
  const today = now.slice(0, 10)
  const near = only.near && only.radius ? only.near : null
  const radius = near ? only.radius! : null
  return cachedPublicDirectoryRead(
    site.id,
    "deals",
    {
      site: { name: site.name, url: site.url },
      page,
      now,
      q: only.q ?? null,
      categoryGroups: only.categoryGroups ?? null,
      on: only.on ?? null,
      near: near ? formatDirectoryNearPoint(near) : null,
      radius,
    },
    async () => {
      const distanceKm = near
        ? distanceKmFrom(
            near,
            directoryListings.latitude,
            directoryListings.longitude
          ).mapWith(Number)
        : null
      const where = and(
        dealsNarrowedBy(site.id, now, only, distanceKm, radius, database),
        dealIsOnChip(only.on, now)
      )
      const onNow = sql`${sitePromotions.startDate} <= ${today}::date`
      // Which parent category names a neighbourhood here. Asked for beside the
      // deals rather than after them, so the page costs one round trip rather
      // than two.
      const reading = directorySettingsFor(site.id, database)
      const [rows, [countRow], settings] = await Promise.all([
        database
          .select({
            ...dealCardColumns,
            listingId: sitePromotions.listingId,
            featured: dealIsFeatured,
            ...(distanceKm ? { distanceKm } : {}),
          })
          .from(sitePromotions)
          .innerJoin(directoryListings, listingOfPromotion)
          .where(where)
          .orderBy(
            // Featured first on every page of the list, so a featured deal
            // is always the first thing on page one.
            sql`case when ${dealIsFeatured} then 0 else 1 end`,
            sql`case when ${onNow} then 0 else 1 end`,
            // On now: the one ending first. Coming: the one starting first.
            sql`case when ${onNow} then ${sitePromotions.endDate} else ${sitePromotions.startDate} end asc nulls last`,
            asc(sitePromotions.startDate),
            // The id breaks ties, so pages never overlap.
            asc(sitePromotions.id)
          )
          .limit(DEALS_PAGE_SIZE)
          .offset((page - 1) * DEALS_PAGE_SIZE),
        database
          .select({ total: sql<number>`count(*)::int` })
          .from(sitePromotions)
          .innerJoin(directoryListings, listingOfPromotion)
          .where(where),
        reading,
      ])
      // The place's category and neighbourhood, for the pill over the photo
      // and the line under the title. One query for the page, through the
      // directory's own reader, so a deal card and a listing card can never
      // file the same place under two different categories.
      const places = await categoryForCards(
        site.id,
        [...new Set(rows.map((row) => row.listingId))],
        settings.neighbourhoodCategoryId,
        database
      )
      return {
        site: { name: site.name, url: site.url },
        deals: rows.map(({ distanceKm: km, listingId, ...row }) => ({
          ...withTimes(row),
          category: places.shownUnder.get(listingId) ?? null,
          neighbourhood: places.neighbourhood.get(listingId) ?? null,
          ...(km == null ? {} : { distanceKm: km }),
        })),
        total: countRow?.total ?? 0,
        page,
        pageSize: DEALS_PAGE_SIZE,
      }
    }
  )
}

/** How many deals sit behind each "when" chip, with the rest of the filters on. */
export type DealWhenCounts = {
  anyTime: number
  now: number
  ending: number
  /** Kept for members. The chip only shows while there are some. */
  members: number
}

/**
 * The numbers on the "when" chips: how many deals each would show, with the
 * typed words, the ticked boxes and the distance still applied. One query for
 * all three, and it starts from `dealsNarrowedBy`, the same filter the list
 * does, so a chip can never promise deals the list will not show.
 */
export function readDealWhenCounts(
  site: VisitorSite,
  now: string,
  database: CustomShellDb = db,
  only: DealsFilter = {}
): Promise<DealWhenCounts> {
  const near = only.near && only.radius ? only.near : null
  const radius = near ? only.radius! : null
  return cachedPublicDirectoryRead(
    site.id,
    "deal-when-counts",
    {
      now,
      q: only.q ?? null,
      categoryGroups: only.categoryGroups ?? null,
      near: near ? formatDirectoryNearPoint(near) : null,
      radius,
    },
    async () => {
      const distanceKm = near
        ? distanceKmFrom(
            near,
            directoryListings.latitude,
            directoryListings.longitude
          ).mapWith(Number)
        : null
      const [row] = await database
        .select({
          anyTime: sql<number>`count(*)::int`,
          now: sql<number>`count(*) filter (where ${runningAt(now)})::int`,
          ending: sql<number>`count(*) filter (where ${sitePromotions.endDate} <= ${addDays(now.slice(0, 10), ENDING_SOON_DAYS - 1)})::int`,
          members: sql<number>`count(*) filter (where ${sitePromotions.membersOnly})::int`,
        })
        .from(sitePromotions)
        .innerJoin(directoryListings, listingOfPromotion)
        .where(
          dealsNarrowedBy(site.id, now, only, distanceKm, radius, database)
        )
      return {
        anyTime: row?.anyTime ?? 0,
        now: row?.now ?? 0,
        ending: row?.ending ?? 0,
        members: row?.members ?? 0,
      }
    }
  )
}

/**
 * One deal by its address, ended ones included, or null. An ended deal's page
 * still opens and says so; its endpoint leaves the code out.
 */
export function readPublicDeal(
  site: VisitorSite,
  slug: string,
  database: CustomShellDb = db
): Promise<PublicDealPage | null> {
  return cachedPublicDirectoryRead(
    site.id,
    "deal",
    { site: { name: site.name, url: site.url }, slug },
    async () => {
      const [found] = await database
        .select({
          ...dealCardColumns,
          description: sitePromotions.description,
          code: sitePromotions.code,
          smallPrint: sitePromotions.smallPrint,
          endedAt: sitePromotions.endedAt,
          takesClaims: sitePromotions.takesClaims,
          listingAddress: sql<string>`coalesce(${directoryListings.contactLinks}->>'address', '')`,
          listingSlug: directoryListings.slug,
        })
        .from(sitePromotions)
        .innerJoin(directoryListings, listingOfPromotion)
        .where(and(listedDealsOnSite(site.id), eq(sitePromotions.slug, slug)))
        .limit(1)
      if (!found) return null
      const [timeZone, directoryVisibility] = await Promise.all([
        siteTimeZone(site.id, database),
        readPageVisibility(site.id, "/directory", database),
      ])
      return {
        site: { name: site.name, url: site.url },
        deal: {
          ...withTimes(found),
          // A directory kept from visitors is never linked into.
          listingSlug:
            directoryVisibility === "everyone" ? found.listingSlug : null,
        },
        timeZone,
      }
    }
  )
}

/** How many deals a listing's "Deals here" box shows. */
const DEALS_ON_A_LISTING = 3

/**
 * The live deals at one listing, for its "Deals here" box: the ones on now
 * first, the same order as the Deals page, three at most. Read after the
 * listing page's cache, by the site's clock, so `now` is part of the key.
 */
export function readListingDeals(
  site: VisitorSite,
  listingId: string,
  now: string,
  database: CustomShellDb = db
): Promise<PublicDealCard[]> {
  const today = now.slice(0, 10)
  return cachedPublicDirectoryRead(
    site.id,
    "listing-deals",
    { listingId, now },
    async () => {
      const onNow = sql`${sitePromotions.startDate} <= ${today}::date`
      const rows = await database
        .select(dealCardColumns)
        .from(sitePromotions)
        .innerJoin(directoryListings, listingOfPromotion)
        .where(
          and(
            listedDealsOnSite(site.id),
            dealIsLiveAt(now),
            eq(sitePromotions.listingId, listingId)
          )
        )
        .orderBy(
          sql`case when ${onNow} then 0 else 1 end`,
          sql`case when ${onNow} then ${sitePromotions.endDate} else ${sitePromotions.startDate} end asc nulls last`,
          asc(sitePromotions.id)
        )
        .limit(DEALS_ON_A_LISTING)
      return rows.map(withTimes)
    }
  )
}

/**
 * A deal the site is running today: visible to a visitor, not over, and
 * started. Started is the part that separates this from `dealIsLiveAt`. A deal
 * beginning next week is live but is not on, and nothing that says "this place
 * has a deal" may count it.
 *
 * One rule, two readers: the Deal tag on a listing's card and the deal marker
 * on its map pin. They would quietly disagree if each wrote its own.
 */
function dealIsOnAt(siteId: string, now: string) {
  return and(
    listedDealsOnSite(siteId),
    dealIsLiveAt(now),
    lte(sitePromotions.startDate, now.slice(0, 10))
  )
}

/**
 * Whether a listing has a deal on, as a condition on an outer
 * `directoryListings` row, for the map's "Deals only" switch.
 *
 * Built here rather than where the map's query is written because
 * `private.test.ts` keeps the deals table readable from this file alone.
 *
 * The subquery deliberately does not join the listing. With nothing but
 * `site_promotions` in its FROM, the published check inside `dealIsOnAt` reads
 * the outer row, which is exactly the listing being decided about.
 */
export function listingHasDealOn(
  siteId: string,
  now: string,
  database: CustomShellDb = db
): SQL {
  return exists(
    database
      .select({ one: sql`1` })
      .from(sitePromotions)
      .where(
        and(
          dealIsOnAt(siteId, now),
          eq(sitePromotions.listingId, directoryListings.id)
        )
      )
  )
}

/**
 * The headline of each listing's newest deal on now, for the Deal tag on
 * listing cards and the popup behind a map pin. **One query for the whole page
 * of cards**, whatever its size, and never one per card. Listings with no deal
 * on are left out.
 */
export async function dealHeadlinesFor(
  siteId: string,
  listingIds: string[],
  now: string,
  database: CustomShellDb = db
): Promise<Map<string, string>> {
  if (listingIds.length === 0) return new Map()
  const rows = await database
    .selectDistinctOn([sitePromotions.listingId], {
      listingId: sitePromotions.listingId,
      headline: sitePromotions.headline,
    })
    .from(sitePromotions)
    .innerJoin(directoryListings, listingOfPromotion)
    .where(
      and(
        dealIsOnAt(siteId, now),
        inArray(sitePromotions.listingId, listingIds)
      )
    )
    .orderBy(
      sitePromotions.listingId,
      desc(sitePromotions.publishedAt),
      desc(sitePromotions.id)
    )
  return new Map(rows.map((row) => [row.listingId, shownHeadline(row.headline)]))
}

/** Whether the site's Deals page is on and has a deal on it or coming up. */
export async function siteHasDeals(siteId: string, now: string, database: CustomShellDb = db): Promise<boolean> {
  if ((await readPageVisibility(siteId, "/deals", database)) === "off") return false
  const [one] = await database
    .select({ id: sitePromotions.id })
    .from(sitePromotions)
    .innerJoin(directoryListings, listingOfPromotion)
    .where(and(listedDealsOnSite(siteId), dealIsLiveAt(now)))
    .limit(1)
  return one !== undefined
}

/**
 * Every deal running today at any of these listings, ending soonest first, for
 * a member's saved and followed places (task directory/52, Parts 4 and 13).
 * Not cached: the listings are one member's own.
 */
export async function dealsRunningAt(
  siteId: string,
  listingIds: string[],
  now: string,
  database: CustomShellDb = db
): Promise<(PublicDealCard & { listingId: string })[]> {
  if (listingIds.length === 0) return []
  const rows = await database
    .select({ ...dealCardColumns, listingId: sitePromotions.listingId })
    .from(sitePromotions)
    .innerJoin(directoryListings, listingOfPromotion)
    .where(and(dealIsOnAt(siteId, now), inArray(sitePromotions.listingId, listingIds)))
    .orderBy(sql`${sitePromotions.endDate} asc nulls last`, asc(sitePromotions.id))
    .limit(500)
  return rows.map(withTimes)
}

/**
 * The newest live deals, newest published first, for a category page and a
 * home page row. `categoryId` keeps only deals at listings filed directly
 * under that category, not its children's, the same rule as its listings and
 * events. Read after the page cache, by the site's clock.
 */
export function readNewestDeals(
  site: VisitorSite,
  now: string,
  options: {
    categoryId?: string | null
    limit: number
    /** Only deals kept for members: a home row's choice and the pricing page. */
    membersOnly?: boolean
  },
  database: CustomShellDb = db
): Promise<PublicDealCard[]> {
  const categoryId = options.categoryId ?? null
  const membersOnly = Boolean(options.membersOnly)
  const limit = Math.min(Math.max(options.limit, 1), 24)
  return cachedPublicDirectoryRead(
    site.id,
    "newest-deals",
    { now, categoryId, limit, membersOnly },
    async () => {
      const rows = await database
        .select(dealCardColumns)
        .from(sitePromotions)
        .innerJoin(directoryListings, listingOfPromotion)
        .where(
          and(
            listedDealsOnSite(site.id),
            dealIsLiveAt(now),
            categoryId
              ? atListingIn(site.id, categoryId, database)
              : undefined,
            membersOnly ? eq(sitePromotions.membersOnly, true) : undefined
          )
        )
        .orderBy(desc(sitePromotions.publishedAt), desc(sitePromotions.id))
        .limit(limit)
      return rows.map(withTimes)
    }
  )
}

/** A category on the site, with how many live deals sit in it. */
export type DealCategory = {
  id: string
  name: string
  slug: string
  parentId: string | null
  /** Live deals at listings filed directly under it, never its children's. */
  dealCount: number
}

/** The Cuisine and Neighbourhood buttons above the deals, and what fills them. */
export type DealFilters = {
  /** Every category on the site, so a ticked slug can be put in its group. */
  categories: DealCategory[]
  /** One button per parent category that has something behind it. */
  groups: DirectoryFilterGroup[]
}

/**
 * The buttons above the Deals page and the boxes inside them.
 *
 * A group is a parent category and its children are the boxes, the same rule
 * as the directory's browse page, so "Cuisine" and "Neighbourhood" are not
 * settings an admin fills in twice. A box with no live deal behind it is left
 * out, because ticking it could only ever empty the page.
 *
 * Two reads: the database counts the live deals in each category, and the
 * site's categories arrive in the admin's own order. The answer is cached by
 * the site's clock, like every other public read here.
 */
export function readDealFilters(
  siteId: string,
  now: string,
  database: CustomShellDb = db
): Promise<DealFilters> {
  return cachedPublicDirectoryRead(
    siteId,
    "deal-filters",
    { now },
    async () => {
      const [counts, allCategories] = await Promise.all([
        // One row per category that has a live deal in it, counted by the
        // database. The deals themselves never travel: a site with a thousand
        // of them still answers with one row per category.
        database
          .select({
            categoryId: categoryRelationships.categoryId,
            dealCount: sql<number>`count(*)::int`,
          })
          .from(sitePromotions)
          .innerJoin(directoryListings, listingOfPromotion)
          .innerJoin(
            categoryRelationships,
            and(
              eq(categoryRelationships.workspaceId, siteId),
              eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
              eq(categoryRelationships.contentId, sitePromotions.listingId)
            )
          )
          .where(and(listedDealsOnSite(siteId), dealIsLiveAt(now)))
          .groupBy(categoryRelationships.categoryId),
        database
          .select({
            id: categories.id,
            name: categories.name,
            slug: categories.slug,
            parentId: categories.parentId,
          })
          .from(categories)
          .where(eq(categories.workspaceId, siteId))
          .orderBy(asc(categories.displayOrder), asc(categories.name)),
      ])

      const dealCounts = new Map(
        counts.map((row) => [row.categoryId, row.dealCount])
      )
      const counted = allCategories.map((row) => ({
        ...row,
        dealCount: dealCounts.get(row.id) ?? 0,
      }))
      return {
        categories: counted,
        groups: directoryFilterGroups(
          counted.map((row) => ({ ...row, listingCount: row.dealCount }))
        ),
      }
    }
  )
}

/**
 * One deal by its id, for a visitor reporting a problem on a page they
 * opened: only one a visitor could have read here, ended ones included, since
 * "it has ended" is one of the reasons. Null otherwise, never a refusal that
 * says a draft exists.
 */
export async function findReportableDeal(
  siteId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string; title: string } | null> {
  const [row] = await database
    .select({ id: sitePromotions.id, title: sitePromotions.title })
    .from(sitePromotions)
    .innerJoin(directoryListings, listingOfPromotion)
    .where(and(listedDealsOnSite(siteId), eq(sitePromotions.id, id)))
    .limit(1)
  return row ?? null
}

/** A newly published deal, for the email to its listing's followers. */
export type DealForFollowers = DealDays & {
  id: string
  listingId: string
  title: string
  headline: string
  slug: string
  times: DealTimes
  endedAt: Date | null
  publishedAt: Date
  /** The email says the deal is for members. */
  membersOnly: boolean
}

/** The most deals one read returns, so a flood waits its turn. */
const DEALS_FOR_FOLLOWERS = 200

/**
 * The deals first published after each listing's own moment, oldest first,
 * for the email to the listings' followers. Each listing has its own moment
 * so a quiet listing's old one never pulls in other listings' old deals.
 * Only deals a visitor could read. Whether each has ended is the caller's to
 * work out, by the site's clock. Not cached: the background pass asks, never
 * a visitor.
 */
export async function dealsPublishedSince(
  siteId: string,
  listings: { listingId: string; after: Date }[],
  database: CustomShellDb = db
): Promise<DealForFollowers[]> {
  if (listings.length === 0) return []
  const rows = await database
    .select({
      id: sitePromotions.id,
      listingId: sitePromotions.listingId,
      title: sitePromotions.title,
      headline: sitePromotions.headline,
      slug: sitePromotions.slug,
      startDate: sitePromotions.startDate,
      endDate: sitePromotions.endDate,
      times: sitePromotions.times,
      endedAt: sitePromotions.endedAt,
      publishedAt: sitePromotions.publishedAt,
      membersOnly: sitePromotions.membersOnly,
    })
    .from(sitePromotions)
    .innerJoin(directoryListings, listingOfPromotion)
    .where(
      and(
        listedDealsOnSite(siteId),
        or(
          ...listings.map(({ listingId, after }) =>
            and(
              eq(sitePromotions.listingId, listingId),
              gt(sitePromotions.publishedAt, after)
            )
          )
        )
      )
    )
    .orderBy(asc(sitePromotions.publishedAt), asc(sitePromotions.id))
    .limit(DEALS_FOR_FOLLOWERS)
  return rows.flatMap((row) =>
    // Every published deal has the date; the database holds that rule.
    row.publishedAt ? [{ ...withTimes(row), publishedAt: row.publishedAt }] : []
  )
}

/** A members-only deal not yet named in an email to the site's members. */
export type DealForMembers = DealForFollowers & { listingTitle: string }

/**
 * The live members-only deals the site's members have not been emailed
 * about, oldest first, and when they last were, for the one email a day
 * (`server/promotions/member-deal-mail.ts`). Only deals a visitor could read,
 * still on at `now`, the site's "2026-12-14T09:30". Not cached: the
 * background pass asks, never a visitor.
 */
export async function dealsForMembers(
  siteId: string,
  now: string,
  database: CustomShellDb = db
): Promise<{ deals: DealForMembers[]; lastMailedAt: Date | null }> {
  const [rows, [last]] = await Promise.all([
    database
      .select({
        id: sitePromotions.id,
        listingId: sitePromotions.listingId,
        listingTitle: directoryListings.title,
        title: sitePromotions.title,
        headline: sitePromotions.headline,
        slug: sitePromotions.slug,
        startDate: sitePromotions.startDate,
        endDate: sitePromotions.endDate,
        times: sitePromotions.times,
        endedAt: sitePromotions.endedAt,
        publishedAt: sitePromotions.publishedAt,
        membersOnly: sitePromotions.membersOnly,
      })
      .from(sitePromotions)
      .innerJoin(directoryListings, listingOfPromotion)
      .where(
        and(
          listedDealsOnSite(siteId),
          dealIsLiveAt(now),
          eq(sitePromotions.membersOnly, true),
          isNull(sitePromotions.membersMailedAt)
        )
      )
      .orderBy(asc(sitePromotions.publishedAt), asc(sitePromotions.id))
      .limit(DEALS_FOR_FOLLOWERS),
    database
      .select({ at: max(sitePromotions.membersMailedAt) })
      .from(sitePromotions)
      .where(eq(sitePromotions.workspaceId, siteId)),
  ])
  return {
    deals: rows.flatMap((row) =>
      row.publishedAt ? [{ ...withTimes(row), publishedAt: row.publishedAt }] : []
    ),
    lastMailedAt: last?.at ?? null,
  }
}
