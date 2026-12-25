import { spawn } from "node:child_process"
import { and, eq, inArray } from "drizzle-orm"

import type { ClipColour } from "@/lib/video/clip-colour"
import type { FilmLookId } from "@/lib/video/film-looks"
import {
  MATCH_BUSY_MESSAGE,
  matchedColour,
  pixelsFrom,
  sampleMoments,
  type MatchFile,
} from "@/lib/video/match-colour"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { FFMPEG_MISSING_MESSAGE } from "@/server/video/ffmpeg"
import { inputArgs, openRenderSource, type RenderSource } from "@/server/video/render-sources"
import { videoMediaProxies } from "@/server/video/schema"

/**
 * Measuring files for Match others to this (`workspace/docs/match-colour.md`).
 * A few frames of each file, 48 by 27, are read from its 720p copy with
 * ffmpeg, which asks the bucket for only the bytes round each moment.
 */

const FRAME_WIDTH = 48
const FRAME_HEIGHT = 27
/** Frames a file when there are few files, and the most of all files together. */
const FRAMES_A_FILE = 12
const MOST_FRAMES = 240
const READS_AT_ONCE = 6
const READ_TIMEOUT_MS = 60_000

const busyWith = new Set<string>()

/** A file that stops the whole match, said by name. The sentence is shown as it is. */
export class MatchFileError extends Error {}

type OpenFile = { file: MatchFile; name: string; still: boolean; source: RenderSource }

export async function matchColours({
  userId,
  good,
  files,
  database = defaultDb,
}: {
  userId: string
  good: MatchFile & { colour: ClipColour; look: FilmLookId | null }
  files: MatchFile[]
  database?: CustomShellDb
}): Promise<Record<string, ClipColour>> {
  if (busyWith.has(userId)) throw new Error(MATCH_BUSY_MESSAGE)
  busyWith.add(userId)
  const open: OpenFile[] = []
  try {
    const wanted = [good, ...files]
    const rows = await database
      .select({
        id: customShellMedia.id,
        name: customShellMedia.originalName,
        storagePath: customShellMedia.storagePath,
        fileType: customShellMedia.fileType,
        fileSize: customShellMedia.fileSize,
        copy: videoMediaProxies.status,
      })
      .from(customShellMedia)
      .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
      .where(
        and(
          eq(customShellMedia.userId, userId),
          inArray(customShellMedia.id, wanted.map((file) => file.mediaId)),
          inArray(customShellMedia.fileType, ["video", "image"])
        )
      )
    // Every file is checked before any is read, so a refusal comes at once.
    const checked = wanted.map((file) => {
      const row = rows.find((one) => one.id === file.mediaId)
      if (!row) throw new MatchFileError("One of the files is not in Media any more. Nothing was changed.")
      if (row.fileType === "video" && row.copy !== "ready") {
        throw new MatchFileError(
          row.copy === "error" ? couldNotRead(row.name) : `"${row.name}" is still getting ready. Try again when it is done. Nothing was changed.`
        )
      }
      return { file, row }
    })
    for (const { file, row } of checked) {
      open.push({ file, name: row.name, still: row.fileType === "image", source: await openRenderSource(row, { draft: true }) })
    }

    const perFile = Math.max(2, Math.min(FRAMES_A_FILE, Math.floor(MOST_FRAMES / open.length)))
    const reads = open.flatMap((one, index) =>
      (one.still ? [null] : sampleMoments(one.file.stretches, perFile)).map((atMs) => ({ index, atMs }))
    )
    const frames: Buffer[][] = open.map(() => [])
    let next = 0
    await Promise.all(
      Array.from({ length: Math.min(READS_AT_ONCE, reads.length) }, async () => {
        while (next < reads.length) {
          const { index, atMs } = reads[next++]
          const frame = await readFrame(open[index].source.input, atMs)
          if (frame) frames[index].push(frame)
        }
      })
    )
    const pixels = frames.map((read, index) => {
      if (!read.length) throw new MatchFileError(couldNotRead(open[index].name))
      return pixelsFrom(Buffer.concat(read))
    })
    return Object.fromEntries(
      files.map((file, index) => [
        file.mediaId,
        matchedColour({ pixels: pixels[0], colour: good.colour, look: good.look }, pixels[index + 1]),
      ])
    )
  } finally {
    busyWith.delete(userId)
    await Promise.all(open.map((one) => one.source.release()))
  }
}

function couldNotRead(name: string) {
  return `"${name}" could not be read. Nothing was changed.`
}

/** One small frame as red, green and blue bytes, or null when the file gives none there. */
function readFrame(input: string, atMs: number | null) {
  return new Promise<Buffer | null>((resolve, reject) => {
    const child = spawn(
      "ffmpeg",
      [
        "-hide_banner", "-loglevel", "error", "-nostdin",
        ...(atMs === null ? [] : ["-ss", (atMs / 1000).toFixed(3)]),
        ...inputArgs(input),
        "-frames:v", "1", "-an", "-sn",
        "-vf", `scale=${FRAME_WIDTH}:${FRAME_HEIGHT}:flags=area,format=rgb24`,
        "-f", "rawvideo", "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "ignore"], timeout: READ_TIMEOUT_MS, killSignal: "SIGKILL" }
    )
    const parts: Buffer[] = []
    child.stdout.on("data", (part: Buffer) => parts.push(part))
    child.on("error", (error: NodeJS.ErrnoException) => reject(new Error(error.code === "ENOENT" ? FFMPEG_MISSING_MESSAGE : error.message)))
    child.on("close", () => {
      const frame = Buffer.concat(parts)
      resolve(frame.length === FRAME_WIDTH * FRAME_HEIGHT * 3 ? frame : null)
    })
  })
}
