import { and, eq, inArray, sql } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { getPublicMediaUrl } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { videoMediaSteadyCopies } from "@/server/video/schema"
import {
  sameKind,
  STEADY_ONLY,
  steadyCopyCovers,
  steadyCopyKey,
  steadySpan,
  type CopyKind,
  type SteadyCopyRange,
  type SteadySpan,
} from "@/lib/video/steady-span"

/**
 * The steadied copy of the part of a video a clip plays
 * (`workspace/docs/steady-shaky-footage.md`, `steady-span.ts`), asked for when
 * a clip's Steady switch is turned on and made by the media worker. It
 * answers for a person's own videos only; the caller works out whose file it
 * is.
 *
 * The copies with their grain cleaned up, for the preview alone, are kept and
 * asked for the same way (`workspace/docs/clean-up-grain.md`).
 */

export type SteadyCopyState =
  | { status: "preparing" }
  | ({ status: "ready"; url: string } & SteadyCopyRange)
  | { status: "failed"; error: string }

export const STEADY_NOT_VIDEO_MESSAGE = "Only a video can be steadied"
export const GRAIN_NOT_VIDEO_MESSAGE = "Only a video's grain can be cleaned up"
export const STEADY_NOT_READY_MESSAGE =
  "A steadied copy is still being made for a clip with Steady on. Export again once it is ready, or turn Steady off on that clip."
export const STEADY_TOO_MANY_MESSAGE =
  "Too many steadied copies are being made for this video. Try again once they are ready."
export const GRAIN_TOO_MANY_MESSAGE =
  "Too many cleaned copies are being made for this video. Try again once they are ready."
// The parts of one file waiting at once: the clips of a long walk with Steady
// on, with room to spare, but never an endless queue for the worker. Copies
// with their grain cleaned have 20 of their own, so they never keep out a
// steadied one an export is waiting for.
const MAX_WAITING_PARTS = 20
export const STEADY_FAILED_MESSAGE =
  "A clip with Steady on has no steadied copy, because making it failed. Click Try again on that clip, or turn Steady off."

type SteadyRow = typeof videoMediaSteadyCopies.$inferSelect

/**
 * The finished copy that holds this part, the shortest when several do, since
 * it is the least to read. A copy of the whole file holds every part.
 */
function coveringCopy(rows: SteadyRow[], mediaId: string, span: SteadySpan | null, kind: CopyKind = STEADY_ONLY) {
  const length = (row: SteadyRow) =>
    row.fromMs === null || row.toMs === null ? Number.POSITIVE_INFINITY : row.toMs - row.fromMs
  return (
    rows
      .filter(
        (row) =>
          row.mediaId === mediaId && sameKind(row, kind) && row.status === "ready" && row.storagePath && steadyCopyCovers(row, span)
      )
      .sort((a, b) => length(a) - length(b))[0] ?? null
  )
}

/**
 * Where the copy of one part of a video stands, steadied unless `kind` says
 * otherwise, asking for it to be made if no finished copy holds that part.
 * `span` null asks for the whole file, for a looped clip. `retry` puts a copy that failed back in the queue
 * with a fresh three tries; it never restarts one still being made.
 */
export async function requestOwnedSteadyCopy(
  userId: string,
  mediaId: string,
  span: SteadySpan | null,
  { retry = false, kind = STEADY_ONLY }: { retry?: boolean; kind?: CopyKind } = {},
  database: CustomShellDb = db
): Promise<SteadyCopyState> {
  const [media] = await database
    .select({ fileType: customShellMedia.fileType })
    .from(customShellMedia)
    .where(and(eq(customShellMedia.id, mediaId), eq(customShellMedia.userId, userId)))
    .limit(1)
  if (!media) throw new Error("Media not found")
  if (media.fileType !== "video") throw new Error(kind.grain ? GRAIN_NOT_VIDEO_MESSAGE : STEADY_NOT_VIDEO_MESSAGE)
  const rows = await database.select().from(videoMediaSteadyCopies).where(eq(videoMediaSteadyCopies.mediaId, mediaId))
  const made = coveringCopy(rows, mediaId, span, kind)
  if (made?.storagePath) {
    return { status: "ready", url: await getPublicMediaUrl(made.storagePath), fromMs: made.fromMs, toMs: made.toMs }
  }
  const id = steadyCopyKey(mediaId, span, kind)
  const waiting = rows.filter((row) => !row.grain === !kind.grain && (row.status === "queued" || row.status === "generating")).length
  if (!rows.some((row) => row.id === id) && waiting >= MAX_WAITING_PARTS) {
    throw new Error(kind.grain ? GRAIN_TOO_MANY_MESSAGE : STEADY_TOO_MANY_MESSAGE)
  }
  await database
    .insert(videoMediaSteadyCopies)
    .values({
      id,
      mediaId,
      fromMs: span?.fromMs ?? null,
      toMs: span?.toMs ?? null,
      steady: kind.steady,
      grain: kind.grain,
      status: "queued",
      createdAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .onConflictDoNothing()
  if (retry) {
    await database
      .update(videoMediaSteadyCopies)
      .set({
        status: "queued",
        attempts: 0,
        error: null,
        leaseToken: null,
        leaseExpiresAt: null,
        updatedAt: sql`now()`,
      })
      .where(and(eq(videoMediaSteadyCopies.id, id), eq(videoMediaSteadyCopies.status, "error")))
  }
  const [row] = await database
    .select()
    .from(videoMediaSteadyCopies)
    .where(eq(videoMediaSteadyCopies.id, id))
    .limit(1)
  if (row?.status === "ready" && row.storagePath) {
    return { status: "ready", url: await getPublicMediaUrl(row.storagePath), fromMs: row.fromMs, toMs: row.toMs }
  }
  if (row?.status === "error") {
    return { status: "failed", error: row.error ?? (kind.grain ? "Cleaning up the grain failed" : "Steadying the video failed") }
  }
  return { status: "preparing" }
}

/** A clip with Steady on, as the export and Trim to what's used know it. */
export type SteadyClip = Parameters<typeof steadySpan>[0] & { id: string; mediaId: string }

/** The finished copy a clip with Steady on reads, by the clip's id. */
export type SteadyCopyForRender = SteadyCopyRange & { key: string; mediaId: string; storagePath: string; fileSize: number }

/**
 * The finished steadied copy each of these clips reads, for an export. A clip
 * whose part has none stops the export with a sentence saying why, rather
 * than quietly drawing the shaky original.
 */
export async function steadyCopiesForRender(
  clips: SteadyClip[],
  database: CustomShellDb = db
): Promise<Map<string, SteadyCopyForRender>> {
  const copies = new Map<string, SteadyCopyForRender>()
  if (!clips.length) return copies
  const rows = await database
    .select()
    .from(videoMediaSteadyCopies)
    .where(inArray(videoMediaSteadyCopies.mediaId, [...new Set(clips.map((clip) => clip.mediaId))]))
  for (const clip of clips) {
    const span = steadySpan(clip)
    const made = coveringCopy(rows, clip.mediaId, span)
    if (!made?.storagePath) {
      const own = rows.find((row) => row.id === steadyCopyKey(clip.mediaId, span))
      throw new Error(own?.status === "error" ? STEADY_FAILED_MESSAGE : STEADY_NOT_READY_MESSAGE)
    }
    copies.set(clip.id, {
      key: made.id,
      mediaId: made.mediaId,
      storagePath: made.storagePath,
      fileSize: made.fileSize ?? 0,
      fromMs: made.fromMs,
      toMs: made.toMs,
    })
  }
  return copies
}

export const STEADY_NO_TOOL_MESSAGE =
  "the ffmpeg on this computer cannot steady video. On a Mac, install ffmpeg-full with Homebrew"

/**
 * The ffmpeg that can steady, or null when none can. Homebrew's plain ffmpeg
 * has no libvidstab, and its ffmpeg-full, which has, is kept out of the path.
 * There is no falling back to ffmpeg's own `deshake`: measured on a real walk
 * (20 Dec 2026) it made every part shakier than it was shot.
 */
export async function steadyFfmpeg(filtersOf: (command: string) => Promise<string>): Promise<string | null> {
  for (const command of ["ffmpeg", "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg"]) {
    const filters = await filtersOf(command).catch(() => "")
    if (/\bvidstabdetect\b/.test(filters)) return command
  }
  return null
}

/**
 * How many frames either side vidstab smooths over: half a second, which takes
 * in a walker's whole step. It counts in frames, so a fixed 15 was half that
 * on 60 a second footage.
 */
export function steadySmoothing(frameRate: number | null) {
  return Math.round((frameRate && frameRate > 0 ? frameRate : 30) / 2)
}

/**
 * Why a steadied copy failed, in a few plain words the clip's Steady switch
 * shows ("The steadied copy could not be made: ..."): out of time when the
 * step ran its whole time limit, stopped when something else ended ffmpeg
 * (such as running out of memory), otherwise ffmpeg's last line, with any
 * storage address taken out.
 */
export class SteadyFailure extends Error {}

export function steadyFailure(error: unknown, timeoutMs: number, ranMs: number): SteadyFailure | unknown {
  if (!(error instanceof Error) || !/^ffmpeg exited with /.test(error.message)) return error
  // A stopped ffmpeg leaves no exit code, whether the time limit stopped it or something else did.
  if (error.message.startsWith("ffmpeg exited with null")) {
    return new SteadyFailure(
      ranMs >= timeoutMs * 0.98
        ? `it ran out of time after ${Math.round(timeoutMs / 60_000)} minutes`
        : "ffmpeg was stopped before it finished"
    )
  }
  const lines = error.message
    .split("\n")
    .map((line) => line.trim())
    // "Conversion failed!" says nothing the line before it does not.
    .filter((line) => line && !/^ffmpeg exited with|^Conversion failed!$/.test(line))
  const last = (lines.at(-1) ?? "ffmpeg stopped").replace(/https?:\/\/\S*[^\s:]/g, "the video")
  return new SteadyFailure(last.length > 200 ? `${last.slice(0, 197)}...` : last)
}
