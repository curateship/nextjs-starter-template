import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { jobJsonLd } from "@/lib/directory/public-seo"
import { setPageVisibility } from "@/server/content/pages"
import { updateListing } from "@/server/directory/listings"
import { currentAddressFor } from "@/server/directory/old-addresses"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createReport, listReports } from "@/server/directory/reports"
import { closeJobs, createJob, deleteJobs, updateJob } from "@/server/jobs/jobs"
import { createJobKind } from "@/server/jobs/kinds"
import {
  jobPagesThatExist,
  jobsAccessFor,
  jobSearchResults,
  jobSitemapFile,
  newestJobsForFeed,
  readJobSuggestions,
  readOpenJobs,
  readPublicJob,
} from "@/server/jobs/public"
import { AT, DAY_MS, jobsWorld, openJob, type JobsWorld } from "@/server/jobs/test-jobs"

/** What a visitor can read: this site's open jobs, and a closed job's page. */

let world: JobsWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
})
afterEach(() => world.client.close())

const OVER = new Date(AT.getTime() + 31 * DAY_MS)

describe("the Jobs page", () => {
  it("shows one site's open jobs, and none that are drafts or whose days are up", async () => {
    const { database, alpha, beta, admin } = world
    await openJob(world)
    await openJob(world, { title: "Baker", placeName: "Beta Bakery" }, AT, beta.id)
    await createJob(alpha.id, { title: "Draft", listingId: null, placeName: "X" }, { userId: admin.id, email: admin.email }, database)
    const page = await readOpenJobs(alpha, {}, database, AT)
    expect(page).toMatchObject({ total: 1, jobs: [{ title: "Line cook", pay: "$20 to $24 an hour, plus tips", hours: "Full time" }] })
    expect((await readOpenJobs(alpha, {}, database, OVER)).total).toBe(0)
  })

  it("finds a job by its title, place, address and kind", async () => {
    const { database, alpha, harbour } = world
    const kind = await createJobKind(alpha.id, { name: "Kitchen", color: "amber" }, database)
    await openJob(world, { listingId: harbour.id, kindId: kind.id })
    await openJob(world, { title: "Host" })
    for (const q of ["line", "harbour", "sample quay", "kitchen"]) {
      expect((await readOpenJobs(alpha, { q }, database, AT)).jobs.map((job) => job.title)).toEqual(["Line cook"])
    }
    expect((await readOpenJobs(alpha, { q: "100%" }, database, AT)).total).toBe(0)
  })

  it("follows the page's switch", async () => {
    const { database, alpha } = world
    const signedIn = async () => true
    const signedOut = async () => false
    expect(await jobsAccessFor(alpha.id, signedOut, database)).toBe(true)
    await setPageVisibility(alpha.id, { path: "/jobs", visibility: "members" }, database)
    expect([await jobsAccessFor(alpha.id, signedOut, database), await jobsAccessFor(alpha.id, signedIn, database)]).toEqual([
      false,
      true,
    ])
    await setPageVisibility(alpha.id, { path: "/jobs", visibility: "off" }, database)
    expect(await jobsAccessFor(alpha.id, signedIn, database)).toBe(false)
  })
})

describe("a job's page", () => {
  it("never says where applications go", async () => {
    const { database, alpha } = world
    await openJob(world)
    const page = await readPublicJob(alpha, "line-cook", database, AT)
    expect(page).toMatchObject({ open: true, dateLine: "Apply by Jan 20, 2027", similar: [] })
    expect(JSON.stringify(page)).not.toContain("jobs@harbour.test")
  })

  it("stays up once closed, takes no applications, and offers open ones", async () => {
    const { database, alpha, beta } = world
    await openJob(world)
    const other = await openJob(world, { title: "Host" }, OVER)
    expect(await readPublicJob(alpha, "line-cook", database, OVER)).toMatchObject({
      open: false,
      dateLine: "Closed Jan 20, 2027",
      similar: [{ title: "Host" }],
    })
    expect(await readPublicJob(beta, "line-cook", database, AT)).toBeNull()
    await closeJobs(alpha.id, [other], database)
    expect((await readPublicJob(alpha, "host", database, OVER))!.open).toBe(false)
  })

  it("is not there for a draft, and forwards from an address the job had", async () => {
    const { database, alpha, admin } = world
    await createJob(alpha.id, { title: "Draft", listingId: null, placeName: "X" }, { userId: admin.id, email: admin.email }, database)
    expect(await readPublicJob(alpha, "draft", database, AT)).toBeNull()
    expect(await jobPagesThatExist(alpha.id, ["draft"], database)).toEqual([])
    const id = await openJob(world)
    await updateJob(alpha.id, id, { slug: "night-cook" }, database)
    expect(await currentAddressFor(alpha.id, "job", "line-cook", database)).toBe("night-cook")
    await deleteJobs(alpha.id, [id], database)
    expect(await currentAddressFor(alpha.id, "job", "line-cook", database)).toBeNull()
  })

  it("links the listing only while it has a page of its own", async () => {
    const { database, alpha, harbour } = world
    await openJob(world, { listingId: harbour.id })
    expect((await readPublicJob(alpha, "line-cook", database, AT))!.job).toMatchObject({
      placeName: "Harbour Table",
      placeSlug: "harbour-table",
      placeCountry: "CA",
    })
    await updateListing(alpha.id, harbour.id, { status: "draft" }, database)
    expect((await readPublicJob(alpha, "line-cook", database, AT))!.job.placeSlug).toBeNull()
  })
})

describe("Google, search, the sitemap and the feed", () => {
  it("hear about open jobs only, and nothing while the page is closed to visitors", async () => {
    const { database, alpha, beta } = world
    await openJob(world)
    const heard = async (site: { id: string }, at: Date) => [
      (await jobSearchResults(site.id, "cook", 5, database, at)).length,
      (await readJobSuggestions(site.id, "cook", 5, database, at)).length,
      ((await jobSitemapFile(site.id, 0, database, at)) ?? []).length,
      (await newestJobsForFeed(site.id, 5, database, at)).length,
    ]
    expect(await heard(alpha, AT)).toEqual([1, 1, 1, 1])
    expect(await heard(beta, AT)).toEqual([0, 0, 0, 0])
    expect(await heard(alpha, OVER)).toEqual([0, 0, 0, 0])
    await setPageVisibility(alpha.id, { path: "/jobs", visibility: "members" }, database)
    expect(await heard(alpha, AT)).toEqual([0, 0, 0, 0])
  })

  it("gives Google an open job with its pay and never its tips, and nothing without a country or once closed", async () => {
    const { database, alpha } = world
    const id = await openJob(world, { placeAddress: "" })
    const read = async (at = AT) => {
      const page = (await readPublicJob(alpha, "line-cook", database, at))!
      return jobJsonLd({ siteUrl: alpha.url, open: page.open, job: page.job })
    }
    expect(await read()).toBeNull()
    await updateJob(alpha.id, id, { listingId: world.harbour.id }, database)
    expect(await read()).toMatchObject({
      "@type": "JobPosting",
      title: "Line cook",
      employmentType: "FULL_TIME",
      hiringOrganization: { name: "Harbour Table" },
      baseSalary: { currency: "CAD", value: { minValue: 20, maxValue: 24, unitText: "HOUR" } },
    })
    expect(JSON.stringify(await read())).not.toMatch(/tips/i)
    expect(await read(OVER)).toBeNull()
  })
})

describe("Report a problem", () => {
  it("lands with the site's other reports under the job's own reasons, and goes with the job", async () => {
    const { database, alpha, beta } = world
    const id = await openJob(world)
    const report = { kind: "job" as const, subjectId: id, reason: "fake", note: "It asks for money.", email: "" }
    await createReport(alpha.id, report, database)
    await expect(createReport(beta.id, report, database)).rejects.toThrow()
    await expect(createReport(alpha.id, { ...report, reason: "nonsense" }, database)).rejects.toThrow()
    const { reports } = await listReports(alpha.id, { kind: "job" }, database)
    expect(reports).toMatchObject([{ kind: "job", subjectId: id, reason: "fake" }])
    await deleteJobs(alpha.id, [id], database)
    expect((await listReports(alpha.id, {}, database)).total).toBe(0)
  })
})
