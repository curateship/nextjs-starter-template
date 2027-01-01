import * as React from "react"
import { EyeIcon } from "lucide-react"

import { LoadingRow } from "@/components/ui/loading-row"
import { listTimeText } from "@/lib/content-app/list-time"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ThumbnailPreview } from "@/components/video-thumbnails/thumbnail-layer"
import { useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { loadTrackedFeed, type FeedVideo } from "@/lib/api/video/thumbnails"
import { shortCount } from "@/lib/social/x/wording"
import type { ThumbnailDesign, ThumbnailShape } from "@/lib/video/thumbnails"
import { cn } from "@/lib/utils"

/**
 * "Preview" in the editor's top bar while the Thumbnail section is open
 * (Tyler, 3 Nov 2026): a dropdown showing the open thumbnail at the sizes
 * YouTube shows it, beside its title (part 8). It sits left of Share.
 */
export function ThumbnailPreviewButton() {
  const { open, design } = useThumbnails()
  const [shownOpen, setShownOpen] = React.useState(false)
  // The tracked channels' videos, read each time Preview opens, for the open thumbnail.
  const [feed, setFeed] = React.useState<{ id: string; videos: FeedVideo[] | null } | null>(null)
  const openId = open?.id
  React.useEffect(() => {
    if (!shownOpen || !openId) return
    let live = true
    loadTrackedFeed(openId)
      .then((videos) => live && setFeed({ id: openId, videos }))
      // Without the feed, Preview still shows the thumbnail alone.
      .catch(() => live && setFeed({ id: openId, videos: [] }))
    return () => {
      live = false
    }
  }, [openId, shownOpen])
  if (!open || !design) return null
  const shown = { ...design, shape: open.shape }
  const videos = feed?.id === open.id ? feed.videos : null
  return (
    <Popover
      open={shownOpen}
      onOpenChange={(next) => {
        setShownOpen(next)
        // "Reading…" until this opening's read comes back.
        if (next) setFeed({ id: open.id, videos: null })
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="outline">
          <EyeIcon />
          {/* On a phone the icon alone, so the project's name keeps some room beside Add and Download. */}
          <span className="max-sm:sr-only">Preview</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto max-w-[calc(100vw-2rem)] p-0">
        <ScrollArea viewportClassName="max-h-[min(80vh,40rem)]">
          <div className="grid gap-6 p-4">
            <HomeFeed design={shown} title={open.title} videos={videos} />
            <YouTubeSizes design={shown} title={open.title} />
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}

/**
 * The thumbnail at the sizes YouTube shows it, beside its title (part 8).
 * These widths are a first guess and have not been measured on youtube.com
 * yet (thumbnails.md says so). YouTube also changes them with the window.
 */
const YOUTUBE_SIZES: Record<ThumbnailShape, { label: string; width: number }[]> = {
  wide: [
    { label: "Home feed", width: 360 },
    { label: "Phone", width: 320 },
    { label: "Up next", width: 168 },
  ],
  tall: [
    { label: "Shorts shelf", width: 180 },
    { label: "Phone", width: 120 },
  ],
}

/**
 * Home feed among the channels the project tracks (Preview among tracked
 * channels): the thumbnail second in a grid of their newest videos, each with
 * its title, channel, views and age. With none tracked, a line says how to
 * get it (Tyler, 9 Dec 2026: "Thumbnail alone, as today").
 */
function HomeFeed({ design, title, videos }: { design: ThumbnailDesign; title: string | null; videos: FeedVideo[] | null }) {
  const tall = design.shape === "tall"
  const width = tall ? 150 : 220
  if (videos === null) return <LoadingRow label="Reading your tracked channels" />
  if (!videos.length) {
    return (
      <p className="max-w-md text-sm text-muted-foreground">
        Track channels for this project in YT Channel Tracker to see this thumbnail among their newest videos here.
      </p>
    )
  }
  const cards: ({ kind: "mine" } | { kind: "theirs"; video: FeedVideo })[] = videos.map((video) => ({ kind: "theirs", video }))
  cards.splice(Math.min(1, cards.length), 0, { kind: "mine" })
  return (
    <section aria-label="Among your tracked channels" className="grid gap-2">
      <h3 className="text-xs font-medium text-muted-foreground">Home feed, among your tracked channels</h3>
      <div className="grid gap-x-3 gap-y-4" style={{ gridTemplateColumns: `repeat(auto-fill, ${width}px)`, width: `min(${tall ? 4 * 150 + 36 : 3 * 220 + 24}px, calc(100vw - 4rem))` }}>
        {cards.map((card) =>
          card.kind === "mine" ? (
            <figure key="mine" data-feed-mine className="grid gap-1.5" style={{ width }}>
              <div className="overflow-hidden rounded-lg ring-2 ring-[var(--acc)] ring-offset-2 ring-offset-background">
                <ThumbnailPreview design={design} width={width} filterKey="yt-feed" />
              </div>
              <figcaption className="grid gap-0.5">
                <span className={cn("line-clamp-2 text-sm font-medium", !title && "text-muted-foreground")}>{title || "Pick a title under Add"}</span>
                <span className="text-xs text-muted-foreground">Your channel</span>
              </figcaption>
            </figure>
          ) : (
            <figure key={card.video.id} className="grid gap-1.5" style={{ width }}>
              <div className="overflow-hidden rounded-lg bg-muted" style={{ aspectRatio: tall ? "9 / 16" : "16 / 9" }}>
                <img src={card.video.pictureUrl} alt="" loading="lazy" className="size-full object-cover" />
              </div>
              <figcaption className="grid gap-0.5">
                <span className="line-clamp-2 text-sm font-medium">{card.video.title}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {card.video.channel} · {shortCount(card.video.views)} views · {listTimeText(card.video.postedAt)}
                </span>
              </figcaption>
            </figure>
          )
        )}
      </div>
    </section>
  )
}

function YouTubeSizes({ design, title }: { design: ThumbnailDesign; title: string | null }) {
  return (
    <section aria-label="How it looks on YouTube" className="grid gap-2">
      <h3 className="text-xs font-medium text-muted-foreground">How it looks on YouTube</h3>
      <div className="flex flex-wrap items-start gap-4">
        {YOUTUBE_SIZES[design.shape].map((size) => (
          <figure key={size.label} className="grid gap-1.5" style={{ width: size.width }}>
            <div className="overflow-hidden rounded-lg">
              <ThumbnailPreview design={design} width={size.width} filterKey={`yt-${size.label}`} />
            </div>
            <figcaption className="grid gap-0.5">
              <span className={cn("line-clamp-2 text-sm font-medium", !title && "text-muted-foreground")}>
                {title || "Pick a title under Add"}
              </span>
              <span className="text-xs text-muted-foreground">{size.label} · Your channel</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}
