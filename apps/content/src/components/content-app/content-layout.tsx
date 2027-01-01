import { ClapperboardIcon, GalleryHorizontalIcon, ImageIcon } from "lucide-react"

import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { CoverImage } from "@/components/viral/cover-image"
import type { ArchivedFiles } from "@/lib/video/archived-videos"
import type { VideoStatus } from "@/lib/video/project-videos"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"
import type { CarouselFormat, CarouselSlide } from "@/lib/video/carousel-schema"
import { videoLength } from "@/lib/video/timeline-utils"
import type { ThumbnailDesign } from "@/lib/video/thumbnails"
import type { ProjectParts } from "@/server/content-app/projects"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"

/**
 * One of the project's drafts, as All content, Videos, Carousels and Status
 * Draft show them: a video still in the video editor, a carousel still in
 * the carousel editor (Tyler, 27 Nov 2026: "Merge Carousels into projects"),
 * or a thumbnail in the Thumbnail editor (Tyler, 3 Dec 2026, "Yes, list them
 * there"; `thumbnails.md`).
 */
export type ContentDraft =
  | {
      kind: "video"
      id: string
      name: string
      /** Draft, Exported, Posted or Archived, as the editor's Videos list says it (content-status.md). */
      status: VideoStatus
      /** How its files stand once it is Archived (archived-videos.md); null on any other video. */
      archivedFiles: ArchivedFiles | null
      durationMs: number
      updatedAt: string
      thumbnailUrl: string | null
      /** The thumbnail made for it, shown in place of `thumbnailUrl`: the starred one, else the newest. */
      thumbnail: { pictureUrl: string | null; design: ThumbnailDesign } | null
      /** The Flow run that saved it here: its card says "From <flow>" and its right panel opens the run. */
      fromRun: { runId: string; flowName: string } | null
      /** Its shape, "9:16" and the like, which its card is drawn in. */
      aspect: string
    }
  | {
      kind: "carousel"
      id: string
      name: string
      status: VideoStatus
      slides: number
      updatedAt: string
      thumbnailUrl: string | null
      isTemplate: boolean
      /** The first slide and its shape, drawn on the card when it has no picture. */
      cover: { slide: CarouselSlide; format: CarouselFormat } | null
      /** Its shape, which its card is drawn in. */
      format: CarouselFormat
    }
  | {
      kind: "thumbnail"
      id: string
      name: string
      /** Always Draft: a thumbnail has no export of its own. */
      status: "draft"
      updatedAt: string
      /** Its drawn picture, once it has one. */
      thumbnailUrl: string | null
      shape: "wide" | "tall"
      /** The video it is for, by name, or null for none. */
      forVideo: string | null
      /** Its layers, drawn on its card while it has no picture. */
      design: ThumbnailDesign
    }

/**
 * A project's videos and carousels still in their editors, and its
 * thumbnails, as drafts of the kinds asked for, the hidden left out. Content
 * lists them, and the Editors block draws the picked one's right panel from
 * them (`workspace/docs/draft-panel.md`).
 */
export function projectDrafts(parts: ProjectParts, kinds: readonly ContentDraft["kind"][]): ContentDraft[] {
  return [
    ...(kinds.includes("video")
      ? parts.videos
          .filter((video) => !video.archived)
          .map((video) => ({
            kind: "video" as const,
            id: video.id,
            name: video.name,
            status: video.status,
            archivedFiles: video.archivedFiles,
            durationMs: video.durationMs,
            updatedAt: video.updatedAt,
            thumbnailUrl: video.thumbnailUrl,
            thumbnail: video.thumbnail,
            fromRun: video.fromRun,
            aspect: video.aspect,
          }))
      : []),
    ...(kinds.includes("carousel")
      ? parts.carousels
          .filter((carousel) => !carousel.archived)
          .map((carousel) => ({
            kind: "carousel" as const,
            id: carousel.id,
            name: carousel.name,
            status: carousel.status,
            slides: carousel.slides,
            updatedAt: carousel.updatedAt,
            thumbnailUrl: carousel.thumbnailUrl,
            isTemplate: carousel.isTemplate,
            cover: carousel.cover,
            format: carousel.format,
          }))
      : []),
    ...(kinds.includes("thumbnail")
      ? parts.thumbnails.map((thumbnail) => ({
          kind: "thumbnail" as const,
          id: thumbnail.id,
          name: thumbnail.name,
          status: "draft" as const,
          updatedAt: thumbnail.updatedAt,
          thumbnailUrl: thumbnail.pictureUrl,
          shape: thumbnail.shape,
          forVideo: thumbnail.forVideo,
          design: thumbnail.design,
        }))
      : []),
  ]
}

/** A draft's length: a video's "0:42" ("Empty" with no clips), a carousel's "7 slides", a thumbnail's "Wide". */
export function draftMeasure(draft: ContentDraft) {
  if (draft.kind === "video") return videoLength(draft.durationMs)
  if (draft.kind === "thumbnail") return draft.shape === "wide" ? "Wide" : "Tall"
  return `${draft.slides} ${plural(draft.slides, "slide")}`
}

/** The clapperboard for a video, the slides for a carousel, a picture for a thumbnail. */
export const DRAFT_ICONS = { video: ClapperboardIcon, carousel: GalleryHorizontalIcon, thumbnail: ImageIcon } as const

/** A draft's kind, as its row says it. */
export const DRAFT_KIND_LABELS = { video: "Video", carousel: "Carousel", thumbnail: "Thumbnail" } as const

/**
 * A card's name: up to two lines before "…", so names that start alike can be
 * told apart. A one-line name takes one line, with the line under it right
 * below (Tyler, 5 Dec 2026, of the empty second line: "remove this gap here").
 */
export const CARD_NAME = "line-clamp-2 text-sm font-medium break-words"

/** A draft's shape: a video's own, a carousel's format, a thumbnail's 16:9 or 9:16. */
export function draftShape(draft: ContentDraft) {
  if (draft.kind === "thumbnail") return draft.shape === "wide" ? "16:9" : "9:16"
  return draft.kind === "video" ? draft.aspect : draft.format
}

/**
 * A draft's picture: its thumbnail, or a carousel's first slide drawn to fit,
 * or the kind's icon. Fills the box it is put in.
 */
export function DraftPicture({ draft, iconClassName }: { draft: ContentDraft; iconClassName: string }) {
  const Icon = DRAFT_ICONS[draft.kind]
  // A video's own thumbnail takes the place of its first clip's picture (Tyler, 5 Dec 2026, of the Content
  // cards: "this has to change too"), as in its right panel.
  if (draft.kind === "video" && draft.thumbnail) {
    return draft.thumbnail.pictureUrl ? (
      <CoverImage src={draft.thumbnail.pictureUrl} className="size-full object-cover" fallback={<Icon className={cn(iconClassName, "text-muted-foreground")} />} />
    ) : (
      <ThumbnailFill design={draft.thumbnail.design} filterKey={`draft-made-${draft.id}`} />
    )
  }
  // A thumbnail that will not load gives way to the kind's icon, as an Archive card's does.
  if (draft.thumbnailUrl) {
    return <CoverImage src={draft.thumbnailUrl} className="size-full object-cover" fallback={<Icon className={cn(iconClassName, "text-muted-foreground")} />} />
  }
  if (draft.kind === "thumbnail") return <ThumbnailFill design={draft.design} filterKey={`draft-${draft.id}`} />
  if (draft.kind === "carousel" && draft.cover) {
    return (
      <span className="flex h-full w-auto items-center justify-center" aria-hidden="true">
        <span className="h-full" style={{ aspectRatio: draft.cover.format.replace(":", " / ") }}>
          <StaticSlidePreview slide={draft.cover.slide} format={draft.cover.format} index={0} count={draft.slides} />
        </span>
      </span>
    )
  }
  return <Icon className={cn(iconClassName, "text-muted-foreground")} />
}
