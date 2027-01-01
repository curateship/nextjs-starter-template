import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { createListing, updateListing } from "@/server/directory/listings"
import { listingRecordFacts, listingsOverview, listingsSectionCounts } from "@/server/directory/listings-dashboard"
import { saveFeaturedPlan } from "@/server/directory/featured"
import { listingNeeds, listingRequest } from "@/server/directory/listing-requests"
import { createListingType } from "@/server/directory/listing-types"
import { outreachListings } from "@/server/directory/outreach"
import {
  directoryClaims,
  directoryFeaturedEntitlements,
  directoryListingReports,
  directorySubmissions,
} from "@/server/directory/schema"
import { promotionRequests } from "@/server/promotions/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * What the Listings dashboard reads: every row's count, what waits on an admin
 * with the oldest first, Overview's numbers, and the open listing's own lines.
 */

let client: PGlite
let database: TestDatabase
let site: string

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  site = (await insertWorkspace(database)).id
})

afterEach(async () => {
  await client.close()
})

const DAY = 24 * 60 * 60 * 1000

async function waitingSubmission(name: string, daysAgo: number) {
  const at = new Date(Date.now() - daysAgo * DAY)
  await database.insert(directorySubmissions).values({
    id: uuid(),
    workspaceId: site,
    businessName: name,
    contactEmail: "someone@example.test",
    categoryIds: [],
    status: "pending_review",
    createdAt: at,
    updatedAt: at,
  })
}

describe("the counts and Needs you", () => {
  it("counts every listing but only the waiting queue records", async () => {
    const live = await createListing(site, { title: "Open Place" }, database)
    await updateListing(site, live.id, { status: "published" }, database)
    await createListing(site, { title: "Draft Place" }, database)
    await waitingSubmission("Waiting Cafe", 1)
    const at = new Date()
    await database.insert(directorySubmissions).values({
      id: uuid(),
      workspaceId: site,
      businessName: "Already Rejected",
      contactEmail: "someone@example.test",
      categoryIds: [],
      status: "rejected",
      createdAt: at,
      updatedAt: at,
    })

    const counts = await listingsSectionCounts(site, database)
    expect(counts.listings).toBe(2)
    expect(counts.submissions).toBe(1)
    expect(counts.types).toBe(0)
    await createListingType(site, { name: "Restaurant", color: "red" }, database)
    expect((await listingsSectionCounts(site, database)).types).toBe(1)
    expect(counts.claims).toBe(0)
  })

  it("lists the oldest waiting records first, every kind together", async () => {
    await waitingSubmission("Newer Cafe", 1)
    await waitingSubmission("Older Cafe", 9)
    const listing = await createListing(site, { title: "Reported Diner" }, database)
    const reportedAt = new Date(Date.now() - 4 * DAY)
    await database.insert(directoryListingReports).values({
      id: uuid(),
      workspaceId: site,
      listingId: listing.id,
      reason: "wrong_hours",
      status: "open",
      createdAt: reportedAt,
      updatedAt: reportedAt,
    })

    // Another site's never joins them.
    const other = (await insertWorkspace(database, { name: "Beta" })).id
    const read = async (options?: Parameters<typeof listingNeeds>[1], on = site) => {
      const { needs, total } = await listingNeeds(on, options, database)
      return { total, rows: needs.map((row) => [row.kind, row.name]) }
    }
    const [older, reported, newer] = [
      ["submissions", "Older Cafe"],
      ["reports", "Reported Diner"],
      ["submissions", "Newer Cafe"],
    ]
    expect(await read()).toEqual({ total: 3, rows: [older, reported, newer] })
    expect((await listingsSectionCounts(site, database)).needs).toBe(3)
    // Overview's first card is the same number, with the day the oldest was sent.
    const overview = await listingsOverview(site, database)
    expect(overview.waiting).toBe(3)
    expect(overview.oldestWaiting!.getTime()).toBeLessThan(Date.now() - 8 * DAY)
    expect(await listingsOverview(other, database)).toMatchObject({ waiting: 0, oldestWaiting: null, viewsThisWeek: 0 })
    expect(await read({}, other)).toEqual({ total: 0, rows: [] })

    // Searched, sorted and paged by the database, and each one read by its id on its own site only.
    expect(await read({ search: "cafe", sort: "name", direction: "asc" })).toEqual({ total: 2, rows: [newer, older] })
    expect(await read({ limit: 1, offset: 1 })).toEqual({ total: 3, rows: [reported] })
    const [first] = (await listingNeeds(site, {}, database)).needs
    expect(await listingRequest(site, first!.id, undefined, database)).toMatchObject({ kind: "submissions", row: { businessName: "Older Cafe" } })
    expect(await listingRequest(site, first!.id, "claims", database)).toBeNull()
    expect(await listingRequest(other, first!.id, undefined, database)).toBeNull()
  })
})

describe("the deal rows", () => {
  it("counts every deal, only the owners' requests waiting, and puts those in Needs you", async () => {
    const listing = await createListing(site, { title: "Café Luna" }, database)
    const request = (status: string, daysAgo: number) => {
      const at = new Date(Date.now() - daysAgo * DAY)
      return database.insert(promotionRequests).values({
        id: uuid(),
        workspaceId: site,
        listingId: listing.id,
        kind: "new",
        status,
        title: `Deal ${status}`,
        startDate: "2026-11-01",
        dealType: "other",
        headline: "Free cookie",
        createdAt: at,
        updatedAt: at,
      })
    }
    await request("pending", 5)
    await request("rejected", 6)

    const counts = await listingsSectionCounts(site, database)
    expect(counts.dealRequests).toBe(1)
    expect(counts.promotions).toBe(0)
    const needs = await listingNeeds(site, {}, database)
    expect(needs.needs.map((row) => [row.kind, row.name])).toEqual([["dealRequests", "Deal pending"]])
    expect(needs.total).toBe(1)
  })
})

describe("the open listing's Owner and Featured lines", () => {
  const email = { address: "", menuLinks: [{ id: "e", type: "email" as const, label: "", value: "hello@example.test" }], socialLinks: [] }

  async function claimed(listingId: string) {
    const owner = await insertUser(database)
    const at = new Date()
    const id = uuid()
    await database.insert(directoryClaims).values({
      id,
      workspaceId: site,
      listingId,
      userId: owner.id,
      contactEmail: owner.email,
      claimantName: owner.name,
      status: "approved",
      reviewedAt: at,
      createdAt: at,
      updatedAt: at,
    })
    return { ownerId: owner.id, claimId: id }
  }

  it("offers the invitation exactly when the Outreach row lists the listing", async () => {
    const listing = await createListing(site, { title: "Stop BBQ" }, database)
    const agree = async (expected: boolean) => {
      const row = (await outreachListings(site, {}, database)).listings.some((each) => each.id === listing.id)
      expect((await listingRecordFacts(site, listing.id, database)).canInvite).toBe(row)
      expect(row).toBe(expected)
    }
    await updateListing(site, listing.id, { status: "published" }, database)
    await agree(false)
    await updateListing(site, listing.id, { contactLinks: email }, database)
    await agree(true)
    await updateListing(site, listing.id, { status: "draft" }, database)
    await agree(false)
    await updateListing(site, listing.id, { status: "published" }, database)
    await claimed(listing.id)
    await agree(false)
  })

  it("names the running spot: when it ends, or the day a monthly one is charged again", async () => {
    const listing = await createListing(site, { title: "Stop BBQ" }, database)
    const { ownerId, claimId } = await claimed(listing.id)
    const plan = await saveFeaturedPlan(site, { name: "Month", priceCents: 5000, currency: "usd", durationDays: 30, priority: 1 }, database)
    const at = new Date()
    const inDays = (days: number) => new Date(at.getTime() + days * DAY)
    const spot = async (values: Partial<typeof directoryFeaturedEntitlements.$inferInsert>) => {
      const id = uuid()
      await database.insert(directoryFeaturedEntitlements).values({
        id,
        workspaceId: site,
        listingId: listing.id,
        claimId,
        buyerUserId: ownerId,
        planId: plan.id,
        stripeSessionId: `cs_${id}`,
        amountTotal: 5000,
        currency: "usd",
        status: "active",
        startsAt: inDays(-1),
        endsAt: inDays(5),
        createdAt: at,
        updatedAt: at,
        ...values,
      })
      return id
    }
    const featured = async () => (await listingRecordFacts(site, listing.id, database)).featured

    // Over, taken back, or bought to start later: none of them is running.
    await spot({ startsAt: inDays(-9), endsAt: inDays(-1) })
    await spot({ status: "revoked" })
    await spot({ startsAt: inDays(5), endsAt: inDays(35) })
    expect(await featured()).toBeNull()

    const once = await spot({ endsAt: inDays(5) })
    expect(await featured()).toEqual({ id: once, renews: false, at: inDays(5) })

    // The stored end is three days after the paid month, to cover a declined card.
    const monthly = await spot({ renewal: "on", paidThrough: inDays(20), endsAt: inDays(23), stripeSubscriptionId: "sub_1" })
    expect(await featured()).toEqual({ id: monthly, renews: true, at: inDays(20) })
  })
})

describe("the listing's record", () => {
  it("shows a listing's open reports to its own site and nothing to another", async () => {
    const listing = await createListing(site, { title: "Reported Diner" }, database)
    const at = new Date()
    await database.insert(directoryListingReports).values({
      id: uuid(),
      workspaceId: site,
      listingId: listing.id,
      reason: "wrong_hours",
      status: "open",
      createdAt: at,
      updatedAt: at,
    })

    const own = await listingRecordFacts(site, listing.id, database)
    expect(own.reports).toHaveLength(1)

    // Another site asking about this listing's id reads none of it.
    const other = (await insertWorkspace(database)).id
    const theirs = await listingRecordFacts(other, listing.id, database)
    expect(theirs.reports).toEqual([])
    expect(theirs.saves).toBe(0)
    expect(theirs.owner).toBeNull()
  })
})
