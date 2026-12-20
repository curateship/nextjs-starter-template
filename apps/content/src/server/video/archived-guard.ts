import { sql, type SQL } from "drizzle-orm"

import { VIDEO_ARCHIVED_MESSAGE } from "@/lib/video/archived-videos"

/**
 * What an Archived video refuses, for every place that would write to one or
 * read its files (`workspace/docs/archived-videos.md`). A file of its own
 * with no server imports, so the modules that need it can't import each other
 * in a circle.
 */

/** Refuses a video marked Archived: its files are gone or about to be. */
export function refuseArchivedVideo(video: { markedArchivedAt: Date | null }) {
  if (video.markedArchivedAt) throw new Error(VIDEO_ARCHIVED_MESSAGE)
}

/**
 * Whether an export, named by a column holding its id, belongs to an Archived
 * video. Asked of the video rather than of the file, so it is true from the
 * press on, and false again after Undo.
 */
export function exportIsArchived(exportId: `"${string}"."${string}"`): SQL<boolean> {
  return sql<boolean>`exists (
    select 1 from "video_render_jobs" aj
    inner join "video_project_videos" av on av."id" = aj."video_id"
    where aj."id" = ${sql.raw(exportId)} and av."marked_archived_at" is not null
  )`
}
