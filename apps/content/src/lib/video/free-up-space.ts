import { plural } from "@/lib/format/plural"
import type { RenderQuality } from "@/lib/video/render"
import { trimBytesText } from "@/lib/video/trim-to-used"

/**
 * Free up space (`workspace/docs/free-up-space.md`; task Features/11). Tyler,
 * 10 Dec 2026: "I need a function to remove all raw and best quality export
 * with one click to free up space. We just keep the 720p for playback
 * refference". One press deletes a finished video's originals and its Best
 * and 4K exports and keeps the 720p copies. It prepares at once, waits a day
 * with Undo, then deletes.
 *
 * The rules here are shared by the window, which adds up what a press frees,
 * and the worker, which does it, so the two never disagree.
 */

export type SpaceFreeStatus = "preparing" | "waiting" | "deleting" | "done" | "undone" | "failed"

/** How long a press waits before anything is deleted, with Undo on the video's ⋮ (Part 20). */
export const FREE_UP_WAIT_MS = 24 * 60 * 60_000

/** One of the video's files, and whether its original goes. */
export type FreeUpOriginal = {
  mediaId: string
  name: string
  sizeBytes: number
  /** Why the original stays, or null when it goes. */
  skipped: string | null
  /** Its 720p copy is not ready yet, so it is made first (Part 4). */
  needsCopy: boolean
  /** The worker already gave its 720p copy a second round of tries. */
  retried?: boolean
}

/** One of the video's finished exports, as the plan reads it. */
export type FreeUpExport = {
  exportId: string
  quality: RenderQuality
  aspect: string
  sizeBytes: number
  /** When it was made, which says which export of a shape is the newest. */
  createdAt: string
  /** It has a share link somebody can open right now (Part 8). */
  shared: boolean
  /**
   * The Archive's own copies of it, and their size added up (Part 16). An
   * item that points at the export's file is not one: it moves to the 720p
   * export with nothing to free (archive.md, "Files the Archive shares").
   */
  archiveCopies: number
  archiveBytes: number
  /** Its 720p copy could not be made, so it stays as it is. Set by the worker. */
  pinned?: boolean
}

/** What one video's press would do. */
export type VideoFreeUpPlan = {
  videoId: string
  name: string
  /** Why this video can't be freed now, or null. */
  refused: string | null
  originals: FreeUpOriginal[]
  exports: FreeUpExport[]
  /** Older saved versions, which name the same originals (Part 19). */
  savedVersions: number
  /** A press of this video that is preparing, waiting its day or deleting. */
  running: { status: "preparing" | "waiting" | "deleting"; deleteAfter: string | null } | null
  /** The last press left files that storage refused, so this one deletes without the day's wait (Part 22). */
  finishing: boolean
}

/** A 720p copy made of an export before the export goes (Parts 10 and 11). */
export type SpaceFreeCopy = { fromExportId: string; copyId: string; aspect: string; sizeBytes: number }

/** Something kept on the way, with why, for the bell's receipt. */
export type SpaceFreeKept = { name: string; reason: string }

export type ExportFate = "keep" | "copy" | "delete"

const FULL_SIZE: ReadonlySet<RenderQuality> = new Set(["4k", "high"])

/**
 * Which export of each shape stays, which is copied at 720p and then deleted,
 * and which is deleted (Parts 10 to 12):
 *
 * - **The finished video of a shape** is its newest export at Good or better.
 *   At Best or 4K it gets a 720p copy and goes; at Good it stays as it is. A
 *   shape that only ever had Small keeps its newest Small.
 * - **Every other export of the shape goes**, Best, 4K, older Good and Small.
 * - **An export with a live share link stays** unless `includeShared` (Part 8).
 *   A shared Best that stays is the shape's finished video, so it gets no copy.
 */
export function exportFates(exports: FreeUpExport[], includeShared: boolean): Map<string, ExportFate> {
  const fates = new Map<string, ExportFate>()
  const byAspect = new Map<string, FreeUpExport[]>()
  for (const row of exports) byAspect.set(row.aspect, [...(byAspect.get(row.aspect) ?? []), row])
  for (const rows of byAspect.values()) {
    const newest = [...rows].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
    const finished = newest.find((row) => row.quality !== "low") ?? newest[0]
    const deletable = (row: FreeUpExport) => !row.pinned && (!row.shared || includeShared)
    for (const row of newest) {
      if (row === finished) fates.set(row.exportId, FULL_SIZE.has(row.quality) && deletable(row) ? "copy" : "keep")
      else fates.set(row.exportId, deletable(row) ? "delete" : "keep")
    }
  }
  return fates
}

/** About how big the 720p copy of an export comes out: its frame is 4/9 of Best's and 1/9 of 4K's. */
export function copyEstimateBytes(row: Pick<FreeUpExport, "quality" | "sizeBytes">) {
  return Math.round(row.sizeBytes * (row.quality === "4k" ? 1 / 9 : row.quality === "high" ? 4 / 9 : 1))
}

export type FreeUpSums = {
  freedBytes: number
  originals: number
  /** Exports that go, those copied first included. */
  exports: number
  copies: number
  archiveCopies: number
  originalsToCopyFirst: number
  /** Exports kept for their live share link, and what ticking the box would add. */
  sharedKept: number
  sharedBytes: number
}

/** What a plan deletes and frees, with or without the shared exports. */
export function planSums(plan: VideoFreeUpPlan, includeShared: boolean): FreeUpSums {
  const goingOriginals = plan.originals.filter((file) => !file.skipped)
  const fates = exportFates(plan.exports, includeShared)
  let freedBytes = goingOriginals.reduce((sum, file) => sum + file.sizeBytes, 0)
  let exports = 0
  let copies = 0
  let archiveCopies = 0
  for (const row of plan.exports) {
    const fate = fates.get(row.exportId)
    if (fate === "keep") continue
    exports += 1
    freedBytes += row.sizeBytes
    if (fate === "copy") {
      copies += 1
      freedBytes -= copyEstimateBytes(row)
    }
    // An Archive copy of a full-size export goes, and its item points at the 720p copy.
    if (row.archiveCopies && FULL_SIZE.has(row.quality)) {
      archiveCopies += row.archiveCopies
      freedBytes += row.archiveBytes
    }
  }
  const sharedFates = includeShared ? null : exportFates(plan.exports, true)
  const sharedRows = sharedFates ? plan.exports.filter((row) => row.shared && fates.get(row.exportId) === "keep" && sharedFates.get(row.exportId) !== "keep") : []
  return {
    freedBytes: Math.max(0, freedBytes),
    originals: goingOriginals.length,
    exports,
    copies,
    archiveCopies,
    originalsToCopyFirst: goingOriginals.filter((file) => file.needsCopy).length,
    sharedKept: sharedRows.length,
    sharedBytes: sharedRows.reduce((sum, row) => sum + row.sizeBytes, 0),
  }
}

/** Whether a press of this plan deletes anything at all. */
export function planFreesSomething(plan: VideoFreeUpPlan, includeShared: boolean) {
  const sums = planSums(plan, includeShared)
  return sums.originals > 0 || sums.exports > 0
}

/** Every video's sums added up, for the window over several videos. */
export function addSums(plans: VideoFreeUpPlan[], includeShared: boolean): FreeUpSums {
  const total: FreeUpSums = { freedBytes: 0, originals: 0, exports: 0, copies: 0, archiveCopies: 0, originalsToCopyFirst: 0, sharedKept: 0, sharedBytes: 0 }
  for (const plan of plans) {
    if (plan.refused) continue
    const sums = planSums(plan, includeShared)
    for (const key of Object.keys(total) as (keyof FreeUpSums)[]) total[key] += sums[key]
  }
  return total
}

export const freeUpBytesText = trimBytesText

export const NOT_FINISHED_MESSAGE = "Only a finished video can be freed. Export it first, so a 720p copy of it is kept."
export const FREEING_ALREADY_MESSAGE = "This video is being freed already. Its ⋮ has Undo until the day is up."
export const NOTHING_TO_FREE_MESSAGE =
  "Nothing to free: its originals are deleted already, used somewhere else or made with AI, and only its 720p exports are left."
export const NO_VIDEO_TO_FREE_MESSAGE = "None of these videos has anything to free."
export const UNDO_TOO_LATE_MESSAGE = "The day is up, so its files are being deleted and can't come back."
export const NOTHING_TO_UNDO_MESSAGE = "This video isn't waiting to be freed."
export const ORIGINALS_DELETED_EXPORT_MESSAGE =
  "This video's originals were deleted to free up space, so it exports at Good (720p) or Small. Put an original back to export at Best or 4K."

/** The refusals said to the person as they are; anything else is a general failure. */
export const FREE_UP_REFUSALS = [
  NOT_FINISHED_MESSAGE,
  FREEING_ALREADY_MESSAGE,
  NOTHING_TO_FREE_MESSAGE,
  NO_VIDEO_TO_FREE_MESSAGE,
  UNDO_TOO_LATE_MESSAGE,
  NOTHING_TO_UNDO_MESSAGE,
  ORIGINALS_DELETED_EXPORT_MESSAGE,
]

/** Why a whole plan can't be pressed, said in the red note instead of the window, or null. */
export function planRefusal(plans: VideoFreeUpPlan[], includeShared: boolean): string | null {
  const open = plans.filter((plan) => !plan.refused)
  if (open.some((plan) => planFreesSomething(plan, includeShared) || planFreesSomething(plan, true))) return null
  if (plans.length === 1) return plans[0].refused ?? NOTHING_TO_FREE_MESSAGE
  return NO_VIDEO_TO_FREE_MESSAGE
}

const counted = (count: number, one: string, many?: string) => `${count} ${plural(count, one, many)}`

/**
 * The window's words for one video or several. When only exports with a live share link could go and the box is
 * not ticked, the window says so and its button deletes them (`sharedOnly`, Polish/13 Part 9): the words are of
 * that press, never of an empty one.
 */
export function freeUpWords(plans: VideoFreeUpPlan[], includeShared: boolean) {
  const open = plans.filter((plan) => !plan.refused)
  const sharedOnly =
    !includeShared && !open.some((plan) => planFreesSomething(plan, false)) && open.some((plan) => planFreesSomething(plan, true))
  const withShared = includeShared || sharedOnly
  const going = open.filter((plan) => planFreesSomething(plan, withShared))
  const sums = addSums(going, withShared)
  const links = sharedOnly ? addSums(going, false).sharedKept : 0
  const parts = [
    sums.originals ? `the originals of ${counted(sums.originals, "file")}` : "",
    sums.exports ? counted(sums.exports, "export") : "",
  ].filter(Boolean)
  const what = parts.join(" and ") || "nothing"
  // "1 export goes" and "nothing goes", but "the originals of 2 files go" and "2 exports go".
  const verb = !sums.originals && sums.exports <= 1 ? "goes" : "go"
  const keeps =
    plans.length === 1
      ? "The video keeps playing from its 720p copies, and a 720p copy of the finished video is kept."
      : "Each video keeps playing from its 720p copies, and a 720p copy of each finished video is kept."
  const notes: string[] = [
    going.every((plan) => plan.finishing)
      ? "These waited their day last time, so they go as soon as the 720p copies are made."
      : "Nothing goes for a day. Until then Undo is on the video's ⋮.",
    "Best and 4K can't be exported again unless the original is put back.",
  ]
  if (sums.originalsToCopyFirst) {
    notes.push(`${counted(sums.originalsToCopyFirst, "file needs", "files need")} its 720p copy made first, which can take a while.`)
  }
  if (sums.archiveCopies) notes.push(`${counted(sums.archiveCopies, "posting copy changes", "posting copies change")} to the 720p copy.`)
  const versions = going.reduce((sum, plan) => sum + plan.savedVersions, 0)
  if (versions) {
    notes.push(`Going back to ${versions === 1 ? "the older saved version" : `one of the ${versions} older saved versions`} won't bring the originals back.`)
  }
  const kept = plans.flatMap((plan) => [
    ...(plan.refused && plans.length > 1 ? [`${plan.name}: ${plan.refused}`] : []),
    ...(plan.refused ? [] : plan.originals.filter((file) => file.skipped).map((file) => `${plans.length > 1 ? `${plan.name}, ` : ""}${file.name}: ${file.skipped}`)),
  ])
  return {
    title: plans.length === 1 ? `Free up space on ${plans[0].name}?` : `Free up space on ${counted(going.length, "video")}?`,
    lead: `${sharedOnly ? "Only exports with a live share link are left. " : ""}${what[0].toUpperCase()}${what.slice(1)} ${verb} for good, which frees about ${freeUpBytesText(sums.freedBytes)}.${sharedOnly ? ` ${links === 1 ? "Its link stops" : "Their links stop"} working.` : ""} ${keeps}`,
    notes,
    kept,
    confirm: sharedOnly ? `Delete the shared exports too, ${freeUpBytesText(sums.freedBytes)}` : `Free up about ${freeUpBytesText(sums.freedBytes)}`,
    sums,
    sharedOnly,
  }
}

/** "tomorrow at 3:40 PM" in the presser's own time zone, for the bell and the ⋮. */
export function freeUpWhenText(deleteAfter: Date, timeZone: string, nowAt: Date = new Date()) {
  const zone = validTimeZone(timeZone)
  const day = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at)
  const time = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(deleteAfter)
  if (day(deleteAfter) === day(nowAt)) return `today at ${time}`
  if (day(deleteAfter) === day(new Date(nowAt.getTime() + 24 * 60 * 60_000))) return `tomorrow at ${time}`
  const date = new Intl.DateTimeFormat("en-US", { timeZone: zone, month: "short", day: "numeric" }).format(deleteAfter)
  return `${date} at ${time}`
}

/** A time zone Intl knows, or UTC. */
export function validTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone })
    return timeZone
  } catch {
    return "UTC"
  }
}
