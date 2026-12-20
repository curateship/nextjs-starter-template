import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { freedMediaIds, putOriginalBack } from "@/server/video/freed-originals"
import { videoMediaProxies, videoProjectMedia, videoProjects } from "@/server/video/schema"

/** Files Free up space freed before it was removed (`workspace/docs/free-up-space.md`) can still get their original back. */

const deleted = vi.hoisted(() => [] as string[])
vi.mock("@/server/media/storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  deleteFromR2: async (path: string) => void deleted.push(path),
}))

let client: PGlite
let db: CustomShellDb
let userId: string
let workspaceId: string
const projectId = uuid()

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  db = testDb.db
  deleted.length = 0
  userId = (await insertUser(db)).id
  workspaceId = (await insertWorkspace(db, { userId })).id
  const at = new Date()
  await db.insert(videoProjects).values({ id: projectId, userId, name: "Walks", createdAt: at, updatedAt: at })
})

afterEach(async () => {
  await client.close()
})

async function walk(size: number, originalRemovedAt: Date | null) {
  const id = uuid()
  const at = new Date()
  await db.insert(customShellMedia).values({
    id, workspaceId, userId, filename: `${id}.mov`, originalName: "walk.mov", fileSize: size, mimeType: "video/mp4", fileType: "video", storagePath: `${userId}/${id}.mov`, createdAt: at, updatedAt: at,
  })
  await db.insert(videoMediaProxies).values({ mediaId: id, status: "ready", profile: "h264-720p", storagePath: `video/proxies/${id}.mp4`, fileSize: 40, originalRemovedAt, createdAt: at, updatedAt: at })
  return id
}

describe("putting an original back", () => {
  it("gives a freed file the same file uploaded again, and not one of another size", async () => {
    const freed = await walk(400, new Date())
    await db.insert(videoProjectMedia).values({ projectId, mediaId: freed, createdAt: new Date() })
    expect(await freedMediaIds([freed], db)).toEqual(new Set([freed]))

    expect(await putOriginalBack(userId, projectId, await walk(401, null), db)).toBeNull()
    const upload = await walk(400, null)
    expect(await putOriginalBack(userId, projectId, upload, db)).toBe(freed)
    expect(await freedMediaIds([freed], db)).toEqual(new Set())
    const [restored] = await db.select().from(customShellMedia).where(eq(customShellMedia.id, freed))
    expect(restored.storagePath).toBe(`${userId}/${upload}.mov`)
    expect(await db.select().from(customShellMedia).where(eq(customShellMedia.id, upload))).toHaveLength(0)
    expect(deleted).toEqual([`video/proxies/${upload}.mp4`])
  })
})
