import { and, eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import { parseStoredBlocks } from "@/lib/broadcasts/blocks"
import { NEWSLETTER_AREA, newsletterBlocksOf, placesIn, readPlacesContent } from "@/lib/newsletters/block-types"
import { uuid } from "@/server/auth/security"
import { setAutomationEnabled } from "@/server/automations/flows"
import { createCategory } from "@/server/directory/categories"
import { setPageVisibility } from "@/server/content/pages"
import { getWorkspaceBroadcast, listWorkspaceBroadcasts, listWorkspaceTemplates } from "@/server/email/broadcasts"
import { confirmNewsletterSignUp, createNewsletterSignUp } from "@/server/newsletter/sign-ups"
import { builtBoxLine, builtLine, openSignUpBoxes, postSignUpBox, readNewsletterRow } from "@/server/newsletters/boxes"
import { getNewsletterPage, newsletterCounts, newsletterOverview } from "@/server/newsletters/dashboard"
import { writeDraft, type WriterDependencies } from "@/server/newsletters/drafts"
import { NewsletterAiError } from "@/server/newsletters/ai-ask"
import { runDraftJob } from "@/server/newsletters/jobs"
import { newsletterNeeds } from "@/server/newsletters/needs"
import { listNewsletters, newsletterDetails, setNewsletterSkipped } from "@/server/newsletters/newsletters"
import { setPicks } from "@/server/newsletters/picks"
import { newsletterDrafts, newsletterJobs } from "@/server/newsletters/schema"
import { readNewsletterSettings, saveNewsletterSettings } from "@/server/newsletters/settings"
import { startNewsletters } from "@/server/newsletters/start"
import { addSubscriber, countSubscribers, listSubscribers, signUpsByBox, takeOffNewsletter } from "@/server/newsletters/subscribers"
import { createNewsletterTemplate, listNewsletterTemplates, newsletterTemplate, templateView } from "@/server/newsletters/templates"
import { AT, closeNewsletterWorld, daysLater, newsletterBlock, newsletterWorld, type NewsletterWorld } from "@/server/newsletters/test-newsletters"
import { copyNewsletterSetup } from "@/server/newsletters/workspace-copy"
import { executeWriteNewsletterStep } from "@/server/newsletters/write-newsletter-step"
import { importWorkspaceContacts, upsertWorkspaceContact } from "@/server/people/contacts"
import { customShellAutomationRuns, customShellAutomations, customShellContacts } from "@/server/schema"

/** The dashboard, the templates, the subscribers and the automation step (task newsletters/01, Parts 4 to 11, 24 to 30 and 56). */

let world: NewsletterWorld
beforeEach(async () => {
  vi.setSystemTime(AT)
  world = await newsletterWorld()
})
afterAll(async () => {
  vi.useRealTimers()
  await closeNewsletterWorld()
})

/** The AI is off, so what a draft holds is what the picker gave it. */
const noAi: WriterDependencies = {
  ai: () => async () => {
    throw new NewsletterAiError("no-key", "No key.")
  },
  weather: async () => [],
}
const draft = (over = {}) => world.issue([], AT, { status: "draft", sentAt: null, subject: "Waiting" }, over)

describe("the Newsletters tab", () => {
  it("lists each view, and the CRM's own list holds none of them", async () => {
    const [waiting, skipped] = [await draft(), await draft({ skippedAt: AT })]
    const sent = await world.issue([], daysLater(-7), { subject: "Went out" })
    const planned = await world.issue([], daysLater(-1), { status: "scheduled", sentAt: null, scheduledAt: daysLater(1) })
    const ids = async (view: "all" | "drafts" | "scheduled" | "sent" | "skipped", words?: string) =>
      (await listNewsletters(world.alpha, { view, words, sort: "written", direction: "desc", limit: 20, offset: 0 }, world.database)).rows.map((row) => row.id)
    expect(await ids("drafts")).toEqual([waiting])
    expect(await ids("skipped")).toEqual([skipped])
    expect(await ids("scheduled")).toEqual([planned])
    expect(await ids("sent")).toEqual([sent])
    expect(await ids("all")).toHaveLength(4)
    expect(await ids("all", "went")).toEqual([sent])
    expect((await newsletterCounts(world.alpha, world.database)).views).toEqual({ all: 4, drafts: 1, scheduled: 1, sent: 1, skipped: 1 })
    expect((await listWorkspaceBroadcasts(world.alpha, {}, world.database)).total).toBe(0)
  })

  it("counts every draft that waits on the Overview, and names the newest", async () => {
    for (const day of [5, 4, 3, 2, 1]) await world.issue([], daysLater(-day), { status: "draft", sentAt: null, subject: `Older by ${day}` })
    const newest = await draft()
    await draft({ skippedAt: AT })
    expect(await newsletterOverview(world.alpha, world.database, AT)).toMatchObject({ waiting: 6, newestDraft: { id: newest, subject: "Waiting" } })
  })

  it("skips a draft and brings it back, and refuses anything else", async () => {
    const id = await draft()
    const isSkipped = async () => Boolean((await newsletterDetails(world.alpha, id, world.database))!.skippedAt)
    await setNewsletterSkipped(world.alpha, id, true, world.database)
    expect(await isSkipped()).toBe(true)
    await setNewsletterSkipped(world.alpha, id, false, world.database)
    expect(await isSkipped()).toBe(false)
    const planned = await world.issue([], AT, { status: "scheduled", sentAt: null, scheduledAt: daysLater(1) })
    await expect(setNewsletterSkipped(world.alpha, planned, true, world.database)).rejects.toThrow("NOT_A_DRAFT")
    await expect(setNewsletterSkipped(world.beta, id, true, world.database)).rejects.toThrow("NOT_A_DRAFT")
  })
})

describe("Needs you", () => {
  it("names drafts, changes, unknown names, picks with no block and who is writing", async () => {
    await createNewsletterTemplate(world.alpha, { name: "Main", blocks: [newsletterBlock("events")] }, world.database)
    const job = await world.job("Line Cook")
    await setPicks(world.alpha, "jobs", [job, uuid()], "in", world.database)
    const place = { key: "events:gone", id: "gone", name: "Old Show", words: "Marlowe Farm is there.", names: [{ name: "Marlowe Farm", href: "", ok: false }] }
    const block = newsletterBlock("events", { places: [place as never] })
    await world.issue([block], AT, { status: "draft", sentAt: null, subject: "Waiting" })
    const needs = await newsletterNeeds(world.alpha, world.database)
    expect(needs.map((need) => [need.kind, need.title])).toEqual([
      ["who", "Add who is writing"],
      ["draft", "Waiting"],
      ["change", "Old Show"],
      ["name", "Marlowe Farm"],
      ["pick", "Line Cook"],
    ])
    expect(needs[2]).toMatchObject({ line: "Was deleted since the draft was written", blockId: block.id })
    await saveNewsletterSettings(world.alpha, { businessName: "Alpha", address: "1 Street" }, world.database)
    expect((await newsletterNeeds(world.alpha, world.database)).map((need) => need.kind)).not.toContain("who")
    expect(await newsletterNeeds(world.beta, world.database)).toHaveLength(1)
  })
})

describe("templates", () => {
  it("start with one Intro between a Header and a Footer, and a Friday flow that is off, once", async () => {
    expect((await getNewsletterPage(world.alpha, world.database)).started).toBe(false)
    await startNewsletters(world.alpha, world.admin.id, world.database)
    await startNewsletters(world.alpha, world.admin.id, world.database)
    const [template, ...more] = await listNewsletterTemplates(world.alpha, world.database)
    expect(more).toHaveLength(0)
    expect(template.isMain).toBe(true)
    const { blocks } = await newsletterTemplate(world.alpha, template.id, world.database)
    expect(blocks.map((block) => (block.kind === "app" ? block.appKind : block.kind))).toEqual(["header", "intro", "footer"])
    const flows = await world.database.select().from(customShellAutomations).where(eq(customShellAutomations.workspaceId, world.alpha))
    expect(flows).toMatchObject([{ name: "Friday newsletter", enabled: false }])
    expect(flows[0].compiledConfig).not.toBeNull()
    expect((await getNewsletterPage(world.alpha, world.database)).started).toBe(true)
  })

  it("show the places a draft written today would hold", async () => {
    await world.event("Swim", "2026-12-31")
    await world.event("Swim Again", "2027-01-02")
    await world.job("Line Cook")
    await world.listing("New Cafe")
    const blocks = [newsletterBlock("events", { count: 1 }), newsletterBlock("listings"), newsletterBlock("jobs"), newsletterBlock("events", { from: "next14" })]
    const { id } = await createNewsletterTemplate(world.alpha, { name: "Main", blocks }, world.database)
    const template = await newsletterTemplate(world.alpha, id, world.database)
    const view = await templateView(world.alpha, template.blocks, world.database)
    const seen = template.blocks.flatMap((block) => readPlacesContent("events", view[block.id].content).places.map((place) => place.key))
    const written = await writeDraft({ workspaceId: world.alpha, template, chosen: null, userId: null, writtenBy: "admin", testRun: false, costId: "x" }, world.database, AT, noAi)
    const held = placesIn(parseStoredBlocks((await getWorkspaceBroadcast(world.alpha, written, world.database))!.blocks)).map(({ place }) => place.key)
    expect(seen).toHaveLength(4)
    expect(held).toEqual(seen)
  })

  it("say when a block's page is switched off or its category was deleted", async () => {
    const block = newsletterBlock("events", { narrow: { category: uuid() }, narrowNames: { category: "Jazz" } })
    const view = async () => (await templateView(world.alpha, [block], world.database))[block.id]
    expect(await view()).toMatchObject({ switchedOff: false, lost: [expect.stringContaining('The category "Jazz" was deleted')] })
    await setPageVisibility(world.alpha, { path: "/events", visibility: "off" }, world.database)
    expect((await view()).switchedOff).toBe(true)
  })

  it("made from a draft keep its settings and none of its places", async () => {
    await world.event("Swim", "2026-12-31")
    const filled = newsletterBlock("events", { heading: "Mine", places: [{ key: "events:1", id: "1", name: "Swim" } as never] })
    const { id } = await createNewsletterTemplate(world.alpha, { name: "Kept", blocks: [filled] }, world.database)
    const [kept] = newsletterBlocksOf((await newsletterTemplate(world.alpha, id, world.database)).blocks)
    expect(readPlacesContent("events", kept.content)).toMatchObject({ heading: "Mine", places: [] })
  })

  it("that are copies are numbered while the name is taken", async () => {
    for (let each = 0; each < 3; each += 1) await createNewsletterTemplate(world.alpha, { name: "Friday copy", blocks: [], numbered: true }, world.database)
    const { length } = (await listWorkspaceTemplates(world.alpha, world.database, "newsletters")).filter(({ name }) => ["Friday copy", "Friday copy 2", "Friday copy 3"].includes(name))
    expect(length).toBe(3)
  })

  it("come across to a copied site with their narrowing, and nothing else does", async () => {
    const mine = await createCategory(world.alpha, { name: "Food" }, world.database)
    const copy = await createCategory(world.beta, { name: "Food" }, world.database)
    const only = await createCategory(world.alpha, { name: "Only here" }, world.database)
    await createNewsletterTemplate(world.alpha, { name: "Main", blocks: [newsletterBlock("events", { narrow: { category: mine.id } }), newsletterBlock("deals", { narrow: { category: only.id } })] }, world.database)
    await saveNewsletterSettings(world.alpha, { cap: 7, neverRepeat: 4, businessName: "Alpha Media" }, world.database)
    await draft()
    await copyNewsletterSetup(world.alpha, world.beta, world.database)
    const [template] = await listWorkspaceTemplates(world.beta, world.database, NEWSLETTER_AREA)
    expect(template).toMatchObject({ name: "Main", isDefault: true })
    const [events, deals] = newsletterBlocksOf(parseStoredBlocks(template.blocks))
    expect(readPlacesContent("events", events.content).narrow).toEqual({ category: copy.id })
    expect(readPlacesContent("deals", deals.content).narrow).toEqual({})
    expect(await readNewsletterSettings(world.beta, world.database)).toMatchObject({ cap: 7, neverRepeat: 4, businessName: "" })
    expect((await newsletterCounts(world.beta, world.database)).views.all).toBe(0)
  })
})

describe("subscribers", () => {
  const list = async (words?: string) => (await listSubscribers(world.alpha, { words, sort: "email", direction: "asc", limit: 20, offset: 0 }, world.database)).rows
  const join = async (email: string, source: string) => {
    const { token } = await createNewsletterSignUp(world.alpha, { email, source }, world.database)
    await confirmNewsletterSignUp(token, world.database)
  }

  it("are the CRM's people with the tag, with the box that brought each one", async () => {
    await upsertWorkspaceContact(world.alpha, { email: "crm@x.test", tags: ["VIP"], source: "Added by hand" }, world.database)
    await upsertWorkspaceContact(world.alpha, { email: "both@x.test", tags: ["VIP"], source: "Added by hand" }, world.database)
    await join("both@x.test", "Events page")
    await importWorkspaceContacts(world.alpha, [{ email: "file@x.test", tags: ["Newsletter"] }], world.database)
    await addSubscriber(world.alpha, { email: "hand@x.test", firstName: "Ada", tags: ["Newsletter"] }, world.database)
    expect((await list()).map(({ email, joinedFrom }) => [email, joinedFrom])).toEqual([
      ["both@x.test", "Events page"],
      ["file@x.test", "Import"],
      ["hand@x.test", "Added by hand"],
    ])
    expect((await list("ada")).map((row) => row.email)).toEqual(["hand@x.test"])
    expect(await countSubscribers(world.beta, world.database)).toBe(0)
  })

  it("keep their other tags when added here, and stay in the CRM when taken off", async () => {
    await upsertWorkspaceContact(world.alpha, { email: "crm@x.test", tags: ["VIP"] }, world.database)
    const { id } = await addSubscriber(world.alpha, { email: "CRM@x.test", tags: ["Newsletter"] }, world.database)
    await takeOffNewsletter(world.beta, [id], world.database)
    expect(await list()).toHaveLength(1)
    await takeOffNewsletter(world.alpha, [id], world.database)
    expect(await list()).toHaveLength(0)
    const [contact] = await world.database.select().from(customShellContacts).where(eq(customShellContacts.id, id))
    expect(contact).toMatchObject({ tags: ["VIP"], status: "subscribed" })
  })

  it("are counted for each box, one person once", async () => {
    await join("a@x.test", "Footer")
    await join("a@x.test", "Footer")
    await join("b@x.test", "Footer")
    await join("a@x.test", "Events page")
    await createNewsletterSignUp(world.alpha, { email: "never@x.test", source: "Footer" }, world.database)
    expect(await signUpsByBox(world.alpha, world.database, AT)).toEqual([{ box: "Footer", month: 2, all: 2 }, { box: "Events page", month: 1, all: 1 }])
    expect(await signUpsByBox(world.alpha, world.database, daysLater(40))).toMatchObject([{ month: 0, all: 2 }, { month: 0, all: 1 }])
    expect(await newsletterOverview(world.alpha, world.database, AT)).toMatchObject({ subscribers: 2, joinedThisMonth: 2, cap: 25, lastSent: null })
  })
})

describe("the automation step", () => {
  async function run() {
    const [flow] = await world.database.select().from(customShellAutomations).where(eq(customShellAutomations.workspaceId, world.alpha))
    const id = uuid()
    await world.database.insert(customShellAutomationRuns).values({ id, automationId: flow.id, workspaceId: world.alpha, userId: world.admin.id, status: "active", currentNodeId: "node", configSnapshot: flow.compiledConfig, wakeAt: AT, startedAt: AT, createdAt: AT, updatedAt: AT } as never)
    const [row] = await world.database.select().from(customShellAutomationRuns).where(eq(customShellAutomationRuns.id, id))
    return row
  }

  it("writes one draft for a step asked twice, marked when it is a test, and sends nothing", async () => {
    await startNewsletters(world.alpha, world.admin.id, world.database)
    await world.event("Swim", "2026-12-31")
    const context = { database: world.database, run: await run(), nodeId: "node", settings: { templateId: "" }, now: () => AT, testRun: true }
    const started: string[] = []
    const step = () => executeWriteNewsletterStep(context, (id) => void started.push(id))
    expect(await step()).toMatchObject({ type: "sleep" })
    expect(await step()).toMatchObject({ type: "sleep" })
    expect(new Set(started).size).toBe(1)
    await runDraftJob(started[0], world.database, noAi)
    expect(await step()).toMatchObject({ type: "next", summary: expect.stringContaining("Wrote the draft") })
    const drafts = await world.database.select().from(newsletterDrafts).where(eq(newsletterDrafts.workspaceId, world.alpha))
    expect(drafts).toMatchObject([{ testRun: true, writtenBy: "automation" }])
    expect(await getWorkspaceBroadcast(world.alpha, drafts[0].broadcastId, world.database)).toMatchObject({ status: "draft", scheduledAt: null, sentAt: null })
  })

  it("waits for another newsletter being written, and fails with the job's own words", async () => {
    await startNewsletters(world.alpha, world.admin.id, world.database)
    const busy = uuid()
    await world.database.insert(newsletterJobs).values({ id: busy, workspaceId: world.alpha, createdAt: AT, updatedAt: AT })
    const context = { database: world.database, run: await run(), nodeId: "node", settings: {}, now: () => AT }
    expect(await executeWriteNewsletterStep(context, () => {})).toMatchObject({ type: "sleep", summary: expect.stringContaining("waits") })
    await world.database.delete(newsletterJobs).where(eq(newsletterJobs.id, busy))
    await executeWriteNewsletterStep(context, () => {})
    await world.database.update(newsletterJobs).set({ status: "failed", error: "It broke." }).where(and(eq(newsletterJobs.workspaceId, world.alpha)))
    await expect(executeWriteNewsletterStep(context, () => {})).rejects.toThrow("It broke.")
  })
})

describe("a sign-up box", () => {
  it("says what is inside, and how often only while the flow is on", async () => {
    expect(builtLine(["intro", "events", "listings", "tracker"], "weekly")).toBe("Every week: events, new places and openings and closings.")
    expect(builtLine(["events"], null)).toBe("Events.")
    expect(builtLine([], null)).toBe("")
    await startNewsletters(world.alpha, world.admin.id, world.database)
    expect(await builtBoxLine(world.alpha, world.database)).toBe("")
    const [flow] = await world.database.select().from(customShellAutomations).where(eq(customShellAutomations.workspaceId, world.alpha))
    await setAutomationEnabled(world.alpha, flow.id, true, world.database)
    expect(await builtBoxLine(world.alpha, world.database)).toBe("Every week, by email.")
  })

  it("shows only while its switch is on, with the words typed for it first", async () => {
    expect(await openSignUpBoxes(world.alpha, world.database)).not.toHaveProperty("events")
    await saveNewsletterSettings(world.alpha, { boxes: { events: { on: true, line: "My own words" }, posts: { on: false } } }, world.database)
    const boxes = await openSignUpBoxes(world.alpha, world.database)
    expect(boxes.events).toMatchObject({ heading: "Get what's on by email", line: "My own words" })
    expect(boxes).not.toHaveProperty("posts")
    // One put in a post's words by hand shows all the same.
    expect(await postSignUpBox(world.alpha, world.database)).toMatchObject({ heading: "Get the next post by email", atEnd: false })
    expect(await readNewsletterRow(world.alpha, world.database)).toMatchObject({ line: "" })
  })
})
