import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, lt, ne, not, or, sql, sum } from "drizzle-orm"

import { readViewDays } from "@/server/content-app/post-view-days"
import { BIN_DAYS, type ArchiveCaptions, SHORT_ASPECT, type ArchiveItemKind, type ContentKind } from "@/lib/archive/items"
import type { ViewDay, ViewDayNetwork } from "@/lib/content-app/post-view-days"
import { isPhoneAppNetwork, type Network } from "@/lib/social/networks"
import { PROMO_DRAFT_NETWORKS } from "@/lib/video/promo"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { storagePathForUrl } from "@/server/media/library"
import { getPublicMediaUrl } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { exportIsArchived } from "@/server/video/archived-guard"
import { videoCarousels, videoMediaProxies, videoProjectMedia, videoRenderJobs } from "@/server/video/schema"
import { promoAccounts, promoAppPosts, promoProjects } from "@/server/social/schema"
import { promoLinkedinPosts } from "@/server/social/linkedin/schema"
import { promoXPosts } from "@/server/social/x/schema"
import { promoYoutubePosts } from "@/server/social/youtube/schema"

import { deleteCarouselExportsOfItem } from "@/server/content-app/export-archive"
import { copiesOfOwner, ownersOf } from "./owners"
import { promoArchiveDrafts, promoArchiveItems, promoArchiveSlides, type PromoArchiveItemRow } from "./schema"
import { archivePathsToDelete } from "./shared-files"
import { bucketStore, type ArchiveStore } from "./store"

/**
 * The Archive dashboard's reading and changing (`workspace/docs/archive.md`).
 * Every function takes the owner's id: a guest from Project acts as the
 * project's owner, cut to their one project by the caller.
 */

export const ITEM_NOT_THERE = "That is not in the project any more."
export const ONLY_UPLOADS_DUPLICATE = "Only an uploaded file can be duplicated here."

/** A file's public address, or "" when there is no file or no storage yet. */
async function addressOf(path: string): Promise<string> {
  if (!path) return ""
  try {
    return await getPublicMediaUrl(path)
  } catch {
    return ""
  }
}

export type ArchiveProjectRow = {
  id: string
  name: string
  imageUrl: string
  // The three parts are kept apart for the tests and the sum; the widget shows the sum.
  /** Its footage: the video files in its media, originals that are still kept. */
  footageBytes: number
  /** Its videos' and carousels' finished exports. */
  exportBytes: number
  /**
   * Its uploads and the posting copies kept before 16 Dec 2026, Bin
   * included, since the Bin still takes room. A copy pointing at an export's
   * file adds nothing: that room is the export's (shared-files.ts).
   */
  uploadBytes: number
  /** All three together. */
  bytes: number
}

/**
 * Project storage on the Overview (Tyler, 16 Dec 2026: "Project storage",
 * once "Archive room"): every project's whole size, footage, exports and
 * uploads together, the files archiving a video deletes among them, biggest
 * first.
 */
export async function listArchiveProjects(userId: string, db: CustomShellDb = defaultDb): Promise<ArchiveProjectRow[]> {
  const projects = await db
    .select({ id: promoProjects.id, name: promoProjects.name, imageUrl: promoProjects.imageUrl })
    .from(promoProjects)
    .where(eq(promoProjects.userId, userId))
    .orderBy(asc(promoProjects.name))
  const ids = projects.map((project) => project.id)
  if (!ids.length) return []
  const sum = (rows: { projectId: string | null; bytes: number }[]) => new Map(rows.map((row) => [row.projectId ?? "", Number(row.bytes) || 0]))
  const [uploads, footage, videoExports, carouselExports] = await Promise.all([
    // Each file once: a duplicated upload's two cards share one file.
    db
      .selectDistinct({ projectId: promoArchiveItems.projectId, path: promoArchiveItems.storagePath, bytes: promoArchiveItems.fileSize })
      .from(promoArchiveItems)
      .where(and(eq(promoArchiveItems.userId, userId), eq(promoArchiveItems.status, "ready"), sql`${promoArchiveItems.storagePath} not like 'video/exports/%'`))
      .then((rows) => {
        const byProject = new Map<string, number>()
        for (const row of rows) byProject.set(row.projectId, (byProject.get(row.projectId) ?? 0) + (Number(row.bytes) || 0))
        return [...byProject].map(([projectId, bytes]) => ({ projectId, bytes }))
      }),
    db
      .select({ projectId: videoProjectMedia.projectId, bytes: sql<number>`coalesce(sum(${customShellMedia.fileSize}), 0)`.mapWith(Number) })
      .from(videoProjectMedia)
      .innerJoin(customShellMedia, eq(customShellMedia.id, videoProjectMedia.mediaId))
      .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
      .where(and(inArray(videoProjectMedia.projectId, ids), eq(customShellMedia.fileType, "video"), isNull(videoMediaProxies.originalRemovedAt)))
      .groupBy(videoProjectMedia.projectId),
    db
      .select({ projectId: videoRenderJobs.projectId, bytes: sql<number>`coalesce(sum(${videoRenderJobs.fileSize}), 0)`.mapWith(Number) })
      .from(videoRenderJobs)
      .where(and(eq(videoRenderJobs.userId, userId), eq(videoRenderJobs.status, "ready"), isNotNull(videoRenderJobs.storagePath), inArray(videoRenderJobs.projectId, ids)))
      .groupBy(videoRenderJobs.projectId),
    db
      .select({ projectId: videoCarousels.carouselProjectId, bytes: sql<number>`coalesce(sum(${videoRenderJobs.fileSize}), 0)`.mapWith(Number) })
      .from(videoRenderJobs)
      .innerJoin(videoCarousels, eq(videoCarousels.id, videoRenderJobs.carouselId))
      .where(and(eq(videoRenderJobs.userId, userId), eq(videoRenderJobs.status, "ready"), isNotNull(videoRenderJobs.storagePath), inArray(videoCarousels.carouselProjectId, ids)))
      .groupBy(videoCarousels.carouselProjectId),
  ])
  const [uploadOf, footageOf, videoExportOf, carouselExportOf] = [sum(uploads), sum(footage), sum(videoExports), sum(carouselExports)]
  return projects
    .map((project) => {
      const footageBytes = footageOf.get(project.id) ?? 0
      const exportBytes = (videoExportOf.get(project.id) ?? 0) + (carouselExportOf.get(project.id) ?? 0)
      const uploadBytes = uploadOf.get(project.id) ?? 0
      return { ...project, footageBytes, exportBytes, uploadBytes, bytes: footageBytes + exportBytes + uploadBytes }
    })
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
}

export type ArchiveSort = "newest" | "views"

/** Which export an item was made from, as `exportIsArchived` asks it. */
const ITEM_EXPORT = '"promo_archive_items"."video_export_id"'

export type ArchiveQuery = {
  /**
   * One project's items, or null for every project's at once: the Projects
   * dashboard's Archive with no project picked (Tyler, 12 Nov 2026). Null is
   * for the owner alone; a guest's calls always name their project.
   */
  projectId: string | null
  /** A short is a video in `SHORT_ASPECT`; Videos is every other video. */
  kind?: ContentKind
  q?: string
  sort?: ArchiveSort
  /** The project's Bin in place of its items (part 30). */
  bin?: boolean
  /** Only this item, for its own panel. */
  itemId?: string
  /** Only the items made from these exports, for a draft's Where it went out (`draft-panel.md`). */
  exportIds?: string[]
  /** Leaves out an Archived video's copies, for a guest's list and for picking something to post (archived-videos.md). */
  withoutArchived?: boolean
}

export type ArchiveCard = {
  id: string
  /** The project it is in, so a list of every project's items can say which. */
  projectId: string
  kind: ArchiveItemKind
  status: PromoArchiveItemRow["status"]
  title: string
  coverUrl: string
  aspect: string
  durationMs: number | null
  slides: number
  fileSize: number
  pinned: boolean
  /** Where it came from: "upload" for a file from the media library, which alone has Duplicate. */
  source: PromoArchiveItemRow["source"]
  language: string
  groupKey: string
  videoProjectName: string
  posted: number
  views: number
  deletedAt: string | null
  createdAt: string
  /**
   * The video or carousel it is a posting copy of, `video:<id>` or
   * `carousel:<id>`, when that is in this project; null for one with a card
   * of its own (owners.ts).
   */
  owner: string | null
}

/** How many times each item went out, and the views those posts read, across every network. */
async function postCounts(ids: string[], db: CustomShellDb) {
  const out = new Map<string, { posted: number; views: number }>()
  if (!ids.length) return out
  const add = (id: string | null, posted: number, views: number) => {
    if (!id) return
    const was = out.get(id) ?? { posted: 0, views: 0 }
    out.set(id, { posted: was.posted + posted, views: was.views + views })
  }
  const app = await db
    .select({ id: promoAppPosts.archiveItemId, n: count(), views: sum(promoAppPosts.views).mapWith(Number) })
    .from(promoAppPosts)
    .where(and(inArray(promoAppPosts.archiveItemId, ids), isNotNull(promoAppPosts.postedAt)))
    .groupBy(promoAppPosts.archiveItemId)
  for (const row of app) add(row.id, row.n, row.views ?? 0)
  // YouTube's uploads count their views too, read once a day (YouTube task, part 8).
  const youtube = await db
    .select({ id: promoYoutubePosts.archiveItemId, n: count(), views: sum(promoYoutubePosts.views).mapWith(Number) })
    .from(promoYoutubePosts)
    .where(and(inArray(promoYoutubePosts.archiveItemId, ids), isNotNull(promoYoutubePosts.postedAt)))
    .groupBy(promoYoutubePosts.archiveItemId)
  for (const row of youtube) add(row.id, row.n, row.views ?? 0)
  for (const table of [promoLinkedinPosts, promoXPosts] as const) {
    const rows = await db
      .select({ id: table.archiveItemId, n: count() })
      .from(table)
      .where(and(inArray(table.archiveItemId, ids), isNotNull(table.postedAt)))
      .groupBy(table.archiveItemId)
    for (const row of rows) add(row.id, row.n, 0)
  }
  return out
}

/**
 * The items a newer export of these is still copying onto, by id. Such an item is on its way to being
 * replaced, so Post to YouTube waits for the new copy instead of sending the old file (Polish/13 Part 2). A
 * copy that was deleted leaves its item as it was.
 */
export async function listItemsBeingReplaced(userId: string, exportIds: string[], db: CustomShellDb = defaultDb): Promise<Set<string>> {
  if (!exportIds.length) return new Set()
  const rows = await db
    .select({ replaces: sql<string | null>`${promoArchiveItems.pending}->>'replaceItemId'` })
    .from(promoArchiveItems)
    .where(
      and(
        eq(promoArchiveItems.userId, userId),
        inArray(promoArchiveItems.videoExportId, exportIds),
        eq(promoArchiveItems.status, "copying"),
        isNull(promoArchiveItems.deletedAt),
        sql`${promoArchiveItems.pending}->>'replaceItemId' is not null`
      )
    )
  return new Set(rows.flatMap((row) => (row.replaces ? [row.replaces] : [])))
}

/**
 * One project's items, pinned first, then newest or most viewed (part 24).
 * A newer version still on its way is left out: it lands on the item it
 * replaces (part 18).
 */
export async function listArchiveItems(
  userId: string,
  query: ArchiveQuery,
  db: CustomShellDb = defaultDb
): Promise<{ items: ArchiveCard[]; binCount: number }> {
  const words = query.q?.trim()
  const conditions = [
    eq(promoArchiveItems.userId, userId),
    ...(query.projectId ? [eq(promoArchiveItems.projectId, query.projectId)] : []),
    query.bin ? isNotNull(promoArchiveItems.deletedAt) : isNull(promoArchiveItems.deletedAt),
    sql`(${promoArchiveItems.pending} is null or ${promoArchiveItems.pending}->>'replaceItemId' is null)`,
  ]
  if (query.kind === "short") conditions.push(eq(promoArchiveItems.kind, "video"), eq(promoArchiveItems.aspect, SHORT_ASPECT))
  else if (query.kind === "video") conditions.push(eq(promoArchiveItems.kind, "video"), ne(promoArchiveItems.aspect, SHORT_ASPECT))
  else if (query.kind) conditions.push(eq(promoArchiveItems.kind, query.kind))
  if (query.itemId) conditions.push(eq(promoArchiveItems.id, query.itemId))
  // No exports, no items: an upload's export id is blank, so a blank in the list would match every upload.
  if (query.exportIds) conditions.push(query.exportIds.length ? inArray(promoArchiveItems.videoExportId, query.exportIds) : sql`false`)
  if (query.withoutArchived) conditions.push(not(exportIsArchived(ITEM_EXPORT)))
  if (words) {
    const like = `%${words.replace(/[\\%_]/g, (match) => `\\${match}`)}%`
    const matching = or(ilike(promoArchiveItems.title, like), ilike(promoArchiveItems.caption, like), ilike(promoArchiveItems.description, like))
    if (matching) conditions.push(matching)
  }
  const rows = await db
    .select()
    .from(promoArchiveItems)
    .where(and(...conditions))
    .orderBy(desc(promoArchiveItems.createdAt))
    .limit(500)
  const ids = rows.map((row) => row.id)
  const counts = await postCounts(ids, db)
  const owners = await ownersOf(rows, db)
  const slides = ids.length
    ? await db
        .select({ itemId: promoArchiveSlides.itemId, n: count(), first: sql<string>`min(case when ${promoArchiveSlides.position} = 0 then ${promoArchiveSlides.storagePath} end)` })
        .from(promoArchiveSlides)
        .where(inArray(promoArchiveSlides.itemId, ids))
        .groupBy(promoArchiveSlides.itemId)
    : []
  const slideOf = new Map(slides.map((row) => [row.itemId, row]))
  // The Bin's rows: cards of their own, and whole videos and carousels, whose copies went in with them.
  const binned = await db
    .select({ id: promoArchiveItems.id, projectId: promoArchiveItems.projectId, videoExportId: promoArchiveItems.videoExportId, deletedAt: promoArchiveItems.deletedAt })
    .from(promoArchiveItems)
    .where(
      and(
        eq(promoArchiveItems.userId, userId),
        ...(query.projectId ? [eq(promoArchiveItems.projectId, query.projectId)] : []),
        isNotNull(promoArchiveItems.deletedAt)
      )
    )
  const binnedOwners = await ownersOf(binned, db)
  const { countBinnedThings } = await import("@/server/content-app/bin")
  const bin = { n: binned.filter((row) => !binnedOwners.has(row.id)).length + (await countBinnedThings(userId, query.projectId, db)) }

  const cards: ArchiveCard[] = await Promise.all(
    rows.map(async (row) => {
      const counted = counts.get(row.id) ?? { posted: 0, views: 0 }
      const slide = slideOf.get(row.id)
      const coverPath = row.coverPath || slide?.first || (row.kind === "picture" ? row.storagePath : "")
      return {
        id: row.id,
        projectId: row.projectId,
        kind: row.kind,
        status: row.status,
        title: row.title,
        coverUrl: await addressOf(coverPath),
        aspect: row.aspect,
        durationMs: row.durationMs,
        slides: slide?.n ?? 0,
        fileSize: row.fileSize,
        pinned: Boolean(row.pinnedAt),
        source: row.source,
        language: row.language,
        groupKey: row.groupKey,
        videoProjectName: row.videoProjectName,
        posted: counted.posted,
        views: counted.views,
        deletedAt: row.deletedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        owner: owners.get(row.id) ?? null,
      }
    })
  )
  const pinnedAt = new Map(rows.map((row) => [row.id, row.pinnedAt?.getTime() ?? 0]))
  cards.sort((a, b) => {
    // Pinned first under every sort (part 26), the newest pin on top.
    const pins = pinnedAt.get(b.id)! - pinnedAt.get(a.id)!
    if (pins) return pins
    // Items never posted go last when sorted by views (part 24).
    if (query.sort === "views") return b.views - a.views || b.posted - a.posted || b.createdAt.localeCompare(a.createdAt)
    return b.createdAt.localeCompare(a.createdAt)
  })
  return { items: cards, binCount: bin?.n ?? 0 }
}

export type ArchivePost = {
  network: string
  handle: string
  postedAt: string | null
  url: string
  views: number | null
  status: string
  /** Its views, one reading a day, oldest first; empty where the network's views are not read (`post-views-over-time.md`). */
  days: ViewDay[]
}

export type ArchiveItemView = ArchiveCard & {
  projectId: string
  description: string
  caption: string
  captions: ArchiveCaptions
  fileUrl: string
  mimeType: string
  pdfUrl: string
  hasSubtitles: boolean
  width: number | null
  height: number | null
  videoEditUrl: string
  source: PromoArchiveItemRow["source"]
  slideFiles: { url: string; kind: "photo" | "video" }[]
  /** Every post made from it, and from the video's or carousel's other copies when it has an owner. */
  posts: ArchivePost[]
  drafts: string[]
  /**
   * The owner's copies to switch between, newest of each shape, Wide before
   * Tall; just this one for a copy with no owner (Tyler, 16 Dec 2026: "One
   * card, shapes inside").
   */
  shapes: { itemId: string; aspect: string }[]
  /**
   * The networks a draft can wait in for it: the project's own among those a
   * draft is kept for, X for a picture only. Ticked in its Status card, where
   * Add to project's window used to set them (Tyler, 16 Dec 2026: "Remove
   * it").
   */
  draftChoices: string[]
}

async function ownedItem(userId: string, itemId: string, db: CustomShellDb): Promise<PromoArchiveItemRow> {
  const [row] = await db
    .select()
    .from(promoArchiveItems)
    .where(and(eq(promoArchiveItems.id, itemId), eq(promoArchiveItems.userId, userId)))
    .limit(1)
  if (!row) throw new Error(ITEM_NOT_THERE)
  return row
}

/** The project an item is in, for the guest check before anything is read. None for an Archived video's copy, which a guest never sees. */
export async function projectOfItem(itemId: string, db: CustomShellDb = defaultDb): Promise<string | null> {
  const [row] = await db.select({ projectId: promoArchiveItems.projectId }).from(promoArchiveItems).where(and(eq(promoArchiveItems.id, itemId), not(exportIsArchived(ITEM_EXPORT)))).limit(1)
  return row?.projectId ?? null
}

/** Every post made from one item, the app's networks first, newest first (part 41). */
export async function readItemPosts(itemId: string, db: CustomShellDb = defaultDb): Promise<ArchivePost[]> {
  const appPosts = await db
    .select({
      id: promoAppPosts.id,
      network: promoAppPosts.platform,
      handle: promoAccounts.handle,
      postedAt: promoAppPosts.postedAt,
      url: promoAppPosts.postUrl,
      views: promoAppPosts.views,
      status: promoAppPosts.status,
    })
    .from(promoAppPosts)
    .innerJoin(promoAccounts, eq(promoAccounts.id, promoAppPosts.accountId))
    .where(eq(promoAppPosts.archiveItemId, itemId))
    .orderBy(desc(promoAppPosts.createdAt))
  type Read = Omit<ArchivePost, "days"> & { id: string; daysOf: ViewDayNetwork | null }
  const otherPosts: Read[] = []
  const linkedin = await db
    .select({ id: promoLinkedinPosts.id, handle: promoAccounts.handle, postedAt: promoLinkedinPosts.postedAt, status: promoLinkedinPosts.status })
    .from(promoLinkedinPosts)
    .leftJoin(promoAccounts, eq(promoAccounts.id, promoLinkedinPosts.accountId))
    .where(eq(promoLinkedinPosts.archiveItemId, itemId))
  for (const post of linkedin) {
    otherPosts.push({ id: post.id, daysOf: null, network: "linkedin", handle: post.handle ?? "", postedAt: post.postedAt?.toISOString() ?? null, url: "", views: null, status: post.status })
  }
  // X reads its posts' views on each check (Features task Part 2).
  const xPosts = await db
    .select({ id: promoXPosts.id, handle: promoAccounts.handle, postedAt: promoXPosts.postedAt, status: promoXPosts.status, views: promoXPosts.views })
    .from(promoXPosts)
    .leftJoin(promoAccounts, eq(promoAccounts.id, promoXPosts.accountId))
    .where(eq(promoXPosts.archiveItemId, itemId))
  for (const post of xPosts) {
    otherPosts.push({ id: post.id, daysOf: "x", network: "x", handle: post.handle ?? "", postedAt: post.postedAt?.toISOString() ?? null, url: "", views: post.views, status: post.status })
  }
  // Uploads to YouTube, with their link and views (YouTube task, parts 3 and 8).
  const youtubePosts = await db
    .select({ id: promoYoutubePosts.id, handle: promoAccounts.handle, postedAt: promoYoutubePosts.postedAt, url: promoYoutubePosts.postUrl, views: promoYoutubePosts.views, status: promoYoutubePosts.status })
    .from(promoYoutubePosts)
    .innerJoin(promoAccounts, eq(promoAccounts.id, promoYoutubePosts.accountId))
    .where(eq(promoYoutubePosts.archiveItemId, itemId))
    .orderBy(desc(promoYoutubePosts.createdAt))
  for (const post of youtubePosts) {
    otherPosts.push({ id: post.id, daysOf: "youtube", network: "youtube", handle: post.handle, postedAt: post.postedAt?.toISOString() ?? null, url: post.url, views: post.views, status: post.status })
  }
  const posts: Read[] = [
    ...appPosts.map((post) => ({ ...post, daysOf: isPhoneAppNetwork(post.network) ? post.network : null, postedAt: post.postedAt?.toISOString() ?? null })),
    ...otherPosts,
  ]
  const days = await readViewDays(
    posts.flatMap((post) => (post.daysOf ? [{ network: post.daysOf, postId: post.id }] : [])),
    db
  )
  return posts.map(({ id, daysOf, ...post }) => ({ ...post, days: daysOf ? (days.get(`${daysOf}:${id}`) ?? []) : [] }))
}

/** The networks a draft is waiting in for one item (part 35). */
export async function readItemDrafts(itemId: string, db: CustomShellDb = defaultDb): Promise<string[]> {
  const rows = await db
    .select({ network: promoArchiveDrafts.network })
    .from(promoArchiveDrafts)
    .where(and(eq(promoArchiveDrafts.itemId, itemId), isNull(promoArchiveDrafts.usedAt)))
  return rows.map((draft) => draft.network)
}

/** One item with its files, where it went out (part 41) and the drafts waiting for it (part 35). */
export async function readArchiveItem(userId: string, itemId: string, db: CustomShellDb = defaultDb): Promise<ArchiveItemView> {
  const row = await ownedItem(userId, itemId, db)
  const { items } = await listArchiveItems(userId, { projectId: row.projectId, bin: Boolean(row.deletedAt), itemId: row.id }, db)
  const card = items.find((item) => item.id === row.id)
  const slides = await db
    .select({ path: promoArchiveSlides.storagePath, kind: promoArchiveSlides.kind })
    .from(promoArchiveSlides)
    .where(eq(promoArchiveSlides.itemId, row.id))
    .orderBy(asc(promoArchiveSlides.position))
  const owner = card?.owner ?? null
  const copies = owner && !row.deletedAt ? await copiesOfOwner(userId, row.projectId, owner, db) : []
  const together = [row.id, ...copies.map((copy) => copy.id).filter((id) => id !== row.id)]
  const [posts, drafts] = await Promise.all([
    Promise.all(together.map((id) => readItemPosts(id, db))).then((each) =>
      each.flat().sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
    ),
    readItemDrafts(row.id, db),
  ])
  const newestOfShape = new Map<string, string>()
  for (const copy of copies) if (!newestOfShape.has(copy.aspect)) newestOfShape.set(copy.aspect, copy.id)
  if (!newestOfShape.has(row.aspect) || newestOfShape.get(row.aspect) !== row.id) newestOfShape.set(row.aspect, row.id)
  const shapes = [...newestOfShape.entries()]
    .map(([aspect, itemId]) => ({ itemId, aspect }))
    .sort((a, b) => Number(a.aspect === SHORT_ASPECT) - Number(b.aspect === SHORT_ASPECT) || a.aspect.localeCompare(b.aspect))
  const base: ArchiveCard = card ?? {
    id: row.id,
    projectId: row.projectId,
    kind: row.kind,
    status: row.status,
    title: row.title,
    coverUrl: await addressOf(row.coverPath),
    aspect: row.aspect,
    durationMs: row.durationMs,
    slides: slides.length,
    fileSize: row.fileSize,
    pinned: Boolean(row.pinnedAt),
    source: row.source,
    language: row.language,
    groupKey: row.groupKey,
    videoProjectName: row.videoProjectName,
    posted: 0,
    views: 0,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    owner: null,
  }
  return {
    ...base,
    projectId: row.projectId,
    description: row.description,
    caption: row.caption,
    captions: row.captions,
    fileUrl: await addressOf(row.storagePath),
    mimeType: row.mimeType,
    pdfUrl: await addressOf(row.pdfPath),
    hasSubtitles: Boolean(row.subtitles),
    width: row.width,
    height: row.height,
    videoEditUrl: row.videoEditUrl,
    source: row.source,
    slideFiles: await Promise.all(slides.map(async (slide) => ({ url: await addressOf(slide.path), kind: slide.kind }))),
    posts,
    drafts,
    shapes,
    draftChoices: await draftChoicesFor(row, db),
  }
}

async function draftChoicesFor(row: PromoArchiveItemRow, db: CustomShellDb): Promise<string[]> {
  const [project] = await db.select({ networks: promoProjects.networks }).from(promoProjects).where(eq(promoProjects.id, row.projectId)).limit(1)
  const used = new Set<string>(project?.networks ?? [])
  return PROMO_DRAFT_NETWORKS.filter((network) => used.has(network) && (network !== "x" || row.kind === "picture"))
}

/**
 * The networks a draft waits in for an item, from its Status card: a network
 * ticked gets a draft, one unticked loses its draft unless it has been used.
 */
export async function setItemDrafts(userId: string, itemId: string, networks: string[], db: CustomShellDb = defaultDb, now = new Date()) {
  const row = await ownedItem(userId, itemId, db)
  const allowed = new Set(await draftChoicesFor(row, db))
  const wanted = networks.filter((network) => allowed.has(network)) as Network[]
  await db.transaction(async (tx) => {
    await tx
      .delete(promoArchiveDrafts)
      .where(
        and(
          eq(promoArchiveDrafts.itemId, itemId),
          isNull(promoArchiveDrafts.usedAt),
          ...(wanted.length ? [sql`${promoArchiveDrafts.network} not in (${sql.join(wanted.map((network) => sql`${network}`), sql`, `)})`] : [])
        )
      )
    if (wanted.length) {
      await tx
        .insert(promoArchiveDrafts)
        .values(wanted.map((network) => ({ id: uuid(), userId, itemId, projectId: row.projectId, network, createdAt: now })))
        .onConflictDoNothing()
    }
  })
}

export type ArchiveEdit = { title?: string; description?: string; caption?: string; captions?: ArchiveCaptions }

/** Saves the words as they are typed in the item's ⋮. */
export async function updateArchiveItem(userId: string, itemId: string, edit: ArchiveEdit, db: CustomShellDb = defaultDb, now = new Date()) {
  await ownedItem(userId, itemId, db)
  const set: Partial<typeof promoArchiveItems.$inferInsert> = { updatedAt: now }
  if (edit.title !== undefined) set.title = edit.title.trim().slice(0, 200)
  if (edit.description !== undefined) set.description = edit.description
  if (edit.caption !== undefined) set.caption = edit.caption
  if (edit.captions !== undefined) set.captions = edit.captions
  await db.update(promoArchiveItems).set(set).where(eq(promoArchiveItems.id, itemId))
}

/** Pins an item to the top of its project, or takes the pin off (part 26). */
export async function pinArchiveItem(userId: string, itemId: string, pinned: boolean, db: CustomShellDb = defaultDb, now = new Date()) {
  await ownedItem(userId, itemId, db)
  await db.update(promoArchiveItems).set({ pinnedAt: pinned ? now : null, updatedAt: now }).where(eq(promoArchiveItems.id, itemId))
}

/**
 * Duplicate on an upload's right-click (Tyler, 16 Dec 2026: "Same core +
 * extras"): a second card in the same project pointing at the same media
 * library file, with its words and none of its posts, pins or drafts. Only an
 * upload: its file is the media library's and never deleted with a card, so
 * two cards can share it safely. A posting copy's own file would go with the
 * first of the two to be deleted for good.
 */
export async function duplicateArchiveItem(userId: string, itemId: string, db: CustomShellDb = defaultDb, now = new Date()): Promise<string> {
  const row = await ownedItem(userId, itemId, db)
  if (row.source !== "upload" || row.deletedAt || row.status !== "ready") throw new Error(ONLY_UPLOADS_DUPLICATE)
  const id = uuid()
  await db.insert(promoArchiveItems).values({
    ...row,
    id,
    sendId: null,
    pending: null,
    attempts: 0,
    claimedAt: null,
    pinnedAt: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  })
  return id
}

/** Moves items to their project's Bin, from which they come back for 30 days (part 30). */
export async function binArchiveItems(userId: string, itemIds: string[], db: CustomShellDb = defaultDb, now = new Date()) {
  if (!itemIds.length) return { binned: 0 }
  const rows = await db
    .update(promoArchiveItems)
    .set({ deletedAt: now, pinnedAt: null, updatedAt: now })
    .where(and(eq(promoArchiveItems.userId, userId), inArray(promoArchiveItems.id, itemIds), eq(promoArchiveItems.status, "ready"), isNull(promoArchiveItems.deletedAt)))
    .returning({ id: promoArchiveItems.id })
  return { binned: rows.length }
}

/** Puts an item back from the Bin. */
export async function restoreArchiveItem(userId: string, itemId: string, db: CustomShellDb = defaultDb, now = new Date()) {
  await ownedItem(userId, itemId, db)
  await db.update(promoArchiveItems).set({ deletedAt: null, updatedAt: now }).where(eq(promoArchiveItems.id, itemId))
}

/**
 * Every stored file that goes with an item: its own copies, and an export's
 * file once nothing else uses it (shared-files.ts). An upload's file is the
 * media library's, so it is never among them.
 */
async function ownedPaths(row: PromoArchiveItemRow, db: CustomShellDb): Promise<string[]> {
  const slides = await db.select({ path: promoArchiveSlides.storagePath }).from(promoArchiveSlides).where(eq(promoArchiveSlides.itemId, row.id))
  return archivePathsToDelete([row.storagePath, row.coverPath, row.pdfPath, ...slides.map((slide) => slide.path)], [row.id], db)
}

/**
 * Deletes items and their files for good, and a carousel's item its kept
 * exports too (`deleteCarouselExportsOfItem`). A file that won't delete keeps
 * its item, to try again.
 */
async function deleteForGood(rows: PromoArchiveItemRow[], db: CustomShellDb, store: ArchiveStore): Promise<number> {
  let deleted = 0
  for (const row of rows) {
    try {
      for (const path of await ownedPaths(row, db)) await store.remove(path)
    } catch (error) {
      console.error("An archive file would not delete; its item stays in the Bin", row.id, error)
      continue
    }
    if (!(await deleteCarouselExportsOfItem(row.userId, row.videoExportId, db))) {
      console.error("A carousel export's file would not delete; its Archive item stays in the Bin", row.id)
      continue
    }
    await db.delete(promoArchiveItems).where(eq(promoArchiveItems.id, row.id))
    deleted += 1
  }
  return deleted
}

/** Empty the Bin early, from the item's own ⋮ in the Bin. */
export async function deleteArchiveItemForGood(userId: string, itemId: string, db: CustomShellDb = defaultDb, store: ArchiveStore = bucketStore) {
  const row = await ownedItem(userId, itemId, db)
  if (!row.deletedAt) throw new Error("Move it to the Bin first.")
  if (!(await deleteForGood([row], db, store))) throw new Error("The file could not be deleted from storage. Try again in a minute.")
}

/** Deletes these binned items and their files for good: a binned video's copies, as it goes (`content-app/bin.ts`). */
export async function deleteBinnedItems(itemIds: string[], db: CustomShellDb = defaultDb, store: ArchiveStore = bucketStore) {
  if (!itemIds.length) return 0
  const rows = await db.select().from(promoArchiveItems).where(and(inArray(promoArchiveItems.id, itemIds), isNotNull(promoArchiveItems.deletedAt)))
  return deleteForGood(rows, db, store)
}

/**
 * The daily pass: videos and carousels, then items, 30 days in the Bin go
 * for good, a bounded number each time.
 */
export async function emptyOldBins(db: CustomShellDb = defaultDb, store: ArchiveStore = bucketStore, now = new Date()) {
  const { emptyOldThings } = await import("@/server/content-app/bin")
  const things = await emptyOldThings(db, now)
  const old = await db
    .select()
    .from(promoArchiveItems)
    .where(lt(promoArchiveItems.deletedAt, new Date(now.getTime() - BIN_DAYS * 86_400_000)))
    .limit(50)
  // A copy that went in with its video goes with it, never before it: a video whose delete failed comes back whole.
  const owned = await ownersOf(old, db)
  return things + (await deleteForGood(old.filter((row) => !owned.has(row.id)), db, store))
}

/** A project of this person's, or a refusal. */
async function ownedProject(userId: string, projectId: string, db: CustomShellDb) {
  const [project] = await db
    .select({ id: promoProjects.id })
    .from(promoProjects)
    .where(and(eq(promoProjects.id, projectId), eq(promoProjects.userId, userId)))
    .limit(1)
  if (!project) throw new Error("That project is not there any more.")
}

/** Moves an item to another of this person's projects; its drafts stay with the old project's networks and go (part 27). */
export async function moveArchiveItem(userId: string, itemId: string, projectId: string, db: CustomShellDb = defaultDb, now = new Date()) {
  const row = await ownedItem(userId, itemId, db)
  await ownedProject(userId, projectId, db)
  if (row.projectId === projectId) return
  await db.transaction(async (tx) => {
    await tx.update(promoArchiveItems).set({ projectId, updatedAt: now }).where(eq(promoArchiveItems.id, itemId))
    await tx.delete(promoArchiveDrafts).where(eq(promoArchiveDrafts.itemId, itemId))
  })
}

/**
 * Puts uploaded media library files, by their addresses from the media
 * picker, into a project's archive (part 28). The file stays the media
 * library's; the item points at it.
 */
export async function addUploadsToArchive(userId: string, projectId: string, mediaUrls: string[], db: CustomShellDb = defaultDb, now = new Date()) {
  await ownedProject(userId, projectId, db)
  const paths = (await Promise.all(mediaUrls.map((url) => storagePathForUrl(url)))).filter((path): path is string => Boolean(path))
  const files = paths.length
    ? await db
        .select()
        .from(customShellMedia)
        .where(and(eq(customShellMedia.userId, userId), inArray(customShellMedia.storagePath, paths)))
    : []
  const usable = files.filter((file) => file.fileType === "image" || file.fileType === "video")
  if (!usable.length) throw new Error("Pick a video or a picture. Sound files don't go in a project.")
  await db.insert(promoArchiveItems).values(
    usable.map((file) => ({
      id: uuid(),
      userId,
      projectId,
      kind: (file.fileType === "video" ? "video" : "picture") as ArchiveItemKind,
      status: "ready" as const,
      title: file.originalName.replace(/\.[^.]+$/, "").slice(0, 200),
      fileSize: file.fileSize,
      storagePath: file.storagePath,
      mimeType: file.mimeType,
      source: "upload" as const,
      mediaId: file.id,
      createdAt: now,
      updatedAt: now,
    }))
  )
  return { added: usable.length }
}
