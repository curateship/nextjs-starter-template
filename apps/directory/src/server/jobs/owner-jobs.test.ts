import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { directoryClaims } from "@/server/directory/schema"
import { applyToJob } from "@/server/jobs/applications"
import { findJob, getJobRecord, jobTabCounts, listJobs } from "@/server/jobs/jobs"
import { jobsOverview } from "@/server/jobs/jobs-dashboard"
import {
  changeOwnerJob,
  decideJob,
  fillOwnerJob,
  ownerApplicants,
  ownerJobsFor,
  ownerMayOpenJob,
  postOwnerJobAgain,
  sendOwnerJob,
  setOwnerApplicantStage,
  withdrawOwnerJob,
  type OwnerJobSend,
} from "@/server/jobs/owner-jobs"
import { siteJobs } from "@/server/jobs/schema"
import { DAY_MS, jobRow, jobsWorld, lineCook, mailbox, type JobsWorld } from "@/server/jobs/test-jobs"

/** Jobs a listing's owner posts: only at their own listing, and only an admin puts them up. */

let world: JobsWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
})
afterEach(() => world.client.close())

const idOf = (result: OwnerJobSend) => {
  if (result.outcome !== "sent") throw new Error(result.problem)
  return result.id
}
const problemOf = (result: OwnerJobSend) => (result.outcome === "refused" ? result.problem : "")

const send = (overrides = {}) =>
  sendOwnerJob(world.owner.id, world.claimId, lineCook(overrides), world.database)

const decide = (id: string, approve: boolean, note = "") => {
  const mail = mailbox()
  return decideJob(world.alpha, id, { approve, note, adminId: world.admin.id }, { database: world.database, send: mail.send }).then(
    (answer) => ({ ...answer, mail: mail.sent })
  )
}
const sentAndOpen = async (overrides = {}) => {
  const id = idOf(await send(overrides))
  await decide(id, true)
  return id
}
const card = async () => (await ownerJobsFor(world.owner.id, world.database)).jobs[world.harbour.id]!

describe("an owner's new job", () => {
  it("waits for an admin, and its 30 days start at the approval", async () => {
    const { database, alpha } = world
    const id = idOf(await send())
    expect(await findJob(alpha.id, id, database)).toMatchObject({ status: "waiting", openedAt: null, fromOwner: true })
    expect((await listJobs(alpha.id, { tab: "waiting" }, database)).jobs).toMatchObject([{ id, title: "Line cook", changesJobId: null }])
    // Overview and the tab give one number.
    expect((await jobTabCounts(alpha.id, {}, database)).waiting).toBe(1)
    expect(await jobsOverview(alpha.id, database)).toMatchObject({ waiting: 1, oldestWaiting: expect.any(Date) })

    const before = Date.now()
    const answer = await decide(id, true)
    const row = (await jobRow(database, id))!
    expect(row.status).toBe("open")
    expect(row.closesAt!.getTime()).toBeGreaterThanOrEqual(before + 30 * DAY_MS)
    expect(answer.emailed).toBe(true)
    expect(answer.mail[0]).toMatchObject({ to: "owner@harbour.test", subject: "Line cook was approved" })
    await expect(decide(id, true)).rejects.toThrow()
  })

  it("is refused without pay, from another account, with another site's claim, and with the page off", async () => {
    const { database, claimId, stranger, owner, alpha } = world
    expect(problemOf(await send({ payFromCents: null, payToCents: null }))).toContain("pay")
    expect(problemOf(await sendOwnerJob(stranger.id, claimId, lineCook(), database))).not.toBe("")
    await database.update(directoryClaims).set({ status: "pending_review" }).where(eq(directoryClaims.id, claimId))
    expect(problemOf(await sendOwnerJob(owner.id, claimId, lineCook(), database))).not.toBe("")
    await database.update(directoryClaims).set({ status: "approved" }).where(eq(directoryClaims.id, claimId))
    await setPageVisibility(alpha.id, { path: "/jobs", visibility: "off" }, database)
    expect(problemOf(await send())).toContain("switched off")
    expect((await listJobs(alpha.id, { tab: "waiting" }, database)).total).toBe(0)
  })

  it("rejected stays with the owner with the note, and waits again once it is fixed", async () => {
    const { database, alpha } = world
    const id = idOf(await send())
    const answer = await decide(id, false, "Say which shifts.")
    expect(answer.mail[0]!.lines.join(" ")).toContain("Say which shifts.")
    // At the listing it is for: an owner can have several.
    expect(answer.mail[0]!.action?.url).toMatch(new RegExp(`/my/business/jobs\\?listing=${world.harbour.id}$`))
    expect(await jobTabCounts(alpha.id, {}, database)).toEqual({ open: 0, waiting: 0, closed: 0, draft: 0 })
    expect((await card())[0]).toMatchObject({ status: "refused", reviewNote: "Say which shifts." })
    expect(idOf(await changeOwnerJob(world.owner.id, id, lineCook({ shifts: ["evenings"] }), database))).toBe(id)
    expect(await findJob(alpha.id, id, database)).toMatchObject({ status: "waiting", shifts: ["evenings"], reviewNote: "" })
  })

  it("warns when the same place already has a job with that title", async () => {
    const first = await sentAndOpen()
    const second = idOf(await send({ title: "  LINE   cook " }))
    expect((await getJobRecord(world.alpha.id, second, world.database))!.sameJob).toMatchObject({
      id: first,
      status: "open",
    })
  })
})

describe("a change to a live job", () => {
  it("leaves the live job alone until it is approved, and adds no days", async () => {
    const { database, alpha, owner } = world
    const id = await sentAndOpen()
    const live = (await jobRow(database, id))!
    expect(problemOf(await changeOwnerJob(owner.id, id, lineCook(), database))).toBe("Nothing is different from the live job.")

    const change = idOf(await changeOwnerJob(owner.id, id, lineCook({ payToCents: 2600 }), database))
    expect(await findJob(alpha.id, id, database)).toMatchObject({ status: "open", payToCents: 2400 })
    expect((await getJobRecord(alpha.id, change, database))!.live!.id).toBe(id)
    expect((await getJobRecord(alpha.id, id, database))!.waitingChangeId).toBe(change)
    expect(problemOf(await changeOwnerJob(owner.id, id, lineCook({ payToCents: 2700 }), database))).toContain("still waiting")
    expect((await card())[0]!.change).toEqual({ status: "waiting", note: "" })

    // A place the admin typed on the live job, kept for when the listing is taken off it.
    await database.update(siteJobs).set({ placeName: "Harbour Table Kitchen" }).where(eq(siteJobs.id, id))

    expect(await decide(change, true)).toMatchObject({ jobId: id, change: true, emailed: true })
    const after = (await jobRow(database, id))!
    expect(after).toMatchObject({ payToCents: 2600, slug: live.slug, placeName: "Harbour Table Kitchen" })
    expect(after.closesAt).toEqual(live.closesAt)
    expect(await jobRow(database, change)).toBeUndefined()
  })

  it("turned down, says why and lets the owner send another", async () => {
    const { database, owner } = world
    const id = await sentAndOpen()
    const change = idOf(await changeOwnerJob(owner.id, id, lineCook({ title: "Chef" }), database))
    await decide(change, false, "Too vague.")
    expect((await card())[0]).toMatchObject({ status: "open", change: { status: "refused", note: "Too vague." } })
    idOf(await changeOwnerJob(owner.id, id, lineCook({ title: "Sous chef" }), database))
    expect((await card())[0]!.change).toEqual({ status: "waiting", note: "" })
  })
})

describe("withdrawn while it waits", () => {
  it("takes back a new job, but only the owner's own and only while it waits", async () => {
    const { database, alpha, owner, stranger } = world
    const id = idOf(await send())
    expect(await withdrawOwnerJob(stranger.id, id, database)).toEqual({ withdrawn: false, problem: "That job is not one of yours." })
    expect(await withdrawOwnerJob(owner.id, id, database)).toEqual({ withdrawn: true })
    expect(await jobRow(database, id)).toBeUndefined()
    expect(await jobsOverview(alpha.id, database)).toMatchObject({ waiting: 0, oldestWaiting: null })

    const open = await sentAndOpen({ title: "Host" })
    expect((await withdrawOwnerJob(owner.id, open, database)).withdrawn).toBe(false)
    expect(await jobRow(database, open)).toMatchObject({ status: "open" })
  })

  it("takes back a change and leaves the live job as it was", async () => {
    const { database, owner } = world
    const id = await sentAndOpen()
    const change = idOf(await changeOwnerJob(owner.id, id, lineCook({ payToCents: 2600 }), database))
    expect(await withdrawOwnerJob(owner.id, id, database)).toEqual({ withdrawn: true })
    expect(await jobRow(database, change)).toBeUndefined()
    expect(await jobRow(database, id)).toMatchObject({ status: "open", payToCents: 2400 })
    expect((await card())[0]!.change).toBeNull()
    // Nothing waits now, so there is nothing left to take back.
    expect(await withdrawOwnerJob(owner.id, id, database)).toEqual({ withdrawn: false, problem: "Somebody has already dealt with this one." })
  })

  it("does nothing to a change the admin already answered", async () => {
    const { database, owner } = world
    const id = await sentAndOpen()
    const change = idOf(await changeOwnerJob(owner.id, id, lineCook({ title: "Chef" }), database))
    await decide(change, false, "Too vague.")
    expect((await withdrawOwnerJob(owner.id, id, database)).withdrawn).toBe(false)
    expect(await jobRow(database, change)).toMatchObject({ status: "refused" })
  })
})

describe("filled, and posted again", () => {
  it("closes at once and answers the change that waited", async () => {
    const { database, owner, stranger } = world
    const id = await sentAndOpen()
    const change = idOf(await changeOwnerJob(owner.id, id, lineCook({ title: "Chef" }), database))
    expect((await fillOwnerJob(stranger.id, id, database)).filled).toBe(false)
    expect(await fillOwnerJob(owner.id, id, database)).toEqual({ filled: true })
    expect(await fillOwnerJob(owner.id, id, database)).toEqual({ filled: true })
    expect(await jobRow(database, id)).toMatchObject({ status: "closed", closeReason: "filled" })
    expect(await jobRow(database, change)).toMatchObject({ status: "refused" })
  })

  it("posts a closed job again as a new one that waits, without a start day that has been", async () => {
    const { database, owner, alpha } = world
    const id = await sentAndOpen({ startDate: "2026-12-01" })
    expect(problemOf(await postOwnerJobAgain(owner.id, id, "2026-12-21", database))).toContain("not closed")
    await fillOwnerJob(owner.id, id, database)
    const again = idOf(await postOwnerJobAgain(owner.id, id, "2026-12-21", database))
    expect(again).not.toBe(id)
    expect(await findJob(alpha.id, again, database)).toMatchObject({
      status: "waiting",
      title: "Line cook",
      slug: "line-cook-2",
      startDate: null,
      applications: 0,
    })
  })
})

describe("the people who applied", () => {
  const apply = (jobId: string, email: string) =>
    applyToJob(
      world.alpha,
      jobId,
      { name: "Sam Reed", email, note: "", answer: "" },
      { ip: "10.0.0.1", userId: null },
      null,
      { database: world.database, send: mailbox().send }
    )

  it("are opened only by the owner who posted the job, while they still have the listing", async () => {
    const { database, owner, stranger, claimId } = world
    const id = await sentAndOpen()
    await apply(id, "sam@example.test")
    expect((await ownerApplicants(owner.id, id, database))!.applicants.map((one) => one.email)).toEqual(["sam@example.test"])
    expect(await ownerApplicants(stranger.id, id, database)).toBeNull()
    expect((await card())[0]).toMatchObject({ applications: 1, applicants: 1 })

    // The résumé download asks this one question of anybody who is not an admin.
    expect(await ownerMayOpenJob(owner.id, id, database)).toBe(true)
    expect(await ownerMayOpenJob(stranger.id, id, database)).toBe(false)
    await database.update(directoryClaims).set({ status: "rejected" }).where(eq(directoryClaims.id, claimId))
    expect(await ownerMayOpenJob(owner.id, id, database)).toBe(false)
    await database.update(directoryClaims).set({ status: "approved" }).where(eq(directoryClaims.id, claimId))

    // A new owner of the same listing sees none of the old owner's.
    await database.update(directoryClaims).set({ userId: stranger.id }).where(eq(directoryClaims.id, claimId))
    expect(await ownerApplicants(stranger.id, id, database)).toBeNull()
    expect(await ownerApplicants(owner.id, id, database)).toBeNull()
    expect(await ownerMayOpenJob(owner.id, id, database)).toBe(false)
    expect((await ownerJobsFor(stranger.id, database)).jobs).toEqual({})
  })

  it("move between stages, and one marked Not a fit is told only when asked, and once", async () => {
    const { database, owner, stranger, alpha } = world
    const id = await sentAndOpen()
    await apply(id, "sam@example.test")
    const [one] = (await ownerApplicants(owner.id, id, database))!.applicants
    const mail = mailbox()
    const move = (userId: string, stage: "contacted" | "not_a_fit", emailThem = false) =>
      setOwnerApplicantStage(userId, { jobId: id, applicationId: one!.id, stage, emailThem }, async () => alpha, {
        database,
        send: mail.send,
      })
    await expect(move(stranger.id, "contacted")).rejects.toThrow()
    await move(owner.id, "contacted")
    await move(owner.id, "not_a_fit")
    expect(mail.sent).toEqual([])
    expect(await move(owner.id, "not_a_fit", true)).toEqual({ emailed: true })
    await move(owner.id, "not_a_fit", true)
    expect(mail.sent.map((email) => email.to)).toEqual(["sam@example.test"])
    expect((await ownerApplicants(owner.id, id, database))!.applicants[0]).toMatchObject({ stage: "not_a_fit" })
  })
})
