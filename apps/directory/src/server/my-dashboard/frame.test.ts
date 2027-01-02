import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { createWrittenPage, updateWrittenPage } from "@/server/content/written-pages"
import { savePageWords } from "@/server/directory/settings"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { applyToJob } from "@/server/jobs/applications"
import { jobsWorld, mailbox, openJob, type JobsWorld } from "@/server/jobs/test-jobs"
import { businessOf, myFrame } from "@/server/my-dashboard/frame"
import { confirmedEmail, onTheirSite } from "@/server/my-dashboard/who"
import { readHelpPage } from "@/server/my-dashboard/help"
import { insertUser } from "@/server/test-support"

/** Which entries the member dashboard's left list has, and whose business it links to (task directory/52). */

let world: JobsWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await jobsWorld()
})
afterEach(() => world.client.close())

describe("the member dashboard's left list", () => {
  const entriesOf = async (user: { id: string }, siteId = world.alpha.id) =>
    (await myFrame({ id: user.id, siteId, email: "nobody@example.test", emailVerifiedAt: null }, world.database)).entries

  it("has Applications once the site has a job, and only on that site", async () => {
    expect(await entriesOf(world.stranger)).toEqual(["overview", "saved", "sent", "profile"])
    const jobId = await openJob(world)
    expect(await entriesOf(world.stranger)).toEqual(["overview", "saved", "applications", "sent", "profile"])
    expect(await entriesOf(world.stranger, world.beta.id)).toEqual(["overview", "saved", "sent", "profile"])

    await applyToJob(
      world.alpha,
      jobId,
      { name: "Sam", email: "sam@example.test", note: "I live nearby.", answer: "" },
      { ip: "10.0.0.1", userId: world.stranger.id },
      null,
      { database: world.database, send: mailbox().send, takesResumes: false }
    )
    expect(await entriesOf(world.stranger)).toContain("applications")
  })
})

describe("Help and the admin's own words", () => {
  const frameOf = () => myFrame({ id: world.stranger.id, siteId: world.alpha.id, email: "x@example.test", emailVerifiedAt: null }, world.database)

  it("has Help while something is written at /help and it is not switched off", async () => {
    expect((await frameOf()).entries).not.toContain("help")
    const { id } = await createWrittenPage(world.alpha.id, { path: "/help", title: "How it works" }, world.database)
    // Only a title so far, so the page would be blank.
    expect((await frameOf()).entries).not.toContain("help")
    await updateWrittenPage(world.alpha.id, id, { image: "https://media.test/help.png" }, world.database)
    expect((await frameOf()).entries).toEqual(["overview", "saved", "sent", "help", "profile"])
    expect((await readHelpPage(world.alpha.id, world.database))!.page.title).toBe("How it works")
    expect(await readHelpPage(world.beta.id, world.database)).toBeNull()
    await setPageVisibility(world.alpha.id, { path: "/help", visibility: "off" }, world.database)
    expect((await frameOf()).entries).not.toContain("help")
  })

  it("reads what was typed for the member dashboard", async () => {
    expect((await frameOf()).words).toEqual({ title: "", intro: "" })
    await savePageWords(world.alpha.id, "my", { title: "Hello {name}", intro: "" }, world.database)
    expect((await frameOf()).words.title).toBe("Hello {name}")
  })
})

describe("the business a member looks after", () => {
  it("is their listings on that site and nowhere else", async () => {
    expect(await businessOf(world.owner.id, world.alpha.id, world.database)).toEqual({ name: "Harbour Table", listings: 1 })
    expect(await businessOf(world.owner.id, world.beta.id, world.database)).toBeNull()
    expect(await businessOf(world.stranger.id, world.alpha.id, world.database)).toBeNull()
  })
})

describe("whose records they are", () => {
  it("keeps the rows of the account's own site", async () => {
    const rows = [{ siteId: world.alpha.id }, { siteId: world.beta.id }]
    expect(await onTheirSite({ siteId: world.beta.id }, rows)).toEqual([{ siteId: world.beta.id }])
  })

  it("matches nothing by an email nobody confirmed", async () => {
    const user = await insertUser(world.database, { email: "Maya@Example.test" })
    expect(confirmedEmail({ ...user, emailVerifiedAt: null })).toBeNull()
    expect(confirmedEmail({ ...user, emailVerifiedAt: new Date() })).toBe("maya@example.test")
  })
})
