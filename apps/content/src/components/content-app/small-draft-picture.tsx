import { ImageIcon, type LucideIcon } from "lucide-react"

import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { CoverImage } from "@/components/viral/cover-image"
import { ThumbnailPreview } from "@/components/video-thumbnails/thumbnail-layer"
import type { DraftPicture } from "@/lib/content-app/editors"
import { cn } from "@/lib/utils"

/**
 * A thin line drawn over a small picture's edge, so a black thumbnail still
 * shows where it ends on a dark panel (Polish/07 Part 22). It is a picture's
 * outline, not a divider, so it keeps its own shade in light and dark.
 */
export const PICTURE_EDGE =
  "relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-foreground/20 after:ring-inset"

/**
 * A draft's picture drawn small in a list row (`editors-block.md`): its
 * picture, else a thumbnail's design, else a carousel's first slide, else the
 * kind's icon, in a 16:9 box `width` wide. A thumbnail's design takes its own
 * shape instead, as its card does.
 */
export function SmallDraftPicture({
  id,
  picture,
  width,
  icon: Icon = ImageIcon,
}: {
  id: string
  picture: DraftPicture
  width: number
  icon?: LucideIcon
}) {
  const icon = <Icon className="size-3.5 text-muted-foreground" />
  if (!picture.url && picture.design) {
    return (
      <span aria-hidden className={cn("flex shrink-0 overflow-hidden rounded-sm bg-muted", PICTURE_EDGE)}>
        <ThumbnailPreview
          design={picture.design}
          width={picture.design.shape === "wide" ? width : Math.round((width * 9) / 16)}
          filterKey={`small-${id}`}
        />
      </span>
    )
  }
  return (
    <span
      aria-hidden
      className={cn("flex aspect-video shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted", PICTURE_EDGE)}
      style={{ width }}
    >
      {picture.url ? (
        <CoverImage src={picture.url} className="size-full object-cover" fallback={icon} />
      ) : picture.cover ? (
        <span className="h-full" style={{ aspectRatio: picture.cover.format.replace(":", " / ") }}>
          <StaticSlidePreview slide={picture.cover.slide} format={picture.cover.format} index={0} count={picture.cover.count} />
        </span>
      ) : (
        icon
      )}
    </span>
  )
}
