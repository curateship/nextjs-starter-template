import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { changedJobParts } from "@/lib/jobs/job-draft"
import { copyOfDetails, PAY_MISSING, type JobDetails } from "@/lib/jobs/job-fields"
import { deleteListings, saveListingAsAdmin } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { saveDirectoryJobPayRequired } from "@/server/directory/settings"
import { createJobKind, deleteJobKind, listJobKinds } from "@/server/jobs/kinds"
import {
  closeJobs,
  createJob,
  deleteJobs,
  duplicateJob,
  findJob,
  getJobRecord,
  jobDeleteImpact,
  jobFilterCounts,
  jobTabCounts,
  listJobs,
  matchingJobIds,
  publishJob,
  setJobsKind,
  updateJob,
} from "@/server/jobs/jobs"
import { jobsCounts, jobsOverview } from "@/server/jobs/jobs-dashboard"
import { siteJobs } from "@/server/jobs/schema"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { AT, DAY_MS, jobRow, jobsWorld, lineCook, openJob, type JobsWorld } from "@/server/jobs/test-jobs"
import { closeDueJobs } from "@/server/jobs/upkeep"

/** The jobs themselves: one site's never touch another's, and none is public without pay. */

let world: JobsWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
})
afterEach(() => world.client.close())

const by = () => ({ userId: world.admin.id, email: "Admin@Alpha.test" })

describe("a job from the dashboard", () => {
  it("starts as a draft with an address of its own, and opens for 30 days", async () => {
    const { database, alpha, admin, harbour } = world
    const { id } = await createJob(alpha.id, { title: "Line cook", listingId: harbour.id }, by(), database)
    expect(await findJob(alpha.id, id, database)).toMatchObject({
      status: "draft",
      slug: "line-cook",
      applyEmail: "admin@alpha.test",
      place: { name: "Harbour Table", address: "14 Sample Quay, Toronto, ON M5J 2R8" },
    })
    await expect(publishJob(alpha.id, id, admin.id, database, AT)).rejects.toThrow(PAY_MISSING)
    await updateJob(alpha.id, id, { payFromCents: 2000 }, database)
    await publishJob(alpha.id, id, admin.id, database, AT)
    const open = (await jobRow(database, id))!
    expect(open.status).toBe("open")
    expect(open.closesAt!.getTime()).toBe(AT.getTime() + 30 * DAY_MS)

    const second = await createJob(alpha.id, { title: "Line cook", listingId: null, placeName: "Other" }, by(), database)
    expect((await findJob(alpha.id, second.id, database))!.slug).toBe("line-cook-2")
  })

  it("publishes without pay only when the site has the switch off", async () => {
    const { database, alpha, beta, admin } = world
    await saveDirectoryJobPayRequired(alpha.id, false, database)
    const make = (siteId: string) => createJob(siteId, { title: "Host", listingId: null, placeName: "Cafe" }, by(), database)
    const here = await make(alpha.id)
    const there = await make(beta.id)
    await publishJob(alpha.id, here.id, admin.id, database, AT)
    await expect(publishJob(beta.id, there.id, admin.id, database, AT)).rejects.toThrow(PAY_MISSING)
  })

  it("keeps the years however the form's saves fall", async () => {
    const { database, alpha } = world
    const id = await openJob(world)
    const row = async () => {
      const job = (await jobRow(database, id))!
      return { experience: job.experience, experienceYears: job.experienceYears }
    }
    // Each step is what the open job saves by itself, a moment after the last key.
    let form = copyOfDetails((await findJob(alpha.id, id, database))!)
    const type = async (change: Partial<JobDetails>) => {
      const next = { ...form, ...change }
      await updateJob(alpha.id, id, changedJobParts(form, next), database)
      form = next
    }
    await type({ experience: "years" })
    expect(await row()).toEqual({ experience: null, experienceYears: null })
    await type({ experienceYears: 3 })
    expect(await row()).toEqual({ experience: "years", experienceYears: 3 })
    // Emptied, then typed again: never a refusal, and never a number dropped.
    await type({ experienceYears: null })
    expect(await row()).toEqual({ experience: null, experienceYears: null })
    await type({ experienceYears: 4 })
    expect(await row()).toEqual({ experience: "years", experienceYears: 4 })
  })

  it("refuses to take the pay away from an open job, and keeps everything else of it", async () => {
    const { database, alpha } = world
    const id = await openJob(world)
    await expect(
      updateJob(alpha.id, id, { title: "Changed", payFromCents: null, payToCents: null }, database)
    ).rejects.toThrow(PAY_MISSING)
    expect((await findJob(alpha.id, id, database))!.title).toBe("Line cook")
  })

  it("closes when its 30 days end, at the moment they ended", async () => {
    const { database, alpha } = world
    const id = await openJob(world)
    expect(await closeDueJobs(database, new Date(AT.getTime() + 29 * DAY_MS))).toEqual([])
    const late = new Date(AT.getTime() + 33 * DAY_MS)
    expect((await closeDueJobs(database, late)).map((job) => job.id)).toEqual([id])
    expect(await jobRow(database, id)).toMatchObject({
      status: "closed",
      closeReason: "expired",
      closedAt: new Date(AT.getTime() + 30 * DAY_MS),
    })
    expect((await jobTabCounts(alpha.id, {}, database)).closed).toBe(1)
  })

  it("closes at the end of the day an admin picks, and only for a day after today", async () => {
    const { database, alpha } = world
    const { id } = await createJob(alpha.id, { title: "Host", listingId: null, placeName: "Cafe" }, by(), database)
    await expect(updateJob(alpha.id, id, { closesOn: "2099-01-14" }, database)).rejects.toThrow("isn't open")
    await updateJob(alpha.id, id, { payFromCents: 2000 }, database)
    await publishJob(alpha.id, id, world.admin.id, database, new Date())
    await expect(updateJob(alpha.id, id, { closesOn: "2020-01-14" }, database)).rejects.toThrow("after today")
    await updateJob(alpha.id, id, { closesOn: "2099-01-14" }, database)
    // 23:59 in Toronto, which is the site's clock until somebody changes it.
    expect((await jobRow(database, id))!.closesAt).toEqual(new Date("2099-01-15T04:59:00Z"))
  })

  it("counts every tab by what the search and the type leave", async () => {
    const { database, alpha, beta } = world
    await openJob(world)
    await openJob(world, { title: "Baker", placeName: "Harbour Table" })
    const draft = await openJob(world, { title: "Night cook" })
    await closeJobs(alpha.id, [draft], database)
    await openJob(world, { title: "Line cook" }, AT, beta.id)
    expect(await jobTabCounts(alpha.id, {}, database)).toEqual({ open: 2, waiting: 0, closed: 1, draft: 0 })
    expect(await jobTabCounts(alpha.id, { search: "cook" }, database)).toMatchObject({ open: 1, closed: 1 })
    expect(await jobTabCounts(alpha.id, { search: "harbour" }, database)).toMatchObject({ open: 1, closed: 0 })
    expect(await jobTabCounts(alpha.id, { kindId: "none-of-them" }, database)).toMatchObject({ open: 0, closed: 0 })
  })

  it("shows each job's views over the days picked, and sorts by them", async () => {
    const { database, alpha, beta } = world
    const slugOf = async (id: string) => (await jobRow(database, id)).slug
    const [busy, quiet, never] = [await openJob(world), await openJob(world, { title: "Baker" }), await openJob(world, { title: "Host" })]
    const day = (ago: number) => new Date(Date.now() - ago * DAY_MS).toISOString().slice(0, 10)
    const viewed = (slug: string, ago: number, views: number, workspaceId = alpha.id) => ({ workspaceId, day: day(ago), dimension: "path", key: `/jobs/${slug}`, views })
    await database
      .insert(customShellTrafficDailyFacts)
      .values([
        viewed(await slugOf(busy), 20, 50),
        viewed(await slugOf(busy), 1, 2),
        viewed(await slugOf(quiet), 1, 9),
        viewed(await slugOf(never), 1, 700, beta.id),
      ])
    const read = async (viewDays: "all" | 7) =>
      (await listJobs(alpha.id, { tab: "open", sort: "views", viewDays, limit: 10, offset: 0 }, database)).jobs.map((job) => [job.id, job.views])
    expect(await read("all")).toEqual([[busy, 52], [quiet, 9], [never, 0]])
    expect(await read(7)).toEqual([[quiet, 9], [busy, 2], [never, 0]])
  })

  it("copies into a new draft, and warns about nothing that waits", async () => {
    const { database, alpha } = world
    const id = await openJob(world)
    const copy = await duplicateJob(alpha.id, id, { userId: world.admin.id }, database)
    expect(await findJob(alpha.id, copy.id, database)).toMatchObject({
      status: "draft",
      title: "Line cook (copy)",
      payFromCents: 2000,
      place: { name: "Corner Cafe" },
      applications: 0,
    })
    expect((await getJobRecord(alpha.id, copy.id, database))!.sameJob).toBeNull()
  })
})

describe("two sites", () => {
  it("never read, change, close or delete each other's jobs", async () => {
    const { database, alpha, beta, elsewhere } = world
    const id = await openJob(world)
    expect(await findJob(beta.id, id, database)).toBeNull()
    expect(await getJobRecord(beta.id, id, database)).toBeNull()
    expect((await listJobs(beta.id, { tab: "open" }, database)).total).toBe(0)
    expect((await jobsCounts(beta.id, database)).counts.jobs).toBe(0)
    await expect(updateJob(beta.id, id, { title: "Mine now" }, database)).rejects.toThrow()
    await expect(duplicateJob(beta.id, id, { userId: world.admin.id }, database)).rejects.toThrow()
    expect((await closeJobs(beta.id, [id], database)).done).toEqual([])
    expect((await deleteJobs(beta.id, [id], database)).done).toEqual([])
    expect(await jobDeleteImpact(beta.id, [id], database)).toEqual({ jobs: 0, changes: 0, applications: 0 })
    await expect(updateJob(alpha.id, id, { listingId: elsewhere.id }, database)).rejects.toThrow()
    expect((await findJob(alpha.id, id, database))!).toMatchObject({ status: "open", title: "Line cook" })
    expect((await jobsOverview(alpha.id, database, AT)).open).toBe(1)
    expect((await jobsOverview(beta.id, database, AT)).open).toBe(0)
  })

  it("have kinds of their own", async () => {
    const { database, alpha, beta } = world
    const cook = await createJobKind(alpha.id, { name: "Cook", color: "amber" }, database)
    const theirs = await createJobKind(beta.id, { name: "Cook", color: "blue" }, database)
    await expect(createJobKind(alpha.id, { name: "cook", color: "blue" }, database)).rejects.toThrow()
    const id = await openJob(world)
    await expect(updateJob(alpha.id, id, { kindId: theirs.id }, database)).rejects.toThrow()
    await expect(setJobsKind(alpha.id, [id], theirs.id, database)).rejects.toThrow()
    expect((await setJobsKind(alpha.id, [id], cook.id, database)).done).toEqual([id])
    expect((await setJobsKind(alpha.id, [id], cook.id, database)).same).toEqual([id])
    expect((await listJobKinds(alpha.id, database)).map((kind) => [kind.name, kind.jobCount])).toEqual([["Cook", 1]])
    await expect(deleteJobKind(beta.id, cook.id, database)).rejects.toThrow()
    await deleteJobKind(alpha.id, cook.id, database)
    expect((await findJob(alpha.id, id, database))!.kind).toBeNull()
  })
})

describe("a listing's jobs", () => {
  it("close with the listing, and go when it is deleted", async () => {
    const { database, alpha, harbour, admin } = world
    const id = await openJob(world, { listingId: harbour.id })
    await saveListingAsAdmin(alpha.id, harbour.id, { status: "closed" }, admin.id, database)
    expect(await jobRow(database, id)).toMatchObject({ status: "closed", closeReason: "admin" })
    await deleteListings(alpha.id, [harbour.id], database)
    expect(await database.select().from(siteJobs).where(eq(siteJobs.id, id))).toEqual([])
  })

  it("cannot be published while the listing is closed for good", async () => {
    const { database, alpha, harbour, admin } = world
    const { id } = await createJob(alpha.id, { title: "Host", listingId: harbour.id }, by(), database)
    await updateJob(alpha.id, id, lineCook(), database)
    await saveListingAsAdmin(alpha.id, harbour.id, { status: "closed" }, admin.id, database)
    await expect(publishJob(alpha.id, id, admin.id, database, AT)).rejects.toThrow(/closed/)
  })
})

describe("Select and Filter over every page", () => {
  it("ticks this tab's jobs, and counts each type", async () => {
    const { database, alpha, beta } = world
    const cook = (await createJobKind(alpha.id, { name: "Cook", color: "red" }, database)).id
    const [line, prep] = [await openJob(world, { title: "Line cook" }), await openJob(world, { title: "Prep cook" })]
    await openJob(world, { title: "Away" }, AT, beta.id)
    await createJob(alpha.id, { title: "Draft cook", listingId: null, placeName: "Cafe" }, by(), database)
    await setJobsKind(alpha.id, [line], cook, database)
    const tab = "open" as const
    expect((await matchingJobIds(alpha.id, { tab }, database)).sort()).toEqual([line, prep].sort())
    expect(await matchingJobIds(alpha.id, { tab, kindId: cook }, database)).toEqual([line])
    expect(await jobFilterCounts(alpha.id, { tab }, database)).toEqual({ kind: { [cook]: 1, "": 1 } })
  })
})
