import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { promoArchiveItems } from "@/server/archive/schema"
import { uuid } from "@/server/auth/security"
import { carouselStatuses, videoStatuses } from "@/server/content-app/draft-status"
import { promoLinkedinPosts } from "@/server/social/linkedin/schema"
import { createProject } from "@/server/social/projects"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { createOwnedCarousel } from "@/server/video/carousels"
import { listProjectVideos } from "@/server/video/project-videos"
import { createOwnedProject } from "@/server/video/projects"
import { videoCarouselProjects, videoRenderJobs } from "@/server/video/schema"

/**
 * A video's and a carousel's one status, worked out from their exports and
 * their Archive copies' posts (`workspace/docs/content-status.md`).
 */

let client: PGlite
let db: Awaited<ReturnType<typeof createTestDatabase>>["db"]
let userId: string
/** The Content project an Archive copy sits in. */
let archiveProjectId: string

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  userId = (await insertUser(db)).id
  archiveProjectId = await createProject(userId, "Walks", db)
})

afterEach(async () => {
  await client.close()
})

const at = new Date("2026-12-09T12:00:00Z")

async function finishedExport(owner: { videoId: string; projectId: string } | { carouselId: string }, status = "ready") {
  const id = uuid()
  await db.insert(videoRenderJobs).values({
    id,
    userId,
    ...("videoId" in owner
      ? { kind: "video", videoId: owner.videoId, projectId: owner.projectId }
      : { kind: "carousel", carouselId: owner.carouselId, slideRanges: [] }),
    status,
    storagePath: status === "ready" ? `video/exports/${id}.mp4` : null,
    quality: "high",
    aspect: "16:9",
    createdAt: at,
    updatedAt: at,
  })
  return id
}

async function archiveCopy(exportId: string, binned = false) {
  const id = uuid()
  await db.insert(promoArchiveItems).values({
    id,
    userId,
    projectId: archiveProjectId,
    kind: "video",
    status: "ready",
    title: "Young street walk",
    storagePath: `promo/archive/${userId}/${id}/video.mp4`,
    mimeType: "video/mp4",
    fileSize: 100,
    source: "video",
    videoExportId: exportId,
    deletedAt: binned ? at : null,
    createdAt: at,
    updatedAt: at,
  })
  return id
}

async function linkedinPost(archiveItemId: string, wentOut: boolean) {
  await db.insert(promoLinkedinPosts).values({ id: uuid(), userId, archiveItemId, postedAt: wentOut ? at : null, createdAt: at, updatedAt: at })
}

describe("a video's status", () => {
  it("is Draft, then Exported once an export finishes, then Posted once a copy's post goes out", async () => {
    const made = await createOwnedProject(userId, "Walks", db)
    const owner = { videoId: made.video, projectId: made.project.id }
    const status = async () => (await videoStatuses([owner.videoId], db)).get(owner.videoId)

    expect(await status()).toBe("draft")
    // An export still being made, or one that failed, is not an export yet.
    await finishedExport(owner, "running")
    await finishedExport(owner, "error")
    expect(await status()).toBe("draft")

    const exportId = await finishedExport(owner)
    expect(await status()).toBe("exported")

    const itemId = await archiveCopy(exportId)
    // A post written and not sent yet is not a post.
    await linkedinPost(itemId, false)
    expect(await status()).toBe("exported")
    await linkedinPost(itemId, true)
    expect(await status()).toBe("posted")
  })

  it("leaves out a copy in the Bin, as the Archive does", async () => {
    const made = await createOwnedProject(userId, "Walks", db)
    const videoId = made.video
    const itemId = await archiveCopy(await finishedExport({ videoId, projectId: made.project.id }), true)
    await linkedinPost(itemId, true)
    expect((await videoStatuses([videoId], db)).get(videoId)).toBe("exported")
    await db.update(promoArchiveItems).set({ deletedAt: null }).where(eq(promoArchiveItems.id, itemId))
    expect((await videoStatuses([videoId], db)).get(videoId)).toBe("posted")
  })

  it("is what the Videos list says and filters by", async () => {
    const made = await createOwnedProject(userId, "Walks", db)
    await finishedExport({ videoId: made.video, projectId: made.project.id })
    const listed = await listProjectVideos({ userId, projectId: made.project.id, status: "exported", database: db })
    expect(listed.videos.map((video) => [video.id, video.status])).toEqual([[made.video, "exported"]])
    expect((await listProjectVideos({ userId, projectId: made.project.id, status: "draft", database: db })).videos).toEqual([])
  })
})

describe("a carousel's status", () => {
  it("follows its own exports and posts the same way", async () => {
    const projectId = uuid()
    await db.insert(videoCarouselProjects).values({ id: projectId, userId, name: "Tips", createdAt: at, updatedAt: at })
    const carousel = await createOwnedCarousel(userId, projectId, "Hooks", "4:5", db)
    const status = async () => (await carouselStatuses([carousel.id], db)).get(carousel.id)
    expect(await status()).toBe("draft")
    const exportId = await finishedExport({ carouselId: carousel.id })
    expect(await status()).toBe("exported")
    await linkedinPost(await archiveCopy(exportId), true)
    expect(await status()).toBe("posted")
  })
})
