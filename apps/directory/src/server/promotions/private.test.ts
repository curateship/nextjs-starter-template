import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { PGlite } from "@electric-sql/pglite"
import { and, eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { slugFromTitle } from "@/lib/directory/slugs"
import { createCategory } from "@/server/directory/categories"
import { setContentCategories } from "@/server/directory/content-categories"
import { createListing, updateListing } from "@/server/directory/listings"
import {
  directoryListings,
  LISTING_CONTENT_TYPE,
} from "@/server/directory/schema"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import {
  createPromotion,
  type PromotionInput,
} from "@/server/promotions/promotions"
import * as publicReads from "@/server/promotions/public"
import { sitePromotions } from "@/server/promotions/schema"
import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/**
 * A draft deal, and a deal at a draft listing, never reach a visitor. The old
 * Directory app let each events list check for itself, and all but one
 * forgot, so these tests fail the moment a new public read of deals is added
 * without being proven to leave both out.
 */

let client: PGlite
let database: TestDatabase
let site: VisitorSite
let listed: string
let hidden: string[]
/** Both listings: the published one and the draft one. */
let listingIds: string[]
/** Every deal made, by id, so a read by id can be checked by address. */
let madeDeals: { id: string; slug: string }[]

const today = "2026-10-05"
// 3 PM that day, the site's wall clock.
const now = `${today}T15:00`

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  const alpha = await insertWorkspace(database, { name: "Alpha" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.com" }
  const userId = (await insertUser(database)).id

  const open = await createListing(site.id, { title: "43 Down" }, database)
  await updateListing(site.id, open.id, { status: "published" }, database)
  const closed = await createListing(site.id, { title: "Not open yet" }, database)

  madeDeals = []
  const make = async (
    title: string,
    listingId: string,
    status: PromotionInput["status"]
  ) => {
    const made = await createPromotion(
        site.id,
        userId,
        {
          title,
          listingId,
          description: "",
          coverImage: "",
          code: "",
          smallPrint: "",
          dealType: "other",
          amount: "",
          // Its own address, so a read that returns headlines can be checked
          // the same way as one that returns addresses.
          headline: slugFromTitle(title),
          status,
          startDate: today,
          endDate: null,
        },
        database
      )
    madeDeals.push({ id: made.id, slug: made.slug })
    return made.slug
  }

  listingIds = [open.id, closed.id]
  listed = await make("Open deal", open.id, "published")
  hidden = [
    await make("Draft deal", open.id, "draft"),
    await make("At a draft listing", closed.id, "published"),
  ]
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

type PublicRead = keyof typeof publicReads

/**
 * Every function `public.ts` exports. A read returns the addresses it would
 * show a visitor. Anything else says why it shows no deals. A new export that
 * is missing here fails the type check and the first test below.
 */
const everyPublicRead: Record<
  PublicRead,
  (() => Promise<string[]>) | { notADealRead: string }
> = {
  readDeals: async () =>
    (await publicReads.readDeals(site, 1, now, database)).deals.map(
      (deal) => deal.slug
    ),
  readPublicDeal: async () => {
    const found: string[] = []
    for (const slug of [listed, ...hidden]) {
      const page = await publicReads.readPublicDeal(site, slug, database)
      if (page) found.push(page.deal.slug)
    }
    return found
  },
  // The forward from an old address asks this, so it must refuse exactly the
  // deals the deal's own page refuses.
  dealPagesThatExist: () => publicReads.dealPagesThatExist(site.id, [listed, ...hidden], database),
  openDealsByName: async () =>
    (await publicReads.openDealsByName(site.id, "deal", 20, database)).map((deal) => deal.path.replace("/deals/", "")),
  readListingDeals: async () =>
    (
      await Promise.all(
        listingIds.map((id) =>
          publicReads.readListingDeals(site, id, now, database)
        )
      )
    )
      .flat()
      .map((deal) => deal.slug),
  dealHeadlinesFor: async () => [
    ...(
      await publicReads.dealHeadlinesFor(site.id, listingIds, now, database)
    ).values(),
  ],
  siteHasDeals: { notADealRead: "Says yes or no, through the same filter." },
  dealsRunningAt: async () =>
    (await publicReads.dealsRunningAt(site.id, listingIds, now, database)).map((deal) => deal.slug),
  readNewestDeals: async () =>
    (await publicReads.readNewestDeals(site, now, { limit: 12 }, database)).map(
      (deal) => deal.slug
    ),
  findReportableDeal: async () => {
    const found: string[] = []
    for (const deal of madeDeals) {
      if (await publicReads.findReportableDeal(site.id, deal.id, database)) {
        found.push(deal.slug)
      }
    }
    return found
  },
  dealsPublishedSince: async () =>
    (
      await publicReads.dealsPublishedSince(
        site.id,
        listingIds.map((listingId) => ({
          listingId,
          after: new Date("2000-01-01T00:00:00Z"),
        })),
        database
      )
    ).map((deal) => deal.slug),
  // Every deal kept for members first, so only the hiding rules can leave
  // one out.
  dealsForMembers: async () => {
    await database.update(sitePromotions).set({ membersOnly: true })
    return (await publicReads.dealsForMembers(site.id, now, database)).deals.map(
      (deal) => deal.slug
    )
  },
  dealsAccessFor: { notADealRead: "Reads the Deals page's switch." },
  listedDealsOnSite: { notADealRead: "The filter itself, which every read here goes through." },
  dealIsLiveAt: { notADealRead: "The rule for a deal that is still on. It names no deal." },
  listingHasDealOn: {
    notADealRead:
      "Returns a condition on a listing, not deals. Proven on its own below.",
  },
  readDealFilters: {
    notADealRead: "Lists categories, not deals. Proven on its own below.",
  },
  readDealWhenCounts: {
    notADealRead: "Counts deals rather than naming them. Proven on its own below.",
  },
}

describe("hidden deals", () => {
  it("names every function public.ts exports", () => {
    const exported = Object.entries(publicReads)
      .filter(([, value]) => typeof value === "function")
      .map(([name]) => name)
      .sort()
    expect(Object.keys(everyPublicRead).sort()).toEqual(exported)
  })

  for (const [name, read] of Object.entries(everyPublicRead)) {
    if (typeof read !== "function") continue
    it(`are left out of ${name}`, async () => {
      const shown = await read()
      // The open deal proves the read found something to leave out from.
      expect(shown).toContain(listed)
      for (const slug of hidden) expect(shown).not.toContain(slug)
    })
  }
})

describe("the map's Deals only switch", () => {
  /** The listings the switch would keep, which is what draws a deal marker. */
  const listingsWithADealOn = async () => {
    const rows = await database
      .select({ id: directoryListings.id })
      .from(directoryListings)
      .where(
        and(
          eq(directoryListings.workspaceId, site.id),
          publicReads.listingHasDealOn(site.id, now, database)
        )
      )
    return rows.map((row) => row.id)
  }

  it("keeps the listing whose deal is published and live", async () => {
    const [open] = listingIds as [string, string]
    expect(await listingsWithADealOn()).toEqual([open])
  })

  it("never keeps a draft listing whose own deal is published", async () => {
    const [, closed] = listingIds as [string, string]
    expect(await listingsWithADealOn()).not.toContain(closed)
  })

  it("never keeps a listing whose only deal has not started", async () => {
    const [open] = listingIds as [string, string]
    // The same clock, the day before every deal here begins.
    const theDayBefore = "2026-10-04T15:00"
    const rows = await database
      .select({ id: directoryListings.id })
      .from(directoryListings)
      .where(
        and(
          eq(directoryListings.workspaceId, site.id),
          publicReads.listingHasDealOn(site.id, theDayBefore, database)
        )
      )
    expect(rows.map((row) => row.id)).not.toContain(open)
  })
})

describe("the Deals page's filter buttons", () => {
  it("never offer a category whose only deals are hidden", async () => {
    const [open, closed] = listingIds as [string, string]
    const food = await createCategory(site.id, { name: "Food" }, database)
    const secret = await createCategory(site.id, { name: "Secret" }, database)
    await setContentCategories(site.id, LISTING_CONTENT_TYPE, open, [food.id], database)
    await setContentCategories(site.id, LISTING_CONTENT_TYPE, closed, [secret.id], database)
    const filters = await publicReads.readDealFilters(site.id, now, database)
    expect(
      filters.categories
        .filter((row) => row.dealCount > 0)
        .map((row) => row.slug)
    ).toEqual([food.slug])
  })

  it("counts no deal a visitor may not see", async () => {
    const counts = await publicReads.readDealWhenCounts(
      site,
      now,
      database
    )
    // One open deal is live here; every hidden one is left out of the total.
    expect(counts.anyTime).toBe(1)
  })
})

describe("the promotions table", () => {
  /**
   * Only these files may read the table. A read written anywhere else would
   * skip the one filter in `public.ts`, so it has to live there instead.
   */
  const allowed = [
    "server/directory/featured.ts", // Featured deals: the admin's placements, an owner's own deal, and the Deals page's order through the one filter.
    "server/directory/listings-dashboard.ts", // Admin: the dashboard's deal counts and names.
    "server/directory/reports.ts", // Admin: the reports queue names each deal.
    "server/newsletters/sources/deals.ts", // A newsletter's deals, through the one filter, with members-only ones left out.
    "server/newsletters/test-newsletters.ts", // The deals the Newsletters tests make.
    "server/promotions/claims.ts", // One deal's claim box, under a lock, found by its id.
    "server/promotions/member-deal-mail.ts", // Stamps members-only deals once their email is claimed; the deals it names come from public.ts.
    "server/promotions/owner-requests.ts", // An owner's own deals, and the queue's live wording.
    "server/promotions/promotions.ts", // Admin → Promotions, which shows everything.
    "server/promotions/public.ts", // Every public read, through the one filter.
    "server/promotions/schema.ts",
  ]

  it("is read only by the admin, the owners' requests and the public reads", () => {
    const root = path.resolve(__dirname, "../..")
    const readers = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) =>
        /\bsitePromotions\b/.test(readFileSync(path.join(root, file), "utf8"))
      )
      .map((file) => file.split(path.sep).join("/"))
      .sort()
    expect(readers).toEqual(allowed)
  })
})
