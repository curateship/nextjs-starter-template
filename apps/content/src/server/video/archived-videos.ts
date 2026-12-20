import { and, eq, gt, inArray, isNotNull, or, sql } from "drizzle-orm"

import { plural } from "@/lib/format/plural"
import {
  archiveAddress,
  archiveBytes,
  ARCHIVE_CHANGED_MESSAGE,
  ARCHIVE_DRAFT_MESSAGE,
  ARCHIVE_EXPORT_RUNNING_MESSAGE,
  ARCHIVE_KEEP_REASONS,
  ARCHIVE_POST_WAITING_MESSAGE,
  ARCHIVE_TRIM_RUNNING_MESSAGE,
  ARCHIVE_UNDO_TOO_LATE_MESSAGE,
  ARCHIVE_WAIT_MS,
  ARCHIVED_ALREADY_MESSAGE,
  keptArchivePlan,
  NOT_ARCHIVED_MESSAGE,
  type ArchiveFile,
  type VideoArchivePlan,
} from "@/lib/video/archived-videos"
import { filmstripSheetPath } from "@/lib/video/filmstrip-sheets"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import { pressWhenText, validTimeZone, type SpacePressKept } from "@/lib/video/space-press"
import { parseTimelineForReset } from "@/lib/video/timeline-schema"
import { trimBytesText } from "@/lib/video/trim-to-used"
import { promoArchiveItems } from "@/server/archive/schema"
import { isArchiveCopy } from "@/server/archive/shared-files"
import { now, uuid } from "@/server/auth/security"
import { videoStatuses, videosWithWaitingPosts } from "@/server/content-app/draft-status"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { deleteMediaAsAdmin } from "@/server/media/library"
import { deleteFromR2 } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { isLiveShare } from "@/server/video/export-shares"
import { fileCache } from "@/server/video/file-cache"
import { forgetVoiceCopy } from "@/server/video/fix-a-word"
import { getOwnedVideo } from "@/server/video/project-videos"
import {
  videoAiGenerations,
  videoExportShares,
  videoMediaCleanSounds,
  videoMediaFilmstrips,
  videoMediaProxies,
  videoMediaSteadyCopies,
  videoMediaTrims,
  videoProjectVideos,
  videoRenderJobs,
  videoSpaceFrees,
  type VideoProjectVideoRow,
} from "@/server/video/schema"
import { aiMadeMedia, keptLines, latestPresses, pressNotice, pressUnfinished, timelineVideoIds, videoOfPress, type SpacePressRow } from "@/server/video/space-press"
import { usedElsewhere } from "@/server/video/trim-to-used"
import { isUniqueViolation } from "@/server/video/unique-violation"

/**
 * Archived videos (`workspace/docs/archived-videos.md`; task Features/13).
 * A finished video already on YouTube is marked Archived by hand: its video
 * files go to save space, and its words, thumbnail and posts stay.
 *
 * Two things are kept apart. `marked_archived_at` on the video is the status,
 * and is set the moment the button is pressed, so its share links stop and
 * its panel changes at once. A `video_space_frees` row of the kind "archive"
 * is the deletion, which waits a day so Undo can call both back. One runs per
 * video, and the worker's pass (`archiveTick`) takes the next whose day is up.
 *
 * The export rows stay, without their files: the status, the posts, the
 * YouTube numbers and the subtitle file's timing are read through them.
 */

const LEASE_MS = 30 * 60_000
const LEASE_RENEW_MS = 5 * 60_000

// ---------------------------------------------------------------- what would go

type StoredFile = {
  mediaId: string
  name: string
  storagePath: string
  emailProtected: boolean
  /** Everything made from the file, which hangs off its library row. */
  previews: string[]
  /** The file and the copies whose size is kept, added up. */
  sizeBytes: number
}

/**
 * These library files with every stored file that hangs off them: the 720p
 * and rough copies, each sheet of the filmstrip, the cleaned sounds and the
 * steadied copies. Deleting the library row alone would leave all of those in
 * storage with nothing pointing at them.
 */
async function storedFiles(userId: string, mediaIds: string[], db: CustomShellDb): Promise<StoredFile[]> {
  if (!mediaIds.length) return []
  const [files, strips, sounds, steady] = await Promise.all([
    db
      .select({
        mediaId: customShellMedia.id,
        name: customShellMedia.originalName,
        storagePath: customShellMedia.storagePath,
        size: customShellMedia.fileSize,
        protectedAt: customShellMedia.emailProtectedAt,
        proxyPath: videoMediaProxies.storagePath,
        proxySize: videoMediaProxies.fileSize,
        roughPath: videoMediaProxies.roughPath,
        roughSize: videoMediaProxies.roughSize,
        removedAt: videoMediaProxies.originalRemovedAt,
      })
      .from(customShellMedia)
      .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
      .where(and(eq(customShellMedia.userId, userId), eq(customShellMedia.fileType, "video"), inArray(customShellMedia.id, mediaIds))),
    db
      .select({ mediaId: videoMediaFilmstrips.mediaId, path: videoMediaFilmstrips.storagePath, sheets: videoMediaFilmstrips.sheetCount })
      .from(videoMediaFilmstrips)
      .where(inArray(videoMediaFilmstrips.mediaId, mediaIds)),
    db.select({ mediaId: videoMediaCleanSounds.mediaId, path: videoMediaCleanSounds.storagePath }).from(videoMediaCleanSounds).where(inArray(videoMediaCleanSounds.mediaId, mediaIds)),
    db
      .select({ mediaId: videoMediaSteadyCopies.mediaId, path: videoMediaSteadyCopies.storagePath, size: videoMediaSteadyCopies.fileSize })
      .from(videoMediaSteadyCopies)
      .where(inArray(videoMediaSteadyCopies.mediaId, mediaIds)),
  ])
  return files
    .map((file) => {
      const mine = <T extends { mediaId: string }>(rows: T[]) => rows.filter((row) => row.mediaId === file.mediaId)
      const sheets = mine(strips).flatMap((strip) => (strip.path ? Array.from({ length: strip.sheets }, (_, sheet) => filmstripSheetPath(strip.path!, sheet)) : []))
      return {
        mediaId: file.mediaId,
        name: file.name,
        storagePath: file.storagePath,
        emailProtected: file.protectedAt !== null,
        previews: [file.proxyPath, file.roughPath, ...sheets, ...mine(sounds).map((row) => row.path), ...mine(steady).map((row) => row.path)].filter(
          (path): path is string => Boolean(path)
        ),
        // Free up space may have deleted the original before it was removed, leaving its 720p copy (free-up-space.md).
        sizeBytes: (file.removedAt ? 0 : file.size) + (file.proxySize ?? 0) + (file.roughSize ?? 0) + mine(steady).reduce((sum, row) => sum + (row.size ?? 0), 0),
      }
    })
    .sort((a, b) => b.sizeBytes - a.sizeBytes)
}

/** The video's finished exports that still have a file. */
function exportsWithFiles(videoId: string, db: CustomShellDb) {
  return db
    .select({ id: videoRenderJobs.id, storagePath: videoRenderJobs.storagePath, fileSize: videoRenderJobs.fileSize })
    .from(videoRenderJobs)
    .where(and(eq(videoRenderJobs.videoId, videoId), eq(videoRenderJobs.status, "ready"), isNotNull(videoRenderJobs.storagePath)))
}

/** Posting copies of these exports that hold a file: the export's own, or one they kept for themselves. */
async function postingCopies(exportRows: { id: string; storagePath: string | null }[], db: CustomShellDb) {
  if (!exportRows.length) return []
  return db
    .select({ id: promoArchiveItems.id, storagePath: promoArchiveItems.storagePath, fileSize: promoArchiveItems.fileSize, exportId: promoArchiveItems.videoExportId })
    .from(promoArchiveItems)
    .where(
      and(
        sql`${promoArchiveItems.storagePath} <> ''`,
        or(
          inArray(promoArchiveItems.videoExportId, exportRows.map((row) => row.id)),
          inArray(promoArchiveItems.storagePath, exportRows.flatMap((row) => (row.storagePath ? [row.storagePath] : [])))
        )
      )
    )
}

/** Why each of these videos can't be archived now, by id. One that can be is left out. */
async function refusalsFor(videoIds: string[], db: CustomShellDb): Promise<Map<string, string>> {
  const [statuses, presses, exporting, trimming, posting] = await Promise.all([
    videoStatuses(videoIds, db),
    latestPresses(videoIds, db),
    db
      .select({ videoId: videoRenderJobs.videoId })
      .from(videoRenderJobs)
      .where(and(inArray(videoRenderJobs.videoId, videoIds), inArray(videoRenderJobs.status, ["queued", "running"]))),
    db
      .select({ videoId: videoMediaTrims.videoId })
      .from(videoMediaTrims)
      .where(and(inArray(videoMediaTrims.videoId, videoIds), inArray(videoMediaTrims.status, ["queued", "working"]))),
    videosWithWaitingPosts(videoIds, db),
  ])
  const reason = (id: string) => {
    const status = statuses.get(id) ?? "draft"
    if (status === "archived" && !pressUnfinished(presses.get(id))) return ARCHIVED_ALREADY_MESSAGE
    if (status === "draft") return ARCHIVE_DRAFT_MESSAGE
    if (exporting.some((row) => row.videoId === id)) return ARCHIVE_EXPORT_RUNNING_MESSAGE
    if (trimming.some((row) => row.videoId === id)) return ARCHIVE_TRIM_RUNNING_MESSAGE
    return posting.has(id) ? ARCHIVE_POST_WAITING_MESSAGE : null
  }
  return new Map(videoIds.flatMap((id) => (reason(id) ? [[id, reason(id)!]] : [])))
}

/**
 * What archiving these videos in one press would delete and keep, for the
 * window that asks first. A file only these videos use goes, as a walk and
 * the Shorts cut from it share their footage; a video that can't be archived
 * now still counts as using its own.
 */
export async function archivePlans(userId: string, videoIds: string[], db: CustomShellDb = defaultDb): Promise<VideoArchivePlan[]> {
  const ids = [...new Set(videoIds)]
  if (!ids.length) return []
  const found = await db
    .select()
    .from(videoProjectVideos)
    .where(and(eq(videoProjectVideos.userId, userId), inArray(videoProjectVideos.id, ids)))
  if (found.length !== ids.length) throw new Error(VIDEO_NOT_FOUND_MESSAGE)
  const refusals = await refusalsFor(ids, db)
  const together = ids.filter((id) => !refusals.has(id))
  const plans: VideoArchivePlan[] = []
  for (const id of ids) {
    const video = found.find((row) => row.id === id)!
    const base = { videoId: id, name: video.name, refused: refusals.get(id) ?? null, finishing: video.markedArchivedAt !== null }
    plans.push({ ...base, ...(base.refused ? { files: [], exports: 0, exportBytes: 0, links: 0 } : await planOf(userId, video, together, db)) })
  }
  return plans
}

/** One video's files, exports and share links, and which of the files stay. */
async function planOf(userId: string, video: VideoProjectVideoRow, together: string[], db: CustomShellDb) {
  const stored = await storedFiles(userId, timelineVideoIds(parseTimelineForReset(video.timeline).timeline), db)
  const ai = await aiMadeMedia(stored.map((file) => file.mediaId), db)
  const files: ArchiveFile[] = []
  for (const file of stored) {
    const skipped = file.emailProtected
      ? ARCHIVE_KEEP_REASONS.email
      : (await usedElsewhere(file.mediaId, video.id, video.projectId, db, "archive-plan", together))
        ? ARCHIVE_KEEP_REASONS.elsewhere
        : null
    files.push({ mediaId: file.mediaId, name: file.name, sizeBytes: file.sizeBytes, skipped, ai: ai.has(file.mediaId) })
  }
  const exportRows = await exportsWithFiles(video.id, db)
  const copies = await postingCopies(exportRows, db)
  const links = exportRows.length
    ? await db
        .select({ id: videoExportShares.id })
        .from(videoExportShares)
        .where(and(inArray(videoExportShares.exportId, exportRows.map((row) => row.id)), isLiveShare(now())))
    : []
  return {
    files,
    exports: exportRows.length,
    exportBytes:
      exportRows.reduce((sum, row) => sum + (row.fileSize ?? 0), 0) + copies.reduce((sum, copy) => sum + (isArchiveCopy(copy.storagePath) ? copy.fileSize : 0), 0),
    links: links.length,
  }
}

/** About how much archiving each video on its own would free, for the Content list's Biggest first. */
export async function archiveSizes(userId: string, videoIds: string[], db: CustomShellDb = defaultDb): Promise<Record<string, number>> {
  const sizes: Record<string, number> = {}
  for (const id of videoIds) sizes[id] = archiveBytes(await archivePlans(userId, [id], db))
  return sizes
}

// ---------------------------------------------------------------- the press

/**
 * The press in the window, for one video or several: the status changes now
 * and the files go in a day. All of them or none. One that can't be archived
 * any more, since the window opened, refuses the whole press, so the window
 * is never wrong about what went. Pressed again on a video whose last
 * press left files behind, it deletes the rest without another day's wait.
 */
export async function startArchive(userId: string, videoIds: string[], timeZone: string, db: CustomShellDb = defaultDb) {
  const plans = await archivePlans(userId, videoIds, db)
  if (!plans.length) throw new Error(VIDEO_NOT_FOUND_MESSAGE)
  const refused = plans.find((plan) => plan.refused)?.refused
  if (refused) throw new Error(plans.length === 1 ? refused : ARCHIVE_CHANGED_MESSAGE)
  const at = now()
  const zone = validTimeZone(timeZone)
  const dayLater = new Date(at.getTime() + ARCHIVE_WAIT_MS)
  try {
    await db.transaction(async (tx) => {
      for (const plan of plans) {
        const deleteAfter = plan.finishing ? at : dayLater
        await tx.insert(videoSpaceFrees).values({
          id: uuid(),
          userId,
          videoId: plan.videoId,
          kind: "archive",
          // Files that waited their day once go at once, with no Undo: most of the video is deleted already.
          status: plan.finishing ? "deleting" : "waiting",
          plan: keptArchivePlan(plan),
          timeZone: zone,
          deleteAfter,
          nextCheckAt: deleteAfter,
          createdAt: at,
          updatedAt: at,
        })
      }
      await tx
        .update(videoProjectVideos)
        .set({ markedArchivedAt: sql`coalesce(${videoProjectVideos.markedArchivedAt}, ${at})`, pinnedAt: null })
        .where(and(inArray(videoProjectVideos.id, plans.map((plan) => plan.videoId)), eq(videoProjectVideos.userId, userId)))
    })
  } catch (error) {
    // Two presses at once: one runs per video.
    if (isUniqueViolation(error)) throw new Error(ARCHIVED_ALREADY_MESSAGE)
    throw error
  }
  const waiting = plans.filter((plan) => !plan.finishing && (plan.exports || plan.files.some((file) => !file.skipped)))
  if (!waiting.length) return
  const when = pressWhenText(dayLater, zone)
  await (waiting.length === 1
    ? pressNotice(userId, `${waiting[0].name} is Archived`, `Video files go ${when}. Until then Undo is on the video's ⋮.`, db)
    : pressNotice(userId, `${waiting.length} videos are Archived`, `The video files of ${waiting.map((plan) => plan.name).join(", ")} go ${when}. Until then Undo is on each video's ⋮.`, db))
}

/**
 * Undo, while the files wait their day: the status goes back to what it was and the share links work again. Not once
 * the day is up, even if the worker has not come yet: a video archived in the same press may have taken a shared file.
 */
export async function undoArchive(userId: string, videoId: string, db: CustomShellDb = defaultDb) {
  const undone = await db.transaction(async (tx) => {
    const [press] = await tx
      .update(videoSpaceFrees)
      .set({ status: "undone", leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
      .where(and(eq(videoSpaceFrees.userId, userId), eq(videoSpaceFrees.videoId, videoId), eq(videoSpaceFrees.kind, "archive"), eq(videoSpaceFrees.status, "waiting"), gt(videoSpaceFrees.deleteAfter, now())))
      .returning({ id: videoSpaceFrees.id })
    if (press) await tx.update(videoProjectVideos).set({ markedArchivedAt: null }).where(and(eq(videoProjectVideos.id, videoId), eq(videoProjectVideos.userId, userId)))
    return Boolean(press)
  })
  if (undone) return
  const video = await getOwnedVideo(userId, videoId, db)
  throw new Error(video.markedArchivedAt ? ARCHIVE_UNDO_TOO_LATE_MESSAGE : NOT_ARCHIVED_MESSAGE)
}

/** Saves what is typed on the YouTube and cloud drive card. Answers the addresses as they are kept. */
export async function saveArchiveAddresses(
  userId: string,
  videoId: string,
  typed: { youtube?: string; drive?: string },
  db: CustomShellDb = defaultDb
): Promise<{ youtubeUrl: string | null; cloudDriveUrl: string | null }> {
  const set: { youtubeUrl?: string | null; cloudDriveUrl?: string | null } = {}
  for (const box of ["youtube", "drive"] as const) {
    const words = typed[box]
    if (words === undefined) continue
    const checked = archiveAddress(box, words)
    if ("problem" in checked) throw new Error(checked.problem)
    set[box === "youtube" ? "youtubeUrl" : "cloudDriveUrl"] = checked.address || null
  }
  const video = await getOwnedVideo(userId, videoId, db)
  if (!video.markedArchivedAt) throw new Error(NOT_ARCHIVED_MESSAGE)
  if (!Object.keys(set).length) return { youtubeUrl: video.youtubeUrl, cloudDriveUrl: video.cloudDriveUrl }
  const [saved] = await db
    .update(videoProjectVideos)
    .set(set)
    .where(and(eq(videoProjectVideos.id, videoId), eq(videoProjectVideos.userId, userId)))
    .returning({ youtubeUrl: videoProjectVideos.youtubeUrl, cloudDriveUrl: videoProjectVideos.cloudDriveUrl })
  if (!saved) throw new Error(VIDEO_NOT_FOUND_MESSAGE)
  return saved
}

// ---------------------------------------------------------------- the day is up

/** Deletes one library file with everything made from it, then its row. Throws when storage refuses any of them. */
async function deleteLibraryFile(file: StoredFile, db: CustomShellDb) {
  // The rows go last, so a refusal leaves every path written down to try again. Deleting a file that is gone already succeeds.
  for (const path of file.previews) await deleteFromR2(path)
  await forgetVoiceCopy(file.mediaId, db)
  await db.transaction(async (tx) => {
    // An AI shot's row must name its clip, so it goes first. What it cost stays on the meter.
    await tx.delete(videoAiGenerations).where(eq(videoAiGenerations.outputMediaId, file.mediaId))
    const { protectedCount } = await deleteMediaAsAdmin([file.mediaId], tx)
    if (protectedCount) throw new Error(ARCHIVE_KEEP_REASONS.email)
  })
  for (const path of [file.storagePath, ...file.previews]) await fileCache().drop(path)
}

/** Deletes one export's file and its posting copies' own, and leaves every row. Answers what it freed. */
async function deleteExportFile(row: { id: string; storagePath: string | null; fileSize: number | null }, db: CustomShellDb): Promise<number> {
  const copies = await postingCopies([row], db)
  let freed = row.fileSize ?? 0
  for (const copy of copies) {
    if (!isArchiveCopy(copy.storagePath)) continue
    await deleteFromR2(copy.storagePath)
    freed += copy.fileSize
  }
  if (row.storagePath) await deleteFromR2(row.storagePath)
  const at = now()
  await db.transaction(async (tx) => {
    if (copies.length) {
      await tx.update(promoArchiveItems).set({ storagePath: "", fileSize: 0, updatedAt: at }).where(inArray(promoArchiveItems.id, copies.map((copy) => copy.id)))
    }
    await tx.update(videoRenderJobs).set({ storagePath: null, fileSize: null, fileRemovedAt: at, updatedAt: at }).where(eq(videoRenderJobs.id, row.id))
  })
  if (row.storagePath) await fileCache().drop(row.storagePath)
  return freed
}

/**
 * The day is up. What goes is read again now, so a file another video began
 * using stays, and one a deleted video was the last to share goes. Each file
 * is its own step, and one storage refuses is named and keeps its row.
 */
async function deleteArchivedFiles(job: SpacePressRow, lease: string, db: CustomShellDb) {
  const video = await videoOfPress(job, db)
  const kept: SpacePressKept[] = []
  const problems: string[] = []
  const gone: string[] = []
  let freed = 0

  for (const file of await storedFiles(job.userId, timelineVideoIds(video.timeline), db)) {
    if (file.emailProtected) {
      kept.push({ name: file.name, reason: ARCHIVE_KEEP_REASONS.email })
      continue
    }
    if (await usedElsewhere(file.mediaId, video.id, video.projectId, db, "archive-delete")) {
      const known = job.plan.originals.find((planned) => planned.mediaId === file.mediaId)
      kept.push({ name: file.name, reason: known && !known.skipped ? ARCHIVE_KEEP_REASONS.cameIntoUse : ARCHIVE_KEEP_REASONS.elsewhere })
      continue
    }
    try {
      await deleteLibraryFile(file, db)
      freed += file.sizeBytes
      gone.push(file.name)
    } catch (error) {
      console.error("[content] an Archived video's file would not come out of storage", file.mediaId, error)
      problems.push(`${file.name} would not come out of storage.`)
    }
  }

  let exportsGone = 0
  let exportsLeft = 0
  for (const row of await exportsWithFiles(video.id, db)) {
    try {
      freed += await deleteExportFile(row, db)
      exportsGone += 1
    } catch (error) {
      console.error("[content] an Archived video's export would not come out of storage", row.id, error)
      exportsLeft += 1
    }
  }
  if (exportsLeft) problems.push(`${exportsLeft} ${plural(exportsLeft, "export")} would not come out of storage.`)

  const [done] = await db
    .update(videoSpaceFrees)
    .set({ status: "done", freedBytes: freed, kept, problems, leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
    .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease)))
    .returning({ id: videoSpaceFrees.id })
  // Nothing to delete and nothing kept, as on a video with no files left: there is no news.
  if (!done || (!gone.length && !exportsGone && !kept.length && !problems.length)) return
  const went = [
    gone.length ? `${gone.length} ${plural(gone.length, "video file")} (${gone.join(", ")})` : "",
    exportsGone ? `${exportsGone} ${plural(exportsGone, "export")}` : "",
  ].filter(Boolean)
  await pressNotice(
    job.userId,
    `${job.plan.name}: ${freed ? `${trimBytesText(freed)} freed` : "nothing freed"}`,
    [
      went.length ? `${went.join(" and ")} went. Subtitles, description, thumbnail and posts are kept.` : "Nothing went.",
      ...keptLines(kept),
      ...problems,
      problems.length ? "Delete the rest of its files, on its ⋮, tries again." : "",
    ]
      .filter(Boolean)
      .join(" "),
    db
  )
}

// ---------------------------------------------------------------- the worker

const tickState = globalThis as typeof globalThis & { __contentArchiveRunning?: boolean }

/** The worker's pass: one press at a time on this server, not waited for, so a long delete holds up nothing else. */
export function startArchiveTick(): void {
  if (tickState.__contentArchiveRunning) return
  tickState.__contentArchiveRunning = true
  void archiveTick()
    .catch((error: unknown) => console.error("Archived videos pass failed", error))
    .finally(() => {
      tickState.__contentArchiveRunning = false
    })
}

/** Claims the next press whose day is up, or one a stopped server left part way. */
export async function archiveTick(db: CustomShellDb = defaultDb) {
  const lease = uuid()
  const at = now()
  const [job] = await db
    .update(videoSpaceFrees)
    .set({
      status: "deleting",
      leaseToken: lease,
      leaseExpiresAt: new Date(at.getTime() + LEASE_MS),
      updatedAt: at,
    })
    .where(
      eq(
        videoSpaceFrees.id,
        sql`(select id from video_space_frees
          where kind = 'archive' and ((status = 'waiting' and delete_after <= ${at}) or status = 'deleting')
            and (lease_expires_at is null or lease_expires_at < ${at})
          order by next_check_at limit 1 for update skip locked)`
      )
    )
    .returning()
  if (!job) return
  const renew = setInterval(() => {
    void db
      .update(videoSpaceFrees)
      .set({ leaseExpiresAt: new Date(Date.now() + LEASE_MS), updatedAt: now() })
      .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease)))
      .catch(() => undefined)
  }, LEASE_RENEW_MS)
  try {
    await deleteArchivedFiles(job, lease, db)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Deleting the files stopped."
    console.error("[content] deleting an Archived video's files stopped", job.id, error)
    const [failed] = await db
      .update(videoSpaceFrees)
      .set({ status: "failed", problems: [...job.problems, message], leaseToken: null, leaseExpiresAt: null, finishedAt: now(), updatedAt: now() })
      .where(and(eq(videoSpaceFrees.id, job.id), eq(videoSpaceFrees.leaseToken, lease), eq(videoSpaceFrees.status, "deleting")))
      .returning({ id: videoSpaceFrees.id })
    if (failed) await pressNotice(job.userId, `Deleting ${job.plan.name}'s files stopped`, `${message} It is still Archived. Delete the rest of its files, on its ⋮, tries again.`, db)
  } finally {
    clearInterval(renew)
  }
}
