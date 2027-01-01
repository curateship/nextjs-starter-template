import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { deleteListings } from "@/server/directory/listings"
import { directoryOwnerMessages } from "@/server/directory/schema"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import {
  APPLY_CLOSED,
  applyToJob,
  deleteApplications,
  findApplication,
  forgetOldApplications,
  listApplications,
  myApplications,
  resumeOf,
  setApplicationsStage,
} from "@/server/jobs/applications"
import { closeJobs, deleteJobs, findJob, updateJob } from "@/server/jobs/jobs"
import { askAboutJob } from "@/server/jobs/questions"
import { deleteQueuedResumes, lockFile, unlockFile } from "@/server/jobs/resumes"
import { jobApplications, jobFilesToDelete } from "@/server/jobs/schema"
import { AT, DAY_MS, jobRow, jobsWorld, mailbox, openJob, type JobsWorld } from "@/server/jobs/test-jobs"

/** Applying on the site: who is told, what is kept, and when it goes. */

let world: JobsWorld
beforeEach(async () => {
  vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "0123456789abcdef0123456789abcdef")
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await world.client.close()
})

const PDF = new TextEncoder().encode("%PDF-1.7 a résumé")
const file = (bytes: Uint8Array, name = "resume.pdf") => ({ name, size: bytes.byteLength, bytes: async () => bytes })

type Options = {
  name?: string
  email?: string
  note?: string
  answer?: string
  userId?: string | null
  ip?: string
  resume?: ReturnType<typeof file> | null
  siteOf?: "alpha" | "beta"
  at?: Date
  /** The site has no way to send email. */
  noMail?: boolean
}

function apply(jobId: string, options: Options = {}) {
  const mail = mailbox()
  const stored: string[] = []
  return applyToJob(
    world[options.siteOf ?? "alpha"],
    jobId,
    { name: options.name ?? "Sam Reed", email: options.email ?? "Sam@Example.test", note: options.note ?? "I live nearby.", answer: options.answer ?? "" },
    { ip: options.ip ?? "10.0.0.1", userId: options.userId ?? null },
    options.resume ?? null,
    {
      database: world.database,
      send: options.noMail ? ((async () => ({ delivered: false })) as unknown as typeof mail.send) : mail.send,
      at: options.at ?? AT,
      takesResumes: true,
      store: async (siteId) => {
        const path = `job-files/${siteId}/${stored.length + 1}-${Math.random()}`
        stored.push(path)
        return path
      },
    }
  ).then((answer) => ({ answer, sent: mail.sent, stored }))
}
const everybody = () => world.database.select().from(jobApplications)

describe("applying", () => {
  it("tells the employer everything and the applicant nothing they typed", async () => {
    const id = await openJob(world)
    const { answer, sent } = await apply(id)
    expect(answer).toEqual({ sent: true, mailed: true })
    const [employer, applicant] = sent
    expect(employer).toMatchObject({ to: "jobs@harbour.test", replyTo: "sam@example.test" })
    expect(employer!.lines.join(" ")).toContain("I live nearby.")
    expect(applicant!.to).toBe("sam@example.test")
    expect(JSON.stringify(applicant)).not.toContain("I live nearby.")
    expect(JSON.stringify(applicant)).not.toContain("Sam Reed")
    expect((await findJob(world.alpha.id, id, world.database))!.applications).toBe(1)
  })

  it("keeps the application when no email can go out, and does not claim one did", async () => {
    const id = await openJob(world)
    expect((await apply(id, { noMail: true })).answer).toEqual({ sent: true, mailed: false })
    expect(await everybody()).toHaveLength(1)
  })

  it("says the same thing the second time, and keeps and sends nothing", async () => {
    const id = await openJob(world)
    await apply(id)
    const again = await apply(id, { email: "sam@example.test ", resume: file(PDF) })
    expect(again).toMatchObject({ answer: { sent: true }, sent: [], stored: [] })
    expect(await everybody()).toHaveLength(1)
  })

  it("is refused on a job that is closed, over, another site's, or taken on the employer's page", async () => {
    const { database, alpha } = world
    const id = await openJob(world)
    const closed = { answer: { sent: false, problem: APPLY_CLOSED }, sent: [] }
    expect(await apply(id, { siteOf: "beta" })).toMatchObject(closed)
    expect(await apply(id, { at: new Date(AT.getTime() + 31 * DAY_MS) })).toMatchObject(closed)
    const linked = await openJob(world, { applyBy: "link", applyUrl: "https://harbour.test/jobs" })
    expect(await apply(linked)).toMatchObject(closed)
    await closeJobs(alpha.id, [id], database)
    expect(await apply(id)).toMatchObject(closed)
    expect(await everybody()).toEqual([])
  })

  it("needs the employer's own question answered only when they say so", async () => {
    const must = await openJob(world, { question: "Do you have your Smart Serve?", questionRequired: true })
    expect((await apply(must)).answer).toEqual({
      sent: false,
      problems: { answer: "This one needs an answer." },
    })
    expect((await apply(must, { answer: "Yes" })).answer).toEqual({ sent: true, mailed: true })
    const may = await openJob(world, { question: "Any allergies?", questionRequired: false })
    expect((await apply(may)).answer).toEqual({ sent: true, mailed: true })
  })

  it("stops an address that sends too many, and lets others through", async () => {
    const id = await openJob(world)
    for (let count = 0; count < 9; count += 1) await apply(id, { email: `p${count}@example.test` })
    expect((await apply(id, { email: "p10@example.test" })).answer).toMatchObject({ sent: false })
    expect((await apply(id, { email: "p11@example.test", ip: "10.0.0.2" })).answer).toEqual({ sent: true, mailed: true })
  })

  it("never lets an email name a second person to reply to", async () => {
    const id = await openJob(world)
    expect((await apply(id, { email: "sam@example.test,boss@example.test" })).answer).toMatchObject({ sent: false })
  })
})

describe("a résumé", () => {
  it("is unreadable where it is stored, and whole when it is opened", () => {
    const locked = lockFile(PDF)
    expect(Buffer.from(locked).includes(Buffer.from("%PDF"))).toBe(false)
    expect(Buffer.from(locked).includes(Buffer.from("résumé"))).toBe(false)
    expect(Buffer.from(unlockFile(locked)).equals(Buffer.from(PDF))).toBe(true)
    expect(Buffer.from(lockFile(PDF)).equals(Buffer.from(locked))).toBe(false)
    const changed = Uint8Array.from(locked)
    changed[changed.length - 1]! ^= 1
    expect(() => unlockFile(changed)).toThrow()
  })

  it("is refused when the file is not what its name says", async () => {
    const id = await openJob(world)
    const html = new TextEncoder().encode("<script>alert(1)</script>")
    expect(await apply(id, { resume: file(html) })).toMatchObject({ answer: { sent: false }, stored: [] })
    expect(await apply(id, { resume: file(PDF, "resume.exe") })).toMatchObject({ answer: { sent: false }, stored: [] })
    expect(await everybody()).toEqual([])
  })

  it("is found only by its own site, and is queued to go with the application, the job, or the listing", async () => {
    const { database, alpha, beta, harbour } = world
    const paths: string[] = []
    const withFile = async (patch = {}) => {
      const jobId = await openJob(world, patch)
      const { stored } = await apply(jobId, { resume: file(PDF) })
      paths.push(stored[0]!)
      const [row] = await database.select().from(jobApplications).where(eq(jobApplications.jobId, jobId))
      return { jobId, id: row!.id }
    }
    const one = await withFile()
    const two = await withFile()
    await withFile({ listingId: harbour.id })
    expect(await resumeOf({ id: one.id, workspaceId: alpha.id }, database)).toMatchObject({ name: "resume.pdf" })
    expect(await resumeOf({ id: one.id, workspaceId: beta.id }, database)).toBeNull()

    expect((await deleteApplications(beta.id, [one.id], database)).done).toEqual([])
    await deleteApplications(alpha.id, [one.id], database)
    await deleteJobs(alpha.id, [two.jobId], database)
    await deleteListings(alpha.id, [harbour.id], database)
    const queued = (await database.select().from(jobFilesToDelete)).map((row) => row.path)
    expect(queued.sort()).toEqual([...paths].sort())

    // One that storage would not delete stays for the next pass.
    const removed: string[] = []
    const gone = await deleteQueuedResumes(database, async (path) => {
      if (path === paths[0]) throw new Error("storage is down")
      removed.push(path)
    })
    expect(gone).toBe(2)
    expect((await database.select().from(jobFilesToDelete)).map((row) => [row.path, row.tries])).toEqual([[paths[0], 1]])
  })
})

describe("the dashboard's list", () => {
  it("is one site's, narrowed by stage, job and words", async () => {
    const { database, alpha, beta } = world
    const cook = await openJob(world)
    const host = await openJob(world, { title: "Host" })
    await apply(cook)
    await apply(host, { email: "lee@example.test" })
    const all = await listApplications(alpha.id, {}, database)
    expect(all.total).toBe(2)
    const sam = all.applications.find((row) => row.email === "sam@example.test")!
    expect((await listApplications(beta.id, {}, database)).total).toBe(0)
    expect(await findApplication(beta.id, sam.id, database)).toBeNull()
    expect((await setApplicationsStage(beta.id, [sam.id], "hired", database)).done).toEqual([])
    expect((await setApplicationsStage(alpha.id, [sam.id], "hired", database)).done).toEqual([sam.id])
    expect((await listApplications(alpha.id, { stage: "hired" }, database)).applications.map((row) => row.id)).toEqual([sam.id])
    expect((await listApplications(alpha.id, { jobId: host }, database)).total).toBe(1)
    expect((await listApplications(alpha.id, { search: "host" }, database)).total).toBe(1)
  })

  it("sorts by person, job and stage, a stage in its own order", async () => {
    const { database, alpha } = world
    const cook = await openJob(world)
    const host = await openJob(world, { title: "Host" })
    await apply(host, { name: "bea", email: "bea@example.test" })
    await apply(cook, { name: "Zoe", email: "zoe@example.test" })
    await apply(cook, { name: "Al", email: "al@example.test" })
    const order = async (sort: "person" | "about" | "stage", direction?: "desc") =>
      (await listApplications(alpha.id, { sort, direction }, database)).applications.map((row) => row.name)
    expect(await order("person")).toEqual(["Al", "bea", "Zoe"])
    expect(await order("person", "desc")).toEqual(["Zoe", "bea", "Al"])
    // "Host" comes before "Line cook".
    expect((await order("about"))[0]).toBe("bea")
    const [al] = (await listApplications(alpha.id, { sort: "person" }, database)).applications
    await setApplicationsStage(alpha.id, [al.id], "contacted", database)
    // New comes before Contacted, though C comes before N.
    expect((await order("stage")).at(-1)).toBe("Al")
  })
})

describe("the 90 days", () => {
  it("start when the job closes, and leave only the number", async () => {
    const { database, alpha, stranger } = world
    const id = await openJob(world)
    const still = await openJob(world, { title: "Host" })
    await apply(id, { userId: stranger.id })
    await apply(still, { userId: stranger.id })
    await closeJobs(alpha.id, [id], database)
    const closedAt = (await jobRow(database, id))!.closedAt!
    const after = (days: number) => new Date(closedAt.getTime() + days * DAY_MS)
    expect(await forgetOldApplications(database, after(89))).toBe(0)
    expect(await forgetOldApplications(database, after(91))).toBe(1)
    expect(await forgetOldApplications(database, after(92))).toBe(0)
    expect((await everybody()).map((row) => row.jobId)).toEqual([still])
    expect((await findJob(alpha.id, id, database))!.applications).toBe(1)
  })
})

describe("My applications", () => {
  it("lists only what this account applied to on this site, and never the stage", async () => {
    const { database, alpha, beta, owner, stranger } = world
    const id = await openJob(world)
    await apply(id, { userId: stranger.id })
    const [mine] = await myApplications(alpha.id, stranger.id, database, AT)
    expect(mine).toMatchObject({ jobTitle: "Line cook", placeName: "Corner Cafe", open: true, closedAt: null })
    expect(Object.keys(mine!)).not.toContain("stage")
    expect(await myApplications(beta.id, stranger.id, database, AT)).toEqual([])
    expect(await myApplications(alpha.id, owner.id, database, AT)).toEqual([])
    const over = new Date(AT.getTime() + 31 * DAY_MS)
    expect((await myApplications(alpha.id, stranger.id, database, over))[0]).toMatchObject({
      open: false,
      closedAt: new Date(AT.getTime() + 30 * DAY_MS),
    })
  })
})

describe("Ask about this job", () => {
  const question = { name: "Priya", email: "priya@example.test", message: "Is there parking?" }

  it("goes where applications go, and never on a closed or another site's job", async () => {
    const { database, alpha, beta } = world
    const id = await openJob(world)
    const mail = mailbox()
    const options = { database, send: mail.send, timestamp: AT }
    await askAboutJob(alpha, id, question, options)
    expect(mail.sent[0]).toMatchObject({ to: "jobs@harbour.test", replyTo: "priya@example.test" })
    expect(JSON.stringify(mail.sent[1])).not.toContain("parking")
    expect(await database.select().from(directoryOwnerMessages)).toMatchObject([{ jobId: id, listingId: null }])
    await expect(askAboutJob(beta, id, question, options)).rejects.toThrow()
    await closeJobs(alpha.id, [id], database)
    await expect(askAboutJob(alpha, id, question, options)).rejects.toThrow()
    expect(mail.sent).toHaveLength(2)
  })

  it("goes to whoever posted a job people apply for elsewhere", async () => {
    const { database, alpha } = world
    const id = await openJob(world)
    await updateJob(alpha.id, id, { applyBy: "link", applyUrl: "https://harbour.test/jobs", applyEmail: "" }, database)
    const mail = mailbox()
    await askAboutJob(alpha, id, question, { database, send: mail.send, timestamp: AT })
    expect(mail.sent[0]!.to).toBe("admin@alpha.test")
  })
})
