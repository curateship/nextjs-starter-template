import { createHash, randomBytes } from "node:crypto"

import { and, desc, eq, gt, inArray, isNotNull, ne, not, sql } from "drizzle-orm"

import {
  PROMO_SEND_FAILED,
  PROMO_SEND_STALE_HOURS,
  PROMO_TOKEN_HOURS,
  type PromoSendKind,
  type PromoSendOptions,
  type PromoSendView,
} from "@/lib/video/promo"
import { linkFetch } from "@/server/content-app/links"
import { now as currentTime, uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { deleteFromR2, getFromR2 } from "@/server/media/storage"
import { publishNotificationCreated } from "@/server/notifications/events"
import { customShellNotifications } from "@/server/schema"
import { subtitleLines, toSrt } from "@/lib/video/srt"
import { timelineSchema } from "@/lib/video/timeline-schema"
import { writeSubtitleFile } from "@/lib/video/subtitle-files"
import { subtitlesInWindow, WHOLE_TIMELINE } from "@/lib/video/subtitles"
import { exportIsArchived } from "@/server/video/archived-guard"
import { subtitleExportFor } from "@/server/video/subtitle-exports"
import { SLIDESHOW_FAILED_MESSAGE, SLIDESHOW_SIZE } from "@/server/video/promo-slideshow"
import { ensureCarouselExportPdf } from "@/server/video/carousel-exports"
import { getPromoUrl } from "@/server/video/settings"
import { callPromo, readPromoConnection, videoAddress, PromoRefusal, type PromoConnection } from "@/server/video/promo-link"
import {
  videoCarousels,
  videoProjects,
  videoProjectVideos,
  videoPromoSends,
  videoRenderJobs,
  videoViralArrivals,
  type VideoPromoSendRow,
} from "@/server/video/schema"

/**
 * Send to Promo (`workspace/docs/send-to-promo.md`). A send is one export or
 * thumbnail going to one Promo project. Video writes the send, makes a
 * token good for two hours, and posts Promo a note naming the files by
 * address. Promo answers at once, then fetches each file with the token and
 * keeps its own copy. Promo tells Video when the item is ready or the copy
 * failed; while the send window is open Video also asks.
 */

const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex")

/** A part Promo may fetch: the file, its cover, a slide, the PDF. */
export type PromoFilePart = { kind: "main" } | { kind: "cover" } | { kind: "pdf" } | { kind: "slide"; index: number }

export function readFilePart(raw: string | null): PromoFilePart | null {
  if (raw === "main" || raw === "cover" || raw === "pdf") return { kind: raw }
  const slide = /^slide-(\d{1,2})$/.exec(raw ?? "")
  return slide ? { kind: "slide", index: Number(slide[1]) } : null
}

/** A send as the window and the Exports row show it. */
export function sendView(row: VideoPromoSendRow): PromoSendView {
  return {
    id: row.id,
    kind: row.kind,
    exportId: row.exportId,
    thumbnailId: row.thumbnailId,
    promoProjectId: row.promoProjectId,
    promoProjectName: row.promoProjectName,
    status: row.status,
    error: row.error,
    promoItemId: row.promoItemId,
    promoItemUrl: row.promoItemUrl,
    progress: row.bytesTotal > 0 ? Math.min(1, row.bytesDone / row.bytesTotal) : 0,
    bytesDone: row.bytesDone,
    bytesTotal: row.bytesTotal,
    createdAt: row.createdAt.toISOString(),
  }
}

type ExportRow = typeof videoRenderJobs.$inferSelect

/** What one export is called, where it came from, and its language, for the note. */
async function describeExport(row: ExportRow, db: CustomShellDb) {
  if (row.kind === "carousel") {
    const [carousel] = row.carouselId
      ? await db
          .select({ id: videoCarousels.id, name: videoCarousels.name, carouselProjectId: videoCarousels.carouselProjectId })
          .from(videoCarousels)
          .where(eq(videoCarousels.id, row.carouselId))
          .limit(1)
      : []
    return {
      sourceProjectId: carousel?.carouselProjectId ?? null,
      sourceName: carousel?.name ?? "",
      editPath: carousel
        ? `/admin/video-carousels/${encodeURIComponent(carousel.carouselProjectId)}?carousel=${encodeURIComponent(carousel.id)}`
        : "",
      language: "",
      groupKey: "",
    }
  }
  const [video] = row.videoId
    ? await db
        .select({
          id: videoProjectVideos.id,
          projectId: videoProjectVideos.projectId,
          name: videoProjectVideos.name,
          language: videoProjectVideos.language,
          languageOf: videoProjectVideos.languageOf,
        })
        .from(videoProjectVideos)
        .where(eq(videoProjectVideos.id, row.videoId))
        .limit(1)
    : []
  const projectId = video?.projectId ?? row.projectId
  const [project] = projectId
    ? await db.select({ name: videoProjects.name }).from(videoProjects).where(eq(videoProjects.id, projectId)).limit(1)
    : []
  return {
    sourceProjectId: projectId ?? null,
    sourceName: project?.name ?? video?.name ?? "",
    editPath: projectId
      ? `/admin/video-editor/${encodeURIComponent(projectId)}${video ? `?video=${encodeURIComponent(video.id)}` : ""}`
      : "",
    language: video?.language ?? "",
    // A language copy and its original share the original's id (part 11).
    groupKey: video?.languageOf ?? "",
  }
}

/**
 * The subtitles sent with an export, as .srt words (part 13). The video's
 * own subtitles when it has any, timed to this export's file the way their
 * Download is (subtitles.md); otherwise its captions, cut to the export's
 * range when only part was exported. Read from the video as it is now, since
 * an export keeps no copy of its timeline. "" when it has neither.
 */
async function subtitlesFor(row: ExportRow, db: CustomShellDb): Promise<string> {
  if (row.kind !== "video" || !row.videoId) return ""
  const [video] = await db.select({ timeline: videoProjectVideos.timeline }).from(videoProjectVideos).where(eq(videoProjectVideos.id, row.videoId)).limit(1)
  const parsed = timelineSchema.safeParse(video?.timeline)
  if (!parsed.success) return ""
  const range = row.rangeStartMs !== null && row.rangeEndMs !== null ? { startMs: row.rangeStartMs, endMs: row.rangeEndMs } : null
  const own = (parsed.data.subtitles ?? []).filter((line) => line.text.trim())
  if (own.length) {
    const fit = await subtitleExportFor(row.userId, row.videoId, row.id, db).catch(() => null)
    const window = fit?.exportId === row.id ? fit.window : range ? { ...range, introMs: 0 } : WHOLE_TIMELINE
    return writeSubtitleFile("srt", subtitlesInWindow(own, window))
  }
  return toSrt(subtitleLines(parsed.data, range))
}

/**
 * The video's YouTube description, the words as typed
 * (youtube-description.md), or "" when it has none.
 */
async function youtubeDescriptionFor(row: ExportRow, db: CustomShellDb): Promise<string> {
  if (row.kind !== "video" || !row.videoId) return ""
  const [video] = await db.select({ description: videoProjectVideos.description }).from(videoProjectVideos).where(eq(videoProjectVideos.id, row.videoId)).limit(1)
  return (video?.description ?? "").trim()
}

/**
 * The Viral vault idea a video started as, when Viral's Send to Video made
 * it, or "". Promo keeps it on the archive item and reports posts made from
 * it back to Viral (Viral's task features/01, part 21). Read from the link
 * Viral sent with the draft, which opens the idea on Viral's Vault page.
 */
async function viralIdeaOf(row: ExportRow, db: CustomShellDb): Promise<string> {
  if (!row.videoId) return ""
  const [arrival] = await db
    .select({ pending: videoViralArrivals.pending })
    .from(videoViralArrivals)
    .where(
      and(eq(videoViralArrivals.userId, row.userId), eq(videoViralArrivals.videoId, row.videoId), eq(videoViralArrivals.status, "ready"))
    )
    .orderBy(desc(videoViralArrivals.createdAt))
    .limit(1)
  if (!arrival) return ""
  try {
    const idea = new URL(arrival.pending.vaultItemUrl).searchParams.get("open") ?? ""
    return /^[A-Za-z0-9-]{1,64}$/.test(idea) ? idea : ""
  } catch {
    return ""
  }
}

/** The note Promo is posted for one send of an export, or of its slideshow (part 15). */
async function exportNote(send: VideoPromoSendRow, row: ExportRow, token: string, db: CustomShellDb) {
  const base = `${videoAddress()}/api/connect/promo/file/${token}`
  const about = await describeExport(row, db)
  const options = send.options
  if (send.kind === "slideshow") {
    if (!options.filePath) throw new Error(SLIDESHOW_FAILED_MESSAGE)
    return {
      sendId: send.id,
      projectId: send.promoProjectId,
      replaceItemId: options.replaceItemId,
      kind: "video",
      title: `${row.title ?? about.sourceName} (slideshow)`.slice(0, 200),
      description: row.description ?? "",
      caption: row.caption ?? "",
      aspect: "9:16",
      width: SLIDESHOW_SIZE.width,
      height: SLIDESHOW_SIZE.height,
      durationMs: options.fileDurationMs ?? null,
      file: { url: `${base}?part=main`, mimeType: "video/mp4", size: options.fileSize ?? 0 },
      cover: row.thumbnailStoragePath
        ? { url: `${base}?part=cover`, mimeType: row.thumbnailStoragePath.endsWith(".png") ? "image/png" : "image/jpeg", size: 0 }
        : undefined,
      slides: [],
      groupKey: row.id,
      videoExportId: row.id,
      videoProjectId: about.sourceProjectId ?? "",
      videoProjectName: about.sourceName,
      videoEditUrl: about.editPath ? `${videoAddress()}${about.editPath}` : "",
      viralIdeaId: await viralIdeaOf(row, db),
      drafts: options.drafts ?? [],
    }
  }
  const carousel = row.kind === "carousel"
  const ranges = row.slideRanges ?? []
  return {
    sendId: send.id,
    projectId: send.promoProjectId,
    replaceItemId: options.replaceItemId,
    kind: carousel ? "carousel" : "video",
    title: row.title ?? about.sourceName,
    description: row.description ?? "",
    caption: row.caption ?? "",
    aspect: row.aspect,
    width: row.width,
    height: row.height,
    durationMs: row.durationMs,
    subtitles: await subtitlesFor(row, db),
    youtubeDescription: await youtubeDescriptionFor(row, db),
    file: carousel ? undefined : { url: `${base}?part=main`, mimeType: "video/mp4", size: row.fileSize ?? 0 },
    cover: row.thumbnailStoragePath
      ? { url: `${base}?part=cover`, mimeType: row.thumbnailStoragePath.endsWith(".png") ? "image/png" : "image/jpeg", size: 0 }
      : undefined,
    pdf: carousel && options.pdf ? { url: `${base}?part=pdf`, mimeType: "application/pdf", size: 0 } : undefined,
    slides: carousel
      ? ranges.map((range, index) => ({
          url: `${base}?part=slide-${index}`,
          mimeType: range.type === "video" ? "video/mp4" : "image/png",
          size: range.size,
          kind: range.type === "video" ? "video" : "photo",
        }))
      : [],
    language: about.language,
    groupKey: options.groupKey ?? about.groupKey,
    videoExportId: row.id,
    videoProjectId: about.sourceProjectId ?? "",
    videoProjectName: about.sourceName,
    videoEditUrl: about.editPath ? `${videoAddress()}${about.editPath}` : "",
    viralIdeaId: await viralIdeaOf(row, db),
    drafts: options.drafts ?? [],
  }
}

export type SendRequest = {
  userId: string
  /** Ready exports to land. */
  exportIds: string[]
  promoProjects: { id: string; name: string }[]
  /** Per export, the item a newer version replaces, keyed `<kind>:<export id>:<project>`. */
  replace?: Record<string, string>
  pdf?: boolean
  /** A carousel also sent as a slideshow, with this music or none (part 15). */
  slideshow?: { soundId: string | null } | null
}

export type SendDeps = {
  db?: CustomShellDb
  fetchImpl?: typeof fetch
  now?: () => Date
  connection?: PromoConnection
  /** Tests wait for the slideshows rather than letting them run after the answer. */
  awaitSlideshows?: boolean
}

/** A fresh token on the send, good for two hours, and the send set back to sending. */
async function arm(send: VideoPromoSendRow, db: CustomShellDb, at: Date, from: VideoPromoSendRow["status"] = "sending") {
  const token = randomBytes(32).toString("hex")
  const [row] = await db
    .update(videoPromoSends)
    .set({
      tokenHash: hashToken(token),
      tokenExpiresAt: new Date(at.getTime() + PROMO_TOKEN_HOURS * 3600_000),
      status: "sending",
      error: "",
      bytesDone: 0,
      updatedAt: at,
      finishedAt: null,
    })
    // Only from the state the caller saw, so two presses of Try again arm it once.
    .where(and(eq(videoPromoSends.id, send.id), eq(videoPromoSends.status, from)))
    .returning()
  if (!row) throw new Error("That send is already on its way.")
  return { row, token }
}

/**
 * Posts one send's note to Promo. A refusal ends the send as failed with
 * Promo's words; an answer keeps it sending until Promo says it arrived.
 */
async function post(
  send: VideoPromoSendRow,
  connection: PromoConnection,
  deps: Required<Pick<SendDeps, "db" | "now">> & { fetchImpl: typeof fetch },
  from: VideoPromoSendRow["status"] = "sending"
) {
  const { db } = deps
  const at = deps.now()
  const { row, token } = await arm(send, db, at, from)
  try {
    // A thumbnail went on its own before 16 Dec 2026, from Add to project; none is made now.
    if (row.kind === "thumbnail") throw new Error("A thumbnail is no longer sent on its own.")
    const ready = await prepareOwnFile(row, db)
    const [exported] = await db
      .select()
      .from(videoRenderJobs)
      .where(and(eq(videoRenderJobs.id, row.exportId ?? ""), eq(videoRenderJobs.userId, row.userId), eq(videoRenderJobs.status, "ready")))
      .limit(1)
    if (!exported?.storagePath) throw new Error("That export is not there any more.")
    const total = ready.kind === "slideshow" ? (ready.options.fileSize ?? 0) : (exported.fileSize ?? 0)
    await db.update(videoPromoSends).set({ bytesTotal: total }).where(eq(videoPromoSends.id, row.id))
    const note = await exportNote(ready, exported, token, db)
    const answer = await callPromo<{ itemId: string; itemUrl: string; status: string }>(connection, "/api/connect/video/items", note, deps.fetchImpl)
    const [updated] = await db
      .update(videoPromoSends)
      .set({ promoItemId: String(answer.itemId ?? "").slice(0, 64), promoItemUrl: onPromo(connection.url, answer.itemUrl), updatedAt: deps.now() })
      .where(eq(videoPromoSends.id, row.id))
      .returning()
    return updated
  } catch (error) {
    return failSend(row, storedReason(error, row.id), db, deps.now())
  }
}

/**
 * The file a send carries of its own, made the first time it is posted: a
 * carousel's slideshow (part 15). Kept in storage under
 * `video/promo-sends/` until Promo has its copy.
 */
async function prepareOwnFile(row: VideoPromoSendRow, db: CustomShellDb): Promise<VideoPromoSendRow> {
  if (row.options.filePath || row.kind !== "slideshow") return row
  const { renderSlideshow } = await import("@/server/video/promo-slideshow")
  const made = await renderSlideshow(row.userId, row.exportId ?? "", row.options.slideshowSoundId ?? null, db)
  const options: PromoSendOptions = { ...row.options, filePath: made.storagePath, fileSize: made.size, fileDurationMs: made.durationMs }
  const [updated] = await db.update(videoPromoSends).set({ options }).where(eq(videoPromoSends.id, row.id)).returning()
  return updated
}

/** A send's own file goes once Promo has its copy and no other send of it is still waiting. */
async function releaseOwnFile(row: VideoPromoSendRow, db: CustomShellDb) {
  const filePath = row.options.filePath
  if (!filePath) return
  const others = await db
    .select({ id: videoPromoSends.id })
    .from(videoPromoSends)
    .where(and(sql`${videoPromoSends.options}->>'filePath' = ${filePath}`, ne(videoPromoSends.status, "sent"), ne(videoPromoSends.id, row.id)))
    .limit(1)
  if (others.length) return
  await deleteFromR2(filePath).catch((error) => console.error("A file made for Promo stayed in storage", filePath, error))
}

/**
 * Why a send failed, as it is kept and shown on the row and in the bell:
 * Promo's own words, or one of Video's plain sentences. Anything that looks
 * like the server's own text (a failed query, a storage error, several
 * lines) becomes the plain default, and the real error goes to the log.
 */
function storedReason(error: unknown, sendId: string): string {
  const message = error instanceof Error ? error.message : ""
  if (error instanceof PromoRefusal) return message || PROMO_SEND_FAILED
  const plain = /^[A-Z][^\n]{3,300}[.!?]$/.test(message) && !/Failed query|ECONN|violates|duplicate key|\bat \//i.test(message)
  if (plain) return message
  console.error("A send to Promo failed", sendId, error)
  return PROMO_SEND_FAILED
}

/** Ends a send as failed and rings the bell (part 20). */
async function failSend(row: VideoPromoSendRow, message: string, db: CustomShellDb, at: Date) {
  const [failed] = await db
    .update(videoPromoSends)
    .set({ status: "failed", error: message.slice(0, 500), tokenHash: null, tokenExpiresAt: null, updatedAt: at, finishedAt: at })
    .where(and(eq(videoPromoSends.id, row.id), eq(videoPromoSends.status, "sending")))
    .returning()
  if (failed) await ringFailedSend(failed, db, at)
  return failed ?? row
}

/** The bell for a send that did not arrive. Never fails the work that rang it. */
async function ringFailedSend(row: VideoPromoSendRow, db: CustomShellDb, at: Date) {
  try {
    const [exported] = row.exportId
      ? await db.select({ title: videoRenderJobs.title }).from(videoRenderJobs).where(eq(videoRenderJobs.id, row.exportId)).limit(1)
      : []
    const name = exported?.title || (row.kind === "thumbnail" ? "A thumbnail" : "An export")
    await db.insert(customShellNotifications).values({
      id: uuid(),
      recipientUserId: row.userId,
      type: "app_activity",
      message: `${name} isn't ready to post`,
      detail: `${row.error || PROMO_SEND_FAILED} Click its card on the project's Content to try again.`.slice(0, 1_000),
      createdAt: at,
    })
    await publishNotificationCreated(row.userId, db)
  } catch (error) {
    console.error("The failed-send notice could not be written", row.id, error)
  }
}

/**
 * Starts every send asked for: each export or thumbnail to each Promo
 * project ticked. Answers the sends as they stand after Promo's first
 * answer. Since 16 Dec 2026 only an export landing on its own project's
 * Content calls it (`export-archive.ts`): Add to project's window went.
 */
export async function startPromoSends(request: SendRequest, deps: SendDeps = {}): Promise<PromoSendView[]> {
  const db = deps.db ?? defaultDb
  const now = deps.now ?? currentTime
  const fetchImpl = deps.fetchImpl ?? linkFetch
  const connection = deps.connection ?? (await readPromoConnection(db))
  const exportIds = [...new Set(request.exportIds)]
  if (!request.promoProjects.length) throw new Error("Pick a project first.")
  if (!exportIds.length) throw new Error("Pick something to send first.")

  const exports = exportIds.length
    ? await db
        .select()
        .from(videoRenderJobs)
        .where(
          and(
            eq(videoRenderJobs.userId, request.userId),
            inArray(videoRenderJobs.id, exportIds),
            eq(videoRenderJobs.status, "ready"),
            // An Archived video's file is gone or going (archived-videos.md).
            not(exportIsArchived('"video_render_jobs"."id"'))
          )
        )
    : []
  if (exports.length !== exportIds.length) throw new Error("One of those exports isn't ready or isn't there any more.")

  const at = now()
  const rows: VideoPromoSendRow[] = []
  const slideshowOf = (exported: ExportRow) => exported.kind === "carousel" && Boolean(request.slideshow)
  // The same export still on its way to the same project is not landed twice:
  // a second ask, such as a card's panel opening while the export's own
  // landing is going, gets the one already going (Tyler, 16 Dec 2026: two
  // presses 20 seconds apart left Young street walk listed twice).
  const going = await sendsGoing(request.userId, exportIds, db)
  const joined: VideoPromoSendRow[] = []
  const goingAlready = (kind: PromoSendKind, id: string, projectId: string) => {
    const send = going.get(`${kind}:${id}:${projectId}`)
    if (send) joined.push(send)
    return Boolean(send)
  }
  for (const project of request.promoProjects) {
    for (const exported of exports) {
      const about = await describeExport(exported, db)
      if (!goingAlready("export", exported.id, project.id)) rows.push(
        newSend(request, at, {
          kind: "export",
          exportId: exported.id,
          sourceProjectId: about.sourceProjectId,
          promoProject: project,
          options: {
            replaceItemId: request.replace?.[`export:${exported.id}:${project.id}`],
            // A carousel and its slideshow share the export's id, so Promo keeps them together.
            groupKey: slideshowOf(exported) ? exported.id : undefined,
            pdf: exported.kind === "carousel" ? request.pdf : undefined,
          },
        })
      )
      if (slideshowOf(exported) && !goingAlready("slideshow", exported.id, project.id)) {
        rows.push(
          newSend(request, at, {
            kind: "slideshow",
            exportId: exported.id,
            sourceProjectId: about.sourceProjectId,
            promoProject: project,
            options: {
              slideshowSoundId: request.slideshow?.soundId ?? null,
              groupKey: exported.id,
              replaceItemId: request.replace?.[`slideshow:${exported.id}:${project.id}`],
            },
          })
        )
      }
    }
  }
  if (rows.length) await db.insert(videoPromoSends).values(rows)

  const posted: VideoPromoSendRow[] = []
  // One after another: each note is small, and Promo starts copying as it answers.
  for (const row of rows) if (row.kind !== "slideshow") posted.push(await post(row, connection, { db, now, fetchImpl }))
  // A slideshow takes seconds to make, so it is made after the answer, once
  // per export, and then posted to each project.
  const slideshows = rows.filter((row) => row.kind === "slideshow")
  if (slideshows.length) {
    const work = postSlideshows(slideshows, connection, { db, now, fetchImpl })
    if (deps.awaitSlideshows) await work
    else void work.catch((error) => console.error("Slideshows for Promo stopped without finishing", error))
  }
  return [...posted, ...slideshows, ...joined].map(sendView)
}

/** This person's landings of these exports still on their way, by kind, export and project. */
async function sendsGoing(userId: string, exportIds: string[], db: CustomShellDb) {
  const going = new Map<string, VideoPromoSendRow>()
  if (!exportIds.length) return going
  const rows = await db
    .select()
    .from(videoPromoSends)
    .where(and(eq(videoPromoSends.userId, userId), eq(videoPromoSends.status, "sending"), inArray(videoPromoSends.exportId, exportIds)))
  for (const row of rows) going.set(`${row.kind}:${row.exportId ?? row.thumbnailId}:${row.promoProjectId}`, row)
  return going
}

/** Makes each export's slideshow once and posts it to every project it goes to. */
async function postSlideshows(
  rows: VideoPromoSendRow[],
  connection: PromoConnection,
  deps: Required<Pick<SendDeps, "db" | "now">> & { fetchImpl: typeof fetch }
) {
  const byExport = new Map<string, VideoPromoSendRow[]>()
  for (const row of rows) byExport.set(row.exportId ?? "", [...(byExport.get(row.exportId ?? "") ?? []), row])
  for (const group of byExport.values()) {
    const [first, ...rest] = group
    try {
      const made = await prepareOwnFile(first, deps.db)
      // Each project's row keeps its own options (its replace, its drafts) and shares the one file.
      const shared: VideoPromoSendRow[] = []
      for (const row of rest) {
        const [updated] = await deps.db
          .update(videoPromoSends)
          .set({ options: { ...row.options, filePath: made.options.filePath, fileSize: made.options.fileSize, fileDurationMs: made.options.fileDurationMs } })
          .where(eq(videoPromoSends.id, row.id))
          .returning()
        if (updated) shared.push(updated)
      }
      for (const row of [made, ...shared]) await post(row, connection, deps)
    } catch (error) {
      const message = storedReason(error, first.id)
      for (const row of group) await failSend(row, message, deps.db, deps.now())
    }
  }
}

function newSend(
  request: SendRequest,
  at: Date,
  part: {
    kind: VideoPromoSendRow["kind"]
    exportId?: string
    thumbnailId?: string
    sourceProjectId: string | null
    promoProject: { id: string; name: string }
    options: PromoSendOptions
  }
): VideoPromoSendRow {
  return {
    id: uuid(),
    userId: request.userId,
    kind: part.kind,
    exportId: part.exportId ?? null,
    thumbnailId: part.thumbnailId ?? null,
    sourceProjectId: part.sourceProjectId,
    promoProjectId: part.promoProject.id,
    promoProjectName: part.promoProject.name.slice(0, 200),
    status: "sending",
    error: "",
    promoItemId: "",
    promoItemUrl: "",
    tokenHash: null,
    tokenExpiresAt: null,
    bytesDone: 0,
    bytesTotal: 0,
    options: Object.fromEntries(Object.entries(part.options).filter(([, value]) => value !== undefined)),
    createdAt: at,
    updatedAt: at,
    finishedAt: null,
  }
}

/** An Open in Promo address, kept only when it is on the saved Promo address. */
function onPromo(promoUrl: string, itemUrl: unknown): string {
  if (typeof itemUrl !== "string") return ""
  try {
    return new URL(itemUrl).origin === new URL(promoUrl).origin ? itemUrl.slice(0, 600) : ""
  } catch {
    return ""
  }
}

async function markArrived(sendId: string, itemId: string, itemUrl: string, db: CustomShellDb, at: Date) {
  const promoUrl = await getPromoUrl(db)
  const [row] = await db
    .update(videoPromoSends)
    .set({ status: "sent", promoItemId: itemId.slice(0, 64), promoItemUrl: onPromo(promoUrl, itemUrl), tokenHash: null, tokenExpiresAt: null, updatedAt: at, finishedAt: at })
    .where(eq(videoPromoSends.id, sendId))
    .returning()
  await releaseOwnFile(row, db)
  return row
}

/**
 * What Promo tells Video at `/api/connect/promo/events`: a send arrived or
 * failed. Answers whether the send was known.
 */
export async function applyPromoEvent(
  event:
    | { type: "arrived"; sendId: string; itemId: string; itemUrl: string }
    | { type: "failed"; sendId: string; error: string },
  db: CustomShellDb = defaultDb,
  at: Date = currentTime()
): Promise<{ known: boolean }> {
  const [row] = await db.select().from(videoPromoSends).where(eq(videoPromoSends.id, event.sendId)).limit(1)
  if (!row) return { known: false }
  if (event.type === "arrived") await markArrived(row.id, event.itemId, event.itemUrl, db, at)
  else await failSend(row, event.error || "Content could not copy it. Try again.", db, at)
  return { known: true }
}

/** The send a file token belongs to, while it lasts. */
export async function sendForToken(token: string, db: CustomShellDb = defaultDb, at: Date = currentTime()) {
  if (!/^[0-9a-f]{64}$/.test(token)) return null
  const [row] = await db
    .select()
    .from(videoPromoSends)
    .where(and(eq(videoPromoSends.tokenHash, hashToken(token)), isNotNull(videoPromoSends.tokenExpiresAt), gt(videoPromoSends.tokenExpiresAt, at)))
    .limit(1)
  return row ?? null
}

/** Where a part of a send's file lives in storage, and the byte range of a slide. */
export async function locatePart(
  send: VideoPromoSendRow,
  part: PromoFilePart,
  db: CustomShellDb = defaultDb
): Promise<{ storagePath: string; contentType: string; range?: string } | null> {
  // A drawn thumbnail or a slideshow is the send's own file.
  if ((send.kind === "thumbnail" || send.kind === "slideshow") && part.kind === "main") {
    const filePath = send.options.filePath
    return filePath ? { storagePath: filePath, contentType: send.kind === "thumbnail" ? "image/jpeg" : "video/mp4" } : null
  }
  if (send.kind === "thumbnail") return null
  const [row] = await db
    .select()
    .from(videoRenderJobs)
    .where(and(eq(videoRenderJobs.id, send.exportId ?? ""), eq(videoRenderJobs.userId, send.userId), eq(videoRenderJobs.status, "ready")))
    .limit(1)
  if (!row?.storagePath) return null
  if (part.kind === "cover") {
    return row.thumbnailStoragePath
      ? { storagePath: row.thumbnailStoragePath, contentType: row.thumbnailStoragePath.endsWith(".png") ? "image/png" : "image/jpeg" }
      : null
  }
  if (send.kind === "slideshow") return null
  if (row.kind === "carousel") {
    const ranges = row.slideRanges ?? []
    if (part.kind === "pdf") return { storagePath: await ensureCarouselExportPdf(row.storagePath, ranges), contentType: "application/pdf" }
    if (part.kind !== "slide") return null
    const range = ranges[part.index]
    if (!range) return null
    return {
      storagePath: row.storagePath,
      contentType: range.type === "video" ? "video/mp4" : "image/png",
      range: `bytes=${range.start}-${range.start + range.size - 1}`,
    }
  }
  return part.kind === "main" ? { storagePath: row.storagePath, contentType: "video/mp4" } : null
}

/** How often the fetched count is written while the main file streams. */
const PROGRESS_EVERY_MS = 2_000

/**
 * Streams one part to Promo. The main file's bytes are counted onto the send
 * as they go, so the window can show how far it has got (part 4).
 */
export async function streamPart(send: VideoPromoSendRow, part: PromoFilePart, db: CustomShellDb = defaultDb): Promise<Response> {
  const located = await locatePart(send, part, db)
  if (!located) return Response.json({ error: "No such file." }, { status: 404 })
  const object = await getFromR2(located.storagePath, located.range)
  if (!object.Body) return Response.json({ error: "The stored file is empty." }, { status: 502 })
  const headers = new Headers({ "content-type": located.contentType, "cache-control": "no-store", "x-content-type-options": "nosniff" })
  if (object.ContentLength !== undefined) headers.set("content-length", String(object.ContentLength))
  const source = object.Body.transformToWebStream()
  if (part.kind !== "main") return new Response(source, { headers })

  let done = 0
  let written = Date.now()
  const save = () => {
    written = Date.now()
    return db
      .update(videoPromoSends)
      .set({ bytesDone: done })
      .where(eq(videoPromoSends.id, send.id))
      .then(
        () => undefined,
        () => undefined
      )
  }
  const counted = source.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        done += chunk.byteLength
        // Written along the way without waiting, so the file never slows for it.
        if (Date.now() - written > PROGRESS_EVERY_MS) void save()
        controller.enqueue(chunk)
      },
      // The last count is waited for, so the file ends only once it is written.
      flush: () => save(),
    })
  )
  return new Response(counted, { headers })
}

/**
 * The ticker's pass: a send whose note Promo never answered, or that has
 * waited past its time, ends as failed with a bell.
 */
export async function sweepStalePromoSends(db: CustomShellDb = defaultDb, at: Date = currentTime()) {
  const cutoff = at.getTime() - PROMO_SEND_STALE_HOURS * 3600_000
  const waiting = await db.select().from(videoPromoSends).where(eq(videoPromoSends.status, "sending")).limit(200)
  const stale = waiting.filter((row) => armedAt(row).getTime() < cutoff).slice(0, 20)
  for (const row of stale) await failSend(row, "The send took too long and was stopped. Try again.", db, at)
}

/**
 * When a send last set out: its token is made then and lasts two hours, so
 * Try again on an old send starts its clock again. A send not armed yet,
 * such as a slideshow still being made, counts from when it was made.
 */
function armedAt(row: VideoPromoSendRow): Date {
  return row.tokenExpiresAt ? new Date(row.tokenExpiresAt.getTime() - PROMO_TOKEN_HOURS * 3600_000) : row.createdAt
}
