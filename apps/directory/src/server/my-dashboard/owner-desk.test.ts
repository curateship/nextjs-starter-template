import { and, eq } from "drizzle-orm"
import type Stripe from "stripe"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { blankListingHours } from "@/lib/directory/listing-details"
import { MESSAGE_GONE, NOT_WAITABLE, NO_RECEIPT, QUESTION_ERRORS, REPORT_GONE } from "@/lib/my-dashboard/sentences"
import { uuid } from "@/server/auth/security"
import { createCategory } from "@/server/directory/categories"
import { changeToPreview, listingsOwnedBy, requestOwnerEdit, reviewEditRequest } from "@/server/directory/claims"
import { saveFeaturedPlan } from "@/server/directory/featured"
import { myPurchases, receiptFor } from "@/server/directory/featured-purchases"
import { runSpotWaitPass, spotWaitsOf, waitForSpot } from "@/server/directory/featured-waits"
import { setListingCategories } from "@/server/directory/listings"
import { previewListingChange } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createReport } from "@/server/directory/reports"
import { directoryClaims, directoryFeaturedEntitlements, directoryListingReports, directoryOwnerMessages } from "@/server/directory/schema"
import { applyToJob } from "@/server/jobs/applications"
import { siteJobs } from "@/server/jobs/schema"
import { approvedClaim, jobsWorld, mailbox, openJob, type JobsWorld } from "@/server/jobs/test-jobs"
import { markMessageAnswered, ownerInbox } from "@/server/my-dashboard/inbox"
import { ownerDesk } from "@/server/my-dashboard/owner-desk"
import { answerQuestion, askAdmin, listQuestions, takeBackQuestion } from "@/server/my-dashboard/owner-questions"
import { sayListingClosed, sayPageIsRight, takeBackClosed } from "@/server/my-dashboard/owner-reports"
import { customShellNotifications, customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

/** What the business dashboard reads and sends beside the records themselves (task directory/52, Stage 4): always only the owner's own. */

const DAY = 86_400_000
let world: JobsWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
})
afterEach(() => world.client.close())

const desk = (user: { id: string }) => ownerDesk({ id: user.id, siteId: world.alpha.id }, world.database)

async function message(over: Partial<typeof directoryOwnerMessages.$inferInsert> = {}) {
  const id = uuid()
  await world.database.insert(directoryOwnerMessages).values({
    id,
    workspaceId: world.alpha.id,
    listingId: world.harbour.id,
    senderName: "Sam",
    senderEmail: "sam@example.test",
    message: "Are you open on Monday?",
    status: "sent",
    createdAt: new Date(),
    ...over,
  })
  return id
}

describe("the inbox", () => {
  it("has the owner's messages and applicants, and nobody else's", async () => {
    await message()
    const jobId = await openJob(world)
    await world.database.update(siteJobs).set({ ownerUserId: world.owner.id, listingId: world.harbour.id }).where(eq(siteJobs.id, jobId))
    await applyToJob(
      world.alpha,
      jobId,
      { name: "Kim", email: "kim@example.test", note: "I live nearby.", answer: "" },
      { ip: "10.0.0.1", userId: null },
      null,
      { database: world.database, send: mailbox().send, takesResumes: false }
    )
    const read = (userId: string, siteId = world.alpha.id, listings = [world.harbour.id]) => ownerInbox(userId, siteId, listings, world.database)
    expect((await read(world.owner.id)).map((item) => [item.kind, item.name, item.open]).sort()).toEqual([
      ["applicant", "Kim", true],
      ["message", "Sam", true],
    ])
    expect(await read(world.stranger.id)).toEqual([])
    expect((await read(world.owner.id, world.beta.id)).filter((item) => item.kind === "message")).toEqual([])
  })

  it("keeps a message from before the listing was theirs, and one whose words are gone, out of it", async () => {
    await message({ createdAt: new Date(Date.now() - 400 * DAY) })
    await message({ textClearedAt: new Date() })
    await world.database.update(directoryClaims).set({ reviewedAt: new Date(Date.now() - 5 * DAY) }).where(eq(directoryClaims.id, world.claimId))
    expect((await desk(world.owner)).inbox).toEqual([])
  })

  it("marks a message answered and not answered, for its owner only", async () => {
    const id = await message()
    await markMessageAnswered(world.owner.id, id, true, world.database)
    expect((await desk(world.owner)).inbox[0]!.open).toBe(false)
    await markMessageAnswered(world.owner.id, id, false, world.database)
    expect((await desk(world.owner)).inbox[0]!.open).toBe(true)
    await expect(markMessageAnswered(world.stranger.id, id, true, world.database)).rejects.toThrow(MESSAGE_GONE)
  })
})

describe("reports", () => {
  const report = (reason: "wrong_hours" | "other", email = "sam@example.test") =>
    createReport(world.alpha.id, { kind: "listing", subjectId: world.harbour.id, reason, note: "Shut on Monday", reporterEmail: email }, world.database)

  it("shows an owner wrong hours without who sent it, until they say the page is right", async () => {
    await report("wrong_hours")
    await report("other", "kim@example.test")
    const { reports } = await desk(world.owner)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ reason: "wrong_hours", note: "Shut on Monday" })
    expect(JSON.stringify(reports)).not.toContain("sam@example.test")

    await expect(sayPageIsRight(world.stranger.id, reports[0]!.id, world.database)).rejects.toThrow(REPORT_GONE)
    await sayPageIsRight(world.owner.id, reports[0]!.id, world.database)
    expect((await desk(world.owner)).reports).toEqual([])
    const [row] = await world.database.select().from(directoryListingReports).where(eq(directoryListingReports.id, reports[0]!.id))
    expect(row).toMatchObject({ status: "open" })
    expect(row!.ownerSaysRightAt).not.toBeNull()
  })

  it("tells the admin once that a place has closed, and takes it back", async () => {
    await sayListingClosed(world.owner.id, world.harbour.id, world.database)
    await sayListingClosed(world.owner.id, world.harbour.id, world.database)
    const sent = () => world.database.select().from(directoryListingReports).where(and(eq(directoryListingReports.fromOwner, true), eq(directoryListingReports.status, "open")))
    expect(await sent()).toHaveLength(1)
    expect((await desk(world.owner)).saidClosed).toEqual([world.harbour.id])
    await expect(sayListingClosed(world.stranger.id, world.harbour.id, world.database)).rejects.toThrow("You do not look after that listing.")
    await expect(takeBackClosed(world.stranger.id, world.harbour.id, world.database)).rejects.toThrow(REPORT_GONE)
    await takeBackClosed(world.owner.id, world.harbour.id, world.database)
    expect(await sent()).toEqual([])
  })
})

describe("a question to the admin", () => {
  const ask = (words = "Can I have two categories?") => askAdmin(world.owner.id, world.harbour.id, words, world.database)
  const waiting = async (site = world.alpha.id) => (await listQuestions(site, { status: "waiting" }, world.database)).questions

  it("is answered once, by its own site's admin, with a notice and an email", async () => {
    await ask()
    const [question] = await waiting()
    expect(await waiting(world.beta.id)).toEqual([])
    const mail = mailbox()
    const answer = (site: string) => answerQuestion(site, { id: question!.id, answer: "Yes, send a change.", adminId: world.admin.id }, { database: world.database, send: mail.send })
    await expect(answer(world.beta.id)).rejects.toThrow(QUESTION_ERRORS.gone)
    expect(await answer(world.alpha.id)).toEqual({ emailed: true })
    await expect(answer(world.alpha.id)).rejects.toThrow(QUESTION_ERRORS.gone)
    expect((await desk(world.owner)).questions).toMatchObject([{ answer: { text: "Yes, send a change." } }])
    expect(await world.database.select({ text: customShellNotifications.message }).from(customShellNotifications)).toEqual([
      { text: "Your question about Harbour Table was answered" },
    ])
    await expect(takeBackQuestion(world.owner.id, question!.id, world.database)).rejects.toThrow(QUESTION_ERRORS.gone)
  })

  it("is taken back by whoever asked, and at most five wait", async () => {
    for (let count = 0; count < 5; count += 1) await ask(`Question ${count}`)
    await expect(ask()).rejects.toThrow(QUESTION_ERRORS.waiting)
    await expect(ask("  ")).rejects.toThrow(QUESTION_ERRORS.empty)
    const [first] = await waiting()
    await expect(takeBackQuestion(world.stranger.id, first!.id, world.database)).rejects.toThrow(QUESTION_ERRORS.gone)
    await takeBackQuestion(world.owner.id, first!.id, world.database)
    expect(await waiting()).toHaveLength(4)
  })
})

describe("a change to the photos, the category and the site's own fields", () => {
  it("is previewed by its owner and its site's admin only, and moves the listing when approved", async () => {
    const [cafes, bars] = await Promise.all(["Cafes", "Bars"].map((name) => createCategory(world.alpha.id, { name }, world.database)))
    await setListingCategories(world.alpha.id, world.harbour.id, [cafes!.id], cafes!.id, world.database)
    const { id } = await requestOwnerEdit(world.owner.id, world.claimId, { title: "Harbour Bar", categoryId: bars!.id }, world.database)

    const reads = (userId: string, adminOf: string | null = null) => changeToPreview(id, { userId, adminOf }, world.database)
    expect(await reads(world.stranger.id)).toBeNull()
    expect(await reads(world.stranger.id, world.beta.id)).toBeNull()
    expect(await reads(world.admin.id, world.alpha.id)).toMatchObject({ mine: false })
    const mine = await reads(world.owner.id)
    expect(mine).toMatchObject({ mine: true, changes: { title: "Harbour Bar", categoryId: bars!.id } })

    const preview = await previewListingChange(world.alpha, world.harbour.id, mine!.changes, world.database)
    expect(JSON.stringify(preview)).toContain("Harbour Bar")
    expect(JSON.stringify(preview)).toContain("Bars")
    // Looking at it changes nothing.
    const now = async () => (await listingsOwnedBy(world.owner.id, world.database))[0]!
    expect(await now()).toMatchObject({ title: "Harbour Table", category: { id: cafes!.id } })

    await reviewEditRequest(world.alpha.id, id, { decision: "approve", reviewerId: world.admin.id }, world.database)
    expect(await now()).toMatchObject({ title: "Harbour Bar", category: { id: bars!.id } })
    expect((await desk(world.owner)).changes).toMatchObject([{ status: "approved", fields: ["title", "categoryId"] }])
    expect(await reads(world.owner.id)).toBeNull()
  })

  it("refuses a category of another site, and an answer to a field the site does not have", async () => {
    const other = await createCategory(world.beta.id, { name: "Bars" }, world.database)
    const ask = (changes: Parameters<typeof requestOwnerEdit>[2]) => requestOwnerEdit(world.owner.id, world.claimId, changes, world.database)
    await expect(ask({ categoryId: other.id })).rejects.toThrow("That category is not on this site any more")
    await expect(ask({ customValues: { made_up: { key: "x" } } })).rejects.toThrow("Nothing has been changed yet.")
    await expect(ask({ hours: blankListingHours() })).resolves.toBeTruthy()
  })
})

describe("featured spots", () => {
  const plan = (of: { categoryId?: string; categorySpots?: number } = {}) =>
    saveFeaturedPlan(world.alpha.id, { name: "Week", priceCents: 2500, currency: "usd", durationDays: 7, ...of }, world.database)
  async function bought(planId: string, over: Partial<typeof directoryFeaturedEntitlements.$inferInsert> = {}) {
    const id = uuid()
    const at = new Date()
    await world.database.insert(directoryFeaturedEntitlements).values({
      id,
      workspaceId: world.alpha.id,
      listingId: world.harbour.id,
      planId,
      buyerUserId: world.owner.id,
      stripeSessionId: `cs_${id}`,
      claimId: world.claimId,
      amountTotal: 2500,
      currency: "usd",
      status: "active",
      startsAt: new Date(at.getTime() - 2 * DAY),
      endsAt: new Date(at.getTime() + 3 * DAY),
      createdAt: at,
      updatedAt: at,
      ...over,
    })
    return id
  }

  it("counts a bought spot's views against the 30 days before, warns before it ends, and gives its receipt to its buyer alone", async () => {
    const week = await plan()
    const id = await bought(week.id)
    const day = (ago: number) => trafficDay(new Date(Date.now() - ago * DAY))
    const facts = [[0, 5], [20, 3], [60, 99]].map(([ago, views]) => ({
      workspaceId: world.alpha.id,
      day: day(ago!),
      dimension: "path",
      key: `/directory/${world.harbour.slug}`,
      views: views!,
    }))
    await world.database.insert(customShellTrafficDailyFacts).values(facts)
    expect(await myPurchases(world.owner.id, world.alpha.id, world.database)).toMatchObject([{ id, title: "Harbour Table", views: { during: 5, before: 3, daysBefore: 30 } }])
    expect(await myPurchases(world.stranger.id, world.alpha.id, world.database)).toEqual([])
    expect((await desk(world.owner)).endingSpots).toMatchObject([{ id, title: "Harbour Table" }])

    const stripe = {
      session: async () => ({ payment_intent: { latest_charge: { receipt_url: "https://stripe.test/r" } } }) as unknown as Stripe.Checkout.Session,
      lastPaidInvoice: async () => null,
    }
    expect(await receiptFor(world.owner.id, id, world.database, stripe)).toBe("https://stripe.test/r")
    await expect(receiptFor(world.stranger.id, id, world.database, stripe)).rejects.toThrow(NO_RECEIPT)
  })

  it("emails somebody waiting once, when the sold out spot is free", async () => {
    const category = await createCategory(world.alpha.id, { name: "Cafes" }, world.database)
    await setListingCategories(world.alpha.id, world.harbour.id, [category.id], category.id, world.database)
    const spot = await plan({ categoryId: category.id, categorySpots: 1 })
    const wait = (userId = world.owner.id) => waitForSpot(userId, { listingId: world.harbour.id, planId: spot.id }, world.database)
    await expect(wait()).rejects.toThrow(NOT_WAITABLE)
    const held = await bought(spot.id, { categoryId: category.id })
    await wait()
    await wait()
    await expect(wait(world.stranger.id)).rejects.toThrow("You do not look after that listing.")
    expect(await spotWaitsOf(world.owner.id, world.database)).toEqual([spot.id])

    const mail = mailbox()
    expect(await runSpotWaitPass(world.database, mail.send)).toEqual({ told: 0 })
    await world.database.update(directoryFeaturedEntitlements).set({ status: "revoked" }).where(eq(directoryFeaturedEntitlements.id, held))
    const broken = (async () => {
      throw new Error("down")
    }) as unknown as typeof mail.send
    expect(await runSpotWaitPass(world.database, broken)).toEqual({ told: 0 })
    expect(await runSpotWaitPass(world.database, mail.send)).toEqual({ told: 1 })
    expect(await runSpotWaitPass(world.database, mail.send)).toEqual({ told: 0 })
    expect(await spotWaitsOf(world.owner.id, world.database)).toEqual([])
  })
})

it("counts saves and followers per listing, and reads nothing on a site where the account looks after nothing", async () => {
  await approvedClaim(world.database, world.beta.id, world.elsewhere.id, world.stranger.id)
  expect(Object.keys((await desk(world.owner)).numbers)).toEqual([world.harbour.id])
  expect((await desk(world.stranger)).numbers).toEqual({})
})
