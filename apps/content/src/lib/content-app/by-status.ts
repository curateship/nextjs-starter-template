import { CONTENT_STATUSES, type ContentStatus } from "@/lib/video/project-videos"

/**
 * The rows under their statuses, Draft first and Archived last, each group in
 * the order the rows came in. A status with no rows has no group.
 */
export function byStatus<Row>(rows: readonly Row[], statusOf: (row: Row) => ContentStatus): { status: ContentStatus; rows: Row[] }[] {
  return CONTENT_STATUSES.map((status) => ({ status, rows: rows.filter((row) => statusOf(row) === status) })).filter((group) => group.rows.length)
}
