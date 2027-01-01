import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { now, uuid } from "@/server/auth/security"
import { adoptLooseParts, readProjectParts, researchTopic } from "@/server/content-app/projects"
import { projectDeleteImpact } from "@/server/content-app/project-delete"
import { ensureSampleContentProject } from "@/server/content-app/sample"
import { readDrafts } from "@/server/content-app/widgets"
import { promoFinds, promoKeywords, promoProjects } from "@/server/social/schema"
import { createProject, deleteProject, duplicateProject, updateProject } from "@/server/social/projects"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import {
  videoCarouselProjects,
  videoCarousels,
  videoFlowRuns,
  videoFlowRunSteps,
  videoProjects,
  videoProjectVideos,
  videoThumbnails,
} from "@/server/video/schema"
import { viralProjectResults, viralProjects } from "@/server/viral/schema"

/** A description page as the project's editor sends it. */
function page(text: string) {
  return JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
}

describe("one project across Promo's, Viral's and Video's tables", () => {
  let client: PGlite
  let db: TestDatabase

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
  })

  afterEach(async () => {
    await client.close()
  })

  it("makes the research and video rows under the project's id", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Meal prep for busy dads", db)
    const [research] = await db.select().from(viralProjects).where(eq(viralProjects.id, id))
    const [video] = await db.select().from(videoProjects).where(eq(videoProjects.id, id))
    expect(research).toMatchObject({ ownerId: user.id, name: "Meal prep for busy dads" })
    expect(video).toMatchObject({ userId: user.id, name: "Meal prep for busy dads" })
  })

  it("gives a duplicate research and video rows of its own", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Home gym", db)
    const copy = await duplicateProject(user.id, id, db)
    expect(copy).not.toBe(id)
    expect(await db.select().from(viralProjects).where(eq(viralProjects.id, copy))).toHaveLength(1)
    expect(await db.select().from(videoProjects).where(eq(videoProjects.id, copy))).toHaveLength(1)
  })

  it("keeps the names and Research's topic on the project's", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Guitar", db)
    await updateProject(user.id, id, { name: "Learn guitar at 40", page: page("First songs for adults who never played.") }, db)
    const [research] = await db.select().from(viralProjects).where(eq(viralProjects.id, id))
    const [video] = await db.select().from(videoProjects).where(eq(videoProjects.id, id))
    expect(research).toMatchObject({ name: "Learn guitar at 40", topic: "First songs for adults who never played." })
    expect(video.name).toBe("Learn guitar at 40")
  })

  it("deletes the research and video rows with the project", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Gone soon", db)
    await deleteProject(user.id, id, db)
    expect(await db.select().from(promoProjects).where(eq(promoProjects.id, id))).toHaveLength(0)
    expect(await db.select().from(viralProjects).where(eq(viralProjects.id, id))).toHaveLength(0)
    expect(await db.select().from(videoProjects).where(eq(videoProjects.id, id))).toHaveLength(0)
  })

  it("makes, renames and deletes the carousel row with the project, carousels and all", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Desk plants", db)
    const [carousels] = await db.select().from(videoCarouselProjects).where(eq(videoCarouselProjects.id, id))
    expect(carousels).toMatchObject({ userId: user.id, name: "Desk plants" })
    await updateProject(user.id, id, { name: "Plants for dark desks" }, db)
    const [renamed] = await db.select().from(videoCarouselProjects).where(eq(videoCarouselProjects.id, id))
    expect(renamed.name).toBe("Plants for dark desks")
    const at = now()
    await db.insert(videoCarousels).values({ id: uuid(), userId: user.id, name: "Five plants", format: "4:5", slides: [], carouselProjectId: id, createdAt: at, updatedAt: at })
    await deleteProject(user.id, id, db)
    expect(await db.select().from(videoCarouselProjects).where(eq(videoCarouselProjects.id, id))).toHaveLength(0)
    expect(await db.select().from(videoCarousels).where(eq(videoCarousels.carouselProjectId, id))).toHaveLength(0)
  })

  it("counts what goes with a project before it is deleted, and why one can't be", async () => {
    const user = await insertUser(db, { role: "admin" })
    const full = await createProject(user.id, "Desk plants", db)
    const empty = await createProject(user.id, "Empty", db)
    const busy = await createProject(user.id, "Busy", db)
    const at = now()
    await db.insert(videoCarousels).values({ id: uuid(), userId: user.id, name: "Five plants", format: "4:5", slides: [], carouselProjectId: full, createdAt: at, updatedAt: at })
    await db.insert(promoKeywords).values({ id: uuid(), userId: user.id, projectId: busy, term: "plants", subreddits: [] })

    expect(await projectDeleteImpact(user.id, [full], db)).toMatchObject({ projects: 1, carousels: 1, videos: 0, refusals: [] })
    expect(await projectDeleteImpact(user.id, [empty], db)).toMatchObject({ projects: 1, carousels: 0, videos: 0, research: 0 })
    const refused = await projectDeleteImpact(user.id, [full, busy], db)
    expect(refused).toMatchObject({ projects: 1, carousels: 1 })
    expect(refused.refusals).toEqual([expect.stringContaining("Busy still holds 1 keyword")])

    // Another person's projects count for nothing.
    const stranger = await insertUser(db, { role: "admin" })
    expect(await projectDeleteImpact(stranger.id, [full, busy], db)).toMatchObject({ projects: 0, refusals: [], carousels: 0 })
  })

  it("gives a duplicate the first one's carousel look and caption footer, and no carousels", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Coffee", db)
    await db.update(videoCarouselProjects).set({ look: { backgroundColor: "#112233" }, captionFooter: "#coffee" }).where(eq(videoCarouselProjects.id, id))
    const at = now()
    await db.insert(videoCarousels).values({ id: uuid(), userId: user.id, name: "Beans", format: "4:5", slides: [], carouselProjectId: id, createdAt: at, updatedAt: at })
    const copy = await duplicateProject(user.id, id, db)
    const [carousels] = await db.select().from(videoCarouselProjects).where(eq(videoCarouselProjects.id, copy))
    expect(carousels).toMatchObject({ look: { backgroundColor: "#112233" }, captionFooter: "#coffee" })
    expect(await db.select().from(videoCarousels).where(eq(videoCarousels.carouselProjectId, copy))).toHaveLength(0)
  })

  it("makes a project of a carousel project made before carousels joined projects", async () => {
    const user = await insertUser(db, { role: "admin" })
    const at = now()
    const carousels = uuid()
    await db.insert(videoCarouselProjects).values({ id: carousels, userId: user.id, name: "My carousels", createdAt: at, updatedAt: at })
    expect(await adoptLooseParts(user.id, db)).toEqual([carousels])
    const [project] = await db.select({ name: promoProjects.name }).from(promoProjects).where(eq(promoProjects.id, carousels))
    expect(project.name).toBe("My carousels")
  })

  it("makes a project of a research or video row made on its own", async () => {
    const user = await insertUser(db, { role: "admin" })
    const at = now()
    const research = uuid()
    const video = uuid()
    await db.insert(viralProjects).values({ id: research, ownerId: user.id, name: "From Viral", createdAt: at, updatedAt: at })
    await db.insert(videoProjects).values({ id: video, userId: user.id, name: "From Video", createdAt: at, updatedAt: at })
    expect((await adoptLooseParts(user.id, db)).sort()).toEqual([research, video].sort())
    const projects = await db.select({ id: promoProjects.id, name: promoProjects.name }).from(promoProjects)
    expect(projects.sort((a, b) => a.name.localeCompare(b.name))).toEqual([
      { id: video, name: "From Video" },
      { id: research, name: "From Viral" },
    ])
    // Each also gets the part it was missing.
    expect(await db.select().from(videoProjects).where(eq(videoProjects.id, research))).toHaveLength(1)
    expect(await db.select().from(viralProjects).where(eq(viralProjects.id, video))).toHaveLength(1)
    expect(await adoptLooseParts(user.id, db)).toEqual([])
  })

  it("leaves another person's rows alone", async () => {
    const user = await insertUser(db, { role: "admin" })
    const other = await insertUser(db, { role: "admin" })
    const at = now()
    await db.insert(videoProjects).values({ id: uuid(), userId: other.id, name: "Theirs", createdAt: at, updatedAt: at })
    expect(await adoptLooseParts(user.id, db)).toEqual([])
  })

  it("reads the project's videos and carousels for its Content tab", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Empty", db)
    const parts = await readProjectParts(user.id, id, db)
    expect(parts.videos).toEqual([])
    expect(parts.carousels).toEqual([])
  })

  it("cuts Research's topic to plain words", () => {
    expect(researchTopic("")).toBe("")
    expect(researchTopic(page("  Two   spaces  "))).toBe("Two spaces")
  })
})

describe("the sample project", () => {
  let client: PGlite
  let db: TestDatabase

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
  })

  afterEach(async () => {
    await client.close()
  })

  it("is made once, with its research filed under it, videos and posts to comment on that nothing can send", async () => {
    const user = await insertUser(db, { role: "admin" })
    expect(await ensureSampleContentProject(user.id, db)).toBe(true)
    expect(await ensureSampleContentProject(user.id, db)).toBe(false)

    const [project] = await db.select().from(promoProjects).where(eq(promoProjects.userId, user.id))
    expect(project.name.startsWith("Sample:")).toBe(true)
    expect(project.networks).toEqual(["youtube", "reddit", "x"])

    const [research] = await db.select().from(viralProjects).where(eq(viralProjects.id, project.id))
    expect(research.isSample).toBe(true)
    expect(research.topic).toBe("Desk stretches and short office workouts for people who sit all day.")

    const videos = await db.select().from(videoProjectVideos).where(eq(videoProjectVideos.projectId, project.id))
    expect(videos).toHaveLength(2)
    const carousels = await db.select().from(videoCarousels).where(eq(videoCarousels.carouselProjectId, project.id))
    expect(carousels).toHaveLength(1)
    // Both videos are drafts on Overview, as on the project's Content (polish batch 17).
    expect((await readDrafts(user.id, db)).filter((row) => row.kind === "video").map((row) => row.projectId)).toEqual([project.id, project.id])

    const keywords = await db.select().from(promoKeywords).where(eq(promoKeywords.projectId, project.id))
    expect(keywords).toHaveLength(1)
    // Switched off, so it is never searched.
    expect(keywords[0].enabled).toBe(false)
    expect(await db.select().from(promoFinds).where(eq(promoFinds.keywordId, keywords[0].id))).toHaveLength(3)

    const parts = await readProjectParts(user.id, project.id, db)
    expect(parts.videos).toHaveLength(2)
    // IG Research's sample research project is filed under it, with its made-up finds (`ig-research.md`).
    const [filed] = await db.select().from(viralProjects).where(eq(viralProjects.contentProjectId, project.id))
    expect(filed).toMatchObject({ kind: "research", isSample: true, name: "Sample: Desk workouts" })
    expect(await db.select().from(viralProjectResults).where(eq(viralProjectResults.projectId, filed.id))).not.toHaveLength(0)
    // A finished Flow run saved into the sample, named on the video it made (Tyler, 28 Nov 2026: "Saved, all steps done").
    const runs = await db.select().from(videoFlowRuns).where(eq(videoFlowRuns.userId, user.id))
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({ projectId: project.id, startedProjectId: project.id, status: "done", flowName: "Transcript to video" })
    expect(runs[0].savedAt).not.toBeNull()
    const steps = await db.select().from(videoFlowRunSteps).where(eq(videoFlowRunSteps.runId, runs[0].id))
    expect(steps.map((step) => step.status)).toEqual(["done", "done", "done"])
    expect(parts.videos.find((video) => video.id === runs[0].videoId)?.fromRun).toEqual({ runId: runs[0].id, flowName: "Transcript to video" })
    expect(parts.videos.filter((video) => video.fromRun === null)).toHaveLength(1)
  })

  it("names Overview's thumbnail drafts as their project's list does, and draws each from its design (Polish/07 Parts 3 and 4)", async () => {
    const user = await insertUser(db, { role: "admin" })
    const id = await createProject(user.id, "Home gym", db)
    const at = (day: number) => new Date(`2026-12-0${day}T10:00:00.000Z`)
    const layers = [{ id: "words", type: "text", text: "BIG" }]
    for (const [day, title] of [[1, null], [2, null], [3, "Launch cover"]] as const) {
      await db.insert(videoThumbnails).values({ id: uuid(), userId: user.id, projectId: id, shape: "wide", backgroundColor: "#112233", layers, title, createdAt: at(day), updatedAt: at(day) })
    }
    const thumbnails = (await readDrafts(user.id, db)).filter((row) => row.kind === "thumbnail")
    expect(thumbnails.map((row) => row.name)).toEqual(["Launch cover", "Wide thumbnail 2", "Wide thumbnail 1"])
    expect(thumbnails[0].picture).toMatchObject({ url: null, design: { shape: "wide", backgroundColor: "#112233" } })
  })

  it("is not made for somebody who already has a project", async () => {
    const user = await insertUser(db, { role: "admin" })
    await createProject(user.id, "Mine", db)
    expect(await ensureSampleContentProject(user.id, db)).toBe(false)
    expect(await db.select().from(promoProjects).where(eq(promoProjects.userId, user.id))).toHaveLength(1)
  })
})
