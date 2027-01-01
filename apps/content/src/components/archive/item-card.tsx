import { FilmIcon, GalleryHorizontalIcon, ImageIcon, Loader2Icon, type LucideIcon } from "lucide-react"

import { CardPicture, CardWords } from "@/components/content-app/content-grid"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { CoverImage } from "@/components/viral/cover-image"
import type { ArchiveCard } from "@/lib/api/archive/items"
import { fileSizeText, type ArchiveItemKind } from "@/lib/archive/items"
import { plural } from "@/lib/format/plural"
import { archiveItemStatus, CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"
import { formatClock } from "@/lib/video/timeline-utils"

export const ITEM_ICONS: Record<ArchiveItemKind, LucideIcon> = { video: FilmIcon, carousel: GalleryHorizontalIcon, picture: ImageIcon }

/** "0:42", "12 slides" or the image's size. */
export function itemMeasure(item: ArchiveCard): string {
  if (item.kind === "carousel") return `${item.slides} ${plural(item.slides, "slide", "slides")}`
  if (item.kind === "video" && item.durationMs) return formatClock(item.durationMs)
  return fileSizeText(item.fileSize)
}

/** What an upload's card shows, laid out as a draft's is (`draft-card-face.tsx`). `saysStatus`: its heading is its Video project, so the line under its name says its status. */
export function ItemCardFace({ item, saysStatus }: { item: ArchiveCard; saysStatus: boolean }) {
  const Icon = ITEM_ICONS[item.kind]
  return (
    <>
      <CardPicture
        shape={item.aspect || null}
        corner={
          <>
            {/* A video's length says what it is; slides and an image's size say it with their icon. */}
            {item.kind === "video" ? null : <Icon className="size-3" />}
            {itemMeasure(item)}
          </>
        }
        over={
          item.status === "copying" ? (
            <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-background/70 text-xs">
              <Loader2Icon className="size-3.5 animate-spin" />
              Arriving…
            </span>
          ) : null
        }
      >
        {/* One that will not load shows the kind's icon, not the browser's broken-picture mark (polish batch 7, 30 Nov 2026). */}
        <CoverImage
          src={item.coverUrl}
          // One with no shape saved is shown whole, not cropped to the box.
          className={item.aspect ? "size-full object-cover" : "size-full object-contain"}
          fallback={<Icon className="size-6 text-muted-foreground" />}
        />
      </CardPicture>
      <CardWords
        name={item.title || "Untitled"}
        mark={item.pinned ? <PinnedMark className="mt-0.5" /> : null}
        line={[saysStatus ? CONTENT_STATUS_LABELS[archiveItemStatus(item)] : "", item.language, item.views ? `${item.views.toLocaleString()} views` : ""].filter(Boolean).join(" · ")}
      />
    </>
  )
}
