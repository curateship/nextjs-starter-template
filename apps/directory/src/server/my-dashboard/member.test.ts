import { and, eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { createListing, updateListing } from "@/server/directory/listings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { directoryClaims, directoryListings, directoryOwnerMessages, directorySubmissions } from "@/server/directory/schema"
import { createSubmission } from "@/server/directory/submissions"
import { applyToJob, withdrawMyApplication } from "@/server/jobs/applications"
import { jobApplications } from "@/server/jobs/schema"
import { jobsWorld, mailbox, openJob, type JobsWorld } from "@/server/jobs/test-jobs"
import { memberChoices, saveMemberChoices } from "@/server/my-dashboard/choices"
import { memberEmails, setMemberEmail } from "@/server/my-dashboard/emails"
import { memberComingUp } from "@/lib/my-dashboard/coming-up"
import { memberNeeds } from "@/server/my-dashboard/needs-you"
import { myClaims, mySentIn } from "@/server/my-dashboard/sent-in"
import { mySentMessages } from "@/server/my-dashboard/sent-messages"
import { myFollows } from "@/server/promotions/follows"
import { listingFollows } from "@/server/promotions/schema"
import { customShellContacts, customShellUsers } from "@/server/schema"

/** What the member dashboard reads and changes for one account on one site (task directory/52, Stage 3). */

let world: JobsWorld
let siteId: string
const MAYA = "maya@example.test"
const DAY_MS = 24 * 60 * 60 * 1000

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
  siteId = world.alpha.id
})
afterEach(() => world.client.close())

const userRow = async (id: string) => (await world.database.select().from(customShellUsers).where(eq(customShellUsers.id, id)))[0]!

describe("what a member sent in", () => {
  it("says where each stands, with a link once it is up and the note when it was not used", async () => {
    const { database } = world
    for (const businessName of ["Night Market", "Corner Cafe", "Old Mill"]) {
      await createSubmission(siteId, { businessName, contactEmail: MAYA }, database)
    }
    const set = (name: string, values: Partial<typeof directorySubmissions.$inferInsert>) =>
      database.update(directorySubmissions).set(values).where(eq(directorySubmissions.businessName, name))
    const listing = await createListing(siteId, { title: "Corner Cafe" }, database)
    await updateListing(siteId, listing.id, { status: "published" }, database)
    await set("Corner Cafe", { status: "approved", listingId: listing.id, reviewNote: "Kept for the admins" })
    await set("Old Mill", { status: "rejected", reviewNote: "It closed in May." })

    const sent = Object.fromEntries((await mySentIn(siteId, MAYA, database)).map((row) => [row.name, [row.state, row.href, row.note]]))
    expect(sent).toEqual({
      "Night Market": ["confirm", null, ""],
      "Corner Cafe": ["approved", "/directory/corner-cafe", ""],
      "Old Mill": ["refused", null, "It closed in May."],
    })
    // A page taken down later is no link.
    await database.update(directoryListings).set({ status: "draft" }).where(eq(directoryListings.id, listing.id))
    expect((await mySentIn(siteId, MAYA, database)).find((row) => row.name === "Corner Cafe")!.href).toBeNull()
    expect(await mySentIn(world.beta.id, MAYA, database)).toEqual([])
    expect(await mySentIn(siteId, "other@example.test", database)).toEqual([])
  })

  it("keeps the newest claim of each place, drops an approved one, and lets a refusal go after 30 days", async () => {
    const { database, stranger } = world
    const at = new Date("2026-12-21T17:00:00Z")
    const ask = async (title: string, status: string, daysAgo: number, listingId?: string) => {
      const id = listingId ?? (await createListing(siteId, { title }, database)).id
      const when = new Date(at.getTime() - daysAgo * DAY_MS)
      await database.insert(directoryClaims).values({
        id: uuid(),
        workspaceId: siteId,
        listingId: id,
        userId: stranger.id,
        contactEmail: MAYA,
        claimantName: "Maya",
        status,
        reviewNote: status === "rejected" ? "No proof." : "",
        reviewedAt: status === "pending_review" ? null : when,
        createdAt: when,
        updatedAt: when,
      })
      return id
    }
    const cafe = await ask("Cafe", "rejected", 40)
    await ask("Cafe", "pending_review", 1, cafe)
    await ask("Mill", "rejected", 29)
    await ask("Barn", "rejected", 31)
    await ask("Shop", "approved", 2)

    const claims = await myClaims(siteId, stranger.id, database, at)
    expect(claims.map((claim) => [claim.name, claim.state, claim.note])).toEqual([
      ["Cafe", "waiting", ""],
      ["Mill", "refused", "No proof."],
    ])
    expect(await myClaims(world.beta.id, stranger.id, database, at)).toEqual([])
  })
})

it("lists the messages a member sent while their words are kept", async () => {
  const { database } = world
  const [listing] = await database.select().from(directoryListings).where(eq(directoryListings.workspaceId, siteId)).limit(1)
  const row = { workspaceId: siteId, listingId: listing!.id, senderName: "Maya", message: "Do you take groups?", createdAt: new Date() }
  await database.insert(directoryOwnerMessages).values([
    { ...row, id: uuid(), senderEmail: MAYA, status: "sent" },
    { ...row, id: uuid(), senderEmail: MAYA, status: "failed" },
    { ...row, id: uuid(), senderEmail: "other@example.test", status: "sent" },
  ])
  expect(await mySentMessages(siteId, MAYA, database)).toMatchObject([{ about: listing!.title, message: "Do you take groups?" }])
  expect(await mySentMessages(world.beta.id, MAYA, database)).toEqual([])
})

it("withdraws an application for the account that sent it and nobody else", async () => {
  const { database, stranger, owner } = world
  const jobId = await openJob(world)
  await applyToJob(
    world.alpha,
    jobId,
    { name: "Sam", email: "sam@example.test", note: "I live nearby.", answer: "" },
    { ip: "10.0.0.1", userId: stranger.id },
    null,
    { database, send: mailbox().send, takesResumes: false }
  )
  const [sent] = await database.select({ id: jobApplications.id }).from(jobApplications)
  await expect(withdrawMyApplication(siteId, owner.id, sent!.id, database)).rejects.toThrow("not here any more")
  await expect(withdrawMyApplication(world.beta.id, stranger.id, sent!.id, database)).rejects.toThrow("not here any more")
  await withdrawMyApplication(siteId, stranger.id, sent!.id, database)
  expect(await database.select().from(jobApplications)).toEqual([])
})

describe("the emails a member gets", () => {
  const follow = async (at: Date) => {
    const [listing] = await world.database.select({ id: directoryListings.id }).from(directoryListings).where(eq(directoryListings.workspaceId, siteId))
    await world.database
      .insert(listingFollows)
      .values({ id: uuid(), workspaceId: siteId, listingId: listing!.id, userId: world.stranger.id, toldThrough: at, createdAt: at })
  }
  const switches = async () =>
    Object.fromEntries(
      (await memberEmails(siteId, await userRow(world.stranger.id), MAYA, world.database)).switches.map((each) => [each.email, each.refused ?? each.on])
    )
  const set = (email: Parameters<typeof setMemberEmail>[3]["email"], on: boolean, at?: Date) =>
    setMemberEmail(siteId, world.stranger, MAYA, { email, on }, world.database, at)

  it("have a switch only where there is something to send", async () => {
    expect(await switches()).toEqual({ newsletter: false, automated: true })
    await follow(new Date())
    expect(await switches()).toEqual({ newsletter: false, follows: true, automated: true })
  })

  it("about followed places stop without letting go of them, and start again from that moment", async () => {
    await follow(new Date("2026-12-01T12:00:00Z"))
    await set("follows", false)
    expect(await switches()).toMatchObject({ follows: false })
    expect(await myFollows(siteId, world.stranger.id, "2026-12-21T12:00", world.database)).toHaveLength(1)
    const back = new Date("2026-12-21T17:00:00Z")
    await set("follows", true, back)
    const [row] = await world.database.select({ toldThrough: listingFollows.toldThrough }).from(listingFollows)
    expect(row!.toldThrough).toEqual(back)
  })

  it("end the newsletter at once, never start it without the emailed link, and leave a bounced address alone", async () => {
    const contact = (status: string) =>
      world.database.insert(customShellContacts).values({
        id: uuid(),
        workspaceId: siteId,
        email: MAYA,
        status,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    await contact("subscribed")
    expect(await switches()).toMatchObject({ newsletter: true })
    await set("newsletter", false)
    expect(await switches()).toMatchObject({ newsletter: false })
    await expect(set("newsletter", true)).rejects.toThrow("link in an email")
    await world.database
      .update(customShellContacts)
      .set({ status: "bounced" })
      .where(and(eq(customShellContacts.workspaceId, siteId), eq(customShellContacts.email, MAYA)))
    const [newsletter] = (await memberEmails(siteId, await userRow(world.stranger.id), MAYA, world.database)).switches
    expect(newsletter).toEqual({ email: "newsletter", on: false, refused: true })
  })

  it("that the site sends by itself are the same switch as the link in them", async () => {
    await set("automated", false)
    expect((await userRow(world.stranger.id)).automatedMailOffAt).not.toBeNull()
    await set("automated", true)
    expect((await userRow(world.stranger.id)).automatedMailOffAt).toBeNull()
  })

  it("keep one choice when the other changes", async () => {
    await saveMemberChoices(siteId, world.stranger.id, { followMail: false }, world.database)
    await saveMemberChoices(siteId, world.stranger.id, { nameOnLists: true }, world.database)
    expect(await memberChoices(siteId, world.stranger.id, world.database)).toEqual({ nameOnLists: true, followMail: false })
  })
})

describe("Needs you", () => {
  const code = (id: string, endDate: string | null, more = {}) => ({
    id,
    code: id,
    dealTitle: id,
    headline: "",
    listingTitle: "Cafe",
    claimedAt: new Date(),
    usedAt: null,
    endDate,
    ended: false,
    opens: true,
    ...more,
  })
  const sent = (id: string, kind: "listing" | "event" | "tip", state: "confirm" | "waiting" = "confirm") => ({
    id,
    kind,
    name: id,
    state,
    sentAt: new Date(),
    href: null,
    note: "",
  })

  it("has a code in its deal's last three days, and one row for the listing link that can be sent again", () => {
    const needs = memberNeeds(
      {
        signUps: [],
        codes: [
          code("third day", "2027-01-04"),
          code("fourth day", "2027-01-05"),
          code("today", "2027-01-02"),
          code("used", "2027-01-02", { usedAt: new Date() }),
          code("no end", null),
        ],
        sentIn: [sent("Newest", "listing"), sent("Older", "listing"), sent("Fair", "event"), sent("Tip", "tip"), sent("Read", "tip", "waiting")],
        claims: [],
      },
      "2027-01-02"
    )
    expect(needs.map((need) => need.title)).toEqual(["today", "third day", "Newest", "Tip"])
  })

  it("and Coming up share every code between them, with none in both", () => {
    const found = { signUps: [], codes: [code("third day", "2027-01-04"), code("fourth day", "2027-01-05")], viewings: [], sentIn: [], claims: [] }
    const needs = memberNeeds(found, "2027-01-02")
    expect(needs.map((need) => need.title)).toEqual(["third day"])
    expect(memberComingUp(found, needs, "2027-01-02").map((row) => row.name)).toEqual(["fourth day"])
  })
})
