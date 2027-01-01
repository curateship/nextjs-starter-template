import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  claimedListingIds,
  claimStateFor,
  createClaim,
  emailMatchesWebsite,
  listClaims,
  listEditRequests,
  listingsOwnedBy,
  requestOwnerEdit,
  resendClaim,
  unconfirmedClaimOf,
  withdrawOwnerEdit,
  reviewClaim,
  reviewEditRequest,
  verifyClaim,
} from "@/server/directory/claims"
import {
  createListing,
  findListing,
  updateListing,
} from "@/server/directory/listings"
import { directoryClaims } from "@/server/directory/schema"
import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/**
 * Claims, and the three rules the feature stands on.
 *
 * **One approved claim per listing** — kept by the database, not by a check
 * somebody has to remember. **An owner never edits the public page** — their
 * changes wait for an admin. **A claim belongs to its site** — an id from
 * another site is not found rather than refused.
 */

let client: PGlite
let database: TestDatabase
let alpha: string
let beta: string
let admin: string
let joe: string
let sam: string
let listingId: string

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  alpha = (await insertWorkspace(database, { name: "Alpha" })).id
  beta = (await insertWorkspace(database, { name: "Beta" })).id
  admin = (await insertUser(database, { role: "admin" })).id
  joe = (await insertUser(database, { email: "joe@joesdiner.test" })).id
  sam = (await insertUser(database, { email: "sam@example.test" })).id

  const listing = await createListing(alpha, { title: "Joe's Diner" }, database)
  listingId = listing.id
  await updateListing(
    alpha,
    listingId,
    {
      status: "published",
      contactLinks: {
        address: "1 High Street",
        menuLinks: [
          { id: "m1", type: "website", label: "", value: "joesdiner.test" },
        ],
        socialLinks: [],
      },
    },
    database
  )
})

afterEach(async () => {
  await client.close()
})

function claim(userId: string, over: Record<string, unknown> = {}) {
  return createClaim(
    alpha,
    listingId,
    userId,
    {
      contactEmail: "joe@joesdiner.test",
      claimantName: "Joe",
      roleTitle: "Owner",
      ...over,
    },
    database
  )
}

describe("whether the address is at the listing's own domain", () => {
  it("matches the domain, ignoring www and a path", () => {
    expect(
      emailMatchesWebsite("joe@joesdiner.test", "https://www.joesdiner.test/menu")
    ).toBe(true)
  })

  it("is simply false for a free address or a listing with no website", () => {
    expect(emailMatchesWebsite("joe@gmail.test", "joesdiner.test")).toBe(false)
    expect(emailMatchesWebsite("joe@joesdiner.test", "")).toBe(false)
  })

  it("is recorded on the claim so an admin reads an answer", async () => {
    const matched = await claim(joe)
    expect(matched.claim.emailDomainMatches).toBe(true)

    const other = await createClaim(
      alpha,
      listingId,
      sam,
      { contactEmail: "sam@gmail.test", claimantName: "Sam" },
      database
    )
    // A mismatch is a flag, never a refusal — the claim is made either way.
    expect(other.claim.emailDomainMatches).toBe(false)
  })
})

describe("a claim is invisible until the address is confirmed", () => {
  it("stays out of the queue until the link is clicked", async () => {
    const { token } = await claim(joe)
    expect((await listClaims(alpha, {}, database)).claims).toHaveLength(0)

    expect(await verifyClaim(token, database)).toMatchObject({
      outcome: "verified",
      listingId,
    })
    expect((await listClaims(alpha, {}, database)).claims).toHaveLength(1)
  })

  it("says a link opened a second time is already confirmed", async () => {
    const { claim: made, token } = await claim(joe)
    await verifyClaim(token, database)
    expect(await verifyClaim(token, database)).toEqual({ outcome: "already", waiting: true })
    await reviewClaim(alpha, made.id, { decision: "approve", reviewerId: admin }, database)
    expect(await verifyClaim(token, database)).toEqual({ outcome: "already", waiting: false })
  })

  describe("a lost or mistyped email", () => {
    const again = (userId: string, over: Record<string, unknown> | null = null) =>
      resendClaim(
        alpha,
        listingId,
        userId,
        over ? { contactEmail: "joe@joesdiner.test", claimantName: "Joe", ...over } : null,
        database
      )

    it("gets a fresh link after the old one ran out, and only the fresh one works", async () => {
      const first = await claim(joe)
      await database.update(directoryClaims).set({ verifyExpiresAt: new Date(Date.now() - 1000) })
      expect(await verifyClaim(first.token, database)).toMatchObject({ outcome: "expired", listingId })
      const second = (await again(joe))!
      expect(second.claim).toMatchObject({ id: first.claim.id, contactEmail: "joe@joesdiner.test" })
      expect(await verifyClaim(first.token, database)).toEqual({ outcome: "unknown" })
      expect(await verifyClaim(second.token, database)).toMatchObject({ outcome: "verified" })
    })

    it("takes another email, works out again whether it is the business's own, and stops the first link", async () => {
      const first = await claim(joe)
      expect(first.claim.emailDomainMatches).toBe(true)
      const second = (await again(joe, { contactEmail: "Joe@Gmail.test", roleTitle: "Chef", proofUrl: "javascript:alert(1)" }))!
      expect(second.claim).toMatchObject({
        id: first.claim.id,
        contactEmail: "joe@gmail.test",
        emailDomainMatches: false,
        roleTitle: "Chef",
        proofUrl: "",
      })
      // The first address can no longer confirm a claim that shows the second.
      expect(await verifyClaim(first.token, database)).toEqual({ outcome: "unknown" })
      expect(await unconfirmedClaimOf(alpha, listingId, joe, database)).toMatchObject({ contactEmail: "joe@gmail.test", roleTitle: "Chef" })
      expect(await database.select().from(directoryClaims)).toHaveLength(1)
    })

    it("only ever works on the person's own claim, and only while it is unconfirmed", async () => {
      const mine = await claim(joe)
      expect(await again(sam)).toBeNull()
      expect(await again(sam, { contactEmail: "sam@example.test" })).toBeNull()
      expect(await unconfirmedClaimOf(alpha, listingId, sam, database)).toBeNull()

      await verifyClaim(mine.token, database)
      expect(await again(joe, { contactEmail: "other@example.test" })).toBeNull()
      expect(await unconfirmedClaimOf(alpha, listingId, joe, database)).toBeNull()
      const [waiting] = await database.select().from(directoryClaims)
      expect(waiting).toMatchObject({ status: "pending_review", contactEmail: "joe@joesdiner.test" })

      await reviewClaim(alpha, mine.claim.id, { decision: "approve", reviewerId: admin }, database)
      await expect(again(joe, { contactEmail: "other@example.test" })).rejects.toThrow("Somebody already looks after this listing.")
    })

    it("reports the newest claim when there are several, and an approved one before any", async () => {
      const old = await claim(joe)
      await verifyClaim(old.token, database)
      await reviewClaim(alpha, old.claim.id, { decision: "reject", reviewerId: admin }, database)
      await database.update(directoryClaims).set({ createdAt: new Date("2020-01-01T00:00:00Z") })
      await claim(joe)
      expect((await claimStateFor(alpha, listingId, joe, database)).mine).toBe("pending_verification")
    })
  })

  it("refuses to be reviewed while it is unconfirmed", async () => {
    const made = await claim(joe)
    await expect(
      reviewClaim(
        alpha,
        made.claim.id,
        { decision: "approve", reviewerId: admin },
        database
      )
    ).rejects.toThrow(/confirm their email/i)
  })
})

describe("one approved claim per listing", () => {
  it("refuses a second person once somebody has been approved", async () => {
    const first = await claim(joe)
    await verifyClaim(first.token, database)
    await reviewClaim(
      alpha,
      first.claim.id,
      { decision: "approve", reviewerId: admin },
      database
    )

    await expect(
      createClaim(
        alpha,
        listingId,
        sam,
        { contactEmail: "sam@example.test", claimantName: "Sam" },
        database
      )
    ).rejects.toThrow(/already looks after/i)
  })

  it("is kept by the database, not only by the check before the write", async () => {
    // **Both claims are made and confirmed before either is approved**, which
    // is the real-world case: two people ask on the same day and an admin works
    // through the queue. The check inside `createClaim` sees no approved claim
    // for either of them, so the unique index is the only thing standing
    // between this and two people both being told they own the page.
    const first = await claim(joe)
    const second = await createClaim(
      alpha,
      listingId,
      sam,
      { contactEmail: "sam@example.test", claimantName: "Sam" },
      database
    )
    await verifyClaim(first.token, database)
    await verifyClaim(second.token, database)

    await reviewClaim(
      alpha,
      first.claim.id,
      { decision: "approve", reviewerId: admin },
      database
    )
    await expect(
      reviewClaim(
        alpha,
        second.claim.id,
        { decision: "approve", reviewerId: admin },
        database
      )
    ).rejects.toThrow(/already been given/i)

    const approved = await listClaims(alpha, { status: "approved" }, database)
    expect(approved.claims).toHaveLength(1)
    expect(approved.claims[0]?.claimantName).toBe("Joe")
  })

  it("stops the same person asking twice while they are waiting", async () => {
    await claim(joe)
    await expect(claim(joe)).rejects.toThrow(/already asked/i)
  })

  it("will not let a draft listing be claimed", async () => {
    const draft = await createListing(alpha, { title: "Not live" }, database)
    await expect(
      createClaim(
        alpha,
        draft.id,
        joe,
        { contactEmail: "joe@joesdiner.test", claimantName: "Joe" },
        database
      )
    ).rejects.toThrow(/no longer exists/i)
  })
})

describe("what the public page is told", () => {
  it("says nothing until a claim is approved", async () => {
    const made = await claim(joe)
    expect(await claimStateFor(alpha, listingId, null, database)).toEqual({
      claimed: false,
      mine: null,
    })

    await verifyClaim(made.token, database)
    await reviewClaim(
      alpha,
      made.claim.id,
      { decision: "approve", reviewerId: admin },
      database
    )

    expect(await claimStateFor(alpha, listingId, null, database)).toEqual({
      claimed: true,
      mine: null,
    })
    expect(await claimStateFor(alpha, listingId, joe, database)).toEqual({
      claimed: true,
      mine: "approved",
    })
    expect(
      [...(await claimedListingIds(alpha, [listingId], database))]
    ).toEqual([listingId])
  })

  it("shows no tick for a rejected claim", async () => {
    const made = await claim(joe)
    await verifyClaim(made.token, database)
    await reviewClaim(
      alpha,
      made.claim.id,
      { decision: "reject", reviewerId: admin },
      database
    )

    expect(
      (await claimStateFor(alpha, listingId, null, database)).claimed
    ).toBe(false)
    expect((await claimedListingIds(alpha, [listingId], database)).size).toBe(0)
  })
})

describe("changes an owner asks for", () => {
  async function ownItAll() {
    const made = await claim(joe)
    await verifyClaim(made.token, database)
    await reviewClaim(
      alpha,
      made.claim.id,
      { decision: "approve", reviewerId: admin },
      database
    )
    return made.claim.id
  }

  it("never touch the public page until an admin applies them", async () => {
    const claimId = await ownItAll()
    await requestOwnerEdit(joe, claimId, { title: "Joe's Cafe" }, database)

    expect((await findListing(alpha, listingId, database))?.title).toBe(
      "Joe's Diner"
    )
    expect((await listEditRequests(alpha, { status: "pending" }, database)).total).toBe(1)

    const [waiting] = (await listEditRequests(alpha, { status: "pending" }, database)).requests
    await reviewEditRequest(
      alpha,
      waiting?.id ?? "",
      { decision: "approve", reviewerId: admin },
      database
    )

    expect((await findListing(alpha, listingId, database))?.title).toBe(
      "Joe's Cafe"
    )
  })

  it("leave the page alone when the admin says no", async () => {
    const claimId = await ownItAll()
    await requestOwnerEdit(joe, claimId, { title: "Something else" }, database)
    const [waiting] = (await listEditRequests(alpha, { status: "pending" }, database)).requests

    await reviewEditRequest(
      alpha,
      waiting?.id ?? "",
      { decision: "reject", note: "Not that name.", reviewerId: admin },
      database
    )

    expect((await findListing(alpha, listingId, database))?.title).toBe(
      "Joe's Diner"
    )
    expect((await listEditRequests(alpha, { status: "pending" }, database)).total).toBe(0)
  })

  it("replace the one already waiting rather than stacking up", async () => {
    const claimId = await ownItAll()
    await requestOwnerEdit(joe, claimId, { title: "First go" }, database)
    await requestOwnerEdit(joe, claimId, { title: "Second go" }, database)

    const waiting = (await listEditRequests(alpha, { status: "pending" }, database)).requests
    expect(waiting).toHaveLength(1)
    expect(waiting[0]?.changes.title).toBe("Second go")
  })

  it("cannot be made by somebody who does not own the listing", async () => {
    const claimId = await ownItAll()
    await expect(
      requestOwnerEdit(sam, claimId, { title: "Mine now" }, database)
    ).rejects.toThrow(/do not look after/i)
  })

  it("cannot be applied twice", async () => {
    const claimId = await ownItAll()
    await requestOwnerEdit(joe, claimId, { title: "Joe's Cafe" }, database)
    const [waiting] = (await listEditRequests(alpha, { status: "pending" }, database)).requests

    await reviewEditRequest(
      alpha,
      waiting?.id ?? "",
      { decision: "approve", reviewerId: admin },
      database
    )
    await expect(
      reviewEditRequest(
        alpha,
        waiting?.id ?? "",
        { decision: "approve", reviewerId: admin },
        database
      )
    ).rejects.toThrow(/already dealt with/i)
  })

  /**
   * Opening hours (task directory/51). The week is cleaned at the door like
   * every other field, so what the admin reads is what would go live.
   */
  const weekdays = { open: "09:00", close: "17:00" }
  const closedWeek = {
    monday: null,
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
  }

  it("carry opening hours and nothing else, with the junk taken out", async () => {
    const claimId = await ownItAll()
    await requestOwnerEdit(
      joe,
      claimId,
      {
        hours: {
          monday: weekdays,
          // The second stretch a day could carry before 25 Sep 2026.
          tuesday: { open: "12:00", close: "14:30", second: { open: "17:00", close: "22:00" } },
          // Half a pair is not a day's hours.
          wednesday: { open: "", close: "17:00" },
          thursday: { open: "25:00", close: "17:00" },
          // Open all day and night.
          saturday: { open: "00:00", close: "00:00" },
          funday: weekdays,
        },
      },
      database
    )

    const [waiting] = (await listEditRequests(alpha, { status: "pending" }, database)).requests
    expect(waiting?.changes).toEqual({
      hours: {
        ...closedWeek,
        monday: weekdays,
        tuesday: { open: "12:00", close: "14:30" },
        saturday: { open: "00:00", close: "00:00" },
      },
    })
    // Still nothing on the page, or on the owner's own form.
    expect((await findListing(alpha, listingId, database))?.hours).toEqual(closedWeek)
    expect((await listingsOwnedBy(joe, database))[0]?.hours).toEqual(closedWeek)
  })

  it("put the hours on the listing once an admin approves them", async () => {
    const claimId = await ownItAll()
    await requestOwnerEdit(joe, claimId, { hours: { monday: weekdays, friday: weekdays } }, database)
    const [waiting] = (await listEditRequests(alpha, { status: "pending" }, database)).requests

    await reviewEditRequest(alpha, waiting?.id ?? "", { decision: "approve", reviewerId: admin }, database)

    const week = { ...closedWeek, monday: weekdays, friday: weekdays }
    const listing = await findListing(alpha, listingId, database)
    expect(listing?.hours).toEqual(week)
    // Only the hours moved.
    expect(listing?.title).toBe("Joe's Diner")
    expect((await listingsOwnedBy(joe, database))[0]?.hours).toEqual(week)
  })

  it("leave the listing's hours alone when the admin says no", async () => {
    const claimId = await ownItAll()
    await updateListing(alpha, listingId, { hours: { monday: weekdays } }, database)
    // Every day switched off, which an owner may ask for.
    await requestOwnerEdit(joe, claimId, { hours: closedWeek }, database)
    const [waiting] = (await listEditRequests(alpha, { status: "pending" }, database)).requests
    expect(waiting?.changes).toEqual({ hours: closedWeek })

    await reviewEditRequest(alpha, waiting?.id ?? "", { decision: "reject", reviewerId: admin }, database)

    expect((await findListing(alpha, listingId, database))?.hours).toEqual({ ...closedWeek, monday: weekdays })
  })

  it("lose waiting hours to a second change, as every waiting field is lost", async () => {
    const claimId = await ownItAll()
    await requestOwnerEdit(joe, claimId, { hours: { monday: weekdays } }, database)
    await requestOwnerEdit(joe, claimId, { title: "Joe's Cafe" }, database)

    const waiting = (await listEditRequests(alpha, { status: "pending" }, database)).requests
    expect(waiting).toHaveLength(1)
    expect(waiting[0]?.changes).toEqual({ title: "Joe's Cafe" })
  })

  it("come back to the owner's boxes while they wait, and say so when they were not made", async () => {
    const claimId = await ownItAll()
    const mine = async () => (await listingsOwnedBy(joe, database))[0]!
    expect(await mine()).toMatchObject({ pendingRequestId: null, pendingChanges: null, changeRefused: null })

    const links = { address: "2 High Street", menuLinks: [], socialLinks: [{ name: "Site", url: "https://joes.example" }] }
    const { id } = await requestOwnerEdit(joe, claimId, { hours: { monday: weekdays }, contactLinks: links }, database)
    const waiting = await mine()
    expect(waiting).toMatchObject({ pendingRequestId: id, changeRefused: null })
    expect(waiting.pendingChanges).toEqual({ hours: { ...closedWeek, monday: weekdays }, contactLinks: expect.objectContaining({ address: "2 High Street" }) })
    // The card compares the two as text, so the keys have to come back in one order.
    expect(Object.keys(waiting.pendingChanges!.hours!)).toEqual(Object.keys(waiting.hours))
    expect(Object.keys(waiting.pendingChanges!.contactLinks!)).toEqual(Object.keys(waiting.contactLinks))

    await reviewEditRequest(alpha, id, { decision: "reject", note: "Send a photo of the sign.", reviewerId: admin }, database)
    expect(await mine()).toMatchObject({ pendingRequestId: null, pendingChanges: null, changeRefused: "Send a photo of the sign." })

    // A newer change takes the answer's place, and an approved one says nothing.
    const again = await requestOwnerEdit(joe, claimId, { title: "Joe's Cafe" }, database)
    expect(await mine()).toMatchObject({ pendingRequestId: again.id, changeRefused: null })
    await reviewEditRequest(alpha, again.id, { decision: "approve", reviewerId: admin }, database)
    expect(await mine()).toMatchObject({ title: "Joe's Cafe", pendingRequestId: null, changeRefused: null })
  })

  it("can be withdrawn by their owner while they wait, and by nobody else", async () => {
    const claimId = await ownItAll()
    const { id } = await requestOwnerEdit(joe, claimId, { title: "Joe's Cafe" }, database)
    expect(await withdrawOwnerEdit(sam, id, database)).toMatchObject({ withdrawn: false })
    expect((await listEditRequests(alpha, { status: "pending" }, database)).total).toBe(1)

    expect(await withdrawOwnerEdit(joe, id, database)).toEqual({ withdrawn: true })
    expect((await listEditRequests(alpha, { status: "pending" }, database)).total).toBe(0)
    expect((await findListing(alpha, listingId, database))?.title).toBe("Joe's Diner")
    // The admin's screen still showed it, and neither answer goes through.
    for (const decision of ["approve", "reject"] as const) {
      await expect(reviewEditRequest(alpha, id, { decision, reviewerId: admin }, database)).rejects.toThrow("That request no longer exists.")
    }

    const answered = await requestOwnerEdit(joe, claimId, { title: "Joe's Cafe" }, database)
    await reviewEditRequest(alpha, answered.id, { decision: "approve", reviewerId: admin }, database)
    expect(await withdrawOwnerEdit(joe, answered.id, database)).toEqual({ withdrawn: false, problem: "That change is not waiting any more." })
    expect((await findListing(alpha, listingId, database))?.title).toBe("Joe's Cafe")
  })

  it("refuse hours from somebody who does not own the listing", async () => {
    const claimId = await ownItAll()
    await expect(requestOwnerEdit(sam, claimId, { hours: { monday: weekdays } }, database)).rejects.toThrow(
      "You do not look after that listing."
    )
  })
})

describe("claims stay on their own site", () => {
  it("never show in another site's queue, and cannot be reviewed from one", async () => {
    const made = await claim(joe)
    await verifyClaim(made.token, database)

    expect((await listClaims(beta, {}, database)).claims).toHaveLength(0)
    await expect(
      reviewClaim(
        beta,
        made.claim.id,
        { decision: "approve", reviewerId: admin },
        database
      )
    ).rejects.toThrow(/no longer exists/i)
  })

  it("name the site on each listing somebody owns, because it may be either", async () => {
    const made = await claim(joe)
    await verifyClaim(made.token, database)
    await reviewClaim(
      alpha,
      made.claim.id,
      { decision: "approve", reviewerId: admin },
      database
    )

    const owned = await listingsOwnedBy(joe, database)
    expect(owned).toHaveLength(1)
    expect(owned[0]?.siteName).toBe("Alpha")
    expect(await listingsOwnedBy(sam, database)).toHaveLength(0)
  })
})

/**
 * The claims screen has a search box now. As with the submissions queue, the
 * point of these is that the search narrows what is already inside the site
 * boundary rather than replacing it.
 */
describe("searching the claims", () => {
  it("matches the listing title, the claimant's name and their email", async () => {
    // Confirmed first: an unverified claim is invisible to the queue, so a
    // search over unverified ones would find nothing and prove nothing.
    await verifyClaim(
      (await claim(joe, { claimantName: "Joe Bloggs", contactEmail: "joe@joesdiner.test" })).token,
      database
    )
    await verifyClaim(
      (await claim(sam, { claimantName: "Sam Smith", contactEmail: "sam@example.test" })).token,
      database
    )

    const byName = await listClaims(alpha, { search: "bloggs" }, database)
    const byEmail = await listClaims(alpha, { search: "sam@example" }, database)
    const byListing = await listClaims(alpha, { search: "joe's diner" }, database)

    expect(byName.claims.map((row) => row.claimantName)).toEqual(["Joe Bloggs"])
    expect(byName.total).toBe(1)
    expect(byEmail.claims.map((row) => row.claimantName)).toEqual(["Sam Smith"])
    // Both claims are on the same listing, so a title search finds both.
    expect(byListing.total).toBe(2)
  })

  it("cannot reach another site's claims", async () => {
    await verifyClaim(
      (await claim(joe, { claimantName: "Joe Bloggs" })).token,
      database
    )

    const found = await listClaims(beta, { search: "bloggs" }, database)

    expect(found.claims).toEqual([])
    expect(found.total).toBe(0)
  })
})
