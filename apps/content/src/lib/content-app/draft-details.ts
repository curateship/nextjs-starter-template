import type { ArchiveItemKind } from "@/lib/archive/items"
import { formatDate } from "@/lib/format/format-time"
import { NETWORK_NAMES, type Network } from "@/lib/social/networks"
import type { ArchivedFiles } from "@/lib/video/archived-videos"
import type { FootageFrameRate } from "@/lib/video/footage-frame-rate"
import type { VideoSpend } from "@/lib/video/project-spend"
import { BEST_FRAME_SIZES, type RenderFrameRate } from "@/lib/video/render"
import type { CarouselFormat } from "@/lib/video/carousel-schema"
import type { Subtitle } from "@/lib/video/subtitles"
import type { AspectRatio, ProjectTimeline } from "@/lib/video/timeline-schema"
import type { RenderJobSummary } from "@/server/video/render-queue"
import type { ThumbnailRow } from "@/server/video/thumbnails"
import type { ArchivePost } from "@/server/archive/items"

/**
 * What a draft's right panel shows about it beyond what the draft list
 * already carries (`workspace/docs/draft-panel.md`). The same panel is drawn
 * on a project's Content tab and in the draft's editor, so one read answers
 * both: the Content tab asks with `timeline` set, since it has no editor open.
 */

/** An Archive item made from one of the draft's exports, with where it went out. */
export type DraftArchiveCopy = {
  id: string
  /** The project whose Content tab lists it. */
  projectId: string
  kind: ArchiveItemKind
  /** "ready" once its copy is in; "copying" while it is still arriving. */
  status: string
  title: string
  coverUrl: string
  createdAt: string
  /**
   * When the export it holds now was made. A later export of the same video
   * and shape replaces the item and keeps its `createdAt`, so this is what
   * says which copy is the newest export.
   */
  exportedAt: string
  posts: ArchivePost[]
  /** Networks a post is waiting in, unused. */
  drafts: string[]
}

export type DraftExports = {
  /** The newest three, newest first: waiting, being made, failed or ready. */
  newest: RenderJobSummary[]
  /** The newest finished one, which may be older than the newest three. An Archived video's has no file any more. */
  ready: RenderJobSummary | null
  /** How many there are in all. */
  total: number
  /** Which of the newest, and of `ready`, a share link opens right now. Always empty for a guest. */
  sharedIds: string[]
}

/** What an Archived video's panel shows in place of its player and exports (archived-videos.md). */
export type ArchivedDetails = ArchivedFiles & { youtubeUrl: string | null; cloudDriveUrl: string | null }

export type VideoDraftDetails = {
  id: string
  projectId: string
  name: string
  aspect: string
  durationMs: number
  clipCount: number
  lanes: number
  updatedAt: string
  /** "Sam via Project" when a guest made the last save, null when the owner did. */
  lastEditedBy: string | null
  /** Where it came from: Ask for a video in Promo, or a vault idea sent from Research. */
  origin: {
    promoBrief: string | null
    viralScript: string | null
    viralNotes: string | null
    viralVaultUrl: string | null
  }
  template: { id: string; name: string } | null
  /** The language it speaks when it is a copy, and the video it was copied from while that is still there. */
  language: string | null
  original: { id: string; name: string } | null
  /** Its own copies in other languages. */
  copies: { id: string; name: string; language: string | null }[]
  /** The Flow run that saved it into the project. */
  fromRun: { runId: string; flowName: string } | null
  exports: DraftExports
  /** Set once it is Archived; null on every other video. */
  archived: ArchivedDetails | null
  /** The newest export with a YouTube link pasted on it, for the curve. Null for a guest and anyone but an admin. */
  youtubeExportId: string | null
  /** Archive copies of its exports. Empty for a guest. */
  wentOut: DraftArchiveCopy[]
  /** How many YouTube channels its project has, for Post to YouTube (draft-panel.md). 0 for a guest. */
  youtubeChannels: number
  /** Thumbnails made for it, newest first. */
  thumbnails: ThumbnailRow[]
  /** Video files on its saved timeline still being got ready to scrub. */
  preparing: number
  /**
   * Whether a clip on its saved timeline was filmed in 4K, so it can be
   * exported at 4K and the This video card's Size line says so
   * (`workspace/docs/4k-export.md`).
   */
  footage4k: boolean
  /** Free up space deleted an original on its timeline: it exports at Good or Small only (free-up-space.md). */
  originalsDeleted: boolean
  /** Its AI spending. Null for a guest, who uses no AI. */
  spend: VideoSpend | null
  /** Its YouTube description as saved (youtube-description.md), "" for none. */
  description: string
  /** Its subtitle lines as saved (subtitles.md), for the Subtitles card's download. */
  subtitles: Subtitle[]
  /**
   * The saved timeline and what the Export popover needs, for the Content
   * tab, which has no editor open. Null when the editor asked.
   */
  saved: {
    timeline: ProjectTimeline
    frameRate: { picked: RenderFrameRate | null; footage: FootageFrameRate }
    footageSizes: { mediaId: string; bytesPerSecond: number | null }[]
    hasIntroOutro: boolean
  } | null
}

export type CarouselDraftDetails = {
  id: string
  projectId: string
  name: string
  format: CarouselFormat
  slides: number
  isTemplate: boolean
  updatedAt: string
  exports: DraftExports
  wentOut: DraftArchiveCopy[]
}

/** Where a draft stands, worked from its exports and its Archive copies. */
export type DraftStanding =
  | { kind: "not-exported" }
  | { kind: "exported"; at: string }
  | { kind: "posted"; networks: string[] }

export function draftStanding(exports: DraftExports, wentOut: DraftArchiveCopy[]): DraftStanding {
  const networks = [
    ...new Set(wentOut.flatMap((copy) => copy.posts.filter((post) => post.postedAt).map((post) => post.network))),
  ]
  if (networks.length) return { kind: "posted", networks }
  const ready = exports.ready
  if (ready) return { kind: "exported", at: ready.finished_at ?? ready.created_at }
  return { kind: "not-exported" }
}

/** "Instagram, TikTok and YouTube", from the networks' ids. */
export function networkNames(networks: string[]) {
  const names = networks.map((network) => NETWORK_NAMES[network as Network] ?? network)
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "")
}

/**
 * Where the draft stands in words, such as "Exported Dec 9, 2026, not posted",
 * or null before its first export: "Not exported yet" is not said (Tyler,
 * 3 Dec 2026: "remove this label"), because the Exports card says it.
 */
export function standingWords(exports: DraftExports, wentOut: DraftArchiveCopy[], guest: boolean): string | null {
  const standing = draftStanding(exports, wentOut)
  if (standing.kind === "posted") return `Posted to ${networkNames(standing.networks)}`
  // A guest is never told where it went out, so "not posted" would be a guess.
  if (standing.kind === "exported") return `Exported ${formatDate(standing.at)}${guest ? "" : ", not posted"}`
  return null
}

/** The same without its day, for the Video card, which has when it was edited beside it. */
export function shortStandingWords(exports: DraftExports, wentOut: DraftArchiveCopy[], guest: boolean): string | null {
  const standing = draftStanding(exports, wentOut)
  if (standing.kind === "posted") return `Posted to ${networkNames(standing.networks)}`
  if (standing.kind === "exported") return guest ? "Exported" : "Exported, not posted"
  return null
}

/**
 * The Archive copy of a video's newest export that Post to YouTube opens New
 * post with (Features/08 Part 6): in the video's own project, a video, fully
 * arrived, the one holding the newest export. Each shape keeps its own item,
 * so a video exported wide and tall has two, and the one exported last wins.
 */
export function youtubeCopy(wentOut: DraftArchiveCopy[], projectId: string): DraftArchiveCopy | null {
  const mine = wentOut.filter((copy) => copy.projectId === projectId && copy.kind === "video" && copy.status === "ready")
  return mine.sort((a, b) => b.exportedAt.localeCompare(a.exportedAt))[0] ?? null
}

/** Whether an Archive copy is still arriving, so the panel reads again until it is in. */
export function archiveCopyArriving(wentOut: DraftArchiveCopy[]): boolean {
  return wentOut.some((copy) => copy.status === "copying")
}

/** The newest export with a file, which What AI made, Chapters and Share link are about. */
export function newestReadyExport(exports: DraftExports): RenderJobSummary | null {
  return exports.ready
}

/** The sounds on a timeline, by name, in the order they play, each name once. The walk's own street sound laid over music is not one. */
export function timelineSounds(
  tracks: readonly { clips: readonly { id: string; kind: string; name: string; startMs: number; cover?: boolean }[] }[]
): { clipId: string; name: string; startMs: number }[] {
  const sounds = tracks
    .flatMap((track) => track.clips)
    .filter((clip) => clip.kind === "audio" && !clip.cover)
    .sort((a, b) => a.startMs - b.startMs)
  const seen = new Set<string>()
  const out: { clipId: string; name: string; startMs: number }[] = []
  for (const clip of sounds) {
    const name = clip.name.trim() || "Untitled sound"
    if (seen.has(name)) continue
    seen.add(name)
    out.push({ clipId: clip.id, name, startMs: clip.startMs })
  }
  return out
}

/**
 * The This video card's Size line: the biggest file the video can be exported
 * at. That is 4K, twice Best's width and height, when a clip was filmed in 4K,
 * and Best otherwise (Tyler, 6 Dec 2026, on a walk filmed in 4K: "why is the
 * size 1080p when the real size is 4k?"). A shape with no size is said as is.
 *
 * Once Free up space deleted an original, Good is the biggest, and the line
 * says why (free-up-space.md, Part 23).
 */
export function videoSizeText(aspect: string, footage4k: boolean, originalsDeleted = false) {
  const best = BEST_FRAME_SIZES[aspect as AspectRatio]
  if (!best) return aspect
  if (originalsDeleted) {
    // Good is two thirds of Best: 1280 × 720 wide, 720 × 1280 tall.
    return `${(best.width * 2) / 3} × ${(best.height * 2) / 3} · originals deleted`
  }
  const times = footage4k ? 2 : 1
  return `${best.width * times} × ${best.height * times}`
}
