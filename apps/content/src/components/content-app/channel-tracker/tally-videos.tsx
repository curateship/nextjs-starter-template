import type { RecordAction } from "@/components/shared/record-footer"
import type { ListColumn, ListGrid } from "@/components/shared/three-panel/records-list"
import { CountCell, postedWords, videoMoneyText } from "@/components/content-app/channel-tracker/tally-parts"
import { VideoCard, videoCardWidth, VideoRowPicture, videoShape } from "@/components/content-app/channel-tracker/video-card"
import { pinAction } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { watchAction } from "@/components/content-app/channel-tracker/video-player"
import { When } from "@/components/content-app/when"
import { NoneCell } from "@/components/shared/table-cells"
import type { TallyVideo, VideoKind, VideoMoney, VideoOrder } from "@/lib/content-app/channel-tracker/tally"
import { isOutlier, timesText } from "@/lib/content-app/outliers"
import { cn } from "@/lib/utils"
import { formatCount, formatDuration } from "@/lib/viral/creators"

/** A tally's Videos tab (`workspace/docs/tools.md`): the columns of its table, its card, and what a row can do. */

export type VideoColumn = "title" | "views" | "money" | "length" | "posted" | "likes"

/** Each sortable heading's sort, the same as the header's sort dropdown. */
export const COLUMN_ORDER: Record<VideoColumn, VideoOrder> = { title: "title", views: "views", money: "earned", length: "length", posted: "newest", likes: "likes" }
export const ORDER_COLUMN: Partial<Record<VideoOrder, VideoColumn>> = { title: "title", views: "views", earned: "money", length: "length", newest: "posted", likes: "likes" }

/**
 * The columns that wait for room. Each comes in at the width where it fits beside the ones before it and the
 * row's icons, so nothing runs past the edge. `SortedFigure`'s classes are the reverse of these.
 */
const MONEY_COLUMN = cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell")
const LATE_COLUMN = cn(TIGHT_COLUMN, "hidden md:hidden @4xl:table-cell")

/** "3.2x usual" on an outlier, nothing on any other video. */
const outlierMark = (times: number | undefined) => (isOutlier(times) && times ? timesText(times) : null)

export function videosTable({
  kind,
  order,
  moneyMap,
  outliers,
  pins,
  onPin,
  onWatch,
}: {
  kind: VideoKind
  order: VideoOrder
  moneyMap: Map<string, VideoMoney>
  /** Each video's views against its side's usual (`videoOutlierTimes`). */
  outliers: Map<string, number>
  /** The videos pinned to the top of the list. */
  pins: ReadonlySet<string>
  onPin: (id: string, pinned: boolean) => void
  onWatch: (video: TallyVideo) => void
}) {
  const earned = (video: TallyVideo) => videoMoneyText(moneyMap.get(video.id))
  const columns: ListColumn<TallyVideo, VideoColumn>[] = [
    // The number columns are as wide as their figures (`TIGHT_COLUMN`), so the title takes what is left.
    { key: "views", label: "Views", className: TIGHT_COLUMN, cellClassName: "tabular-nums", cell: (video) => formatCount(video.views) },
    { key: "money", label: "Earned", className: MONEY_COLUMN, cellClassName: "tabular-nums", cell: (video) => earned(video)?.text ?? <NoneCell /> },
    { key: "length", label: "Length", className: LATE_COLUMN, cellClassName: "tabular-nums", cell: (video) => formatDuration(video.durationSeconds) || <NoneCell /> },
    { key: "likes", label: "Likes", className: LATE_COLUMN, cellClassName: "tabular-nums", cell: (video) => <CountCell value={video.likes} /> },
    { key: "posted", label: "Posted", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"), cell: (video) => (video.roughDate ? postedWords(video) : <When at={video.postedAt} />) },
  ]
  const upright = kind === "short"
  const grid: Pick<ListGrid<TallyVideo>, "card" | "columns" | "picture"> = {
    columns: videoCardWidth(upright),
    picture: (video) => ({ label: `Watch ${video.title}`, shape: videoShape(upright), onPress: () => onWatch(video) }),
    card: (video) => {
      const money = earned(video)
      const outlier = outlierMark(outliers.get(video.id))
      return (
        <VideoCard video={video} upright={upright} pinned={pins.has(video.id)}>
          {outlier ? (
            <span className="flex">
              <span className="rounded bg-muted px-1 text-[11px] text-emerald-700 tabular-nums dark:text-emerald-400">{outlier}</span>
            </span>
          ) : null}
          {/* Views, then the money in green ("Not monetized" in grey for a video inside YouTube's bar). The pieces
              wrap whole, so a Short's narrow card shows both. */}
          <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground tabular-nums">
            <span>{formatCount(video.views)} views</span>
            {money ? (
              <span>
                <span aria-hidden>· </span>
                <span className={money.monetized ? "text-emerald-600 dark:text-emerald-400" : undefined}>{money.text}</span>
              </span>
            ) : null}
          </span>
          {/* When it went up (Tyler, 29 Nov 2026: "add date and time the video was added here"): the day and time once
              read in full, else as much as is known ("Mar 2021", "About 2021"). */}
          <span className="text-xs text-muted-foreground">{postedWords(video)}</span>
        </VideoCard>
      )
    },
  }
  return {
    columns,
    grid,
    main: {
      key: "title" as const,
      label: "Video",
      cell: (video: TallyVideo) => ({
        name: video.title,
        line: outlierMark(outliers.get(video.id)) ?? undefined,
        lead: <VideoRowPicture url={video.thumbnailUrl} />,
        children: (
          <>
            {pins.has(video.id) ? <PinnedMark /> : null}
            <SortedFigure order={order} video={video} money={earned(video)?.text ?? null} />
          </>
        ),
      }),
    },
    actions: (video: TallyVideo): RecordAction[] => [watchAction(() => onWatch(video)), pinAction(pins.has(video.id), () => onPin(video.id, !pins.has(video.id)))],
  }
}

/**
 * The figure a row is sorted by, at the right of its title while that column is hidden at this width (Polish/10
 * Part 13), so a sort is never by a number nobody can see. Each class is the reverse of its column's own.
 */
function SortedFigure({ order, video, money }: { order: VideoOrder; video: TallyVideo; money: string | null }) {
  const [text, hide] =
    order === "length"
      ? [formatDuration(video.durationSeconds) || null, "@4xl:hidden"]
      : order === "likes" && video.likes !== null
        ? [`${formatCount(video.likes)} likes`, "@4xl:hidden"]
        : order === "earned"
          ? [money, "@2xl:hidden"]
          : [null, ""]
  if (!text) return null
  return <span className={cn("ml-auto shrink-0 text-xs text-muted-foreground tabular-nums", hide)}>{text}</span>
}
