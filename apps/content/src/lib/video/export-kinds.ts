/**
 * The two kinds of export. Both are rows of `video_render_jobs`: a video's
 * exports, listed on its Exports panel in the editor, and kept carousel ZIPs.
 * Every list, delete and clear-out is asked for one kind, so one never shows
 * or removes the other's rows.
 */
export const EXPORT_KINDS = ["video", "carousel"] as const
export type ExportKind = (typeof EXPORT_KINDS)[number]
