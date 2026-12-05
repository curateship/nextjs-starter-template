/**
 * The Thumbnail editor's address (`workspace/docs/thumbnails.md`):
 * `/admin/thumbnails/<project>?thumbnail=<id>` names the thumbnail open on the
 * board, and `?video=<id>` the video it was opened for, from the video
 * editor's player bar or a video's right panel on Content, which a new
 * thumbnail is for while none is open.
 * `?frame=<ms>&shape=<wide|tall>` comes with it from the video editor's
 * player bar: a new thumbnail of that shape is made from that moment of the
 * video, and both are dropped from the address once it is.
 * Anything else is dropped.
 */
export type ThumbnailSearch = { thumbnail?: string; video?: string; frame?: number; shape?: "wide" | "tall" }

const ID = /^[A-Za-z0-9-]{1,36}$/

export function readThumbnailSearch(search: Record<string, unknown>): ThumbnailSearch {
  const out: ThumbnailSearch = {}
  if (typeof search.thumbnail === "string" && ID.test(search.thumbnail)) out.thumbnail = search.thumbnail
  if (typeof search.video === "string" && ID.test(search.video)) out.video = search.video
  // A frame only means something with its video and a shape to make.
  const frame = Number(search.frame)
  if (out.video && Number.isSafeInteger(frame) && frame >= 0 && (search.shape === "wide" || search.shape === "tall")) {
    out.frame = frame
    out.shape = search.shape
  }
  return out
}
