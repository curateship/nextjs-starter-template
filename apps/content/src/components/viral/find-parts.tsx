import { FilmIcon, Loader2Icon } from "lucide-react"

import { When } from "@/components/content-app/when"
import { Chip, type MainCell } from "@/components/crm/crm-table"
import { NoneCell } from "@/components/shared/table-cells"
import type { ListColumn } from "@/components/shared/three-panel/records-list"
import { Badge } from "@/components/ui/badge"
import { CoverImage } from "@/components/viral/cover-image"
import { OutlierBadge } from "@/components/viral/outlier-badge"
import { RisingBadge } from "@/components/viral/rising-badge"
import { ViralScoreCell } from "@/components/viral/viral-score-cell"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"
import {
  creatorPlatformLabels,
  formatCount,
  formatDuration,
  isSavedVideoWorking,
  savedVideoStatusLabels,
  type SavedVideoStatus,
} from "@/lib/viral/creators"
import { isRising } from "@/lib/viral/rising"
import { outlierBadge, type ViralVideo } from "@/lib/viral/viral"
import type { ViralCardSize, ViralSort } from "@/lib/viral/viral-view"

/**
 * How a find is drawn on IG Keyword Tracker's Found videos
 * (`workspace/docs/ig-research.md`), as a row and as a card. The list itself
 * is the shared one. Opening a find only plays it on the right: nothing is
 * downloaded and nothing is spent.
 */

/** A find as the shared list takes it: its key is its id. */
export type Find = ViralVideo & { id: string }

/** The narrowest a card gets at each Card size. */
export const FIND_CARD_WIDTH: Record<ViralCardSize, string> = { small: "7.5rem", medium: "10rem", large: "13.75rem" }

/** New until this person opens it (Tyler, 4 Nov 2026: "Opening that video"). */
const showsNew = (video: ViralVideo) => video.isNew && !video.seen

/** Who posted it: their @handle. */
export const findCreator = (video: ViralVideo) => video.channelName || creatorPlatformLabels[video.platform]

/** True while the video is being downloaded or watched by the AI. */
const isProcessing = (video: ViralVideo) => video.savedStatus !== null && isSavedVideoWorking(video.savedStatus as SavedVideoStatus)

/** The small cover at the start of a row. */
export function FindThumb({ video }: { video: ViralVideo }) {
  return (
    <span className="size-7 shrink-0 overflow-hidden rounded-md bg-muted">
      <CoverImage
        src={video.thumbnailUrl}
        className="size-full object-cover"
        fallback={
          <span className="grid size-full place-items-center">
            <FilmIcon className="size-3.5 text-muted-foreground" />
          </span>
        }
      />
    </span>
  )
}

/** A find's row: its cover and title, New until it is opened, and under it where saving it has got to, in amber while it moves. */
export const findCell = (video: ViralVideo): Omit<React.ComponentProps<typeof MainCell>, "oneLine"> => ({
  name: video.title,
  lead: <FindThumb video={video} />,
  line: isProcessing(video) ? (
    <span data-processing className="flex min-w-0 items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
      <Loader2Icon className="size-3.5 animate-spin" />
      {savedVideoStatusLabels[video.savedStatus as SavedVideoStatus]}…
    </span>
  ) : video.savedStatus ? (
    <span className={cn(video.savedStatus === "failed" && "text-destructive")}>{savedVideoStatusLabels[video.savedStatus as SavedVideoStatus] ?? video.savedStatus}</span>
  ) : undefined,
  children: (
    <>
      {showsNew(video) ? <Chip className="shrink-0">New</Chip> : null}
      {video.source === "link" ? (
        <Chip className="shrink-0" muted>
          Pasted
        </Chip>
      ) : null}
    </>
  ),
})

/**
 * The columns after the title, each coming in once there is room for every one
 * before it. Outlier shows only while a find has one: a column of nothing took
 * the room the titles needed (polish batch 4, 28 Nov 2026).
 */
export function findColumns(videos: readonly ViralVideo[]): ListColumn<Find, ViralSort>[] {
  const outliers = videos.some((video) => outlierBadge(video.outlier) !== null)
  return [
    { key: "creator", label: "Creator", className: "hidden md:hidden @lg:table-cell", cellClassName: "max-w-36 truncate @2xl:max-w-48", cell: findCreator },
    // Score shows at every width, a phone's too, beside the title (polish batch 6, 28 Nov 2026).
    { key: "score", label: "Score", cell: (video) => <ViralScoreCell score={video.score} /> },
    { key: "rising", label: "Rising", className: "hidden md:hidden @xl:table-cell", cell: (video) => <RisingBadge growth={video.growth} /> },
    { key: "views", label: "Views", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (video) => (video.views === null ? <NoneCell /> : formatCount(video.views)) },
    ...(outliers
      ? [{ key: "outlier" as const, label: "Outlier", className: "hidden md:hidden @3xl:table-cell", cell: (video: Find) => <OutlierBadge outlier={video.outlier} /> }]
      : []),
    { key: "topic", label: "Fits", className: "hidden md:hidden @4xl:table-cell", cellClassName: "tabular-nums", cell: (video) => video.topicMatch ?? <NoneCell /> },
    {
      key: "views_per_day",
      label: "Views a day",
      className: "hidden md:hidden @5xl:table-cell",
      cellClassName: "tabular-nums",
      cell: (video) => (video.score.viewsPerDay === null ? <NoneCell /> : formatCount(video.score.viewsPerDay)),
    },
    { key: "newest", label: "Posted", className: "hidden md:hidden @6xl:table-cell", cell: (video) => (video.postedAt ? <When at={video.postedAt} /> : <NoneCell />) },
    { key: "length", label: "Length", className: "hidden md:hidden @7xl:table-cell", cellClassName: "tabular-nums", cell: (video) => formatDuration(video.durationSeconds) || <NoneCell /> },
  ]
}

/** A find's card: its cover, then its title, who posted it, its views and where saving it has got to. */
export function FindCard({ video }: { video: ViralVideo }) {
  const saved = video.savedStatus as SavedVideoStatus | null
  return (
    <>
      <Cover video={video} />
      <span className="grid gap-1">
        <span className={cn("line-clamp-2 text-sm leading-snug font-medium wrap-anywhere", video.seen && "font-normal text-muted-foreground")}>{video.title}</span>
        <span className="truncate text-xs text-muted-foreground">{findCreator(video)}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums">
          {video.views === null ? null : <span>{formatCount(video.views)} views</span>}
          {video.postedAt ? <When at={video.postedAt} /> : null}
        </span>
        {video.source === "link" || (saved && !isSavedVideoWorking(saved)) ? (
          <span className="flex flex-wrap gap-1">
            {video.source === "link" ? <Badge variant="outline">Pasted</Badge> : null}
            {saved && !isSavedVideoWorking(saved) ? <Badge variant={saved === "failed" ? "destructive" : "outline"}>{savedVideoStatusLabels[saved] ?? saved}</Badge> : null}
          </span>
        ) : null}
      </span>
    </>
  )
}

/**
 * The still at the top of a card: upright for a reel, 4:5 for a carousel, as
 * Instagram draws them. While the video is saved or watched by the AI an amber
 * line over its foot says so, so it is plain which one is working after
 * somebody clicks another.
 */
function Cover({ video }: { video: ViralVideo }) {
  // A reel's length, or how many slides a carousel has, on the cover's corner.
  const length = video.kind === "carousel" ? (video.slides.length ? `${video.slides.length} ${plural(video.slides.length, "slide")}` : "") : formatDuration(video.durationSeconds)
  return (
    <span className={cn("relative block overflow-hidden rounded-lg bg-muted", video.kind === "carousel" ? "aspect-[4/5]" : "aspect-[9/16]", isProcessing(video) && "ring-2 ring-amber-400")}>
      <CoverImage
        src={video.thumbnailUrl ?? video.slides[0] ?? null}
        className="size-full object-cover"
        fallback={
          <span className="grid size-full place-items-center">
            <FilmIcon className="size-6 text-muted-foreground" />
          </span>
        }
      />
      <span className="absolute inset-x-0 bottom-0 grid">
        <span className="flex items-end justify-between gap-1 p-1">
          <span className="grid justify-items-start gap-1">
            {showsNew(video) ? <Badge>New</Badge> : null}
            {isRising(video.growth) ? <RisingBadge growth={video.growth} /> : null}
            <span className="rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">{video.score.score}</span>
          </span>
          {length ? <span className="rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">{length}</span> : null}
        </span>
        {isProcessing(video) ? (
          <span role="status" data-processing className="flex items-center gap-1.5 bg-amber-100 px-2 py-1 text-xs font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100">
            <Loader2Icon className="size-3.5 shrink-0 animate-spin" />
            {savedVideoStatusLabels[video.savedStatus as SavedVideoStatus]}…
          </span>
        ) : null}
      </span>
    </span>
  )
}
