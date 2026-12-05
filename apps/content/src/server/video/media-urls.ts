import { getPublicMediaUrl } from "@/server/media/storage"

/**
 * Where the editor plays a piece of media from.
 *
 * One rule in one place: play the smooth copy once it exists, the rough
 * 360p copy of a big video while the smooth one is made, otherwise the
 * original file. Both the media list and a project's timeline resolve their
 * addresses through here, so a clip on the timeline and the same file in the
 * media panel can never disagree about which copy is being played.
 *
 * Both addresses point straight at the storage bucket, exactly as the shell's
 * own library does. That is not only simpler than streaming through the app —
 * a `<video>` element asking an app route for byte ranges is refused outright
 * by the dev server, so a copy served that way would never play while
 * developing. A rebuilt copy is written under a new name, so its address
 * changes with it and nothing can serve a stale one.
 *
 * Asking where the bucket is reads the saved storage settings, so this answers
 * a promise.
 */

export type VideoProxyState = {
  status: string
  storagePath: string | null
  /** The rough 360p copy of a video over 1GB, played until the smooth copy is ready (big-files.md). */
  roughPath?: string | null
} | null

export async function videoPlaybackUrl(
  originalUrl: string,
  proxy: VideoProxyState
) {
  if (proxy?.status === "ready" && proxy.storagePath) return getPublicMediaUrl(proxy.storagePath)
  // A big video plays its rough copy while the smooth one is made.
  if (proxy?.roughPath) return getPublicMediaUrl(proxy.roughPath)
  return originalUrl
}
