import { spawn } from "node:child_process"
import { and, eq, inArray, sql } from "drizzle-orm"

import {
  createFrameMeter,
  createLowMeter,
  createSoundMeter,
  SCAN_FPS,
  SCAN_HEIGHT,
  SCAN_SOUND_RATE,
  SCAN_STEP_MS,
  SCAN_WIDTH,
  type WalkScanMetrics,
} from "@/lib/video/walk-scan"
import { createToneMeter, withToneInStep } from "@/lib/video/music-tone"
import { db, type CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { videoMediaScans } from "@/server/video/schema"

/**
 * Measuring one file for the Review list (walk-scan.ts in lib,
 * `workspace/docs/review-list.md`). ffmpeg hands the frames and the sound
 * over a pipe and they are measured as they arrive, so a two-hour walk is
 * never held in memory. The background worker runs it on the smooth copy.
 */

const SCAN_TIMEOUT_MS = 60 * 60_000

function streamFfmpeg(args: string[], onChunk: (chunk: Uint8Array) => void, timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args], {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: timeoutMs,
      killSignal: "SIGKILL",
    })
    let stderr = ""
    child.stdout.on("data", (chunk: Buffer) => onChunk(chunk))
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2000)
    })
    child.on("error", (error: NodeJS.ErrnoException) =>
      reject(new Error(error.code === "ENOENT" ? "ffmpeg is not installed" : error.message))
    )
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`The scan could not read the file: ${stderr.trim() || `ffmpeg stopped (${code})`}`))))
  })
}

/** The file's picture and, when it has any, its sound, measured half a second at a time. */
export async function scanFile(inputPath: string, hasSound: boolean): Promise<WalkScanMetrics> {
  const frames = createFrameMeter()
  await streamFfmpeg(
    ["-i", inputPath, "-an", "-sn", "-vf", `fps=${SCAN_FPS},scale=${SCAN_WIDTH}:${SCAN_HEIGHT},format=gray`, "-f", "rawvideo", "pipe:1"],
    (chunk) => frames.push(chunk),
    SCAN_TIMEOUT_MS
  )
  const sound = createSoundMeter()
  const tone = createToneMeter()
  const low = createLowMeter()
  if (hasSound) {
    await streamFfmpeg(
      ["-i", inputPath, "-vn", "-sn", "-ac", "1", "-ar", String(SCAN_SOUND_RATE), "-f", "s16le", "pipe:1"],
      (chunk) => {
        sound.push(chunk)
        tone.push(chunk)
        low.push(chunk)
      },
      SCAN_TIMEOUT_MS
    )
  }
  return {
    stepMs: SCAN_STEP_MS,
    ...frames.finish(),
    loud: hasSound ? sound.finish() : [],
    tone: hasSound ? tone.finish() : [],
    low: hasSound ? low.finish() : [],
  }
}

/** Where one file's scan stands, for the Review list. */
export type WalkScanState =
  | { status: "none" }
  | { status: "scanning" }
  | { status: "failed"; error: string }
  | {
      status: "ready"
      metrics: WalkScanMetrics
      /** A fresh scan of the file is queued or under way; these numbers are the last scan's until it lands. */
      again?: true
    }

const SCAN_FAILED_MESSAGE = "The scan could not read this file"

function isMetrics(value: unknown): value is WalkScanMetrics {
  const scan = value as WalkScanMetrics | null
  return (
    !!scan &&
    typeof scan.stepMs === "number" &&
    (["bright", "sharp", "spread", "change", "jolt", "loud"] as const).every((key) => Array.isArray(scan[key]))
  )
}

/** The scans of whichever of these files are the person's own videos. */
export async function readOwnedScans(
  userId: string,
  mediaIds: string[],
  database: CustomShellDb = db
): Promise<Record<string, WalkScanState>> {
  if (!mediaIds.length) return {}
  const rows = await database
    .select({
      mediaId: customShellMedia.id,
      status: videoMediaScans.status,
      metrics: videoMediaScans.metrics,
      error: videoMediaScans.error,
    })
    .from(customShellMedia)
    .leftJoin(videoMediaScans, eq(videoMediaScans.mediaId, customShellMedia.id))
    .where(and(eq(customShellMedia.userId, userId), eq(customShellMedia.fileType, "video"), inArray(customShellMedia.id, mediaIds)))
  const states: Record<string, WalkScanState> = {}
  for (const row of rows) {
    if (row.status === null) states[row.mediaId] = { status: "none" }
    else if (row.status === "ready" && isMetrics(row.metrics)) states[row.mediaId] = { status: "ready", metrics: withToneInStep(row.metrics) }
    // Scanned before, and being scanned again or the new scan failed: the last scan's numbers keep the list filled.
    else if (isMetrics(row.metrics))
      states[row.mediaId] = { status: "ready", metrics: withToneInStep(row.metrics), ...(row.status === "error" ? {} : { again: true as const }) }
    else if (row.status === "error") states[row.mediaId] = { status: "failed", error: row.error ?? SCAN_FAILED_MESSAGE }
    else states[row.mediaId] = { status: "scanning" }
  }
  return states
}

/**
 * Queues the scan of the person's own videos that have none, and with
 * `retry` puts a failed one back with a fresh three tries. With `music`, a
 * scan made before the Music finder, which has no `tone`, is made again, one
 * that failed on an earlier click included (Features/08 Part 5). With `wind`,
 * asked for with no click, so is a finished one with sound made before
 * the Windy finder, which has no `low` (Features/15 Part 1). Any other scan
 * already made or under way is left alone.
 */
export async function requestOwnedScans(
  userId: string,
  mediaIds: string[],
  { retry = false, music = false, wind = false }: { retry?: boolean; music?: boolean; wind?: boolean } = {},
  database: CustomShellDb = db
) {
  if (!mediaIds.length) return
  const owned = await database
    .select({ id: customShellMedia.id })
    .from(customShellMedia)
    .where(and(eq(customShellMedia.userId, userId), eq(customShellMedia.fileType, "video"), inArray(customShellMedia.id, mediaIds)))
  if (!owned.length) return
  const ids = owned.map((row) => row.id)
  await database
    .insert(videoMediaScans)
    .values(ids.map((mediaId) => ({ mediaId, status: "queued", createdAt: sql`now()`, updatedAt: sql`now()` })))
    .onConflictDoNothing()
  if (retry) {
    await database
      .update(videoMediaScans)
      .set({ status: "queued", attempts: 0, error: null, leaseToken: null, leaseExpiresAt: null, updatedAt: sql`now()` })
      .where(and(inArray(videoMediaScans.mediaId, ids), eq(videoMediaScans.status, "error")))
  }
  if (music) {
    await database
      .update(videoMediaScans)
      .set({ status: "queued", attempts: 0, error: null, leaseToken: null, leaseExpiresAt: null, updatedAt: sql`now()` })
      .where(and(inArray(videoMediaScans.mediaId, ids), inArray(videoMediaScans.status, ["ready", "error"]), sql`${videoMediaScans.metrics} -> 'tone' is null`))
  }
  if (wind) {
    await database
      .update(videoMediaScans)
      .set({ status: "queued", attempts: 0, error: null, leaseToken: null, leaseExpiresAt: null, updatedAt: sql`now()` })
      .where(
        and(
          inArray(videoMediaScans.mediaId, ids),
          eq(videoMediaScans.status, "ready"),
          sql`${videoMediaScans.metrics} -> 'low' is null`,
          sql`jsonb_array_length(${videoMediaScans.metrics} -> 'loud') > 0`
        )
      )
  }
}
