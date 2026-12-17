import { and, eq, inArray, notInArray, or } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { videoRenderJobs } from "@/server/video/schema"

import { promoArchiveItems } from "./schema"

/**
 * Which stored files an Archive item may delete (`workspace/docs/archive.md`,
 * "Files the Archive shares"). Since 16 Dec 2026 a video export's item points
 * at the export's own file instead of keeping a copy (Tyler: "fix it", after
 * asking "What purpose does this archive status serve?" when every export was
 * stored twice). So one file can belong to an export and to Archive items at
 * once, and it is deleted only when the last of them goes.
 *
 * - A file in the item's own folder, `promo/archive/`, is the Archive's copy.
 * - A file under `video/exports/` is an export's, shared.
 * - Anything else is the media library's (an upload) and never the Archive's.
 */

const ARCHIVE_FOLDER = "promo/archive/"
const EXPORT_FOLDER = "video/exports/"

/** Whether this file is a copy the Archive made and keeps in its own folder. */
export function isArchiveCopy(path: string): boolean {
  return path.startsWith(ARCHIVE_FOLDER)
}

/** The given paths that some Archive item, other than the ones named, still points at. */
export async function pathsArchiveItemsUse(paths: string[], { except = [] as string[] } = {}, db: CustomShellDb = defaultDb): Promise<Set<string>> {
  const wanted = [...new Set(paths.filter(Boolean))]
  if (!wanted.length) return new Set()
  const rows = await db
    .select({ storagePath: promoArchiveItems.storagePath, coverPath: promoArchiveItems.coverPath })
    .from(promoArchiveItems)
    .where(
      and(
        or(inArray(promoArchiveItems.storagePath, wanted), inArray(promoArchiveItems.coverPath, wanted)),
        except.length ? notInArray(promoArchiveItems.id, except) : undefined
      )
    )
  const used = new Set<string>()
  for (const row of rows) for (const path of [row.storagePath, row.coverPath]) if (wanted.includes(path)) used.add(path)
  return used
}

/**
 * The paths an item that is going may delete: its own copies, and an
 * export's file only once neither the export nor another item still uses it.
 * A media library file is never among them.
 */
export async function archivePathsToDelete(paths: string[], itemIds: string[], db: CustomShellDb = defaultDb): Promise<string[]> {
  const wanted = [...new Set(paths.filter(Boolean))]
  const exportFiles = wanted.filter((path) => path.startsWith(EXPORT_FOLDER))
  if (!exportFiles.length) return wanted.filter(isArchiveCopy)
  const exportsUse = await db
    .select({ storagePath: videoRenderJobs.storagePath, thumbnailStoragePath: videoRenderJobs.thumbnailStoragePath })
    .from(videoRenderJobs)
    .where(or(inArray(videoRenderJobs.storagePath, exportFiles), inArray(videoRenderJobs.thumbnailStoragePath, exportFiles)))
  const kept = await pathsArchiveItemsUse(exportFiles, { except: itemIds }, db)
  for (const row of exportsUse) for (const path of [row.storagePath, row.thumbnailStoragePath]) if (path) kept.add(path)
  return wanted.filter((path) => isArchiveCopy(path) || (exportFiles.includes(path) && !kept.has(path)))
}

/**
 * The finished video export an arriving item may point at instead of
 * copying: the person's own, ready, with a file the size the note said. The
 * path is read from the export, never taken from the note.
 */
export async function exportFileFor(userId: string, exportId: string, size: number, db: CustomShellDb = defaultDb): Promise<string | null> {
  if (!exportId) return null
  const [row] = await db
    .select({ storagePath: videoRenderJobs.storagePath, fileSize: videoRenderJobs.fileSize })
    .from(videoRenderJobs)
    .where(and(eq(videoRenderJobs.id, exportId), eq(videoRenderJobs.userId, userId), eq(videoRenderJobs.kind, "video"), eq(videoRenderJobs.status, "ready")))
    .limit(1)
  return row?.storagePath && row.fileSize === size ? row.storagePath : null
}
