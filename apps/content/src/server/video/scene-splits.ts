import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { and, eq } from "drizzle-orm"

import {
  MAX_SCENE_READ_MS,
  NO_SCENES_MESSAGE,
  parseSceneTimes,
  SCENE_THRESHOLD,
  SCENES_BUSY_MESSAGE,
  SCENES_FAILED_MESSAGE,
  SCENES_TOO_LONG_MESSAGE,
} from "@/lib/video/scene-splits"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { runFfmpeg } from "@/server/video/ffmpeg"
import { fileCache } from "@/server/video/file-cache"
import { videoMediaProxies } from "@/server/video/schema"

/**
 * Split at scene changes (`workspace/docs/scene-splits.md`; Features task
 * Part 8): where one stretch of a library video cuts from shot to shot.
 *
 * Read from the smooth copy when there is one, since it is a fraction of
 * the original's size and runs on the same clock; from the original
 * otherwise. The picture is shrunk to 160 wide first, which is plenty to
 * tell one shot from the next and makes the read a few times faster. One
 * read at a time for each person.
 */

const busyWith = new Set<string>()

/** Ten minutes, or four times the stretch read, whichever is longer. */
function readLimitMs(lengthMs: number) {
  return Math.max(10 * 60_000, lengthMs * 4)
}

export async function findSceneChanges({
  userId,
  mediaId,
  fromMs,
  lengthMs,
  database = defaultDb,
}: {
  userId: string
  mediaId: string
  /** Where in the file the clip starts reading. */
  fromMs: number
  /** How much of the file the clip reads. */
  lengthMs: number
  database?: CustomShellDb
}): Promise<number[]> {
  if (lengthMs > MAX_SCENE_READ_MS) throw new Error(SCENES_TOO_LONG_MESSAGE)
  const [media] = await database
    .select({ storagePath: customShellMedia.storagePath, fileSize: customShellMedia.fileSize })
    .from(customShellMedia)
    .where(and(eq(customShellMedia.id, mediaId), eq(customShellMedia.userId, userId), eq(customShellMedia.fileType, "video")))
    .limit(1)
  if (!media) throw new Error("Media not found")
  const [smooth] = await database
    .select({ storagePath: videoMediaProxies.storagePath, fileSize: videoMediaProxies.fileSize })
    .from(videoMediaProxies)
    .where(and(eq(videoMediaProxies.mediaId, mediaId), eq(videoMediaProxies.status, "ready")))
    .limit(1)
  const read = smooth?.storagePath && smooth.fileSize ? { storagePath: smooth.storagePath, fileSize: smooth.fileSize } : media

  if (busyWith.has(userId)) throw new Error(SCENES_BUSY_MESSAGE)
  busyWith.add(userId)
  const dir = await mkdtemp(path.join(tmpdir(), "video-scenes-"))
  try {
    const source = await fileCache().open(read.storagePath, read.fileSize)
    try {
      const printed = path.join(dir, "scenes.txt")
      await runFfmpeg(
        [
          "-v", "error",
          "-ss", (fromMs / 1000).toFixed(3),
          "-t", (lengthMs / 1000).toFixed(3),
          "-i", source.path,
          "-an",
          "-vf", `scale=160:-2,select='gt(scene,${SCENE_THRESHOLD})',metadata=print:file=${printed.replace(/[\\':]/g, "\\$&")}`,
          "-f", "null", "-",
        ],
        SCENES_FAILED_MESSAGE,
        undefined,
        readLimitMs(lengthMs)
      )
      const times = parseSceneTimes(await readFile(printed, "utf8").catch(() => ""))
      if (!times.length) throw new Error(NO_SCENES_MESSAGE)
      return times
    } finally {
      await source.release()
    }
  } finally {
    busyWith.delete(userId)
    await rm(dir, { recursive: true, force: true })
  }
}
