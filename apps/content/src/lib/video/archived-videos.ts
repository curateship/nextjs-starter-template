import { plural } from "@/lib/format/plural"
import type { SpacePressPlan } from "@/lib/video/space-press"
import { youtubeVideoId } from "@/lib/video/thumbnail-ai"
import { trimBytesText } from "@/lib/video/trim-to-used"

/**
 * Archived videos (`workspace/docs/archived-videos.md`). Tyler, 19 Dec 2026:
 * "Add a new status called "Archived" this feature is for videos that is
 * already added to youtube outside of the app, to save space be removing all
 * the videos". The words and checks the window, the panel and the server
 * share.
 */

/** How long a press waits before anything is deleted, with Undo on the video's ⋮. */
export const ARCHIVE_WAIT_MS = 24 * 60 * 60_000

/** The most videos one press covers. */
export const ARCHIVE_VIDEOS_MAX = 200

/** One video file on the timeline, and whether it goes. */
export type ArchiveFile = {
  mediaId: string
  name: string
  /** The file with its previews, which go with it. */
  sizeBytes: number
  /** Why it stays, or null when it goes. */
  skipped: string | null
  /** Made with AI, so making it again costs money. */
  ai: boolean
}

/** What archiving one video would do, for the window that asks first. */
export type VideoArchivePlan = {
  videoId: string
  name: string
  /** Why it can't be archived now, or null. */
  refused: string | null
  files: ArchiveFile[]
  /** Finished exports with a file, and their size with the posting copies' own files. */
  exports: number
  exportBytes: number
  /** Share links somebody can open right now, which all stop. */
  links: number
  /** It is Archived already, and this press deletes what the last one could not. */
  finishing: boolean
}

/** How an Archived video's files stand: when they go, or that some would not. Null on both once they are gone. */
export type ArchivedFiles = {
  /** When its files are deleted, while Undo still puts everything back. */
  goAt: string | null
  /** The last press left files behind, so its ⋮ offers to delete the rest. */
  unfinished: boolean
}

export const ARCHIVE_KEEP_REASONS = {
  elsewhere: "It is used somewhere else too, so it stays.",
  cameIntoUse: "It is used somewhere else now, so it stays.",
  email: "An email uses it, so it stays.",
} as const

export const VIDEO_ARCHIVED_MESSAGE = "This video is Archived, so it can't be changed. The video files are deleted."
export const ARCHIVE_DRAFT_MESSAGE = "Only an Exported or Posted video can be archived. Export it first."
export const ARCHIVE_POST_WAITING_MESSAGE = "A post of this video is waiting to go out and needs its file. Archive it once that is posted, or call the post off."
export const ARCHIVED_ALREADY_MESSAGE = "This video is Archived already."
export const ARCHIVE_EXPORT_RUNNING_MESSAGE = "An export of this video is being made. Archive it once that is done."
export const ARCHIVE_TRIM_RUNNING_MESSAGE = "This video's originals are being trimmed. Archive it once that is done."
export const NONE_TO_ARCHIVE_MESSAGE = "None of these videos can be archived now."
export const ARCHIVE_CHANGED_MESSAGE = "One of these videos can't be archived any more, so none were. Pick Archived again to see which one and why."
export const ARCHIVE_UNDO_TOO_LATE_MESSAGE = "The day is up, so its files are being deleted and can't come back."
export const NOT_ARCHIVED_MESSAGE = "This video isn't Archived."
export const YOUTUBE_ADDRESS_MESSAGE = "That isn't a YouTube video's address. Paste the link to the video itself."
export const DRIVE_ADDRESS_MESSAGE = "That isn't a web address. Paste the folder's or file's link, starting with https://"

/** The refusals said to the person as they are; anything else is a general failure. */
export const ARCHIVE_REFUSALS: string[] = [
  VIDEO_ARCHIVED_MESSAGE,
  ARCHIVE_DRAFT_MESSAGE,
  ARCHIVED_ALREADY_MESSAGE,
  ARCHIVE_EXPORT_RUNNING_MESSAGE,
  ARCHIVE_TRIM_RUNNING_MESSAGE,
  ARCHIVE_POST_WAITING_MESSAGE,
  NONE_TO_ARCHIVE_MESSAGE,
  ARCHIVE_CHANGED_MESSAGE,
  ARCHIVE_UNDO_TOO_LATE_MESSAGE,
  NOT_ARCHIVED_MESSAGE,
  YOUTUBE_ADDRESS_MESSAGE,
  DRIVE_ADDRESS_MESSAGE,
]

/** The longest address kept. Drive links run to a few hundred characters. */
export const ARCHIVE_ADDRESS_MAX = 2_000

/** An https address, with https:// put in front of one typed without it. Null for anything else, `javascript:` included. */
function httpsAddress(typed: string): string | null {
  const words = typed.trim()
  if (!words || /\s/.test(words) || words.length > ARCHIVE_ADDRESS_MAX) return null
  const address = /^[a-z][a-z0-9+.-]*:/i.test(words) ? words : `https://${words}`
  try {
    const url = new URL(address)
    return url.protocol === "https:" && url.hostname.includes(".") ? url.href : null
  } catch {
    return null
  }
}

export type AddressBox = "youtube" | "drive"

/** What a box saves: the address, "" for an emptied box, or why it can't be saved. */
export function archiveAddress(box: AddressBox, typed: string): { address: string } | { problem: string } {
  if (!typed.trim()) return { address: "" }
  const address = httpsAddress(typed)
  if (box === "youtube") return address && youtubeVideoId(address) ? { address } : { problem: YOUTUBE_ADDRESS_MESSAGE }
  return address ? { address } : { problem: DRIVE_ADDRESS_MESSAGE }
}

/** The files and exports these plans delete, and about how much that frees. A file two of the videos share counts once. */
function goingOf(plans: VideoArchivePlan[]) {
  const open = plans.filter((plan) => !plan.refused)
  const files = [...new Map(open.flatMap((plan) => plan.files.filter((file) => !file.skipped)).map((file) => [file.mediaId, file])).values()]
  const sum = (key: "exports" | "exportBytes" | "links") => open.reduce((total, plan) => total + plan[key], 0)
  return { files, exports: sum("exports"), links: sum("links"), bytes: files.reduce((total, file) => total + file.sizeBytes, sum("exportBytes")) }
}

/** About how much archiving these videos frees. */
export function archiveBytes(plans: VideoArchivePlan[]) {
  return goingOf(plans).bytes
}

/** Why none of these can be pressed, said in the red note instead of the window, or null. */
export function archiveRefusal(plans: VideoArchivePlan[]): string | null {
  if (plans.some((plan) => !plan.refused)) return null
  return plans.length === 1 ? plans[0].refused : NONE_TO_ARCHIVE_MESSAGE
}

const counted = (count: number, one: string) => `${count} ${plural(count, one)}`

/** The window's words, for one video or several. One that can't be archived now is named with why, and left as it is. */
export function archiveWords(plans: VideoArchivePlan[]) {
  const open = plans.filter((plan) => !plan.refused)
  const one = open.length === 1
  const finishing = open.every((plan) => plan.finishing)
  const going = goingOf(open)
  const freed = trimBytesText(going.bytes)
  const parts = [going.files.length ? counted(going.files.length, "video file") : "", going.exports ? counted(going.exports, "export") : ""].filter(Boolean)
  const many = going.files.length + going.exports > 1
  const lead = parts.length
    ? `${parts.join(" and ")} ${many ? "are" : "is"} deleted for good, which frees about ${freed}. The subtitles, description, thumbnail and posts stay.`
    : `No video files are left, so nothing is deleted. The subtitles, description, thumbnail and posts stay.`
  const notes: string[] = []
  if (parts.length) {
    notes.push(
      finishing
        ? "These waited their day last time, so they go now."
        : `Nothing goes for a day. Until then Undo is on ${one ? "the" : "each"} video's ⋮. After that it can't be undone.`
    )
  }
  notes.push(`${one ? "It" : "They"} can't be edited, exported or posted from here any more.`)
  if (going.links) notes.push(`${counted(going.links, "share link")} ${going.links === 1 ? "stops" : "stop"} working now.`)
  const ai = going.files.filter((file) => file.ai).length
  if (ai) notes.push(`${counted(ai, "file")} ${ai === 1 ? "was" : "were"} made with AI. Making ${ai === 1 ? "it" : "them"} again costs money.`)
  const label = one ? "it" : counted(open.length, "video")
  return {
    title: one ? (finishing ? `Delete the rest of ${open[0].name}'s files?` : `Archive ${open[0].name}?`) : `Archive ${label}?`,
    lead,
    notes,
    going: going.files,
    kept: [...new Set(open.flatMap((plan) => plan.files.flatMap((file) => (file.skipped ? [`${file.name}: ${file.skipped}`] : []))))],
    left: plans.flatMap((plan) => (plan.refused ? [`${plan.name}: ${plan.refused}`] : [])),
    confirm: one && finishing ? "Delete the rest" : going.bytes > 0 ? `Archive ${label}, about ${freed}` : `Archive ${label}`,
  }
}

/** The plan as a press keeps it. The worker reads the video again before it deletes. */
export function keptArchivePlan(plan: VideoArchivePlan): SpacePressPlan {
  return {
    videoId: plan.videoId,
    name: plan.name,
    originals: plan.files.map(({ mediaId, name, sizeBytes, skipped }) => ({ mediaId, name, sizeBytes, skipped })),
  }
}
