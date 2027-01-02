import { eq } from "drizzle-orm"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { OWNER_MESSAGE_FAILED } from "@/lib/directory/owner-message-sentences"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { sendOwnerMessage } from "@/server/directory/owner-messages"
import { directorySettings } from "@/server/directory/schema"
import { applyToJob } from "@/server/jobs/applications"
import { decideJob } from "@/server/jobs/owner-jobs"
import { siteJobs } from "@/server/jobs/schema"
import { jobsWorld, mailbox, openJob, type JobsWorld } from "@/server/jobs/test-jobs"
import { noticeLinks, ringBell } from "@/server/my-dashboard/notices"
import { directoryNoticeLinks } from "@/server/my-dashboard/schema"
import { customShellNotifications, customShellUsers } from "@/server/schema"
import { insertUser } from "@/server/test-support"

/** The notice beside each email (task directory/52, Part 6): who gets it, what it says and where it goes. */

let world: JobsWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
})
afterEach(() => world.client.close())

/** Every notice, as its reader, its words and its address. */
const notices = () =>
  world.database
    .select({ userId: customShellNotifications.recipientUserId, text: customShellNotifications.message, href: directoryNoticeLinks.href })
    .from(customShellNotifications)
    .innerJoin(directoryNoticeLinks, eq(directoryNoticeLinks.noticeId, customShellNotifications.id))

const ring = (email: string, siteId = world.alpha.id) =>
  ringBell({ siteId, to: { email }, text: "Night Market was accepted", href: "/my/sent" }, world.database)

it("finds an account by an email it has confirmed, on its own site only", async () => {
  const user = await insertUser(world.database, { email: "maya@example.test" })
  const set = (values: Partial<typeof customShellUsers.$inferInsert>) =>
    world.database.update(customShellUsers).set(values).where(eq(customShellUsers.id, user.id))

  await set({ siteId: world.alpha.id, role: "member", emailVerifiedAt: null })
  await ring("maya@example.test")
  await ring("nobody@example.test")
  expect(await notices()).toEqual([])

  await set({ emailVerifiedAt: new Date() })
  await ring("maya@example.test", world.beta.id)
  expect(await notices()).toEqual([])
  await ring("Maya@Example.test ")
  expect(await notices()).toEqual([{ userId: user.id, text: "Night Market was accepted", href: "/my/sent" }])
})

it("gives a notice's address to its own reader and nobody else", async () => {
  await ringBell({ siteId: world.alpha.id, to: { userId: world.owner.id }, text: "A", href: "/my" }, world.database)
  const [row] = await world.database.select({ id: customShellNotifications.id }).from(customShellNotifications)
  expect(await noticeLinks(world.owner.id, [row!.id], world.database)).toEqual({ [row!.id]: "/my" })
  expect(await noticeLinks(world.stranger.id, [row!.id], world.database)).toEqual({})
})

it("never stops what it is about when it can't be written", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  await ringBell({ siteId: world.alpha.id, to: { userId: "nobody" }, text: "A", href: "/my" }, world.database)
  expect(await notices()).toEqual([])
  expect(warn).toHaveBeenCalledOnce()
  warn.mockRestore()
})

const takeMessages = () =>
  world.database.insert(directorySettings).values({ workspaceId: world.alpha.id, ownerMessagesEnabled: true, createdAt: new Date(), updatedAt: new Date() })

it("tells the owner about a message, without the sender's name", async () => {
  await takeMessages()
  const from = { name: "Sam Reed", email: "sam@example.test", message: "Are you open on Monday?" }
  await sendOwnerMessage(world.alpha, world.harbour.id, from, { database: world.database, send: mailbox().send })
  expect(await notices()).toEqual([{ userId: world.owner.id, text: "New message about Harbour Table", href: `/my/business/messages?listing=${world.harbour.id}` }])
})

it("says nothing when the message's email failed, because the visitor was told it did not go", async () => {
  await takeMessages()
  const from = { name: "Sam Reed", email: "sam@example.test", message: "Are you open on Monday?" }
  const send = (async () => {
    throw new Error("down")
  }) as unknown as ReturnType<typeof mailbox>["send"]
  await expect(sendOwnerMessage(world.alpha, world.harbour.id, from, { database: world.database, send })).rejects.toThrow(OWNER_MESSAGE_FAILED)
  expect(await notices()).toEqual([])
})

it("tells an owner about an applicant and about the admin's answer, and no admin about their own job", async () => {
  const apply = (jobId: string, email: string) =>
    applyToJob(
      world.alpha,
      jobId,
      { name: "Sam", email, note: "I live nearby.", answer: "" },
      { ip: "10.0.0.1", userId: null },
      null,
      { database: world.database, send: mailbox().send, takesResumes: false }
    )
  const jobId = await openJob(world)
  await apply(jobId, "one@example.test")
  expect(await notices()).toEqual([])

  const owned = { ownerUserId: world.owner.id, listingId: world.harbour.id }
  await world.database.update(siteJobs).set(owned).where(eq(siteJobs.id, jobId))
  await apply(jobId, "two@example.test")
  const applicant = { userId: world.owner.id, text: "New applicant for Line cook", href: `/my/business/jobs?applicants=${jobId}` }
  expect(await notices()).toEqual([applicant])

  await world.database.update(siteJobs).set({ status: "waiting" }).where(eq(siteJobs.id, jobId))
  await decideJob(world.alpha, jobId, { approve: false, adminId: world.admin.id }, { database: world.database, send: mailbox().send })
  expect(await notices()).toEqual([
    applicant,
    { userId: world.owner.id, text: "Line cook was not approved", href: `/my/business/jobs?listing=${world.harbour.id}` },
  ])
})
