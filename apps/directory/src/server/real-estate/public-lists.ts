import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"

import { wallClockAt } from "@/lib/events/event-time"
import { DIRECTORY_SUGGESTION_MIN_LENGTH } from "@/lib/directory/public-search"
import { searchSnippet, siteSearchPattern, type SiteSearchResult } from "@/lib/pages/site-search"
import { dayText, DEALS, priceText, type Deal } from "@/lib/real-estate/real-estate-fields"
import { REAL_ESTATE_PAGE_SIZE } from "@/lib/real-estate/real-estate-page"
import type { SitemapChunkFile, SitemapEntry } from "@/server/app-options"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import type { PublicSite, VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { categories } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { numberedSitemapChunk, numberedSitemapFiles, type NumberedSitemapSource } from "@/server/directory/sitemap"
import { listRealEstateKinds } from "@/server/real-estate/kinds"
import { isAProperty } from "@/server/real-estate/lister"
import { siteNeighbourhoods } from "@/server/real-estate/neighbourhoods"
import { cardOf, type PublicRealEstateCard } from "@/server/real-estate/public"
import { activeRealEstateOnSite, realEstateMatching } from "@/server/real-estate/public-filters"
import { readRealEstate } from "@/server/real-estate/real-estate"
import { tagOpenHouses } from "@/server/real-estate/times"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * Every place a site's properties show beyond the Real estate page itself
 * (task real-estate/01, Parts 20 to 24): the site's search, the search box,
 * the sitemap, the feed, the home page's row, a listing's box, the Recently
 * sold page and the Typical prices page.
 *
 * Search, the sitemap and the feed are read by nobody signed in, so they hold
 * properties only while anyone at all may read the Real estate page.
 */

const minuteOf = (at: Date) => Math.floor(at.getTime() / 60_000)
const DAY_MS = 24 * 60 * 60 * 1000

/** How long a sold or rented property stays on the Recently sold page, and how far back typical prices look. */
const RECENT_DAYS = 365

async function realEstateIsPublic(siteId: string, database: CustomShellDb = db): Promise<boolean> {
  return (await readPageVisibility(siteId, "/real-estate", database)) === "everyone"
}

// ---------------------------------------------------------------------------
// Search, the sitemap and the feed (Part 20)
// ---------------------------------------------------------------------------

/** Active properties for the site's own search page. A hidden address never matches on its street number. */
export async function realEstateSearchResults(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<SiteSearchResult[]> {
  const query = rawQuery.trim()
  if (!query || limit < 1 || !(await realEstateIsPublic(siteId, database))) return []
  const pattern = siteSearchPattern(query)
  const rows = await readRealEstate(
    and(
      activeRealEstateOnSite(siteId, at),
      or(realEstateMatching(siteId, { q: query }, at), ilike(siteRealEstate.description, pattern))
    ),
    database,
    { order: [desc(ilike(siteRealEstate.title, pattern)), desc(siteRealEstate.listedAt)], limit }
  )
  return rows.map((row) => ({
    type: "Property",
    title: `${row.title}, ${priceText(row)}`,
    snippet: searchSnippet(row.description, query),
    path: `/real-estate/${row.slug}`,
  }))
}

/** The active properties the search box offers as somebody types, each named with its price. */
export async function readRealEstateSuggestions(
  siteId: string,
  rawQuery: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ title: string; slug: string }[]> {
  const query = rawQuery.trim()
  if (query.length < DIRECTORY_SUGGESTION_MIN_LENGTH || !(await realEstateIsPublic(siteId, database))) return []
  const rows = await readRealEstate(realEstateMatching(siteId, { q: query }, at), database, {
    order: [desc(ilike(siteRealEstate.title, siteSearchPattern(query))), desc(siteRealEstate.listedAt)],
    limit,
  })
  return rows.map((row) => ({ title: `${row.title}, ${priceText(row)}`, slug: row.slug }))
}

async function sitemapSource(siteId: string, database: CustomShellDb, at: Date) {
  const open = await realEstateIsPublic(siteId, database)
  const source: NumberedSitemapSource = {
    table: siteRealEstate,
    where: open ? activeRealEstateOnSite(siteId, at) : sql`false`,
    order: [siteRealEstate.createdAt, siteRealEstate.id],
    slug: siteRealEstate.slug,
    updatedAt: siteRealEstate.updatedAt,
    folder: "/real-estate-sitemaps",
    pagePath: (slug) => `/real-estate/${slug}`,
  }
  // The minute is part of the key, so an ended property leaves the sitemap at once.
  return { source, key: { open, minute: minuteOf(at) } }
}

/** The numbered files this site's active properties come in, for the sitemap index. */
export async function realEstateSitemapFiles(
  siteId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<readonly SitemapChunkFile[]> {
  const { source, key } = await sitemapSource(siteId, database, at)
  return cachedPublicDirectoryRead(siteId, "real-estate-sitemap-files", key, () => numberedSitemapFiles(source, database))
}

/** One numbered file's property addresses, or null when that file does not exist. */
export async function realEstateSitemapFile(
  siteId: string,
  chunk: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<readonly SitemapEntry[] | null> {
  const { source, key } = await sitemapSource(siteId, database, at)
  return cachedPublicDirectoryRead(siteId, "real-estate-sitemap-file", { ...key, chunk }, () =>
    numberedSitemapChunk(source, chunk, database)
  )
}

/**
 * The neighbourhood pages that hold a property right now (Part 18). A
 * neighbourhood with none is left out, so a search engine is never sent to an
 * empty page.
 */
export async function realEstateNeighbourhoodSitemapEntries(
  siteId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<SitemapEntry[]> {
  if (!(await realEstateIsPublic(siteId, database))) return []
  const known = await siteNeighbourhoods(siteId, database)
  if (!known.length) return []
  const rows = await database
    .select({ slug: categories.slug, updatedAt: sql<Date>`max(${siteRealEstate.updatedAt})` })
    .from(siteRealEstate)
    .innerJoin(categories, eq(categories.id, siteRealEstate.neighbourhoodId))
    .where(and(activeRealEstateOnSite(siteId, at), inArray(siteRealEstate.neighbourhoodId, known.map((each) => each.id))))
    .groupBy(categories.slug)
  return rows.map((row) => ({ path: `/real-estate/neighbourhood/${row.slug}`, updatedAt: new Date(row.updatedAt) }))
}

/** The newest active properties for the feed, by the day each went up. */
export async function newestRealEstateForFeed(
  siteId: string,
  limit: number,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ title: string; slug: string; listedAt: Date; kind: string | null; description: string }[]> {
  if (!(await realEstateIsPublic(siteId, database))) return []
  const rows = await readRealEstate(activeRealEstateOnSite(siteId, at), database, {
    order: [desc(siteRealEstate.listedAt)],
    limit,
  })
  return rows.map((row) => ({
    title: `${row.title}, ${priceText(row)}`,
    slug: row.slug,
    listedAt: row.listedAt!,
    kind: row.kind?.name ?? null,
    description: row.description,
  }))
}

// ---------------------------------------------------------------------------
// The home page's row and a listing's box (Parts 21 and 22)
// ---------------------------------------------------------------------------

/** The newest active properties that fit, as cards. A row that finds none is left off the page by its caller. */
export async function newestRealEstateCards(
  siteId: string,
  options: { deal?: Deal; kindId?: string | null; neighbourhoodId?: string | null; listingId?: string; limit: number },
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ cards: PublicRealEstateCard[]; total: number }> {
  const where = realEstateMatching(
    siteId,
    {
      deal: options.deal,
      kindId: options.kindId ?? undefined,
      neighbourhoodId: options.neighbourhoodId ?? undefined,
      listingId: options.listingId,
    },
    at
  )
  const [rows, [counted]] = await Promise.all([
    readRealEstate(where, database, { order: [desc(siteRealEstate.listedAt)], limit: options.limit }),
    database.select({ total: sql<number>`count(*)::int` }).from(siteRealEstate).where(where),
  ])
  const cards = await tagOpenHouses(
    siteId,
    rows.map((row) => cardOf(row, at)),
    database,
    at
  )
  return { cards, total: counted?.total ?? 0 }
}

// ---------------------------------------------------------------------------
// Recently sold (Part 23)
// ---------------------------------------------------------------------------

/**
 * Which of the two pages beside the list hold anything, so the Real estate
 * page links only to one worth opening. Both come from the pages' own cached
 * reads.
 */
export async function realEstateSidePages(
  site: VisitorSite,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<{ sold: boolean; prices: boolean }> {
  const [sold, prices] = await Promise.all([readSoldRealEstate(site, 1, database, at), readTypicalPrices(site, database, at)])
  return { sold: sold.total > 0, prices: DEALS.some((deal) => prices.lines[deal].length > 0) }
}

/** One sold or rented property on the Recently sold page. It never carries a price. */
export type SoldRealEstateCard = {
  slug: string
  title: string
  /** "Sold Jan 4, 2027" or "Rented Jan 4, 2027". */
  line: string
  neighbourhood: string
  image: string
  building: boolean
}

export type SoldRealEstatePage = {
  site: PublicSite
  properties: SoldRealEstateCard[]
  total: number
  page: number
  pageSize: number
}

/**
 * Properties marked sold or rented with "Show it as Sold on the site" ticked,
 * newest first, for 12 months. No price leaves the server, whatever each sold
 * or rented for.
 */
export async function readSoldRealEstate(
  site: VisitorSite,
  page = 1,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<SoldRealEstatePage> {
  const found = await cachedPublicDirectoryRead(site.id, "sold-real-estate", { page, minute: minuteOf(at) }, async () => {
    const where = and(
      eq(siteRealEstate.workspaceId, site.id),
      isAProperty,
      eq(siteRealEstate.status, "ended"),
      eq(siteRealEstate.showAsEnded, true),
      inArray(siteRealEstate.endReason, ["sold", "rented"]),
      sql`${siteRealEstate.endedAt} > ${new Date(at.getTime() - RECENT_DAYS * DAY_MS).toISOString()}::timestamptz`
    )
    const [rows, [counted], timeZone] = await Promise.all([
      readRealEstate(where, database, {
        order: [desc(siteRealEstate.endedAt)],
        limit: REAL_ESTATE_PAGE_SIZE,
        offset: (page - 1) * REAL_ESTATE_PAGE_SIZE,
      }),
      database.select({ total: sql<number>`count(*)::int` }).from(siteRealEstate).where(where),
      siteTimeZone(site.id, database),
    ])
    const cards: SoldRealEstateCard[] = rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      line: `${row.endReason === "rented" ? "Rented" : "Sold"} ${dayText(wallClockAt(timeZone, row.endedAt!).slice(0, 10))}`,
      neighbourhood: row.neighbourhood?.name ?? "",
      image: row.featuredImage || row.gallery[0] || "",
      building: row.units.length > 0,
    }))
    return { cards, total: counted?.total ?? 0 }
  })
  return {
    site: { name: site.name, url: site.url },
    properties: found.cards,
    total: found.total,
    page,
    pageSize: REAL_ESTATE_PAGE_SIZE,
  }
}

// ---------------------------------------------------------------------------
// Typical prices by area (Part 24)
// ---------------------------------------------------------------------------

/** A line with fewer properties than this is left out, so one home never stands for an area. */
const TYPICAL_PRICE_LEAST = 5

export type TypicalPriceLine = {
  /** The neighbourhood's name, or "Other areas" for properties with none. */
  neighbourhood: string
  /** The neighbourhood's page, when it has one. */
  neighbourhoodSlug: string | null
  /** The kind's name, or "Other kinds". */
  kind: string
  /** "$899,000" or "$2,400 a month": the middle asking price of the properties counted. */
  typical: string
  count: number
}

export type TypicalPricesPage = {
  site: PublicSite
  /** For sale first, each tab's lines by neighbourhood and then kind. */
  lines: Record<Deal, TypicalPriceLine[]>
}

/**
 * The typical asking price and the typical monthly rent for each
 * neighbourhood and kind. It counts properties that are up, and ones that
 * ended in the last 12 months unless an admin took them down. The typical
 * price is the middle one, not the average, so one mansion cannot move it.
 * Each unit of a building counts once, rented or not, and the building itself
 * does not.
 */
export async function readTypicalPrices(
  site: VisitorSite,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<TypicalPricesPage> {
  const lines = await cachedPublicDirectoryRead(site.id, "real-estate-prices", { hour: Math.floor(at.getTime() / 3_600_000) }, async () => {
    const now = at.toISOString()
    const since = new Date(at.getTime() - RECENT_DAYS * DAY_MS).toISOString()
    // Written by hand with its own short names, so no column can lose its table.
    const counted = sql`
      p.workspace_id = ${site.id}
      and p.changes_property_id is null
      and (
        (p.status = 'active' and p.ends_at > ${now}::timestamptz)
        or (p.status = 'ended' and p.end_reason <> 'admin' and p.ended_at > ${since}::timestamptz)
      )`
    const [result, kinds, neighbourhoods] = await Promise.all([
      database.execute(sql`
        with priced as (
          select p.neighbourhood_id, p.kind_id, p.deal, p.price_cents as cents
          from real_estate_properties p
          where ${counted}
            and p.price_cents is not null
            and not exists (select 1 from real_estate_units u where u.property_id = p.id)
          union all
          select p.neighbourhood_id, p.kind_id, 'rent', u.rent_cents
          from real_estate_units u
          join real_estate_properties p on p.id = u.property_id
          where ${counted}
        )
        select
          neighbourhood_id as "neighbourhoodId",
          kind_id as "kindId",
          deal,
          count(*)::int as "count",
          percentile_cont(0.5) within group (order by cents) as "typical"
        from priced
        group by 1, 2, 3
        having count(*) >= ${TYPICAL_PRICE_LEAST}
      `),
      listRealEstateKinds(site.id, database),
      siteNeighbourhoods(site.id, database),
    ])
    const rows = result.rows as { neighbourhoodId: string | null; kindId: string | null; deal: string; count: number; typical: number | string }[]
    const out = Object.fromEntries(DEALS.map((deal) => [deal, [] as TypicalPriceLine[]])) as Record<Deal, TypicalPriceLine[]>
    for (const row of rows) {
      const deal = DEALS.find((each) => each === row.deal)
      if (!deal) continue
      const area = neighbourhoods.find((each) => each.id === row.neighbourhoodId) ?? null
      out[deal].push({
        neighbourhood: area?.name ?? "Other areas",
        neighbourhoodSlug: area?.slug ?? null,
        kind: kinds.find((each) => each.id === row.kindId)?.name ?? "Other kinds",
        typical: priceText({ deal, priceCents: Math.round(Number(row.typical)) }),
        count: row.count,
      })
    }
    // Named areas first by name, "Other areas" last, and within one area by kind.
    for (const deal of DEALS) {
      out[deal].sort(
        (a, b) =>
          Number(a.neighbourhoodSlug === null) - Number(b.neighbourhoodSlug === null) ||
          a.neighbourhood.localeCompare(b.neighbourhood) ||
          a.kind.localeCompare(b.kind)
      )
    }
    return out
  })
  return { site: { name: site.name, url: site.url }, lines }
}
