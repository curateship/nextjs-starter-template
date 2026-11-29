import type * as React from "react"
import { FilmIcon, Loader2Icon } from "lucide-react"

import { Chip, CrmTable, CrmTableRow, OpenBar } from "@/components/crm/crm-table"

import { type TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { TableCell } from "@/components/ui/table"
import { ViralScoreCell } from "@/components/viral/viral-score-cell"
import { formatDate } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import {
  creatorPlatformLabels,
  formatCount,
  formatDuration,
  isSavedVideoWorking,
  savedVideoStatusLabels,
  type SavedVideoStatus,
} from "@/lib/viral/creators"
import {
  outlierBadge,
  SHORT_MAX_SECONDS,
  type ViralVideo,
} from "@/lib/viral/viral"
import { formatShortDay, type ViralCardSize, type ViralSort } from "@/lib/viral/viral-view"
import { CoverImage } from "@/components/viral/cover-image"
import { OutlierBadge } from "@/components/viral/outlier-badge"
import { RisingBadge } from "@/components/viral/rising-badge"
import { isRising } from "@/lib/viral/rising"

/**
 * The middle panel's two ways to show videos, a grid of covers or a list of
 * rows. Picking a video only plays it on the right:
 * nothing is downloaded and nothing is spent.
 */

const CARD_MIN_WIDTH: Record<ViralCardSize, number> = {
  small: 120,
  medium: 160,
  large: 220,
}

type GridProps = {
  videos: ViralVideo[]
  selectedKey: string | null
  onPick: (video: ViralVideo) => void
  /** Left out where ticked videos have nothing to be done to them. */
  ticked?: Set<string>
  onTick?: (key: string) => void
  /** The saved YT Channel Tracker tally of the video's channel, when there is one. */
  tallyFor?: (video: ViralVideo) => string | undefined
  /** Opens a tally in YT Channel Tracker. */
  onOpenTally?: (tallyId: string) => void
}

/** New until this person opens it (Tyler, 4 Nov 2026: "Opening that video"). */
function showsNew(video: ViralVideo) {
  return video.isNew && !video.seen
}

/**
 * The channel's name: a button to its saved tally in YT Channel Tracker when
 * it has one (Tyler, 29 Nov 2026: "open the saved tally if there is one"),
 * plain text otherwise. Nothing is tallied from here.
 */
function ChannelName({ video, tallyId, onOpenTally, className }: { video: ViralVideo; tallyId?: string; onOpenTally?: (tallyId: string) => void; className?: string }) {
  const name = video.channelName || creatorPlatformLabels[video.platform]
  if (!tallyId || !onOpenTally) {
    return <span className={cn("block truncate", className)}>{name}</span>
  }
  return (
    <button
      type="button"
      className={cn("block max-w-full truncate text-left hover:text-foreground hover:underline", focusRing, className)}
      onClick={(event) => {
        event.stopPropagation()
        onOpenTally(tallyId)
      }}
    >
      {name}
    </button>
  )
}

export function VideoGrid({
  size,
  ...props
}: GridProps & { size: ViralCardSize }) {
  const { videos, selectedKey, onPick, ticked, onTick } = props
  return (
    <ul
      aria-label="Videos"
      className="grid gap-3 p-3"
      style={{
        gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_MIN_WIDTH[size]}px, 1fr))`,
      }}
    >
      {videos.map((video) => (
        <li
          key={video.key}
          data-processing={isProcessing(video) || undefined}
          className={cn(
            "group relative overflow-hidden rounded-lg border bg-card",
            isProcessing(video) && processingCardClassName,
            video.key === selectedKey && "ring-2 ring-primary"
          )}
        >
          <button
            type="button"
            aria-current={video.key === selectedKey ? "true" : undefined}
            onClick={() => onPick(video)}
            className={cn("block w-full text-left", focusRing)}
          >
            <Cover video={video} />
            <ProcessingStrip video={video} />
            <span className="grid gap-1 p-2">
              <span
                className={cn(
                  "line-clamp-2 text-sm leading-snug font-medium",
                  video.seen && "font-normal text-muted-foreground"
                )}
              >
                {video.title}
              </span>
              <PastedChip video={video} />
              {/* Plain text here: the card is already one button, and a button can't hold another. */}
              <ChannelName video={video} className="text-xs text-muted-foreground" />
              <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums">
                <span>{formatCount(video.views)} views</span>
                {video.postedAt ? <span>{formatDate(video.postedAt)}</span> : null}
              </span>
              <SavedChip status={video.savedStatus} />
            </span>
          </button>
          {ticked && onTick ? (
            <span className="absolute top-1.5 left-1.5 flex items-center rounded-md bg-background/90 p-1">
              <Checkbox
                checked={ticked.has(video.key)}
                onCheckedChange={() => onTick(video.key)}
                aria-label={`Tick ${video.title}`}
              />
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

/**
 * The still at the top of a card. Upright for a Short, wide for anything
 * longer, so a cover is never cropped into a shape it was not shot in.
 */
function Cover({ video }: { video: ViralVideo }) {
  const length = formatDuration(video.durationSeconds)
  const wide = (video.durationSeconds ?? 0) > SHORT_MAX_SECONDS
  return (
    <span
      className={cn(
        "relative block bg-muted",
        wide ? "aspect-video" : "aspect-[9/16]"
      )}
    >
      <CoverImage
        src={video.thumbnailUrl}
        className="size-full object-cover"
        fallback={
          <span className="grid size-full place-items-center">
            <FilmIcon className="size-6 text-muted-foreground" />
          </span>
        }
      />
      <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
        {video.score.score}
      </span>
      {length ? (
        <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">
          {length}
        </span>
      ) : null}
      {showsNew(video) || isRising(video.growth) ? (
        <span className="absolute bottom-6 left-1 flex gap-1">
          {showsNew(video) ? <Badge>New</Badge> : null}
          {isRising(video.growth) ? <RisingBadge growth={video.growth} /> : null}
        </span>
      ) : null}
    </span>
  )
}

/** True while the video is being downloaded or watched by the AI. */
function isProcessing(video: ViralVideo) {
  return (
    video.savedStatus !== null &&
    isSavedVideoWorking(video.savedStatus as SavedVideoStatus)
  )
}

/**
 * A video being saved and broken down stands out from across the grid, in
 * the amber the app already uses for things that need noticing, so it is
 * still plain which one is working after somebody clicks another.
 */
const processingCardClassName =
  "border-amber-400 bg-amber-50 dark:border-amber-400/70 dark:bg-amber-400/10"

/** The line under the cover saying what the working video is doing now. */
function ProcessingStrip({ video }: { video: ViralVideo }) {
  if (!isProcessing(video)) return null
  return (
    <span
      role="status"
      className="flex items-center gap-1.5 border-y border-amber-400 bg-amber-100 px-2 py-1 text-xs font-medium text-amber-950 dark:bg-amber-400/20 dark:text-amber-100"
    >
      <Loader2Icon className="size-3.5 shrink-0 animate-spin" />
      {savedVideoStatusLabels[video.savedStatus as SavedVideoStatus]}…
    </span>
  )
}

/** A video pasted in by its link, which no search found. */
function PastedChip({ video }: { video: ViralVideo }) {
  return video.source === "link" ? (
    <span>
      <Badge variant="outline">Pasted</Badge>
    </span>
  ) : null
}

/** Broken down, or failed. A video still working has its strip instead. */
function SavedChip({ status }: { status: string | null }) {
  if (!status) return null
  const saved = status as SavedVideoStatus
  if (isSavedVideoWorking(saved)) return null
  return (
    <span>
      <Badge variant={saved === "failed" ? "destructive" : "outline"}>
        {savedVideoStatusLabels[saved] ?? status}
      </Badge>
    </span>
  )
}

/**
 * The columns, each dropping out as the middle narrows, only once there is
 * room for every column before it, so the table never runs past its panel
 * (the Admin 3 panel design, "A table"). `md:hidden` keeps the table's own
 * `md:table-cell` from showing them on any laptop.
 */
const LIST_COLUMNS: TableHeaderColumn<ViralSort>[] = [
  { key: "video", label: "Video", sortable: false, column: "main", className: "min-w-40" },
  // Who posted it, between the video and its score (Tyler, 29 Nov 2026: "just add a col here ... for the found
  // videos table"). The first column to drop as the middle narrows, so a phone keeps the title and the score.
  { key: "channel", label: "Channel", sortable: false, column: "meta", className: "hidden md:hidden @md:table-cell" },
  // Score shows at every width, a phone's too, beside the title (polish batch 6, 28 Nov 2026).
  { key: "score", label: "Score", column: "meta" },
  { key: "rising", label: "Rising", column: "meta", className: "hidden md:hidden @lg:table-cell" },
  { key: "views", label: "Views", column: "meta", className: "hidden md:hidden @xl:table-cell" },
  { key: "outlier", label: "Outlier", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
  { key: "topic", label: "Fits", column: "meta", className: "hidden md:hidden @3xl:table-cell" },
  { key: "views_per_day", label: "Views a day", column: "meta", className: "hidden md:hidden @4xl:table-cell" },
  { key: "newest", label: "Posted", column: "meta", className: "hidden md:hidden @5xl:table-cell" },
  { key: "length", label: "Length", column: "meta", className: "hidden md:hidden @6xl:table-cell" },
]

/**
 * The project's videos as a list, on the shell's table (`CrmTable`): grey
 * titles that turn dark while pointed at and while open, the sliding bar
 * before the open one, chips in grey, and a column heading that sorts. A
 * video nobody opened says New. A row being saved or broken down says so
 * under its title, in amber. Right-click opens the row's menu.
 */
export function VideoList({
  sort,
  direction,
  onSort,
  onRightClick,
  onTickAll,
  empty,
  ...props
}: GridProps & {
  sort: ViralSort
  direction: "asc" | "desc"
  onSort: (sort: ViralSort) => void
  onRightClick?: (video: ViralVideo, x: number, y: number) => void
  /** The heading's tick box, while Mass select is on. */
  onTickAll?: () => void
  empty?: React.ReactNode
}) {
  const { videos, selectedKey, onPick, ticked, onTick, tallyFor, onOpenTally } = props
  const ticking = Boolean(ticked && onTick)
  const keys = videos.map((video) => video.key)
  const all = keys.length > 0 && keys.every((key) => ticked?.has(key))
  const some = keys.some((key) => ticked?.has(key))
  // Outlier shows only while a video has one: a column of "-" on every row took the room the titles needed
  // (polish batch 4, 28 Nov 2026: titles cut to about 25 letters at 1280px wide).
  const outliers = videos.some((video) => outlierBadge(video.outlier) !== null)
  const columns = outliers ? LIST_COLUMNS : LIST_COLUMNS.filter((column) => column.key !== "outlier")
  return (
    <CrmTable<ViralSort>
      columns={columns}
      sort={sort}
      direction={direction}
      onSort={onSort}
      actions={false}
      select={ticking && onTickAll ? { noun: "videos", checked: all ? true : some ? "indeterminate" : false, onToggle: onTickAll } : null}
      empty={videos.length ? null : empty}
    >
      {videos.map((video) => (
        <CrmTableRow
          key={video.key}
          open={video.key === selectedKey}
          label={video.title}
          tick={ticking ? { shown: true, ticked: ticked?.has(video.key) ?? false, onToggle: () => onTick?.(video.key) } : null}
          onOpen={() => onPick(video)}
          onRightClick={onRightClick ? (x, y) => onRightClick(video, x, y) : undefined}
        >
          <TableCell column="main" className="min-w-40">
            <span data-processing={isProcessing(video) || undefined} className="flex min-w-0 items-center gap-2">
              <OpenBar />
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
              <span className="grid min-w-0 leading-tight">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span data-row-name="" className="min-w-0 truncate font-medium">
                    {video.title}
                  </span>
                  {showsNew(video) ? <Chip className="shrink-0">New</Chip> : null}
                  {video.source === "link" ? <Chip className="shrink-0" muted>Pasted</Chip> : null}
                </span>
                {/* Where saving has got to sits under the title, leaving the title its row. */}
                {isProcessing(video) ? (
                  <span className="flex min-w-0 items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                    <Loader2Icon className="size-3.5 animate-spin" />
                    {savedVideoStatusLabels[video.savedStatus as SavedVideoStatus]}…
                  </span>
                ) : video.savedStatus ? (
                  <span className="flex min-w-0">
                    <SavedChip status={video.savedStatus} />
                  </span>
                ) : null}
              </span>
            </span>
          </TableCell>
          <TableCell column="mutedMeta" className="hidden max-w-40 md:hidden @md:table-cell">
            <ChannelName video={video} tallyId={tallyFor?.(video)} onOpenTally={onOpenTally} />
          </TableCell>
          <TableCell column="meta">
            <ViralScoreCell score={video.score} />
          </TableCell>
          <TableCell column="meta" className="hidden whitespace-nowrap md:hidden @lg:table-cell">
            <RisingBadge growth={video.growth} />
          </TableCell>
          <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @xl:table-cell">
            {formatCount(video.views)}
          </TableCell>
          {outliers ? (
            <TableCell column="meta" className="hidden md:hidden @2xl:table-cell">
              <OutlierBadge outlier={video.outlier} />
            </TableCell>
          ) : null}
          <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @3xl:table-cell">
            {video.topicMatch ?? "-"}
          </TableCell>
          <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @4xl:table-cell">
            {formatCount(video.score.viewsPerDay)}
          </TableCell>
          <TableCell column="mutedMeta" className="hidden whitespace-nowrap md:hidden @5xl:table-cell">
            {formatShortDay(video.postedAt)}
          </TableCell>
          <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @6xl:table-cell">
            {formatDuration(video.durationSeconds) || "-"}
          </TableCell>
        </CrmTableRow>
      ))}
    </CrmTable>
  )
}
