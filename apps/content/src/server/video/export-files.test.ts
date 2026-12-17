import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { promoArchiveItems } from "@/server/archive/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

const storage = vi.hoisted(() => ({ deleted: [] as string[] }))
vi.mock("@/server/media/storage", () => ({ deleteFromR2: async (path: string) => void storage.deleted.push(path) }))

const { removeExportFiles } = await import("@/server/video/export-files")

let client: PGlite
let db: TestDatabase

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  storage.deleted.length = 0
})

afterEach(async () => {
  await client.close()
})

describe("removing an export's files", () => {
  // Since 16 Dec 2026 an Archive item points at its export's file (archive.md, "Files the Archive shares").
  it("keeps the file an Archive item still points at, and deletes the rest", async () => {
    const user = await insertUser(db, { role: "admin" })
    const { createProject } = await import("@/server/social/projects")
    const projectId = await createProject(user.id, "Walks", db, [])
    await db.insert(promoArchiveItems).values({
      id: crypto.randomUUID(), userId: user.id, projectId, kind: "video", source: "video", status: "ready",
      storagePath: "video/exports/kept.mp4", fileSize: 10, videoExportId: "kept",
    })
    const removed = await removeExportFiles(
      [
        { id: "kept", storagePath: "video/exports/kept.mp4", thumbnailStoragePath: "video/export-covers/kept.jpg" },
        { id: "gone", storagePath: "video/exports/gone.mp4", thumbnailStoragePath: null },
      ],
      db
    )
    expect([...removed].sort()).toEqual(["gone", "kept"])
    expect(storage.deleted).toEqual(expect.arrayContaining(["video/export-covers/kept.jpg", "video/exports/gone.mp4"]))
    expect(storage.deleted).not.toContain("video/exports/kept.mp4")
  })
})
