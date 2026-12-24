/**
 * The facts about an export that both the browser and the server need.
 *
 * They live in browser-safe code on purpose: anything the browser reads out of
 * `src/server/*` drags that whole module, and the password hashing it imports,
 * into the page.
 */

import type { AspectRatio } from "./timeline-schema"

/** How big a file to make, traded against how good it looks. */
export const RENDER_QUALITY_IDS = ["4k", "high", "medium", "low"] as const
export type RenderQuality = (typeof RENDER_QUALITY_IDS)[number]

export const RENDER_QUALITIES: {
  id: RenderQuality
  label: string
  note: string
}[] = [
  // Twice Best's width and height, offered only when a clip was filmed in 4K
  // (Tyler, 6 Dec 2026: "New 4K row"; 4k-export.md).
  { id: "4k", label: "4K", note: "As filmed, a much bigger file" },
  { id: "high", label: "Best", note: "Full size, for posting" },
  // Two thirds the width and the height. Beside a guessed file size, "the
  // size" read as the file's.
  { id: "medium", label: "Good", note: "Two thirds the width" },
  { id: "low", label: "Small", note: "Quickest, for a check" },
]

/**
 * Best's frame for each shape. Good and Small scale it down and 4K doubles
 * it (`renderSize` in `src/server/video/render.ts`); the This video card's
 * Size line reads it too.
 */
export const BEST_FRAME_SIZES: Record<AspectRatio, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "4:3": { width: 1440, height: 1080 },
}

/**
 * The step a running export is on (`workspace/docs/export-progress.md`):
 * mixing the whole film's sound before a picture made in parts, making the
 * picture, evening out the sound, or saving the file to storage.
 */
export type RenderStage = "mixing" | "picture" | "sound" | "saving"

/** How far a running export has got, as the worker last saved it. */
export type RenderProgress = {
  stage: RenderStage
  /** How much of the film is made, while the picture is being made. */
  done_ms: number
  /** How long the finished film runs. */
  of_ms: number
}

/** What the Export window starts on when no clip was filmed in 4K (it starts on 4K otherwise), and what a language copy is made at. */
export const DEFAULT_RENDER_QUALITY: RenderQuality = "high"

/**
 * How many pictures a second the file shows. A video follows its footage, 60
 * when any clip was filmed at 60, unless the editor's Frame rate card picks
 * one (`footage-frame-rate.ts`, `workspace/docs/frame-rate.md`).
 */
export type RenderFrameRate = 30 | 60

/** What a language copy and a carousel video are made at. */
export const DEFAULT_FRAME_RATE: RenderFrameRate = 30

/**
 * The shapes one press of Export can make, in the order the dialog lists them.
 * Every shape a project can be is here, so the project's own is always ticked.
 */
export const EXPORT_SHAPES: {
  id: AspectRatio
  label: string
  note: string
}[] = [
  { id: "9:16", label: "Tall 9:16", note: "Reels, Shorts, TikTok and stories" },
  { id: "1:1", label: "Square 1:1", note: "A post in the feed" },
  { id: "16:9", label: "Wide 16:9", note: "YouTube and websites" },
  { id: "4:3", label: "Classic 4:3", note: "Older screens and slides" },
]

/** Where a render has got to. */
export type RenderStatus = "queued" | "running" | "ready" | "error" | "cancelled"

/**
 * Seconds of server time one minute of project takes to export, from the
 * download of its clips to the file landing in storage. Every number is a
 * render timed on 24 Sep 2026 on a Mac, written up in
 * `workspace/docs/long-exports.md`. Exports are rendered on the Hetzner
 * server, so these are stand-ins until they are timed there. Evening out the sound is two more passes
 * over the whole file. At ten minutes they took the same time in every shape
 * and quality, so they are kept apart and added only when switched on. On a
 * thirty-minute Best file they took far longer, so the estimate runs short
 * there.
 */
const EXPORT_SECONDS_PER_MINUTE: Record<
  Exclude<RenderQuality, "4k">,
  Record<AspectRatio, number>
> = {
  high: { "16:9": 9.4, "9:16": 9.2, "1:1": 6.9, "4:3": 8.4 },
  medium: { "16:9": 4.8, "9:16": 5.8, "1:1": 3.9, "4:3": 4.5 },
  low: { "16:9": 4.8, "9:16": 3.4, "1:1": 3.1, "4:3": 3.1 },
}
const EVEN_SOUND_SECONDS_PER_MINUTE = 3.2

/**
 * About how long these exports will take once they start, one after another.
 * The time spent waiting behind other exports is not in it. Every render above
 * was made at 30 frames a second and at most 1080 lines, so there is no
 * estimate at 60 or in 4K until one is timed on the server that renders.
 */
export function estimateExportSeconds({
  projectMs,
  quality,
  frameRate,
  aspects,
  normalizeLoudness,
}: {
  projectMs: number
  quality: RenderQuality
  frameRate: RenderFrameRate
  aspects: AspectRatio[]
  normalizeLoudness: boolean
}) {
  // Nothing has been timed at 60 or in 4K on the server that renders.
  if (frameRate !== DEFAULT_FRAME_RATE || quality === "4k") return null
  const minutes = projectMs / 60_000
  const sound = normalizeLoudness ? EVEN_SOUND_SECONDS_PER_MINUTE : 0
  return aspects.reduce(
    (total, aspect) =>
      total + minutes * (EXPORT_SECONDS_PER_MINUTE[quality][aspect] + sound),
    0
  )
}

/**
 * What the export window says about the wait, or null when there is no
 * estimate or it would be under a minute and not worth a line.
 */
export function exportEstimateSentence(
  seconds: number | null,
  shapeCount: number
) {
  if (seconds === null || seconds < 60) return null
  const minutes = Math.round(seconds / 60)
  const time = minutes === 1 ? "about a minute" : `about ${minutes} minutes`
  return shapeCount > 1
    ? `Making all ${shapeCount} takes ${time}, one after another.`
    : `Making it takes ${time}.`
}

export const RENDER_NOT_FOUND_MESSAGE = "Export not found"
export const NOTHING_TO_EXPORT_MESSAGE = "There is nothing to export yet"
export const MEDIA_MISSING_MESSAGE = "A clip's file is no longer in the library"
export const NO_ACTIVE_EXPORT_MESSAGE = "There is no export to stop"
export const QUEUE_FULL_MESSAGE =
  "Too many exports waiting already - let some finish first"
export const NO_SHAPE_MESSAGE = "Tick at least one shape to export"
export const ONLY_FAILED_RETRY_MESSAGE =
  "Only an export that failed can be tried again"

/** Refuses a second export of one project in a shape already on its way. */
export function shapeBusyMessage(aspect: AspectRatio) {
  return `A ${aspect} export of this project is already being made. Wait for it to finish, or stop it first.`
}

export const EXPORT_TITLE_MAX = 200
export const EXPORT_DESCRIPTION_MAX = 2000
