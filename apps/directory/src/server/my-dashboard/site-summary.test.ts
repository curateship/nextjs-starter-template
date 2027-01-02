import { afterEach, beforeEach, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { trackerTabs } from "@/server/city-tracker/tracker-dashboard"
import { peopleTabCounts } from "@/server/directory-people/tab-counts"
import { listingsSectionCounts } from "@/server/directory/listings-dashboard"
import { directoryClaims, directoryOwnerMessages } from "@/server/directory/schema"
import { eventsTabCounts } from "@/server/events/events-dashboard"
import { jobTabCounts } from "@/server/jobs/jobs"
import { siteJobs } from "@/server/jobs/schema"
import { jobsWorld, openJob, type JobsWorld } from "@/server/jobs/test-jobs"
import { siteSummary } from "@/server/my-dashboard/site-summary"
import { promotionClaims, sitePromotions } from "@/server/promotions/schema"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"
import { eq } from "drizzle-orm"

/** The admin's summary page (task directory/52, Ask C). */

const DAY = 86_400_000
let world: JobsWorld
beforeEach(async () => {
  world = await jobsWorld()
})
afterEach(() => world.client.close())

it("has the number each dashboard's own Needs you tab has, for its own site", async () => {
  const { database, alpha, beta, stranger, harbour } = world
  const jobId = await openJob(world)
  await database.update(siteJobs).set({ status: "waiting" }).where(eq(siteJobs.id, jobId))
  await database.insert(directoryClaims).values({
    id: uuid(),
    workspaceId: alpha.id,
    listingId: harbour.id,
    userId: stranger.id,
    contactEmail: "stranger@other.test",
    claimantName: "Sam",
    status: "pending_review",
    createdAt: new Date(),
    updatedAt: new Date(),
  })

  const { needs, siteName } = await siteSummary(alpha.id, database)
  expect(siteName).toBe("Alpha")
  const [listings, events, jobs, people, tracker] = await Promise.all([
    listingsSectionCounts(alpha.id, database),
    eventsTabCounts(alpha.id, database),
    jobTabCounts(alpha.id, {}, database),
    peopleTabCounts(alpha.id, database),
    trackerTabs(alpha.id, {}, database),
  ])
  expect(needs).toMatchObject({ listings: 1, jobs: 1 })
  expect(needs).toMatchObject({
    listings: listings.needs,
    events: events.needs,
    jobs: jobs.waiting,
    people: people.needs,
    cityTracker: tracker.counts.needs,
  })
  expect((await siteSummary(beta.id, database)).needs).toMatchObject({ listings: 0, jobs: 0 })
})

it("counts the last 30 days against the 30 before, and nothing older", async () => {
  const { database, alpha, harbour } = world
  const at = new Date()
  const ago = (days: number) => new Date(at.getTime() - days * DAY)
  for (const days of [1, 29, 31, 61]) {
    await database.insert(directoryOwnerMessages).values({
      id: uuid(),
      workspaceId: alpha.id,
      listingId: harbour.id,
      senderName: "Sam",
      senderEmail: "sam@example.test",
      message: "Hi",
      status: "sent",
      createdAt: ago(days),
    })
  }
  for (const [days, views] of [
    [0, 3],
    [29, 4],
    [30, 5],
    [60, 9],
  ] as const) {
    await database
      .insert(customShellTrafficDailyFacts)
      .values({ workspaceId: alpha.id, day: trafficDay(ago(days)), dimension: "path", key: "/", views })
  }
  const promotionId = uuid()
  await database.insert(sitePromotions).values({
    id: promotionId,
    workspaceId: alpha.id,
    listingId: harbour.id,
    title: "Half price",
    slug: "half-price",
    startDate: "2027-01-01",
    createdAt: at,
    updatedAt: at,
  })
  for (const [code, status] of [
    ["AAAA1111", "claimed"],
    ["BBBB2222", "cancelled"],
  ] as const) {
    await database.insert(promotionClaims).values({
      id: uuid(),
      workspaceId: alpha.id,
      promotionId,
      name: "Sam",
      email: `${status}@example.test`,
      code,
      status,
      createdAt: ago(2),
      cancelledAt: status === "cancelled" ? ago(1) : null,
    })
  }
  const { numbers } = await siteSummary(alpha.id, database, at)
  // A claim that was taken away is not one, the same as in the owner's own number.
  expect(numbers.codes).toEqual({ now: 1, before: 0 })
  expect(numbers.messages).toEqual({ now: 2, before: 1 })
  expect(numbers.views).toEqual({ now: 7, before: 5 })
})
