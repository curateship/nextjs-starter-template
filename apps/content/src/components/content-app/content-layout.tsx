import * as React from "react"
import { ClapperboardIcon, GalleryHorizontalIcon, GridIcon, ImageIcon, ListIcon, MapIcon } from "lucide-react"

import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { CoverImage } from "@/components/viral/cover-image"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DashboardToolbarButton,
  dashboardToolbarButtonActiveClassName,
  dashboardToolbarButtonGroupClassName,
  dashboardToolbarButtonGroupItemClassName,
} from "@/components/shared/dashboard-toolbar"
import type { ArchivedFiles } from "@/lib/video/archived-videos"
import { VIDEO_STATUS_LABELS, type VideoStatus } from "@/lib/video/project-videos"
import { STATUS_CHIP_COLOURS } from "@/lib/video/status-chip-colours"
import { cardMaxWidth, cardPictureSize } from "@/lib/content-app/card-shape"
import { plural } from "@/lib/format/plural"
import { focusRing } from "@/lib/layout/focus-ring"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { cn } from "@/lib/utils"
import type { CarouselFormat, CarouselSlide } from "@/lib/video/carousel-schema"
import { videoLength } from "@/lib/video/timeline-utils"
import type { ThumbnailDesign } from "@/lib/video/thumbnails"
import type { ProjectParts } from "@/server/content-app/projects"
import { ThumbnailFill } from "@/components/video-thumbnails/thumbnail-fill"

/**
 * How Content shows its lists, as a grid of cards or as a table (Tyler,
 * 27 Nov 2026: "Shouldnt there be 2 icon for list and grid ?"). One choice
 * for All content, its kinds and Drafts, so moving between them, or back from
 * the editor, keeps the same look. This browser remembers it, as the Media
 * page's own is; a grid to begin with.
 */
export const CONTENT_LAYOUTS = ["grid", "list"] as const
export type ContentLayout = (typeof CONTENT_LAYOUTS)[number]

const CONTENT_LAYOUT_KEY = "content-layout"

export function useContentLayout(key = CONTENT_LAYOUT_KEY, start: ContentLayout = "grid"): [ContentLayout, (next: ContentLayout) => void] {
  const [layout, setLayout] = useRememberedChoice<ContentLayout>(key, start, CONTENT_LAYOUTS)
  return [layout, setLayout]
}

/**
 * The two icons, Grid and List, after Filter in a list's header, drawn as the
 * Media page's switch is. A header narrower than 32rem, as on a phone, leaves
 * them out, so its dropdowns and buttons keep their line; the look last picked
 * still holds there.
 */
export function ContentLayoutSwitch({
  layout,
  onChange,
  map,
}: {
  layout: ContentLayout
  onChange: (next: ContentLayout) => void
  /**
   * A third icon, Map, on a project's Content list once one of its walks has
   * a route (route-map.md). While the map shows, Grid or List puts the list back.
   */
  map?: { shown: boolean; onShow: (shown: boolean) => void }
}) {
  const mapShown = Boolean(map?.shown)
  return (
    <div className={cn(dashboardToolbarButtonGroupClassName, "shrink-0 border-zinc-200/60 bg-background @max-lg:hidden dark:border-zinc-700/60")}>
      {CONTENT_LAYOUTS.map((each) => {
        const on = layout === each && !mapShown
        return (
          <DashboardToolbarButton
            key={each}
            type="button"
            variant={on ? "default" : "ghost"}
            className={cn(dashboardToolbarButtonGroupItemClassName, on && dashboardToolbarButtonActiveClassName)}
            onClick={() => {
              map?.onShow(false)
              onChange(each)
            }}
            aria-label={each === "grid" ? "Show as a grid" : "Show as a list"}
            aria-pressed={on}
          >
            {each === "grid" ? <GridIcon className="size-4" /> : <ListIcon className="size-4" />}
          </DashboardToolbarButton>
        )
      })}
      {map ? (
        <DashboardToolbarButton
          type="button"
          variant={mapShown ? "default" : "ghost"}
          className={cn(dashboardToolbarButtonGroupItemClassName, mapShown && dashboardToolbarButtonActiveClassName)}
          onClick={() => map.onShow(true)}
          aria-label="Show the walks on a map"
          aria-pressed={mapShown}
        >
          <MapIcon className="size-4" />
        </DashboardToolbarButton>
      ) : null}
    </div>
  )
}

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
 * A draft's card in a grid: its picture and length, its name on up to two
 * lines, and its last edit. It opens its editor on the whole screen. A video's
 * picture is its main thumbnail, else its first clip's frame
 * (`project-thumbnails.md`); a carousel's is its first slide's first picture,
 * or the first slide itself drawn small when it has words and no picture.
 * With none, the kind's icon shows. With Select on, a press ticks it. A
 * right-click opens its own menu when it has one.
 *
 * A click on the card already picked opens its editor, as a List row does
 * (Tyler, 8 Dec 2026: "clicking on a item thats alreacy selected should open
 * the link"; `enter-on-double-click.tsx`). The second click of a double click
 * is left to the double click, and a double click on the picked card, whose
 * first click has already gone in, does not go in again.
 */
export function DraftCard({
  draft,
  open = false,
  onOpen,
  onEnter,
  tick,
  onRightClick,
}: {
  draft: ContentDraft
  /** Shown on the right, picked with one click. */
  open?: boolean
  /** One click: show it on the right. */
  onOpen: () => void
  /** A double click: its editor (Tyler, 28 Nov 2026: "double click goes to the editor"). */
  onEnter?: () => void
  tick?: { ticked: boolean; onToggle: () => void } | null
  onRightClick?: (x: number, y: number) => void
}) {
  const Icon = DRAFT_ICONS[draft.kind]
  const size = cardPictureSize(draftShape(draft))
  // Whether the first click of the click under way went in.
  const wentIn = React.useRef(false)
  return (
    <div
      className={cn(SHAPED_CARD, open ? "bg-accent" : "hover:bg-accent/60", tick?.ticked && "bg-accent/60")}
      style={{ width: shapedCardWidth(size.width), maxWidth: cardMaxWidth(draftShape(draft)) }}
      onContextMenu={(event) => {
        if (!onRightClick) return
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      <button
        type="button"
        className={cn(SHRINKING_COLUMN, "gap-1.5 rounded-md text-left select-none", focusRing)}
        aria-pressed={open}
        onClick={(event) => {
          if (tick) return tick.onToggle()
          // The second click of a double click: the double click decides.
          if (event.detail > 1) return
          wentIn.current = open && !!onEnter
          if (wentIn.current) onEnter?.()
          else onOpen()
        }}
        onDoubleClick={
          tick
            ? undefined
            : () => {
                if (wentIn.current) return
                onEnter?.()
              }
        }
      >
        <span className="relative flex items-center justify-center overflow-hidden rounded-md bg-muted" style={size}>
          <DraftPicture draft={draft} iconClassName="size-6" />
          <span className={CARD_TOP}>
            {tick ? <span /> : <span className={cn(CARD_BADGE, STATUS_CHIP_COLOURS[draft.status])}>{VIDEO_STATUS_LABELS[draft.status]}</span>}
            <span className={CARD_BADGE}>
              <Icon className="size-3" />
              {draftMeasure(draft)}
            </span>
          </span>
          <CardCaption name={draft.name} />
        </span>
      </button>
      {tick ? (
        <Checkbox className="absolute top-2.5 left-2.5 bg-background" checked={tick.ticked} onCheckedChange={tick.onToggle} aria-label={`Select ${draft.name}`} />
      ) : null}
    </div>
  )
}

/**
 * The row along a card picture's top: its status, Draft, Exported, Posted or Archived,
 * on the left (Tyler, 16 Dec 2026: "put status here"), and its length or size
 * on the right. On a narrow upright card the two don't fit side by side, so
 * the length wraps under the status instead of covering it. Select's tick
 * takes the status's corner while it is on. The status is in the editor's
 * chip colours, Draft yellow, Exported green, Posted grey (Polish/15 Part 14), Archived blue.
 */
export const CARD_TOP = "absolute inset-x-1 top-1 z-10 flex flex-wrap items-start justify-between gap-1"

/** One badge of `CARD_TOP`. */
export const CARD_BADGE = "flex items-center gap-1 rounded bg-background/85 px-1.5 py-0.5 text-[11px]"

/**
 * A card's name and line on the bottom of its picture, white on a black
 * gradient so they read on any picture, light or dark theme (Tyler, 16 Dec
 * 2026: "put the text on the bottom of the image with black gradient"). A
 * draft's card has its name alone (Tyler, 16 Dec 2026, of "Edited Nov 28,
 * 2026": "remove this edited time"); an upload's adds its language and views.
 */
export function CardCaption({ name, line = "" }: { name: string; line?: string }) {
  return (
    <span className="absolute inset-x-0 bottom-0 z-10 grid gap-0.5 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-2 pt-8 pb-2 text-left text-white">
      <span className={CARD_NAME}>{name}</span>
      {line ? <span className="line-clamp-2 text-xs text-white/80">{line}</span> : null}
    </span>
  )
}

/**
 * A card's name: up to two lines before "…", so names that start alike can be
 * told apart. A one-line name takes one line, with the line under it right
 * below (Tyler, 5 Dec 2026, of the empty second line: "remove this gap here").
 */
export const CARD_NAME = "line-clamp-2 text-sm font-medium break-words"

/** The cards' grid, the Archive's own sizes. */
export const CARD_GRID = "grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3"

/**
 * Content's cards in a row that wraps, each one height and as wide as its
 * item's shape (`card-shape.ts`; Tyler, 28 Nov 2026: "fixed height and
 * relative width for the items so that we can identify vertical, horizontal
 * or square better").
 */
export const SHAPED_GRID = "flex flex-wrap items-start gap-3"

/**
 * A card of `SHAPED_GRID`: its picture, name and line, with the padding its
 * hover shows in. Its one column may shrink below the picture's full width
 * (`minmax(0,1fr)`), so on a phone the picture's `maxWidth: 100%` narrows it
 * to the row and its shape keeps the height in step. A plain grid column grew
 * to the picture's full 526px instead and ran 163px past a 390 screen.
 */
export const SHAPED_CARD = "group relative grid max-w-full grid-cols-[minmax(0,1fr)] gap-1.5 rounded-lg p-1.5"

/** The column of `SHAPED_GRID` rows, and a card's own button, which must narrow with the screen too. */
export const SHRINKING_COLUMN = "grid grid-cols-[minmax(0,1fr)]"

/** A shaped card's width: its picture's, plus the 0.375rem padding on each side. */
export function shapedCardWidth(pictureWidth: string) {
  return `calc(${pictureWidth} + 0.75rem)`
}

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
