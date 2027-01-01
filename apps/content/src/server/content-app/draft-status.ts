import { and, eq, inArray, or, sql, type SQL, type SQLWrapper } from "drizzle-orm"

import type { PieceGroup, PieceGroupCounts, VideoStatus } from "@/lib/video/project-videos"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoArchiveItems } from "@/server/archive/schema"
import { videoCarousels, videoProjectVideos, videoRenderJobs } from "@/server/video/schema"

/**
 * A video's or a carousel's status, worked out from what happened to it
 * (`workspace/docs/content-status.md`; Tyler, 9 Dec 2026: "one unified status
 * in the video editor and the content dashboard"). Nobody sets it, but for
 * Archived:
 *
 * - **Archived** once the person marks a finished video so
 *   (`workspace/docs/archived-videos.md`; Tyler, 19 Dec 2026). It wins over
 *   the others, and a carousel never has it.
 * - **Posted** once any Archive copy of any of its exports, out of the Bin,
 *   has a post that went out, on any network: the Archive's own count.
 * - **Exported** once it has a finished export.
 * - **Draft** before that.
 *
 * One SQL expression, so the editor's lists can filter on it and the
 * dashboard can say it without a second rule.
 */

// Written with every column named in full: Drizzle leaves a column's table off
// in a query over one table, and these subqueries read several tables that all
// have an "id".
const POST_TABLES = ["promo_app_posts", "promo_youtube_posts", "promo_linkedin_posts", "promo_x_posts"]

/** Whether the Archive item whose id is `item` has a post that went out, on any network, as the Archive counts it. */
export const itemPostedSql = (item: `${string}."id"`): SQL =>
  sql.raw(POST_TABLES.map((table) => `exists (select 1 from "${table}" p where p."archive_item_id" = ${item} and p."posted_at" is not null)`).join(" or "))

/** The status of the row whose id is `owner`, through the render jobs whose `ownerColumn` is that id. */
function statusSql(ownerColumn: "video_id" | "carousel_id", owner: `"${string}"."id"`, archived?: SQL): SQL<VideoStatus> {
  return sql<VideoStatus>`(case
    ${archived ? sql`when ${archived} then 'archived'` : sql``}
    when exists (
      select 1 from "video_render_jobs" j
      inner join "promo_archive_items" i on i."video_export_id" = j."id"
      where j.${sql.raw(`"${ownerColumn}"`)} = ${sql.raw(owner)} and i."deleted_at" is null and (${itemPostedSql('i."id"')})
    ) then 'posted'
    when exists (
      select 1 from "video_render_jobs" j where j.${sql.raw(`"${ownerColumn}"`)} = ${sql.raw(owner)} and j."status" = 'ready'
    ) then 'exported'
    else 'draft' end)`
}

/** A video's status, for a query over `video_project_videos`. */
export const videoStatusSql = () => statusSql("video_id", '"video_project_videos"."id"', sql`"video_project_videos"."marked_archived_at" is not null`)

/** A carousel's status, for a query over `video_carousels`. */
export const carouselStatusSql = () => statusSql("carousel_id", '"video_carousels"."id"')

/**
 * A list's order by status: Draft first, then Exported, then Posted (Tyler,
 * 17 Dec 2026: "sort by exported in the bottom and draft at top"), and
 * Archived last, since nothing more is done with it.
 */
export function statusRank(status: SQL): SQL {
  return sql`case (${status}) when 'draft' then 0 when 'exported' then 1 when 'posted' then 2 else 3 end`
}

/** A row's group in a list ordered by `statusRank`: pinned ones sit above every status, whatever theirs is. */
export function pieceGroupSql(pinnedAt: SQLWrapper, status: SQL): SQL<PieceGroup> {
  return sql<PieceGroup>`(case when ${pinnedAt} is not null then 'pinned' else (${status}) end)`
}

/** Rows of a group and its size as one record. */
export function pieceGroupCounts(rows: { group: PieceGroup; total: number }[]): PieceGroupCounts {
  return Object.fromEntries(rows.map((row) => [row.group, row.total]))
}

/** These videos' statuses by id, for answers that read their rows another way. */
export async function videoStatuses(ids: string[], database: CustomShellDb = defaultDb): Promise<Map<string, VideoStatus>> {
  if (!ids.length) return new Map()
  const rows = await database
    .select({ id: videoProjectVideos.id, status: videoStatusSql() })
    .from(videoProjectVideos)
    .where(inArray(videoProjectVideos.id, ids))
  return new Map(rows.map((row) => [row.id, row.status]))
}

/** These carousels' statuses by id. */
export async function carouselStatuses(ids: string[], database: CustomShellDb = defaultDb): Promise<Map<string, VideoStatus>> {
  if (!ids.length) return new Map()
  const rows = await database
    .select({ id: videoCarousels.id, status: carouselStatusSql() })
    .from(videoCarousels)
    .where(inArray(videoCarousels.id, ids))
  return new Map(rows.map((row) => [row.id, row.status]))
}

/**
 * Which of these videos have a post on its way out on any network, scheduled ones included. Only while its job is
 * queued or running: a post whose job was lost says waiting for ever and never goes.
 */
export async function videosWithWaitingPosts(videoIds: string[], db: CustomShellDb = defaultDb): Promise<Set<string>> {
  if (!videoIds.length) return new Set()
  const waiting = POST_TABLES.map(
    (table) => sql`exists (
      select 1 from ${sql.identifier(table)} p inner join "promo_jobs" j on j."id" = p."job_id"
      where p."archive_item_id" = "promo_archive_items"."id" and p."status" = 'waiting' and j."status" in ('queued', 'running')
    )`
  )
  const rows = await db
    .selectDistinct({ videoId: videoRenderJobs.videoId })
    .from(videoRenderJobs)
    .innerJoin(promoArchiveItems, eq(promoArchiveItems.videoExportId, videoRenderJobs.id))
    .where(and(inArray(videoRenderJobs.videoId, videoIds), or(...waiting)))
  return new Set(rows.flatMap((row) => (row.videoId ? [row.videoId] : [])))
}
