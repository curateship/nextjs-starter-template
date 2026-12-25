import { spawn } from "node:child_process"
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { sql } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { publishNotificationCreated } from "@/server/notifications/events"
import { customShellNotifications } from "@/server/schema"
import {
  deleteFromR2,
  getFromR2,
  getPublicMediaUrl,
  uploadFileToR2,
  uploadToR2,
} from "@/server/media/storage"
import { DISK_WAIT_MS, isDiskFullError } from "@/server/video/disk-space"
import { FFMPEG_PROGRESS_ARGS, progressSeconds } from "@/server/video/ffmpeg"
import { fileCache, type CachedFile } from "@/server/video/file-cache"
import { inputArgs } from "@/server/video/render-sources"
import { grainFilter, type GrainStrength } from "@/lib/video/grain-clean"
import { STEADY_NO_TOOL_MESSAGE, SteadyFailure, steadyFailure, steadyFfmpeg, steadySmoothing } from "@/server/video/steady-copies"
import { BIG_FILE_BYTES } from "@/server/video/sound-source"
import { resolveProxyConcurrency } from "@/server/video/media-worker-config"
import { projectThumbnailTick } from "@/server/video/project-thumbnails"
import { BEAT_SAMPLE_RATE, findBeats } from "@/lib/video/beats"
import { loudnormMeasureFilter, parseLoudnormMeasurement } from "@/lib/video/audio-loudness"
import { videoMediaLoudness } from "@/server/video/schema"
import type { MediaJobStage } from "@/lib/video/media-preparation"
import { filmstripPlan, filmstripSheetPath } from "@/lib/video/filmstrip-sheets"
import { parseFrameRate } from "@/lib/video/footage-frame-rate"
import { recordedFromTags, type Recorded } from "@/lib/video/recorded-date"
import { ROUGH_COPY_MARK } from "@/lib/video/rough-copy"
import { SDR_COLOUR_TAGS } from "@/lib/video/hdr"
import { probeHdr, toneMapFor } from "@/server/video/hdr"
import { isSoundRecipe, soundRecipeFilter, type SoundRecipe } from "@/lib/video/voice-clean"
import { AUTO_SCAN_MIN_MS } from "@/lib/video/walk-scan"
import { scanFile } from "@/server/video/walk-scan"
import {
  waveformPeaks,
  waveformPointCount,
} from "@/server/video/waveform-peaks"

/**
 * The background builder for playback proxies, filmstrips, waveforms,
 * cleaned sound and music beats, and the step that makes each project's
 * picture (`project-thumbnails.ts`),
 * riding the shell's fifteen-second ticker as this app's one registered worker
 * (see `src/app/server-options.ts`).
 *
 * The queue is the side tables themselves, one per kind of job. Discovery inserts a `queued`
 * row for any library video that has none, claiming is one atomic UPDATE with
 * `for update skip locked`, and a claim holds a two-minute lease renewed by a
 * heartbeat — so a worker killed mid-build leaves a lease to reclaim, never a
 * stuck row and never a double build. The lease token doubles as the stored
 * filename, which is what makes "the guarded finish matched no rows, delete
 * what was just uploaded" safe.
 */

export const MEDIA_PROXY_PROFILE = "h264-720p"
// Unchanged when strips gained sheets (drizzle/0148): the frames themselves
// are drawn the same way, and a strip made before still reads as one sheet.
export const MEDIA_FILMSTRIP_PROFILE = "jpeg-160h-v1"
const MEDIA_WAVEFORM_PROFILE = "u8-peaks-25ps-v1"

const MAX_ATTEMPTS = 3
const LEASE_SECONDS = 120
const HEARTBEAT_MS = 30_000
const FFPROBE_TIMEOUT_MS = 60 * 1000

/**
 * The least time a smooth copy may take, which was the whole allowance until
 * 3 Nov 2026. A longer video gets four times its own length
 * (`proxyTimeoutMs`), so an hour of 4K is not cut off at thirty minutes.
 */
const PROXY_MIN_TIMEOUT_MS = 30 * 60 * 1000

// Over BIG_FILE_BYTES (sound-source.ts), a video's frames, sound shape,
// cleaned sound and beats are made from its smooth copy only, so a 20GB
// original is downloaded once, for the smooth copy, and never for them. A
// smaller file is quick enough to read either way and keeps today's order.

/** How often the kept copies of deleted files are swept out. */
const CACHE_SWEEP_MS = 10 * 60 * 1000
const FILMSTRIP_FFMPEG_TIMEOUT_MS = 15 * 60 * 1000


// Low enough to keep a long file's decoded sound to a few megabytes a minute,
// still far more samples than the 25 points a second the timeline draws.
const WAVEFORM_SAMPLE_RATE = 8000
const WAVEFORM_FFMPEG_TIMEOUT_MS = 15 * 60 * 1000

type JobKind = "proxy" | "filmstrip" | "waveform" | "clean" | "beats" | "steady" | "scan"

const JOB_KINDS: JobKind[] = ["proxy", "filmstrip", "waveform", "clean", "beats", "steady", "scan"]

const JOB_TABLES = {
  proxy: "video_media_proxies",
  filmstrip: "video_media_filmstrips",
  waveform: "video_media_waveforms",
  clean: "video_media_clean_sounds",
  beats: "video_media_beats",
  steady: "video_media_steady_copies",
  scan: "video_media_scans",
} as const satisfies Record<JobKind, string>

// The column a row is claimed by. Every queue has one row per file except
// cleaned sound, which has one per file and strength, and steady copies, one
// per file and part (steady-span.ts), each keyed by both joined.
const JOB_KEYS: Record<JobKind, "media_id" | "id"> = {
  proxy: "media_id",
  filmstrip: "media_id",
  waveform: "media_id",
  clean: "id",
  beats: "media_id",
  steady: "id",
  scan: "media_id",
}

/**
 * What a file's note says when a job failed for a reason the worker has no words for: what was not made, in
 * everyday words, and no guess at why (Polish/15 Part 6). It read "Walk scan generation failed" and the like.
 */
const UNKNOWN_FAILURE_MESSAGES: Record<JobKind, string> = {
  proxy: "The smooth copy was not made.",
  filmstrip: "The frames were not made.",
  waveform: "The sound wave was not drawn.",
  clean: "The cleaned sound was not made.",
  beats: "The beats were not found.",
  steady: "The steady copy was not made.",
  scan: "The scan did not finish.",
}

const JOB_LABELS: Record<JobKind, string> = {
  proxy: "Proxy",
  filmstrip: "Filmstrip",
  waveform: "Waveform",
  clean: "Cleaned sound",
  beats: "Beats",
  steady: "Steady copy",
  scan: "Walk scan",
}

/**
 * The kinds that say which step they are on and how far it has got, for the
 * Media panel (drizzle/0272, getting-media-ready.md). The others are quick.
 */
const REPORTS_PROGRESS: Record<JobKind, boolean> = {
  proxy: true,
  filmstrip: true,
  waveform: false,
  clean: false,
  beats: false,
  steady: false,
  scan: false,
}

/** How often a step's percent is written, at most; a new step is written at once. */
const PROGRESS_WRITE_MS = 5000

const CLEAN_FFMPEG_TIMEOUT_MS = 15 * 60 * 1000
const BEATS_FFMPEG_TIMEOUT_MS = 15 * 60 * 1000

type WorkerState = {
  active: number
  pumping: boolean
  nextKind: JobKind
  /** Nothing new is claimed before this, after a job found the disk too full. */
  diskWaitUntil: number
  lastCacheSweep: number
  /**
   * Set by the first tick. Only the worker runs the ticker in production, and
   * only the worker has ffmpeg, so a process that never ticked (the website, a
   * script) must never claim a job: it would download the whole original and
   * then fail, spending one of the job's tries.
   */
  live: boolean
}

declare global {
  var __videoMediaWorkerState: WorkerState | undefined
}

/**
 * On `globalThis` for the same reason as the shell's ticker flag: the dev
 * server reloads modules in place, and a module-scoped state would forget the
 * jobs already running.
 */
function workerState(): WorkerState {
  if (!globalThis.__videoMediaWorkerState) {
    globalThis.__videoMediaWorkerState = {
      active: 0,
      pumping: false,
      nextKind: "proxy",
      diskWaitUntil: 0,
      lastCacheSweep: 0,
      live: false,
    }
  }
  return globalThis.__videoMediaWorkerState
}

/** The tick registered with the shell. Each step fails alone. */
export async function videoMediaTick() {
  workerState().live = true
  await discoverNewVideos().catch((error) => {
    console.error("Video media discovery failed", error)
  })
  for (const kind of JOB_KINDS) {
    await reclaimStaleJobs(kind).catch((error) => {
      console.error(`${JOB_LABELS[kind]} reclaim failed`, error)
    })
  }
  pumpQueue()
  await readMissingFrameRates().catch((error) => {
    console.error("Video frame rate read failed", error)
  })
  await readMissingRecordedDates().catch((error) => {
    console.error("Media recorded date read failed", error)
  })
  await readMissingSourceSizes().catch((error) => {
    console.error("Video source size read failed", error)
  })
  await sweepFileCache().catch((error) => {
    console.error("Video file cache sweep failed", error)
  })
  // The projects list's pictures ride this tick too. Each of its steps
  // catches its own failure.
  await projectThumbnailTick()
}

/**
 * Deletes the kept copies of files that are no longer in the library, and of
 * smooth copies that were replaced, every ten minutes. The library's delete
 * is the shell's, so the sweep is how a deleted file leaves this server's
 * disk without the shell knowing the folder exists.
 */
async function sweepFileCache() {
  const state = workerState()
  if (Date.now() - state.lastCacheSweep < CACHE_SWEEP_MS) return
  state.lastCacheSweep = Date.now()
  // Every library file: exports and saved frames keep pictures and sound
  // files here too, not only videos.
  // An original Free up space deleted is not live, though its library row stays (free-up-space.md).
  const live = await db.execute(sql`
    select m.storage_path from media m
    left join video_media_proxies p on p.media_id = m.id
    where p.original_removed_at is null
    union all
    select storage_path from video_media_proxies where storage_path is not null
  `)
  await fileCache().sweep(
    (live.rows as { storage_path: string }[]).map((row) => row.storage_path)
  )
}

/**
 * Lets a route nudge the queue without waiting for the next tick. On the
 * website this does nothing: the row is already queued, and the worker takes
 * it on its next tick.
 */
export function kickVideoMediaWorker() {
  if (!workerState().live) return
  pumpQueue()
}

/**
 * Puts a file's failed smooth copy and filmstrip back in the queue with a
 * fresh three tries. Only rows that ended in an error move, so a press while
 * one of them is still being built never restarts it. The caller checks the
 * file is the person's own, and nudges the queue afterwards.
 */
export async function requeueFailedPlaybackJobs(
  mediaId: string,
  database: CustomShellDb = db
) {
  for (const kind of ["proxy", "filmstrip"] as const) {
    await database.execute(sql`
      update ${sql.raw(JOB_TABLES[kind])} set
        status = 'queued',
        attempts = 0,
        error = null,
        lease_token = null,
        lease_expires_at = null,
        updated_at = now()
      where media_id = ${mediaId} and status = 'error'
    `)
  }
}

/**
 * Any library video with no queue row gets one, queued, and any video or
 * sound file gets a waveform row. This is how uploads enter the pipeline
 * without touching the shell's upload code: within one tick of arriving, a
 * file is discovered here.
 */
async function discoverNewVideos() {
  await db.execute(sql`
    insert into video_media_proxies (media_id, status, profile, created_at, updated_at)
    select m.id, 'queued', ${MEDIA_PROXY_PROFILE}, now(), now()
    from media m
    where m.file_type = 'video'
      and not exists (select 1 from video_media_proxies p where p.media_id = m.id)
    on conflict (media_id) do nothing
  `)
  await db.execute(sql`
    insert into video_media_filmstrips (media_id, status, profile, created_at, updated_at)
    select m.id, 'queued', ${MEDIA_FILMSTRIP_PROFILE}, now(), now()
    from media m
    where m.file_type = 'video'
      and not exists (select 1 from video_media_filmstrips f where f.media_id = m.id)
    on conflict (media_id) do nothing
  `)
  await db.execute(sql`
    insert into video_media_waveforms (media_id, status, profile, created_at, updated_at)
    select m.id, 'queued', ${MEDIA_WAVEFORM_PROFILE}, now(), now()
    from media m
    where m.file_type in ('video', 'audio')
      and not exists (select 1 from video_media_waveforms w where w.media_id = m.id)
    on conflict (media_id) do nothing
  `)
  // The Review list's scan, by itself only for videos over 5 minutes (Tyler,
  // 8 Dec 2026: "Videos over 5 minutes"), once their smooth copy is ready,
  // which is what it reads. Scan in the Review list queues any other.
  await db.execute(sql`
    insert into video_media_scans (media_id, status, created_at, updated_at)
    select p.media_id, 'queued', now(), now()
    from video_media_proxies p
    where p.status = 'ready' and p.duration_ms > ${AUTO_SCAN_MIN_MS}
      and not exists (select 1 from video_media_scans s where s.media_id = p.media_id)
    on conflict (media_id) do nothing
  `)
  // Beats only for files marked as music: nothing else is snapped to.
  await db.execute(sql`
    insert into video_media_beats (media_id, status, created_at, updated_at)
    select t.media_id, 'queued', now(), now()
    from video_music_tracks t
    where not exists (select 1 from video_media_beats b where b.media_id = t.media_id)
    on conflict (media_id) do nothing
  `)
}

async function reclaimStaleJobs(kind: JobKind) {
  await db.execute(sql`
    update ${sql.raw(JOB_TABLES[kind])} set
      status = case when attempts < ${MAX_ATTEMPTS} then 'queued' else 'error' end,
      error = case when attempts < ${MAX_ATTEMPTS} then null
        else ${`${JOB_LABELS[kind]} generation was interrupted`} end,
      lease_token = null,
      lease_expires_at = null,
      updated_at = now()
    where status = 'generating' and lease_expires_at < now()
  `)
}

function pumpQueue() {
  const state = workerState()
  if (state.pumping) return
  if (Date.now() < state.diskWaitUntil) return
  state.pumping = true
  void (async () => {
    try {
      const concurrency = resolveProxyConcurrency(
        process.env.VIDEO_PROXY_CONCURRENCY
      )
      while (state.active < concurrency) {
        const job = await claimNextJob(state)
        if (!job) break
        state.active += 1
        void runJob(job)
          .catch((error) => {
            console.error("Video media job crashed", error)
          })
          .finally(() => {
            state.active -= 1
            pumpQueue()
          })
      }
    } catch (error) {
      console.error("Video media pump failed", error)
    } finally {
      state.pumping = false
    }
  })()
}

type ClaimedJob = {
  kind: JobKind
  /** The row's own key: the file's id, or `<file>:<strength>` for cleaned sound. */
  key: string
  mediaId: string
  userId: string
  storagePath: string
  fileSize: number
  fileType: string
  originalName: string
  attempts: number
  leaseToken: string
}

/**
 * Jobs that read a video's smooth copy wait for it when the original is big,
 * so they never download a 20GB file of their own. A smooth copy that failed
 * lets them go on, and they then say so themselves (`smoothCopySource`).
 */
const WAITS_FOR_SMOOTH_COPY: Record<JobKind, boolean> = {
  proxy: false,
  filmstrip: true,
  waveform: true,
  clean: true,
  beats: true,
  // A steady copy is drawn from the original, at the quality an export needs,
  // reading only the part it covers straight from storage.
  steady: false,
  // The Review list's scan reads the smooth copy, which is what queues it.
  scan: true,
}

/**
 * The kinds take turns so one long backlog cannot starve the others;
 * when a queue is empty the next kind in line gets the slot.
 */
async function claimNextJob(state: WorkerState): Promise<ClaimedJob | null> {
  const start = JOB_KINDS.indexOf(state.nextKind)
  for (let offset = 0; offset < JOB_KINDS.length; offset += 1) {
    const index = (start + offset) % JOB_KINDS.length
    const job = await claimFromTable(JOB_KINDS[index])
    if (job) {
      state.nextKind = JOB_KINDS[(index + 1) % JOB_KINDS.length]
      return job
    }
  }
  return null
}

async function claimFromTable(kind: JobKind): Promise<ClaimedJob | null> {
  const table = JOB_TABLES[kind]
  const key = sql.raw(JOB_KEYS[kind])
  const leaseToken = uuid()
  // A steadied copy goes before one with its grain cleaned up: an export waits for the first, and the second is only
  // for the preview (clean-up-grain.md).
  const first = kind === "steady" ? sql`q.grain is not null, ` : sql``
  // Inside the pick, not after it: a big file still waiting for its smooth
  // copy must be passed over, not hold up every file queued behind it.
  const ready = WAITS_FOR_SMOOTH_COPY[kind]
    ? sql`and (qm.file_type <> 'video' or qm.file_size <= ${BIG_FILE_BYTES} or exists (
        select 1 from video_media_proxies qp
        where qp.media_id = q.media_id and qp.status in ('ready', 'error')
      ))`
    : sql``
  const result = await db.execute(sql`
    update ${sql.raw(table)} t set
      status = 'generating',
      attempts = attempts + 1,
      error = null,
      lease_token = ${leaseToken},
      lease_expires_at = now() + make_interval(secs => ${LEASE_SECONDS}),
      ${REPORTS_PROGRESS[kind] ? sql`stage = null, progress = null,` : sql``}
      updated_at = now()
    from media m
    where m.id = t.media_id
      and t.${key} = (
        select q.${key} from ${sql.raw(table)} q
        join media qm on qm.id = q.media_id
        where q.status = 'queued' ${ready}
        order by ${first}q.created_at, q.${key}
        limit 1
        for update of q skip locked
      )
    returning t.${key} as job_key, t.media_id, t.attempts, m.user_id, m.storage_path,
      m.file_size, m.file_type, m.original_name
  `)
  const row = result.rows[0] as
    | {
        job_key: string
        media_id: string
        attempts: number
        user_id: string
        storage_path: string
        file_size: string | number
        file_type: string
        original_name: string
      }
    | undefined
  if (!row) return null
  return {
    kind,
    key: row.job_key,
    mediaId: row.media_id,
    userId: row.user_id,
    storagePath: row.storage_path,
    fileSize: Number(row.file_size),
    fileType: row.file_type,
    originalName: row.original_name,
    attempts: row.attempts,
    leaseToken,
  }
}

function startHeartbeat(table: string, job: ClaimedJob) {
  const interval = setInterval(() => {
    void db
      .execute(
        sql`
          update ${sql.raw(table)} set
            lease_expires_at = now() + make_interval(secs => ${LEASE_SECONDS})
          where ${sql.raw(JOB_KEYS[job.kind])} = ${job.key}
            and lease_token = ${job.leaseToken}
            and status = 'generating'
        `
      )
      .catch(() => undefined)
  }, HEARTBEAT_MS)
  interval.unref()
  return interval
}

/**
 * Writes the step a job is on and its percent, for the Media panel. A new
 * step is written straight away; the same step's percent at most every five
 * seconds. Writes go one after another, so a late percent never lands on top
 * of the next step, and only while the lease is still this job's.
 */
function progressReporter(job: ClaimedJob) {
  const table = sql.raw(JOB_TABLES[job.kind])
  let lastStage: MediaJobStage | null = null
  let lastWrite = 0
  let chain: Promise<unknown> = Promise.resolve()
  return (stage: MediaJobStage, percent: number | null) => {
    const at = Date.now()
    if (stage === lastStage && at - lastWrite < PROGRESS_WRITE_MS) return
    lastStage = stage
    lastWrite = at
    const progress =
      percent === null || !Number.isFinite(percent)
        ? null
        : Math.max(0, Math.min(100, Math.floor(percent)))
    chain = chain
      .then(() =>
        db.execute(sql`
          update ${table} set stage = ${stage}, progress = ${progress}
          where media_id = ${job.mediaId}
            and lease_token = ${job.leaseToken}
            and status = 'generating'
        `)
      )
      .catch(() => undefined)
  }
}

async function runJob(job: ClaimedJob) {
  const table = JOB_TABLES[job.kind]
  const heartbeat = startHeartbeat(table, job)
  const workDir = await mkdtemp(join(tmpdir(), "video-media-"))
  try {
    if (job.kind === "proxy") {
      await buildProxy(job, workDir)
    } else if (job.kind === "filmstrip") {
      await buildFilmstrip(job, workDir)
    } else if (job.kind === "clean") {
      await buildCleanSound(job, workDir)
    } else if (job.kind === "beats") {
      await buildBeats(job, workDir)
    } else if (job.kind === "steady") {
      await buildSteadyCopy(job, workDir)
    } else if (job.kind === "scan") {
      await buildWalkScan(job)
    } else {
      await buildWaveform(job, workDir)
    }
  } catch (error) {
    if (isDiskFullError(error)) {
      await waitForDisk(table, job, error.message)
    } else {
      await recordFailure(table, job, error)
    }
  } finally {
    clearInterval(heartbeat)
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/**
 * Puts a job that found the disk too full back in its queue, without using up
 * one of its tries, and stops the queue claiming anything for a minute. The
 * reason stays on the row while it waits, so the Media panel can say it.
 */
async function waitForDisk(table: string, job: ClaimedJob, message: string) {
  console.warn(`${JOB_LABELS[job.kind]} for ${job.mediaId}: ${message}`)
  workerState().diskWaitUntil = Date.now() + DISK_WAIT_MS
  await db
    .execute(
      sql`
        update ${sql.raw(table)} set
          status = 'queued',
          attempts = greatest(attempts - 1, 0),
          error = ${message},
          lease_token = null,
          lease_expires_at = null,
          updated_at = now()
        where ${sql.raw(JOB_KEYS[job.kind])} = ${job.key}
          and lease_token = ${job.leaseToken}
          and status = 'generating'
      `
    )
    .catch(() => undefined)
}

async function recordFailure(table: string, job: ClaimedJob, error: unknown) {
  // The whole reason goes to the worker's log, which kept nothing before.
  console.error(
    `${JOB_LABELS[job.kind]} for ${job.mediaId} failed on try ${job.attempts}:`,
    error instanceof Error ? error.message : error
  )
  const known =
    error instanceof SteadyFailure ||
    (error instanceof Error &&
      (error.message === "ffmpeg is not installed" ||
        error.message === "ffprobe is not installed" ||
        error.message === NO_SOUND_TO_CLEAN_MESSAGE ||
        error.message === NO_SMOOTH_COPY_MESSAGE))
  // The log above keeps the real reason.
  const message = known
    ? (error as Error).message
    : job.kind === "steady" && job.key.includes("~")
      ? "The cleaned copy was not made."
      : UNKNOWN_FAILURE_MESSAGES[job.kind]
  // A file with no sound will have none on the next try either.
  const retry =
    job.attempts < MAX_ATTEMPTS &&
    !(error instanceof Error && error.message === NO_SOUND_TO_CLEAN_MESSAGE)
  const ended = await db
    .execute(
      sql`
        update ${sql.raw(table)} set
          status = ${retry ? "queued" : "error"},
          error = ${retry ? null : message},
          lease_token = null,
          lease_expires_at = null,
          updated_at = now()
        where ${sql.raw(JOB_KEYS[job.kind])} = ${job.key}
          and lease_token = ${job.leaseToken}
          and status = 'generating'
        returning status
      `
    )
    .catch(() => null)
  if (job.kind === "proxy" && !retry && ended?.rows.length) {
    await noticeSmoothCopy(job, "failed")
  }
}

/**
 * Tells the owner, wherever they are in the app, that a video can be edited
 * now, or that it isn't ready to edit. Sent once the smooth copy is made,
 * or once its last try fails.
 */
async function noticeSmoothCopy(job: ClaimedJob, outcome: "ready" | "failed") {
  try {
    await db.insert(customShellNotifications).values({
      id: uuid(),
      recipientUserId: job.userId,
      type: "app_activity",
      message:
        outcome === "ready"
          ? `${job.originalName} is ready to edit`
          : `${job.originalName} isn't ready to edit`,
      detail:
        outcome === "ready"
          ? "Its smooth copy is made, so it scrubs without waiting in the editor."
          : "Making the copy the editor plays failed three times. In the editor's Media panel, click Try again on this file.",
      createdAt: now(),
    })
    await publishNotificationCreated(job.userId)
  } catch (error) {
    // A notice is a nicety; the copy itself is made either way.
    console.error("Smooth copy notice failed", job.mediaId, error)
  }
}

/**
 * The time a smooth copy may take: four times the video's own length, and
 * never less than thirty minutes. It was twice until 2 Dec 2026, when the
 * live server (server1, at Layer7) made an export at 0.75 times playing
 * speed; a long 4K original is the heaviest thing it decodes, so twice left
 * too little room.
 */
/** A video bigger than this gets a rough 360p copy before its smooth one (big-files.md). */
export const ROUGH_COPY_FROM_BYTES = 1024 ** 3

/**
 * The rough copy: 360p at most, never upscaled, encoded as fast as ffmpeg
 * goes, a keyframe every second so it scrubs, and thin sound. It is stored at
 * once and the editor plays it until the smooth copy is ready. Answers its
 * storage path, or null when it could not be made: the smooth copy goes on
 * either way, as it did before there was a rough one.
 */
async function buildRoughCopy(
  job: ClaimedJob,
  sourcePath: string,
  durationSeconds: number,
  workDir: string,
  report: ReturnType<typeof progressReporter>,
  toneMap: string | null
): Promise<string | null> {
  const outputPath = join(workDir, "rough.mp4")
  try {
    report("rough", durationSeconds > 0 ? 0 : null)
    await runCommand(
      "ffmpeg",
      [
        "-y",
        ...FFMPEG_PROGRESS_ARGS,
        "-i",
        sourcePath,
        "-map",
        "0:v:0",
        "-map",
        "0:a?",
        "-vf",
        ["scale=-2:trunc(min(360\\,ih)/2)*2", ...(toneMap ? [toneMap] : [])].join(","),
        ...(toneMap ? SDR_COLOUR_TAGS : []),
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "30",
        "-pix_fmt",
        "yuv420p",
        "-g",
        "30",
        "-keyint_min",
        "1",
        "-sc_threshold",
        "0",
        "-force_key_frames",
        "expr:gte(t,n_forced*1)",
        "-c:a",
        "aac",
        "-b:a",
        "64k",
        "-movflags",
        "+faststart",
        "-sn",
        "-dn",
        outputPath,
      ],
      proxyTimeoutMs(durationSeconds),
      "stdout",
      durationSeconds > 0 ? (seconds) => report("rough", (seconds / durationSeconds) * 100) : undefined
    )
    // The mark in its name lets the editor tell a clip playing it (rough-copy.ts).
    const storagePath = `video/proxies/${job.userId}/${job.mediaId}${ROUGH_COPY_MARK}${job.leaseToken}.mp4`
    const size = (await stat(outputPath)).size
    await uploadFileToR2(storagePath, outputPath, "video/mp4")
    // A rough copy from an earlier try is replaced, and leaves the bucket.
    const earlier = await db.execute(sql`select rough_path from video_media_proxies where media_id = ${job.mediaId}`)
    const before = (earlier.rows[0] as { rough_path: string | null } | undefined)?.rough_path ?? null
    const kept = await db.execute(sql`
      update video_media_proxies set rough_path = ${storagePath}, rough_size = ${size}, updated_at = now()
      where media_id = ${job.mediaId} and lease_token = ${job.leaseToken} and status = 'generating'
      returning media_id
    `)
    if (!kept.rows.length) {
      await deleteFromR2(storagePath).catch(() => undefined)
      return null
    }
    if (before && before !== storagePath) await deleteFromR2(before).catch(() => undefined)
    return storagePath
  } catch (error) {
    console.warn("Rough copy failed; the smooth copy goes on", job.mediaId, error instanceof Error ? error.message : error)
    return null
  } finally {
    await rm(outputPath, { force: true }).catch(() => undefined)
  }
}

/** Once the smooth copy is ready the rough one is not played again, so it leaves the bucket. */
async function dropRoughCopy(mediaId: string, roughPath: string) {
  await db
    .execute(sql`update video_media_proxies set rough_path = null, rough_size = null where media_id = ${mediaId} and rough_path = ${roughPath}`)
    .catch(() => undefined)
  await deleteFromR2(roughPath).catch(() => undefined)
}

export function proxyTimeoutMs(durationSeconds: number) {
  return Math.max(PROXY_MIN_TIMEOUT_MS, Math.round(durationSeconds * 4 * 1000))
}

async function buildProxy(job: ClaimedJob, workDir: string) {
  const report = progressReporter(job)
  // The original stays on this server's disk afterwards, so the frames, an
  // export or a still frame that needs it later reads it from there.
  const source = await fileCache().open(
    job.storagePath,
    job.fileSize,
    undefined,
    (bytes) => report("downloading", job.fileSize ? (bytes / job.fileSize) * 100 : null)
  )
  try {
    const durationSeconds = await probeDurationSeconds(source.path).catch(() => 0)
    // Read from the original, for the video's frame rate (frame-rate.md). 0
    // when ffprobe cannot say, so it is not asked again.
    const frameRate = await probeFrameRate(source.path).catch(() => null)
    // And its frame size, which says whether it was filmed in 4K
    // (4k-export.md). 0 by 0 when ffprobe cannot say.
    const frame = await probeDimensions(source.path).catch(() => null)
    // HDR phone footage is turned into normal colour in both copies, when
    // this server's FFmpeg can (hdr-footage.md). Shrunk first, so the
    // conversion works on 720 lines rather than 4K.
    const hdr = await probeHdr(source.path)
    const toneMap = await toneMapFor(hdr)
    // A big video gets a quick 360p copy first, so it can be scrubbed in
    // minutes; the smooth copy then takes its place (big-files.md).
    const rough = (job.fileSize ?? 0) > ROUGH_COPY_FROM_BYTES ? await buildRoughCopy(job, source.path, durationSeconds, workDir, report, toneMap) : null
    const outputPath = join(workDir, "proxy.mp4")
    report("converting", durationSeconds > 0 ? 0 : null)
    // 720p cap that never upscales, a keyframe every second so the editor can
    // scrub, and subtitles/data streams stripped. `-progress` prints how much
    // of the video is done, for the percent. One FFmpeg already uses every
    // core; cutting the copy in slices made it twice as slow (big-files.md).
    const videoArgs = [
      "-vf",
      ["scale=-2:trunc(min(720\\,ih)/2)*2", ...(toneMap ? [toneMap] : [])].join(","),
      ...(toneMap ? SDR_COLOUR_TAGS : []),
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "26",
      "-pix_fmt", "yuv420p",
      "-g", "30",
      "-keyint_min", "1",
      "-sc_threshold", "0",
      "-force_key_frames", "expr:gte(t,n_forced*1)",
    ]
    await runCommand(
      "ffmpeg",
      ["-y", ...FFMPEG_PROGRESS_ARGS, "-i", source.path, "-map", "0:v:0", "-map", "0:a?", ...videoArgs, "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-sn", "-dn", outputPath],
      proxyTimeoutMs(durationSeconds),
      "stdout",
      durationSeconds > 0 ? (seconds) => report("converting", (seconds / durationSeconds) * 100) : undefined
    )
    report("saving", null)

    // The `video/` prefix keeps these keys outside the shell's orphan scanner,
    // which only considers `{userId}/...` upload keys as its own.
    const storagePath = `video/proxies/${job.userId}/${job.mediaId}/${job.leaseToken}.mp4`
    // From disk in pieces: the copy of a long 4K video can pass 2GB.
    const fileSize = (await stat(outputPath)).size
    await uploadFileToR2(storagePath, outputPath, "video/mp4")

    const finished = await db.execute(sql`
      update video_media_proxies set
        status = 'ready',
        storage_path = ${storagePath},
        file_size = ${fileSize},
        frame_rate = ${frameRate ?? 0},
        source_width = ${frame?.width ?? 0},
        source_height = ${frame?.height ?? 0},
        duration_ms = ${durationSeconds > 0 ? Math.round(durationSeconds * 1000) : null},
        hdr = ${hdr},
        hdr_converted = ${toneMap !== null},
        error = null,
        lease_token = null,
        lease_expires_at = null,
        generated_at = now(),
        updated_at = now()
      where media_id = ${job.mediaId}
        and lease_token = ${job.leaseToken}
        and status = 'generating'
      returning media_id
    `)
    if (!finished.rows.length) {
      // Somebody reclaimed the lease while ffmpeg ran; the row is theirs now,
      // so the file just uploaded belongs to nobody.
      await deleteFromR2(storagePath).catch(() => undefined)
      return
    }
    // The frames and sound jobs read this copy next.
    await fileCache().adopt(storagePath, outputPath, fileSize)
    await noticeSmoothCopy(job, "ready")
    if (rough) await dropRoughCopy(job.mediaId, rough)
  } finally {
    await source.release()
  }
}

/**
 * A steadied copy of the part of a video a clip plays (steady-shaky-footage.md,
 * steady-span.ts), at most 1080 pixels on its shorter side, which is as big
 * as an export draws, with a keyframe every second so the editor can scrub
 * it. The part is read straight from storage, so a 20 minute 4K original is
 * never downloaded for a 3 second clip; a copy of the whole file, for a
 * looped clip, reads the file whole. It is two passes of libvidstab over
 * the same part: the first finds how the camera shook, the second takes that
 * out and grows the picture just enough to hide the moving edges.
 *
 * A clip with Clean up grain on gets a copy the same way, for the preview
 * alone: steadied first if the clip is, then its speckle taken out
 * (clean-up-grain.md).
 */
async function buildSteadyCopy(job: ClaimedJob, workDir: string) {
  const part = (
    await db.execute(sql`select from_ms, to_ms, steady, grain from video_media_steady_copies where id = ${job.key}`)
  ).rows[0] as { from_ms: number | null; to_ms: number | null; steady: boolean; grain: GrainStrength | null } | undefined
  if (!part) return
  const ffmpeg = part.steady
    ? await steadyFfmpeg((command) => runCommand(command, ["-hide_banner", "-filters"], 30_000))
    : "ffmpeg"
  if (!ffmpeg) throw new SteadyFailure(STEADY_NO_TOOL_MESSAGE)
  const { from_ms: fromMs, to_ms: toMs } = part
  const isPart = fromMs !== null && toMs !== null
  // Free up space deleted the original: the copy is made from the 720p smooth copy (free-up-space.md).
  const freed = (
    await db.execute(sql`
      select storage_path, file_size from video_media_proxies
      where media_id = ${job.mediaId} and original_removed_at is not null and status = 'ready' and storage_path is not null
    `)
  ).rows[0] as { storage_path: string; file_size: string | number | null } | undefined
  const sourcePath = freed?.storage_path ?? job.storagePath
  const sourceSize = freed ? Number(freed.file_size ?? 0) : job.fileSize
  const source: CachedFile = isPart
    ? ((await fileCache().peek(sourcePath)) ?? {
        path: await getPublicMediaUrl(sourcePath.split("/").map(encodeURIComponent).join("/")),
        release: async () => undefined,
      })
    : await fileCache().open(sourcePath, sourceSize)
  const input = isPart
    ? ["-ss", String(fromMs / 1000), "-t", String((toMs - fromMs) / 1000), ...inputArgs(source.path)]
    : inputArgs(source.path)
  try {
    const durationSeconds = isPart
      ? (toMs - fromMs) / 1000
      : await probeDurationSeconds(source.path).catch(() => 0)
    const timeoutMs = proxyTimeoutMs(durationSeconds) * 2
    // One ffmpeg pass, whose failure keeps its reason in plain words (steadyFailure).
    const pass = async (args: string[]) => {
      const began = Date.now()
      try {
        await runCommand(ffmpeg, args, timeoutMs)
      } catch (error) {
        throw steadyFailure(error, timeoutMs, Date.now() - began)
      }
    }
    const filters: string[] = []
    if (part.steady) {
      const transforms = join(workDir, "transforms.trf")
      const frameRate = await probeFrameRate(source.path).catch(() => null)
      await pass(["-y", ...input, "-map", "0:v:0", "-vf", `vidstabdetect=shakiness=6:accuracy=12:result=${transforms}`, "-f", "null", "-"])
      filters.push(`vidstabtransform=input=${transforms}:smoothing=${steadySmoothing(frameRate)}:optzoom=1,unsharp=5:5:0.8:3:3:0.4`)
    }
    filters.push("scale=w=if(gte(iw\\,ih)\\,-2\\,min(iw\\,1080)):h=if(gte(iw\\,ih)\\,min(ih\\,1080)\\,-2)")
    // Made from the original, so HDR footage is converted here too (hdr-footage.md).
    const toneMap = await toneMapFor(await probeHdr(source.path))
    if (toneMap) filters.push(toneMap)
    // Last, at the size it plays: where the export cleans it too.
    if (part.grain) filters.push(grainFilter(part.grain))
    const outputPath = join(workDir, "steady.mp4")
    await pass([
      "-y",
      ...input,
      "-map",
      "0:v:0",
      "-map",
      "0:a?",
      "-vf",
      filters.join(","),
      ...(toneMap ? SDR_COLOUR_TAGS : []),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-force_key_frames",
      "expr:gte(t,n_forced*1)",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      "-sn",
      "-dn",
      outputPath,
    ])

    const storagePath = `video/steady/${job.userId}/${job.mediaId}/${job.leaseToken}.mp4`
    const fileSize = (await stat(outputPath)).size
    await uploadFileToR2(storagePath, outputPath, "video/mp4")
    const finished = await db.execute(sql`
      update video_media_steady_copies set
        status = 'ready',
        storage_path = ${storagePath},
        file_size = ${fileSize},
        error = null,
        lease_token = null,
        lease_expires_at = null,
        generated_at = now(),
        updated_at = now()
      where id = ${job.key}
        and lease_token = ${job.leaseToken}
        and status = 'generating'
      returning id
    `)
    if (!finished.rows.length) {
      await deleteFromR2(storagePath).catch(() => undefined)
      return
    }
    // An export reads it next, so it stays on this server's disk.
    await fileCache().adopt(storagePath, outputPath, fileSize)
  } finally {
    await source.release()
  }
}

/** Why a job that waited for a big video's smooth copy cannot go on. */
export const NO_SMOOTH_COPY_MESSAGE =
  "This video is too big to read without its smooth copy, and the smooth copy could not be made. Try again from the Media panel."

/**
 * The file a video's frames and sound jobs read, on this server's disk: the
 * smooth copy once it is ready, otherwise the upload itself. A big video's
 * jobs only start once its smooth copy is ready or has failed
 * (`WAITS_FOR_SMOOTH_COPY`); after a failure they stop here rather than
 * download the 20GB original. A sound file has no smooth copy and is read
 * as it is.
 */
async function smoothCopySource(
  job: ClaimedJob,
  onBytes?: (bytes: number, sizeBytes: number) => void
): Promise<CachedFile> {
  const proxy = await db.execute(sql`
    select storage_path, file_size from video_media_proxies
    where media_id = ${job.mediaId} and status = 'ready' and storage_path is not null
  `)
  const row = proxy.rows[0] as
    | { storage_path: string; file_size: string | number | null }
    | undefined
  if (row) {
    const size = Number(row.file_size ?? 0)
    return fileCache().open(row.storage_path, size, undefined, onBytes && ((bytes) => onBytes(bytes, size)))
  }
  if (job.fileType === "video" && job.fileSize > BIG_FILE_BYTES) {
    throw new Error(NO_SMOOTH_COPY_MESSAGE)
  }
  return fileCache().open(
    job.storagePath,
    job.fileSize,
    undefined,
    onBytes && ((bytes) => onBytes(bytes, job.fileSize))
  )
}

async function buildFilmstrip(job: ClaimedJob, workDir: string) {
  // Prefer the 720p proxy as input — far faster to decode, and its frames are
  // already rotated the way ffmpeg will rotate them here.
  const report = progressReporter(job)
  const source = await smoothCopySource(job, (bytes, size) =>
    report("downloading", size ? (bytes / size) * 100 : null)
  )
  try {
    await drawFilmstrip(job, workDir, source.path, report)
  } finally {
    await source.release()
  }
}

async function drawFilmstrip(
  job: ClaimedJob,
  workDir: string,
  inputPath: string,
  report: ReturnType<typeof progressReporter>
) {
  const durationSeconds = await probeDurationSeconds(inputPath)
  // No percent: the frames come out as a few big sheets, so ffmpeg's time
  // done stays at nothing until the first sheet and then jumps to the end.
  report("converting", null)
  // A frame every two seconds up to four minutes, then one every five,
  // spread over sheets of up to 120 (filmstrip-sheets.ts).
  const plan = filmstripPlan(durationSeconds)
  const { frameCount, columns, rowsPerSheet } = plan

  // Read from the original when there is no smooth copy, so HDR footage is
  // converted here too; a smooth copy is normal colour already (hdr-footage.md).
  const toneMap = await toneMapFor(await probeHdr(inputPath))
  const filter = [
    `fps=${frameCount}/${durationSeconds}`,
    "scale=320:160:force_original_aspect_ratio=decrease:force_divisible_by=2",
    ...(toneMap ? [toneMap] : []),
    `tile=${columns}x${rowsPerSheet}:padding=0:margin=0`,
  ].join(",")
  await runCommand(
    "ffmpeg",
    ["-y", "-i", inputPath, "-map", "0:v:0", "-vf", filter, "-c:v", "mjpeg", "-q:v", "6", "-start_number", "0", join(workDir, "sheet-%d.jpg")],
    filmstripTimeoutMs(durationSeconds)
  )
  // The frame rate can round to one frame more than planned, which would
  // start a sheet of one frame nobody looks at; those are left behind.
  const made = (await readdir(workDir)).filter((name) => /^sheet-\d+\.jpg$/.test(name)).length
  const sheetCount = Math.min(plan.sheetCount, made)
  if (!sheetCount) throw new Error("ffmpeg made no frames")

  // Measure the sprite rather than trusting a probe of the source: the sprite
  // is what ffmpeg actually produced, rotation and all. Guessing from the
  // source squished rotated phone clips in the app this ports from. Every
  // sheet is the same full grid, the last padded out.
  const sprite = await probeDimensions(join(workDir, "sheet-0.jpg"))
  const frameWidth = Math.max(2, Math.round(sprite.width / columns))
  const frameHeight = Math.max(2, Math.round(sprite.height / rowsPerSheet))
  const durationMs = Math.max(1, Math.round(durationSeconds * 1000))

  const storagePath = `video/filmstrips/${job.userId}/${job.mediaId}/${job.leaseToken}.jpg`
  const stored: string[] = []
  for (let sheet = 0; sheet < sheetCount; sheet += 1) {
    report("saving", (sheet / sheetCount) * 100)
    const sheetPath = filmstripSheetPath(storagePath, sheet)
    stored.push(sheetPath)
    await uploadToR2(sheetPath, await readFile(join(workDir, `sheet-${sheet}.jpg`)), "image/jpeg")
  }

  const finished = await db.execute(sql`
    update video_media_filmstrips set
      status = 'ready',
      storage_path = ${storagePath},
      frame_count = ${Math.min(frameCount, sheetCount * columns * rowsPerSheet)},
      frame_width = ${frameWidth},
      frame_height = ${frameHeight},
      columns = ${columns},
      rows_per_sheet = ${rowsPerSheet},
      sheet_count = ${sheetCount},
      duration_ms = ${durationMs},
      error = null,
      lease_token = null,
      lease_expires_at = null,
      generated_at = now(),
      updated_at = now()
    where media_id = ${job.mediaId}
      and lease_token = ${job.leaseToken}
      and status = 'generating'
    returning media_id
  `)
  if (!finished.rows.length) {
    for (const sheetPath of stored) await deleteFromR2(sheetPath).catch(() => undefined)
  }
}

/**
 * The time frames may take: fifteen minutes, or a quarter of the video's
 * length when that is longer. Reading an hour of smooth copy for 720 frames
 * takes a few minutes; the allowance is there for a busy server.
 */
function filmstripTimeoutMs(durationSeconds: number) {
  return Math.max(FILMSTRIP_FFMPEG_TIMEOUT_MS, Math.round(durationSeconds * 250))
}

async function buildWaveform(job: ClaimedJob, workDir: string) {
  // A video's proxy carries the same sound in a far smaller file. A sound file
  // has no proxy, so this falls through to the upload itself.
  const source = await smoothCopySource(job)
  try {
    await drawWaveform(job, workDir, source.path)
  } finally {
    await source.release()
  }
}

async function drawWaveform(job: ClaimedJob, workDir: string, inputPath: string) {
  let peaks = new Uint8Array(0)
  let durationMs: number | null = null
  if (await hasSoundTrack(inputPath)) {
    const outputPath = join(workDir, "sound.raw")
    await runCommand(
      "ffmpeg",
      ["-y", "-i", inputPath, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", String(WAVEFORM_SAMPLE_RATE), "-f", "s16le", "-c:a", "pcm_s16le", outputPath],
      WAVEFORM_FFMPEG_TIMEOUT_MS
    )
    const pcm = await readFile(outputPath)
    const sampleCount = Math.floor(pcm.byteLength / 2)
    if (sampleCount > 0) {
      durationMs = Math.max(
        1,
        Math.round((sampleCount / WAVEFORM_SAMPLE_RATE) * 1000)
      )
      peaks = waveformPeaks(pcm, waveformPointCount(durationMs))
    }
  }

  // The file's loudness, measured once here while its sound is at hand, so a
  // clip dropped later arrives at the even loudness straight away
  // (even-out-clip-volume.md). A failure only means the drop measures it.
  if (durationMs !== null) {
    await measureLoudnessOnce(job.mediaId, inputPath).catch((error) =>
      console.error("Measuring a file's loudness failed", job.mediaId, error)
    )
  }

  await db.execute(sql`
    update video_media_waveforms set
      status = 'ready',
      peaks = ${Buffer.from(peaks).toString("base64")},
      point_count = ${peaks.length},
      duration_ms = ${durationMs},
      error = null,
      lease_token = null,
      lease_expires_at = null,
      generated_at = now(),
      updated_at = now()
    where media_id = ${job.mediaId}
      and lease_token = ${job.leaseToken}
      and status = 'generating'
  `)
}

async function measureLoudnessOnce(mediaId: string, inputPath: string) {
  const stderr = await runCommand(
    "ffmpeg",
    ["-i", inputPath, "-map", "0:a:0", "-vn", "-af", loudnormMeasureFilter(), "-f", "null", "-"],
    WAVEFORM_FFMPEG_TIMEOUT_MS,
    "stderr"
  )
  await db
    .insert(videoMediaLoudness)
    .values({ mediaId, lufs: parseLoudnormMeasurement(stderr)?.inputI ?? null, measuredAt: now() })
    .onConflictDoNothing()
}

export const NO_SOUND_TO_CLEAN_MESSAGE = "This file has no sound to clean"

/**
 * One file's whole sound, cleaned at the row's strength (voice-clean.ts), as
 * an M4A the preview plays in place of the file's own sound. The whole file,
 * not one clip, so every clip of it can share the copy however it is trimmed.
 */
async function buildCleanSound(job: ClaimedJob, workDir: string) {
  const strength = job.key.slice(job.key.lastIndexOf(":") + 1)
  if (!isSoundRecipe(strength)) {
    throw new Error(`Unknown clean-up strength in ${job.key}`)
  }
  const source = await smoothCopySource(job)
  try {
    await cleanSound(job, workDir, source.path, strength)
  } finally {
    await source.release()
  }
}

async function cleanSound(
  job: ClaimedJob,
  workDir: string,
  inputPath: string,
  strength: SoundRecipe
) {
  if (!(await hasSoundTrack(inputPath))) {
    throw new Error(NO_SOUND_TO_CLEAN_MESSAGE)
  }

  const outputPath = join(workDir, "clean.m4a")
  await runCommand(
    "ffmpeg",
    ["-y", "-i", inputPath, "-map", "0:a:0", "-vn", "-af", soundRecipeFilter(strength), "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", outputPath],
    CLEAN_FFMPEG_TIMEOUT_MS
  )

  const storagePath = `video/clean-sound/${job.userId}/${job.mediaId}/${job.leaseToken}.m4a`
  await uploadToR2(storagePath, await readFile(outputPath), "audio/mp4")

  const finished = await db.execute(sql`
    update video_media_clean_sounds set
      status = 'ready',
      storage_path = ${storagePath},
      error = null,
      lease_token = null,
      lease_expires_at = null,
      generated_at = now(),
      updated_at = now()
    where id = ${job.key}
      and lease_token = ${job.leaseToken}
      and status = 'generating'
    returning id
  `)
  if (!finished.rows.length) {
    await deleteFromR2(storagePath).catch(() => undefined)
  }
}

/** The Review list's measures of one file (walk-scan.ts, review-list.md). */
async function buildWalkScan(job: ClaimedJob) {
  const source = await smoothCopySource(job)
  try {
    const metrics = await scanFile(source.path, await hasSoundTrack(source.path))
    await db.execute(sql`
      update video_media_scans set
        status = 'ready',
        metrics = ${JSON.stringify(metrics)}::jsonb,
        error = null,
        lease_token = null,
        lease_expires_at = null,
        generated_at = now(),
        updated_at = now()
      where media_id = ${job.mediaId}
        and lease_token = ${job.leaseToken}
        and status = 'generating'
    `)
  } finally {
    await source.release()
  }
}

/** Where the beats fall in one music file (beats.ts). */
async function buildBeats(job: ClaimedJob, workDir: string) {
  const source = await smoothCopySource(job)
  try {
    await findFileBeats(job, workDir, source.path)
  } finally {
    await source.release()
  }
}

async function findFileBeats(job: ClaimedJob, workDir: string, inputPath: string) {
  let found: ReturnType<typeof findBeats> = { beats: [], tempo: null }
  if (await hasSoundTrack(inputPath)) {
    const outputPath = join(workDir, "sound.raw")
    await runCommand(
      "ffmpeg",
      ["-y", "-i", inputPath, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", String(BEAT_SAMPLE_RATE), "-f", "f32le", "-c:a", "pcm_f32le", outputPath],
      BEATS_FFMPEG_TIMEOUT_MS
    )
    const pcm = await readFile(outputPath)
    // Read in place when the bytes start on a four-byte line, which a file
    // this size always does, and copied out otherwise, because a Float32Array
    // laid over them would refuse. An hour of music is 160 MB of samples, so
    // a second copy is worth avoiding on a server short of memory.
    const length = Math.floor(pcm.byteLength / 4)
    const samples =
      pcm.byteOffset % 4 === 0
        ? new Float32Array(pcm.buffer, pcm.byteOffset, length)
        : new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + length * 4))
    found = findBeats(samples)
  }

  await db.execute(sql`
    update video_media_beats set
      status = 'ready',
      beats = ${JSON.stringify(found.beats)}::jsonb,
      tempo = ${found.tempo},
      error = null,
      lease_token = null,
      lease_expires_at = null,
      generated_at = now(),
      updated_at = now()
    where media_id = ${job.mediaId}
      and lease_token = ${job.leaseToken}
      and status = 'generating'
  `)
}

async function hasSoundTrack(inputPath: string) {
  const output = await runCommand(
    "ffprobe",
    ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=index", "-of", "json", inputPath],
    FFPROBE_TIMEOUT_MS
  )
  return Boolean((JSON.parse(output) as { streams?: unknown[] }).streams?.length)
}

async function probeDurationSeconds(inputPath: string) {
  const output = await runCommand(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "format=duration", "-of", "json", inputPath],
    FFPROBE_TIMEOUT_MS
  )
  const duration = Number(
    (JSON.parse(output) as { format?: { duration?: string } }).format?.duration
  )
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("Could not read the video's duration")
  }
  return duration
}

/**
 * The video's average frames a second, such as 29.97, or null when ffprobe
 * gives none. The average, not `r_frame_rate`: phones and screen recorders
 * film at an uneven rate, and `r_frame_rate` then says 90000 or 120.
 */
async function probeFrameRate(inputPath: string) {
  const output = await runCommand(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate", "-of", "json", inputPath],
    FFPROBE_TIMEOUT_MS
  )
  return parseFrameRate(
    (JSON.parse(output) as { streams?: { avg_frame_rate?: string }[] }).streams?.[0]
      ?.avg_frame_rate
  )
}

/**
 * How much of a smooth copy is read to find its frame rate and length. It
 * is saved with `+faststart`, so its index, which holds both, comes first.
 * An hour at 60 frames a second with sound made with the smooth copy's own
 * settings had a 4.3 MB index (3 Dec 2026), so this covers about three and a
 * half hours. A longer one is marked 0 and exports at 30 unless 60 is picked.
 */
const SMOOTH_COPY_HEAD_BYTES = 16 * 1024 * 1024

/** Smooth copies read for their frame rate on one tick. */
const FRAME_RATE_READS_PER_TICK = 5

/**
 * Smooth copies made before the frame rate was kept (drizzle/0273) are read
 * once for it: only the start of the copy, which keeps the original's rate,
 * so no original is downloaded again. A copy that cannot be read is marked 0
 * and not asked again.
 */
async function readMissingFrameRates() {
  const pending = await db.execute(sql`
    select media_id, storage_path from video_media_proxies
    where status = 'ready' and storage_path is not null and frame_rate is null
    order by updated_at
    limit ${FRAME_RATE_READS_PER_TICK}
  `)
  for (const row of pending.rows as { media_id: string; storage_path: string }[]) {
    const dir = await mkdtemp(join(tmpdir(), "video-frame-rate-"))
    try {
      const head = join(dir, "head.mp4")
      const object = await getFromR2(row.storage_path, `bytes=0-${SMOOTH_COPY_HEAD_BYTES - 1}`)
      const bytes = await object.Body?.transformToByteArray()
      if (!bytes) throw new Error("The smooth copy came back empty")
      await writeFile(head, bytes)
      // A server without ffprobe is the server's fault, not the file's, so
      // that leaves the row for later instead of marking it unreadable.
      const frameRate = await probeFrameRate(head).catch((error: unknown) => {
        if (isMissingTool(error)) throw error
        return null
      })
      const seconds = await probeDurationSeconds(head).catch(() => 0)
      await db.execute(sql`
        update video_media_proxies set
          frame_rate = ${frameRate ?? 0},
          duration_ms = ${seconds > 0 ? Math.round(seconds * 1000) : null}
        where media_id = ${row.media_id} and storage_path = ${row.storage_path}
      `)
    } catch (error) {
      // Sent to the back of the line, so a copy the bucket will not hand
      // over never holds up the ones behind it.
      console.error("Smooth copy frame rate read failed", row.media_id, error)
      await db
        .execute(sql`update video_media_proxies set updated_at = now() where media_id = ${row.media_id}`)
        .catch(() => undefined)
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined)
    }
  }
}

/** Originals read for their frame size on one tick, newest first. */
const SOURCE_SIZE_READS_PER_TICK = 8

/**
 * Videos whose smooth copy was made before the original's frame size was
 * kept (drizzle/0291) are read once for it, so the Export window can offer
 * 4K for footage filmed in 4K (4k-export.md). ffprobe reads the original's
 * header from the bucket's address, never the whole file. A file it cannot
 * read is kept as 0 by 0 and not asked again; a failure of the network or
 * the bucket stops the step for this tick, as the filming day's does.
 */
export async function readMissingSourceSizes() {
  const pending = await db.execute(sql`
    select m.id, m.storage_path from media m
    join video_media_proxies p on p.media_id = m.id
    where m.file_type = 'video' and p.status = 'ready' and p.source_width is null
    order by m.created_at desc
    limit ${SOURCE_SIZE_READS_PER_TICK}
  `)
  for (const row of pending.rows as { id: string; storage_path: string }[]) {
    const url = await getPublicMediaUrl(row.storage_path.split("/").map(encodeURIComponent).join("/"))
    let frame: { width: number; height: number } | null = null
    try {
      frame = await probeDimensions(url, PROBE_FROM_URL_ARGS)
    } catch (error) {
      if (isMissingTool(error) || !isUnreadableFile(error)) throw error
    }
    await db.execute(sql`
      update video_media_proxies set
        source_width = ${frame?.width ?? 0},
        source_height = ${frame?.height ?? 0}
      where media_id = ${row.id} and source_width is null
    `)
  }
}

/** Files read for the day they were filmed on one tick, newest first. */
const RECORDED_DATE_READS_PER_TICK = 8

/**
 * What ffprobe may do with a file read from the bucket. It reads over the web
 * only, never this server's own files, and only as one of the kinds the
 * library takes (mov also covers mp4 and m4a, matroska covers webm). A
 * playlist sent in as a video names other addresses, which ffprobe would
 * fetch, inside this server's network too; no playlist reader is on the
 * list, so it is refused as a file that can't be read.
 */
const PROBE_FROM_URL_ARGS = [
  "-protocol_whitelist", "http,https,tcp,tls",
  // image2 is what a .jpg or .png address opens with; the *_pipe ones, what a picture with no such ending opens with.
  "-format_whitelist", "mov,matroska,avi,mp3,wav,ogg,flac,aac,image2,jpeg_pipe,png_pipe,webp_pipe,gif",
  "-rw_timeout", "30000000",
]

/**
 * Reads the day each library file was filmed, taken or recorded out of its
 * own tags, for the Media panel's list view (media-panel.md, "List or
 * grid"). ffprobe reads the original from the bucket's address and fetches
 * only the parts that hold the tags, so a 4GB video costs a few requests,
 * never a download. A file that says nothing, or that ffprobe cannot open, is
 * kept as read with no day and not asked again. A failure of the network or
 * the bucket stops the step for this tick and leaves the file for the next.
 */
export async function readMissingRecordedDates() {
  const pending = await db.execute(sql`
    select m.id, m.storage_path, m.file_type, m.mime_type from media m
    where not exists (select 1 from video_media_recorded_dates r where r.media_id = m.id)
    order by m.created_at desc
    limit ${RECORDED_DATE_READS_PER_TICK}
  `)
  type Pending = { id: string; storage_path: string; file_type: string; mime_type: string }
  for (const row of pending.rows as Pending[]) {
    let recorded: Recorded | null = null
    // A drawing has no camera behind it.
    if (row.mime_type !== "image/svg+xml") {
      // A bucket that is not set up fails here, before the try, and stops the
      // step. Each part of the path is encoded, as a name may hold a space or a #.
      const url = await getPublicMediaUrl(row.storage_path.split("/").map(encodeURIComponent).join("/"))
      try {
        recorded = recordedFromTags(await probeDateTags(url, row.file_type))
      } catch (error) {
        if (isMissingTool(error) || !isUnreadableFile(error)) throw error
      }
    }
    await db.execute(sql`
      insert into video_media_recorded_dates (media_id, recorded_on, recorded_at, read_at)
      values (${row.id}, ${recorded && "on" in recorded ? recorded.on : null}, ${recorded && "at" in recorded ? recorded.at : null}, now())
      on conflict (media_id) do nothing
    `)
  }
}

/** A photo's tags are its first frame's (EXIF); a video's and a sound's are the file's. */
async function probeDateTags(url: string, fileType: string) {
  const picture = fileType === "image"
  const output = await runCommand(
    "ffprobe",
    [
      "-v", "error",
      ...PROBE_FROM_URL_ARGS,
      ...(picture ? ["-show_entries", "frame_tags", "-read_intervals", "%+#1"] : ["-show_entries", "format_tags"]),
      "-of", "json",
      url,
    ],
    FFPROBE_TIMEOUT_MS
  )
  const parsed = JSON.parse(output) as { format?: { tags?: Record<string, string> }; frames?: { tags?: Record<string, string> }[] }
  return picture ? parsed.frames?.[0]?.tags : parsed.format?.tags
}

/**
 * Whether ffprobe failed on the file itself rather than on the way to it: a
 * file it can't read, one the bucket answers 404 for, or one so slow it was
 * stopped at its time limit (counted as the file's, so one file can never
 * hold up every older one). A refused or dropped connection, a name that
 * does not resolve, a 5xx, or a 401 or 403 (the bucket refusing ffprobe
 * itself, which would refuse every file) is the network's.
 */
function isUnreadableFile(error: unknown) {
  if (!(error instanceof Error)) return false
  return !/Server returned (5|401|403)|Connection refused|Connection reset|Connection timed out|Failed to resolve|not known/.test(error.message)
}

function isMissingTool(error: unknown) {
  return error instanceof Error && / is not installed$/.test(error.message)
}

/** `extraArgs` are the rules for a file read from the bucket's address. */
async function probeDimensions(inputPath: string, extraArgs: string[] = []) {
  const output = await runCommand(
    "ffprobe",
    ["-v", "error", ...extraArgs, "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", inputPath],
    FFPROBE_TIMEOUT_MS
  )
  const stream = (
    JSON.parse(output) as { streams?: { width?: number; height?: number }[] }
  ).streams?.[0]
  if (!stream?.width || !stream.height) {
    throw new Error("Could not read the frame size")
  }
  return { width: stream.width, height: stream.height }
}

/**
 * Runs a command, keeps only the tail of its noise, and turns a missing
 * binary into the one sentence a person can act on.
 */
/**
 * Runs a command and resolves with what it printed. `stderr` gives the last
 * 4000 characters of its error stream instead, which is where ffmpeg prints a
 * measurement.
 */
function runCommand(
  command: string,
  args: string[],
  timeoutMs: number,
  output: "stdout" | "stderr" = "stdout",
  onProgressSeconds?: (seconds: number) => void
) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: timeoutMs,
    })
    let stdout = ""
    let stderrTail = ""
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString()
      if (!onProgressSeconds) return
      // ffmpeg's `-progress pipe:1` lines arrive twice a second for as long as
      // it runs, so each finished line is read and dropped, and only the
      // unfinished last one is kept.
      const lines = stdout.split("\n")
      stdout = lines.pop() ?? ""
      for (const line of lines) {
        const seconds = progressSeconds(line)
        if (seconds !== null) onProgressSeconds(seconds)
      }
    })
    child.stderr?.on("data", (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-4000)
    })
    child.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        reject(new Error(`${command} is not installed`))
      } else {
        reject(error)
      }
    })
    child.on("close", (code) => {
      if (code === 0) {
        resolve(output === "stderr" ? stderrTail : stdout)
      } else {
        reject(new Error(`${command} exited with ${code}: ${stderrTail}`))
      }
    })
  })
}
