/**
 * The Thumbnail editor's address (`workspace/docs/thumbnails.md`):
 * `/admin/thumbnails/<project>?thumbnail=<id>` names the thumbnail open on the
 * board, and `?video=<id>` the video it was opened for, from the video
 * editor's Thumbnail button, which a new thumbnail is for while none is open.
 * Anything else is dropped.
 */
export type ThumbnailSearch = { thumbnail?: string; video?: string }

const ID = /^[A-Za-z0-9-]{1,36}$/

export function readThumbnailSearch(search: Record<string, unknown>): ThumbnailSearch {
  const out: ThumbnailSearch = {}
  if (typeof search.thumbnail === "string" && ID.test(search.thumbnail)) out.thumbnail = search.thumbnail
  if (typeof search.video === "string" && ID.test(search.video)) out.video = search.video
  return out
}
