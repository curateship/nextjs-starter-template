import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { PageWords } from "@/lib/directory/page-words"
import { pageWordsFor } from "@/server/directory/settings"

import { RECENT_REAL_ESTATE_KEPT } from "@/lib/real-estate/real-estate-browser-lists"
import { COMPARE_MOST, type ComparedRealEstate } from "@/lib/real-estate/real-estate-compare"
import { readRealEstatePageSearch, type RealEstatePageSearch } from "@/lib/real-estate/real-estate-page"
import { takesPostedProperties } from "@/server/real-estate/posting-site"
import { requireAppOrigin } from "@/server/auth/origin"
import { findCurrentUser } from "@/server/auth/security"
import { getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { readPageVisibility } from "@/server/content/pages"
import { visitorSite, type PublicSite, type VisitorSite } from "@/server/directory/public"
import { comparedRealEstate, recentRealEstateCards } from "@/server/real-estate/browser-lists"
import {
  realEstateAccessFor,
  readOpenRealEstate,
  readPublicRealEstate,
  type OpenRealEstate,
  type PublicRealEstate,
  type PublicRealEstateCard,
  type PublicRealEstatePage,
  type RealEstateFilterChoices,
  type RealEstateMap,
} from "@/server/real-estate/public"
import {
  realEstateSidePages,
  readSoldRealEstate,
  readTypicalPrices,
  type SoldRealEstateCard,
  type SoldRealEstatePage,
  type TypicalPriceLine,
  type TypicalPricesPage,
} from "@/server/real-estate/public-lists"
import { keepRealEstateUp, readKeepLink, type KeepLink } from "@/server/real-estate/upkeep"

export type {
  KeepLink,
  OpenRealEstate,
  PublicRealEstate,
  PublicRealEstateCard,
  PublicRealEstatePage,
  RealEstateFilterChoices,
  RealEstateMap,
  SoldRealEstateCard,
  SoldRealEstatePage,
  TypicalPriceLine,
  TypicalPricesPage,
}

/** The Real estate page, whether it shows its Post a property button, and which pages beside it hold anything. */
export type OpenRealEstatePage = OpenRealEstate & {
  takesPosts: boolean
  /** The page's title and the line under it. */
  words: PageWords
  sidePages: { sold: boolean; prices: boolean }
  /** The open house calendar's address, or null while the page is members-only: a calendar app is never signed in. */
  openHousesFeedUrl: string | null
}

/**
 * A visitor's doors to a site's properties (task real-estate/01, Parts 1 to
 * 8). All work with no account, and each is written down in
 * `src/app/open-endpoints.ts` with its reason.
 *
 * The two reads check the Real estate page's own switch before reading
 * anything. A switched-off Real estate page, or a members-only one asked for
 * by somebody signed out, answers the same as a page that does not exist.
 */

async function siteWithRealEstate(): Promise<VisitorSite | null> {
  const site = await visitorSite()
  if (!site) return null
  const access = await realEstateAccessFor(site.id, async () => Boolean(await findCurrentUser().catch(() => null)))
  return access ? site : null
}

/** Whatever the address held. The handler reads it again with the route's own rule. */
const searchInput = z.record(z.string().max(40), z.union([z.string().max(2_000), z.number()]))

const readRealEstatePageFn = createServerFn({ method: "GET" })
  .inputValidator(searchInput)
  .handler(async ({ data }): Promise<OpenRealEstatePage | null> => {
    const site = await siteWithRealEstate()
    if (!site) return null
    // Read again with the route's rule, because anyone can call this with any text.
    const [page, takesPosts, sidePages, visibility, words] = await Promise.all([
      readOpenRealEstate(site, readRealEstatePageSearch(data)),
      takesPostedProperties(site.id),
      realEstateSidePages(site),
      readPageVisibility(site.id, "/real-estate"),
      pageWordsFor(site, "real-estate"),
    ])
    const openHousesFeedUrl = visibility === "everyone" ? `${site.url}/real-estate/open-houses.ics` : null
    return { ...page, words, takesPosts, sidePages, openHousesFeedUrl }
  })

/** One page of one tab of the visited site's active properties, or null if the Real estate page is closed. */
export function loadOpenRealEstate(input: RealEstatePageSearch) {
  // Only what the address may hold is sent, with nothing left undefined.
  return readRealEstatePageFn({ data: { ...readRealEstatePageSearch(input) } })
}

/** One property's page, with what its forms need to check that a person sent them. */
export type RealEstatePageForVisitor = PublicRealEstatePage & {
  /** Null once the property is no longer up: its page has no forms. */
  humanCheckSiteKey: string | null
}

const readRealEstateFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(160) }))
  .handler(async ({ data }): Promise<RealEstatePageForVisitor | null> => {
    const site = await siteWithRealEstate()
    const page = site ? await readPublicRealEstate(site, data.slug) : null
    return page ? { ...page, humanCheckSiteKey: page.state === "active" ? getHumanCheckSiteKey() : null } : null
  })

/** One property by its address, or null if there is not one. */
export function loadPublicRealEstate(slug: string) {
  return readRealEstateFn({ data: { slug } })
}

const readSoldFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ page: z.number().int().min(1).max(10_000).optional() }))
  .handler(async ({ data }): Promise<SoldRealEstatePage | null> => {
    const site = await siteWithRealEstate()
    return site ? readSoldRealEstate(site, data.page ?? 1) : null
  })

/** One page of the properties shown as sold or rented in the last 12 months, or null if Real estate is closed. */
export function loadSoldRealEstate(page?: number) {
  return readSoldFn({ data: { page } })
}

const readPricesFn = createServerFn({ method: "GET" }).handler(async (): Promise<TypicalPricesPage | null> => {
  const site = await siteWithRealEstate()
  return site ? readTypicalPrices(site) : null
})

/** The typical asking price and rent for each neighbourhood and kind, or null if Real estate is closed. */
export function loadTypicalPrices() {
  return readPricesFn()
}

const readRecentFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ ids: z.array(z.string().max(36)).max(RECENT_REAL_ESTATE_KEPT) }))
  .handler(async ({ data }): Promise<PublicRealEstateCard[]> => {
    // The page around the row asked already, but this door can be knocked on
    // without it. A closed Real estate page hands back no cards.
    const site = data.ids.length ? await siteWithRealEstate() : null
    return site ? recentRealEstateCards(site.id, data.ids) : []
  })

/** Fresh cards for the properties this browser opened last. One that is no longer up is left out. */
export function loadRecentRealEstate(ids: string[]) {
  return readRecentFn({ data: { ids } })
}

/** The Compare page: the site it is on, and the properties asked for. */
export type ComparedRealEstatePage = { site: PublicSite; properties: ComparedRealEstate[] }

const readComparedFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ ids: z.array(z.string().max(36)).max(COMPARE_MOST) }))
  .handler(async ({ data }): Promise<ComparedRealEstatePage | null> => {
    const site = await siteWithRealEstate()
    if (!site) return null
    return { site: { name: site.name, url: site.url }, properties: await comparedRealEstate(site.id, data.ids) }
  })

/**
 * The properties ticked to compare, side by side, or null if Real estate is
 * closed. An ended one stays and says so. The page is first asked for with no
 * ids, because only the browser knows what was ticked.
 */
export function loadComparedRealEstate(ids: string[]) {
  return readComparedFn({ data: { ids } })
}

const keepInput = z.object({ p: z.string().min(1).max(36), t: z.string().min(1).max(200) })

const USED: KeepLink = { state: "used" }

const readKeepLinkFn = createServerFn({ method: "GET" })
  .inputValidator(keepInput)
  .handler(async ({ data }): Promise<KeepLink> => {
    const site = await visitorSite()
    return site ? readKeepLink(site.id, data.p, data.t) : USED
  })

/** What the reminder email's link may still do. Reading it changes nothing. */
export function loadKeepLink(input: { p: string; t: string }) {
  return readKeepLinkFn({ data: input })
}

const keepUpFn = createServerFn({ method: "POST" })
  .inputValidator(keepInput)
  .handler(async ({ data }): Promise<KeepLink> => {
    // Guarded by hand because there is no guard for "anybody, but only from
    // our own pages". This is the same check every `adminPost` runs.
    requireAppOrigin()
    const site = await visitorSite()
    return site ? keepRealEstateUp(site.id, data.p, data.t) : USED
  })

/** The Keep it up page's one button. */
export function keepPropertyUp(input: { p: string; t: string }) {
  return keepUpFn({ data: input })
}
