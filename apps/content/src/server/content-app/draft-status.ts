import { inArray, sql, type SQL } from "drizzle-orm"

import type { VideoStatus } from "@/lib/video/project-videos"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { videoCarousels, videoProjectVideos } from "@/server/video/schema"

/**
 * A video's or a carousel's status, worked out from what happened to it
 * (`workspace/docs/content-status.md`; Tyler, 9 Dec 2026: "one unified status
 * in the video editor and the content dashboard"). Nobody sets it:
 *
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

/** Whether Archive item `i` has a post that went out, on any network, as the Archive counts it. */
const ITEM_POSTED = POST_TABLES.map(
  (table) => `exists (select 1 from "${table}" p where p."archive_item_id" = i."id" and p."posted_at" is not null)`
).join(" or ")

/** The status of the row whose id is `owner`, through the render jobs whose `ownerColumn` is that id. */
function statusSql(ownerColumn: "video_id" | "carousel_id", owner: `"${string}"."id"`): SQL<VideoStatus> {
  return sql<VideoStatus>`(case
    when exists (
      select 1 from "video_render_jobs" j
      inner join "promo_archive_items" i on i."video_export_id" = j."id"
      where j.${sql.raw(`"${ownerColumn}"`)} = ${sql.raw(owner)} and i."deleted_at" is null and (${sql.raw(ITEM_POSTED)})
    ) then 'posted'
    when exists (
      select 1 from "video_render_jobs" j where j.${sql.raw(`"${ownerColumn}"`)} = ${sql.raw(owner)} and j."status" = 'ready'
    ) then 'exported'
    else 'draft' end)`
}

/** A video's status, for a query over `video_project_videos`. */
export const videoStatusSql = () => statusSql("video_id", '"video_project_videos"."id"')

/** A carousel's status, for a query over `video_carousels`. */
export const carouselStatusSql = () => statusSql("carousel_id", '"video_carousels"."id"')

/**
 * A list's order by status: Draft first, then Exported, then Posted (Tyler,
 * 17 Dec 2026: "sort by exported in the bottom and draft at top").
 */
export function statusRank(status: SQL): SQL {
  return sql`case (${status}) when 'draft' then 0 when 'exported' then 1 else 2 end`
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
