import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { addKeyword, listFinds, listKeywords } from "@/server/social/keywords"
import { commentingPaused } from "@/server/social/pause"
import { addProjectNetwork, createProject, setProjectCommenting } from "@/server/social/projects"
import { readToLookCounts } from "@/server/content-app/commenting-counts"
import {
  getProjectsPageAndSections,
  saveProjectsPageBody,
  saveProjectsSections,
  setCommentingPausedEverywhere,
} from "@/server/social/projects-dashboard"
import { promoFinds } from "@/server/social/schema"
import { readToday } from "@/server/social/today"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

/**
 * The commenting blocks on the Projects dashboard (`workspace/docs/commenting.md`):
 * each network's lists read every project's posts, each naming its project,
 * and never anybody else's; the Commenting block goes onto the left page once
 * a project uses a commenting network; and a network's commenting pauses on
 * every project at once.
 */

let client: PGlite
let db: TestDatabase
let anna: string
let ben: string

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  anna = (await insertUser(db, { role: "admin" })).id
  ben = (await insertUser(db, { role: "admin" })).id
})

afterEach(async () => {
  await client.close()
})

const search = { sort: "relevance", timeWindow: "week" } as const

async function find(userId: string, keywordId: string, title: string, rank = 5) {
  const id = uuid()
  await db.insert(promoFinds).values({
    id,
    userId,
    keywordId,
    redditId: `t3_${id.slice(0, 8)}`,
    permalink: `/r/SaaS/comments/${id.slice(0, 6)}/x/`,
    subreddit: "SaaS",
    title,
    rank,
  })
  return id
}

describe("Reddit's block lists every project's posts", () => {
  it("reads every project's keywords and posts with no project named, each with its project", async () => {
    const taskly = await createProject(anna, "Taskly", db, ["reddit"], ["reddit"])
    const deskfit = await createProject(anna, "Deskfit", db, ["reddit"], ["reddit"])
    const one = await addKeyword(anna, taskly, { term: "todo app", subreddits: [], ...search }, db)
    const two = await addKeyword(anna, deskfit, { term: "back pain", subreddits: [], ...search }, db)
    await find(anna, one, "Which todo app?")
    await find(anna, two, "My back hurts")

    const keywords = await listKeywords(anna, null, db)
    expect(keywords.map((row) => [row.term, row.projectName]).sort()).toEqual([
      ["back pain", "Deskfit"],
      ["todo app", "Taskly"],
    ])
    const finds = await listFinds(anna, { status: "all" }, db)
    expect(finds.map((row) => [row.title, row.projectId, row.projectName]).sort()).toEqual([
      ["My back hurts", deskfit, "Deskfit"],
      ["Which todo app?", taskly, "Taskly"],
    ])
    // Narrowed to one project, as Filter's Project row does.
    expect((await listFinds(anna, { projectId: taskly, status: "all" }, db)).map((row) => row.title)).toEqual(["Which todo app?"])
    expect((await listKeywords(anna, deskfit, db)).map((row) => row.term)).toEqual(["back pain"])
  })

  it("never lists another person's keywords or posts", async () => {
    const mine = await createProject(anna, "Taskly", db, ["reddit"], ["reddit"])
    const theirs = await createProject(ben, "Ben's app", db, ["reddit"], ["reddit"])
    await find(anna, await addKeyword(anna, mine, { term: "todo app", subreddits: [], ...search }, db), "Mine")
    await find(ben, await addKeyword(ben, theirs, { term: "todo app", subreddits: [], ...search }, db), "Ben's")

    expect((await listFinds(anna, { status: "all" }, db)).map((row) => row.title)).toEqual(["Mine"])
    expect((await listKeywords(anna, null, db)).map((row) => row.projectName)).toEqual(["Taskly"])
    // Naming Ben's project reads nothing of his.
    expect(await listFinds(anna, { projectId: theirs, status: "all" }, db)).toEqual([])
    expect(await listKeywords(anna, theirs, db)).toEqual([])
    expect((await readToday(anna, null, db)).posts.map((row) => row.title)).toEqual(["Mine"])
  })

  it("reads Today across every project, each post naming its project", async () => {
    const taskly = await createProject(anna, "Taskly", db, ["reddit"], ["reddit"])
    const deskfit = await createProject(anna, "Deskfit", db, ["reddit"], ["reddit"])
    await find(anna, await addKeyword(anna, taskly, { term: "todo app", subreddits: [], ...search }, db), "Strong one", 10)
    await find(anna, await addKeyword(anna, deskfit, { term: "back pain", subreddits: [], ...search }, db), "Strong two", 10)

    const today = await readToday(anna, null, db)
    expect(today.posts.map((row) => [row.title, row.project.name]).sort()).toEqual([
      ["Strong one", "Taskly"],
      ["Strong two", "Deskfit"],
    ])
    expect((await readToday(anna, taskly, db)).posts.map((row) => row.title)).toEqual(["Strong one"])
  })
})

const types = (body: string) => JSON.parse(body).content.map((node: { type: string }) => node.type)

describe("only projects with commenting on", () => {
  it("leaves a project that uses Reddit with commenting off out of every list, the counts and the block", async () => {
    const on = await createProject(anna, "Taskly", db, ["reddit"], ["reddit"])
    const off = await createProject(anna, "Shop", db, ["reddit"])
    await find(anna, await addKeyword(anna, on, { term: "todo app", subreddits: [], ...search }, db), "On", 10)
    await find(anna, await addKeyword(anna, off, { term: "shop app", subreddits: [], ...search }, db), "Off", 10)

    expect((await listFinds(anna, { status: "all" }, db)).map((row) => row.title)).toEqual(["On"])
    expect((await listKeywords(anna, null, db)).map((row) => row.projectName)).toEqual(["Taskly"])
    expect((await readToday(anna, null, db)).posts.map((row) => row.title)).toEqual(["On"])
    expect((await readToLookCounts(anna, null, db)).reddit).toBe(1)
    // Its own lists still read when named, as on its own page.
    expect((await listFinds(anna, { projectId: off, status: "all" }, db)).map((row) => row.title)).toEqual(["Off"])

    // Switched on in its ⋮, it joins them.
    await setProjectCommenting(anna, off, "reddit", true, db)
    expect((await readToLookCounts(anna, null, db)).reddit).toBe(2)
  })

  it("ticks the network too when commenting on it is ticked, and switching needs the network", async () => {
    const project = await createProject(anna, "Taskly", db, [], ["x"])
    expect((await getProjectsPageAndSections(anna, db)).commenting.inUse).toEqual(["x"])
    await expect(setProjectCommenting(anna, project, "medium", true, db)).rejects.toThrow("does not use that network")
  })
})

describe("the Commenting block on the left page", () => {
  it("puts one Commenting block on once a project uses a commenting network, after the Dashboards block", async () => {
    await createProject(anna, "Shop", db, ["instagram"])
    expect(types((await getProjectsPageAndSections(anna, db)).page.body)).toEqual(["notePromoSections", "contentEditors", "contentTools", "paragraph"])
    await createProject(anna, "Taskly", db, ["x", "reddit"], ["x", "reddit"])

    const read = await getProjectsPageAndSections(anna, db)
    // After the Research block, which sits under Dashboards and Editors (`tools.md`).
    expect(types(read.page.body)).toEqual(["notePromoSections", "contentEditors", "contentTools", "contentCommenting", "paragraph"])
    expect(read.commenting.inUse).toEqual(["reddit", "x"])
    // Read again, nothing more is added.
    expect(types((await getProjectsPageAndSections(anna, db)).page.body)).toHaveLength(5)
  })

  it("leaves a deleted block deleted, even when another network comes into use", async () => {
    const project = await createProject(anna, "Taskly", db, ["reddit"], ["reddit"])
    await getProjectsPageAndSections(anna, db)
    // Delete block: the page is saved without it.
    await saveProjectsPageBody(anna, JSON.stringify({ type: "doc", content: [{ type: "notePromoSections" }, { type: "paragraph" }] }), db)
    await addProjectNetwork(anna, project, "linkedin", db)
    await setProjectCommenting(anna, project, "linkedin", true, db)

    const read = await getProjectsPageAndSections(anna, db)
    expect(types(read.page.body)).toEqual(["notePromoSections", "paragraph"])
    // Its rows still follow the networks commented on, for when "/" puts it back.
    expect(read.commenting.inUse).toEqual(["reddit", "linkedin"])
  })

  it("reads a page saved with the four blocks of one network each without them", async () => {
    const old = { type: "doc", content: [{ type: "notePromoSections" }, { type: "contentRedditCommenting" }, { type: "contentXCommenting" }, { type: "paragraph" }] }
    await saveProjectsPageBody(anna, JSON.stringify(old), db)
    await createProject(anna, "Taskly", db, ["reddit", "x"], ["reddit", "x"])
    expect(types((await getProjectsPageAndSections(anna, db)).page.body)).toEqual(["notePromoSections", "contentEditors", "contentTools", "contentCommenting", "paragraph"])
  })

  it("keeps what the row remembers when the Dashboards block's sections are saved", async () => {
    await createProject(anna, "Taskly", db, ["reddit"], ["reddit"])
    await getProjectsPageAndSections(anna, db)
    await setCommentingPausedEverywhere(anna, "reddit", true, db)
    await saveProjectsSections(anna, { hidden: ["accounts"], order: [] }, db)

    const read = await getProjectsPageAndSections(anna, db)
    expect(read.commenting.pausedEverywhere).toEqual(["reddit"])
    expect(read.sections.hidden).toEqual(["accounts"])
    expect(types(read.page.body)).toContain("contentCommenting")
  })
})

describe("pausing a network's commenting everywhere", () => {
  it("holds back every project's comments on that network alone, and resumes them", async () => {
    const taskly = await createProject(anna, "Taskly", db, ["reddit", "x"])
    const deskfit = await createProject(anna, "Deskfit", db, ["reddit"])
    await setCommentingPausedEverywhere(anna, "reddit", true, db)

    expect(await commentingPaused(anna, { projectId: taskly, platform: "reddit" }, db)).toBe(true)
    expect(await commentingPaused(anna, { projectId: deskfit, platform: "reddit" }, db)).toBe(true)
    expect(await commentingPaused(anna, { projectId: taskly, platform: "x" }, db)).toBe(false)
    // Someone else's commenting is never paused by it.
    const bens = await createProject(ben, "Ben's app", db, ["reddit"])
    expect(await commentingPaused(ben, { projectId: bens, platform: "reddit" }, db)).toBe(false)

    await setCommentingPausedEverywhere(anna, "reddit", false, db)
    expect(await commentingPaused(anna, { projectId: taskly, platform: "reddit" }, db)).toBe(false)
  })
})
