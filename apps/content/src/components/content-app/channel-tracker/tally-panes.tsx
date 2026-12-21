import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import {
  FilmIcon,
  CalendarIcon,
  ChartPieIcon,
  DollarSignIcon,
  GaugeIcon,
  ScaleIcon,
  TimerIcon,
  TrophyIcon,
  WholeWordIcon,
} from "lucide-react"

import { pinRowButton } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { usePinMenu } from "@/components/content-app/use-pin-menu"
import { dollarsText, effortPill, postedWords, RatingBadge, SideMoney, totalDollars, videoMoneyText } from "@/components/content-app/channel-tracker/tally-parts"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { SortableTableHeader } from "@/components/shared/sortable-table-header"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { CoverImage } from "@/components/viral/cover-image"
import type { TallyRun, TallyView } from "@/lib/api/content-app/channel-tracker"
import {
  averageViews,
  bestDay,
  BEST_DAY_MIN_VIDEOS,
  kindTotals,
  lengthBands,
  lengthWords,
  LONG_BAR_HOURS,
  monetizedSides,
  monthsOf,
  moneyTotals,
  PACE_DAYS,
  postingPace,
  SHORTS_BAR_VIEWS,
  shortsOutOf100,
  titleWordsThatWin,
  TITLE_WORDS_MIN_VIDEOS,
  topVideos,
  usualLength,
  VIDEO_KINDS,
  VIDEO_KIND_LABELS,
  whatChanged,
  type TallyMoneySettings,
  type TallyVideo,
  type VideoKind,
  type VideoMoney,
  type VideoOrder,
} from "@/lib/content-app/channel-tracker/tally"
import {
  EFFORT_CHECK_LABELS,
  EFFORT_CHECKS,
  EFFORT_PAYS_MIN_VIDEOS,
  effortFacts,
  effortFrom,
  effortMeasures,
  effortMeasureWords,
  effortPayLine,
  effortPays,
  type EffortList,
  type EffortScore,
} from "@/lib/content-app/channel-tracker/effort"
import { monthTicks } from "@/lib/content-app/channel-tracker/month-ticks"
import { isOutlier, timesText } from "@/lib/content-app/outliers"
import { useBoxWidth } from "@/lib/content-app/use-box-width"
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { formatDateTime } from "@/lib/format/format-time"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { formatCount, formatDuration } from "@/lib/viral/creators"

/**
 * A tally's three tabs (`workspace/docs/tools.md`), Videos, Months and Runs,
 * and the channel's summary on the right. Each draws from the videos the time dropdown leaves in, and the
 * money worked out over every video (`moneyByVideo`), so a video's money is
 * the same in every window.
 */

/** Said on every tab of a tally no run has read yet, such as a followed creator turned into one (Part 30). */
export const NOT_READ_YET = "Not read yet. Run again reads the channel now, or the weekly run reads it on its own."

/**
 * What a tally with no run says in place of its numbers: reading, why the
 * read without a key failed, or not read yet. Null once a run is in.
 */
export function notReadLine(tally: Pick<TallyView, "runs" | "reading" | "readError">): string | null {
  if (tally.runs.length) return null
  if (tally.reading) return "Reading the channel without a YouTube key. This takes under a minute, longer for a big channel."
  return tally.readError ?? NOT_READ_YET
}

/** How the split was made, said once under the figures. */
function splitWords(tally: TallyView) {
  const run = tally.runs[tally.runs.length - 1]
  if (!run) return null
  const how =
    run.split === "lists"
      ? "Split by YouTube's own lists of the channel's Shorts and live streams."
      : "YouTube keeps no Shorts list for this channel, so a video of 3 minutes or less counts as a Short."
  const capped = run.capped && tally.channelVideos ? ` The channel has ${tally.channelVideos.toLocaleString("en-US")} videos; the newest ${run.counted.toLocaleString("en-US")} were counted.` : ""
  return how + capped
}

/**
 * The channel's summary, on the right panel while no video is open (Tyler,
 * 29 Nov 2026: "the summary middle panel should be all moved to the right
 * panel"): each side's figures, the money, the top five, and what works for
 * the channel (Parts 6, 8, 13, 19 to 23), one card each so the narrow panel
 * reads top to bottom. The time dropdown narrows every card but the pace.
 */
export function ChannelSummary({
  tally,
  videos,
  moneyMap,
  money,
  onOpenVideo,
}: {
  tally: TallyView
  /** The videos in the time window. */
  videos: TallyVideo[]
  moneyMap: Map<string, VideoMoney>
  money: TallyMoneySettings
  onOpenVideo: (id: string) => void
}) {
  const unread = notReadLine(tally)
  if (unread) return <p className="py-3 text-sm text-muted-foreground">{unread}</p>
  const totals = kindTotals(videos)
  const share = shortsOutOf100(totals)
  const pace = postingPace(tally.videos)
  const dollars = moneyTotals(videos, moneyMap, money)
  const earning = monetizedSides(videos, moneyMap)
  const total = totalDollars(dollars)
  const bands = lengthBands(videos).filter((band) => band.videos > 0)
  const shown = VIDEO_KINDS.filter((kind) => kind !== "stream" || totals.stream.videos > 0)
  const name = (kind: "long" | "short") => (kind === "long" ? "long videos" : "Shorts")

  return (
    <>
      {!videos.length ? <p className="py-3 text-sm text-muted-foreground">The channel posted nothing in this time. Pick a longer one in the time dropdown.</p> : null}
      {shown.map((kind) => {
        const length = usualLength(videos, kind)
        return (
          <PanelCard icon={<FilmIcon />} key={kind} storageId={`channel-tally-side-${kind}`} title={VIDEO_KIND_LABELS[kind]} meta={totals[kind].videos.toLocaleString("en-US")}>
            <div className="grid gap-2">
              <DetailRows>
                <DetailRow label="Views" value={formatCount(totals[kind].views)} />
                <DetailRow label="Average views" value={formatCount(averageViews(totals[kind]))} />
                <DetailRow label="Usually runs" value={length === null ? "-" : lengthWords(length)} />
                <DetailRow label="Videos a week" value={String(pace[kind])} />
              </DetailRows>
              {/* The pace is the one figure the time dropdown leaves alone, so the card says which days it counts. */}
              <p className="text-xs text-muted-foreground">Videos a week is over the last {PACE_DAYS} days.</p>
            </div>
          </PanelCard>
        )
      })}
      <EffortCards tally={tally} videos={videos} />
      <PanelCard icon={<ChartPieIcon />} storageId="channel-tally-split" title="Shorts' share">
        <div className="grid gap-2">
          <DetailRows>
            <DetailRow label="Of every 100 views" value={share === null ? "-" : String(share)} />
          </DetailRows>
          <p className="text-xs text-muted-foreground">{splitWords(tally)}</p>
        </div>
      </PanelCard>
      <PanelCard icon={<DollarSignIcon />} storageId="channel-tally-money" title="Earned" meta={total === null ? undefined : dollarsText(total)}>
        {total === null ? (
          <p className="text-sm text-muted-foreground">Type a CPM for long videos or Shorts in the ⋮, under Money, to see what the channel made.</p>
        ) : (
          <div className="grid gap-2">
            <DetailRows>
              {shown.map((kind) => (
                <DetailRow
                  key={kind}
                  label={VIDEO_KIND_LABELS[kind]}
                  value={<SideMoney videos={totals[kind].videos} dollars={dollars[kind]} monetized={earning[kind]} />}
                />
              ))}
            </DetailRows>
            <p className="text-xs text-muted-foreground">
              YouTube pays nothing until a channel passes its bar, so the first {formatCount(SHORTS_BAR_VIEWS)} Shorts views and the first{" "}
              {LONG_BAR_HOURS.toLocaleString("en-US")} hours watched on long videos and streams are left out, oldest video first. Each long view counts as{" "}
              {money.watchedOutOf100} out of 100 of the video watched. It is an estimate.
            </p>
          </div>
        )}
      </PanelCard>
      {(["long", "short"] as const).map((kind) => (
        <PanelCard icon={<TrophyIcon />} key={kind} storageId={`channel-tally-top-${kind}`} title={`Top 5 ${name(kind)}`}>
          <TopList videos={topVideos(videos, kind)} moneyMap={moneyMap} onOpen={onOpenVideo} empty={`No ${name(kind)} in this time.`} />
        </PanelCard>
      ))}
      {/* Each heading fits the narrowest panel, what it covers a line of the card's own (polish batch 10). */}
      <PanelCard icon={<TimerIcon />} storageId="channel-tally-lengths" title="Best length">
        {bands.length ? (
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">Long videos, by their average views.</p>
            <DetailRows>
              {bands.map((band) => (
                <DetailRow key={band.label} label={band.label} value={`${formatCount(band.averageViews)} views · ${band.videos}`} />
              ))}
            </DetailRows>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No long videos in this time.</p>
        )}
      </PanelCard>
      <PanelCard icon={<CalendarIcon />} storageId="channel-tally-best-day" title="Best day to post">
        <div className="grid gap-2">
        <DetailRows>
          {(["long", "short"] as const).map((kind) => {
            const best = bestDay(videos, kind)
            return (
              <DetailRow
                key={kind}
                label={VIDEO_KIND_LABELS[kind]}
                value={best ? `${best.day}, ${formatCount(best.averageViews)} views` : `Needs ${BEST_DAY_MIN_VIDEOS}+`}
              />
            )
          })}
        </DetailRows>
          <p className="text-xs text-muted-foreground">Days in UTC.</p>
        </div>
      </PanelCard>
      {(["long", "short"] as const).map((kind) => {
        const words = titleWordsThatWin(videos, kind)
        return (
          <PanelCard icon={<WholeWordIcon />} key={kind} storageId={`channel-tally-words-${kind}`} title="Words that win">
            {words.length ? (
              <div className="grid gap-2">
              <p className="text-xs text-muted-foreground">In the titles of the best {name(kind)}.</p>
              <ul className="flex flex-wrap gap-1.5">
                {words.map((word) => (
                  <li key={word.word} className="rounded-md border px-2 py-0.5 text-xs">
                    {word.word} <span className="text-muted-foreground tabular-nums">{word.inBest} of {word.best}</span>
                  </li>
                ))}
              </ul>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                It needs at least {TITLE_WORDS_MIN_VIDEOS} {name(kind)} in this time, with words their best titles share.
              </p>
            )}
          </PanelCard>
        )
      })}
    </>
  )
}

/**
 * The channel's Effort in the time picked, with each check's number and how
 * many long videos it was counted on, then Does effort pay? (Tyler, 7 Dec
 * 2026, picking both): the views of its long videos above its middle on each
 * check against the rest.
 */
function EffortCards({ tally, videos }: { tally: TallyView; videos: TallyVideo[] }) {
  const facts = effortFacts(videos)
  const effort = effortFrom(facts, tally.effortList)
  const measures = effortMeasures(facts)
  const pays = effortPays(videos)
  const said = tally.isSample
    ? "A sample has made-up videos, so no Effort."
    : !facts.long
      ? "No long videos in this time. Effort counts long videos alone."
      : !effort
        ? "Not read yet. Each long video's subtitles and timestamps come from a full read, a few at a time in the background."
        : null
  return (
    <>
      <PanelCard icon={<GaugeIcon />} storageId="channel-tally-effort" title="Effort" meta={effort ? String(effort.effort) : undefined}>
        {said ? (
          <p className="text-sm text-muted-foreground">{said}</p>
        ) : effort ? (
          <div className="grid gap-2">
            <DetailRows>
              {EFFORT_CHECKS.map((check) => (
                // The figure each score was ranked on, beside it (Polish/10 Part 4).
                <DetailRow
                  key={check}
                  label={EFFORT_CHECK_LABELS[check]}
                  value={
                    // The figure keeps to one line under the label; in a panel too narrow for both, the score drops under it.
                    <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
                      <span className="font-normal whitespace-nowrap text-muted-foreground tabular-nums">{measures ? effortMeasureWords(check, measures) : null}</span>
                      <RatingBadge rating={{ rating: effort.checks[check] }} />
                    </span>
                  }
                />
              ))}
            </DetailRows>
            <DetailNote>
              Counted on {facts.known.toLocaleString("en-US")} of {facts.long.toLocaleString("en-US")} long {facts.long === 1 ? "video" : "videos"}, each check ranked against
              the channels on the list: the most on the list is a 10.
            </DetailNote>
          </div>
        ) : null}
      </PanelCard>
      {said ? null : (
        <PanelCard icon={<ScaleIcon />} storageId="channel-tally-effort-pays" title="Does effort pay?">
          <div className="grid gap-2">
            <DetailRows>
              {EFFORT_CHECKS.map((check) => {
                const pay = pays[check]
                return (
                  <DetailRow
                    key={check}
                    label={EFFORT_CHECK_LABELS[check]}
                    value={pay ? effortPayLine(check, pay, formatCount) : "Too few videos to say"}
                  />
                )
              })}
            </DetailRows>
            <DetailNote>
              Views a video of the long videos above the channel&apos;s middle on each check, against the rest. Each side needs {EFFORT_PAYS_MIN_VIDEOS} videos.
            </DetailNote>
          </div>
        </PanelCard>
      )}
    </>
  )
}

function TopList({ videos, moneyMap, onOpen, empty }: { videos: TallyVideo[]; moneyMap: Map<string, VideoMoney>; onOpen: (id: string) => void; empty: string }) {
  if (!videos.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ol className="-mx-1.5 grid gap-0.5">
      {videos.map((video, index) => {
        const money = videoMoneyText(moneyMap.get(video.id))
        return (
          <li key={video.id}>
            <button type="button" className={cn("grid w-full grid-cols-[1rem_minmax(0,1fr)] gap-x-2 rounded-md px-1.5 py-1 text-left hover:bg-accent", focusRing)} onClick={() => onOpen(video.id)}>
              <span className="text-xs text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="truncate text-sm">{video.title}</span>
              <span className="col-start-2 text-xs text-muted-foreground tabular-nums">
                {formatCount(video.views)} views{money ? ` · ${money.text}` : ""}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

type VideoColumn = "title" | "views" | "money" | "effort" | "length" | "posted" | "likes"

/** Each sortable heading's sort, the same as the header's sort dropdown. */
const COLUMN_ORDER: Record<VideoColumn, VideoOrder> = { title: "title", views: "views", money: "earned", effort: "effort", length: "length", posted: "newest", likes: "likes" }
const ORDER_COLUMN: Partial<Record<VideoOrder, VideoColumn>> = { title: "title", views: "views", earned: "money", effort: "effort", length: "length", newest: "posted", likes: "likes" }
/**
 * The Videos columns that wait for room. Each comes in at the width where it fits beside the ones before it and
 * the pin, so nothing runs past the edge: at 1280 the pin column was pushed 58px past it. `SortedFigure`'s classes
 * are the reverse of these. Effort shows on long videos alone.
 */
const MONEY_COLUMN = cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell")
const EFFORT_COLUMN = cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell")
const LATE_COLUMN = cn(TIGHT_COLUMN, "hidden md:hidden @4xl:table-cell")

/** Videos: every video of one side in the time window, sorted and searched in the header (Parts 9 to 12, 14). */
export function VideosPane({
  videos,
  efforts,
  kind,
  layout,
  moneyMap,
  outliers,
  openId,
  searching,
  notRead,
  order,
  onOrder,
  onOpen,
  pins,
  onPin,
}: {
  /** Already narrowed to the side, the window and the search, sorted, and the pinned ones first. */
  videos: TallyVideo[]
  /** Each long video's Effort (`videoEffort`); null on Shorts and streams, which have none. */
  efforts: Map<string, EffortScore | null> | null
  /** Each video's views against its side's usual (`videoOutlierTimes`). */
  outliers: Map<string, number>
  /** No run has read the channel yet. */
  /** What a tally with no run says in place of its videos. */
  notRead: string | null
  kind: VideoKind
  layout: "grid" | "list"
  moneyMap: Map<string, VideoMoney>
  openId: string | undefined
  searching: boolean
  order: VideoOrder
  onOrder: (order: VideoOrder) => void
  onOpen: (id: string) => void
  /** The videos pinned to the top of the list. */
  pins: ReadonlySet<string>
  onPin: (id: string, pinned: boolean) => void
}) {
  const { openMenu, menu } = usePinMenu(pins, onPin)
  const empty = notRead ?? (searching ? "No titles match that search." : `No ${VIDEO_KIND_LABELS[kind].toLowerCase()} in this time.`)
  if (layout === "grid") {
    // One side's videos share one shape, so the cards stretch to fill the middle's whole width (Misc 3:
    // "Fill the whole width of the middle panel"): wide ones at least 18.2rem, upright Shorts at least 10.4rem,
    // 30% over the first 14rem and 8rem (Tyler, 29 Nov 2026: "increase the grid item 30% bigger"), about three
    // and six across a 1,000px middle.
    const columns = kind === "short" ? "grid-cols-[repeat(auto-fill,minmax(10.4rem,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(18.2rem,1fr))]"
    return (
      <ScrollArea className="min-h-0 flex-1">
        {videos.length ? (
          <div className={cn("grid items-start gap-3 p-3 pl-5", columns)}>
            {videos.map((video) => {
              const money = videoMoneyText(moneyMap.get(video.id))
              const outlier = outlierMark(outliers.get(video.id))
              return (
                <button
                  key={video.id}
                  type="button"
                  aria-pressed={video.id === openId}
                  onClick={() => onOpen(video.id)}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    openMenu(video.id, event.clientX, event.clientY)
                  }}
                  className={cn(SHAPED_CARD, "w-full text-left", focusRing, video.id === openId ? "bg-accent" : "hover:bg-accent/60")}
                >
                  <span className={cn("relative flex w-full items-center justify-center overflow-hidden rounded-md bg-muted", kind === "short" ? "aspect-[9/16]" : "aspect-video")}>
                    <CoverImage src={video.thumbnailUrl} className="size-full object-cover" fallback={<FilmIcon className="size-6 text-muted-foreground" />} />
                    {/* The length on the picture's corner, as YouTube draws it (Tyler, 29 Nov 2026: "put the video time
                        here just like yt"), the same badge as Research's grid (`video-grid.tsx`). A Short read without a
                        key has no length yet, so none. */}
                    {video.durationSeconds > 0 ? (
                      <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[11px] text-white tabular-nums">
                        {formatDuration(video.durationSeconds)}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex min-w-0 items-start gap-1">
                    {pins.has(video.id) ? <PinnedMark className="mt-0.5" /> : null}
                    <span className={cn("min-w-0", CARD_NAME)}>{video.title}</span>
                  </span>
                  {/* An outlier's figure as IG Account Tracker's cards mark one, a small chip in green. */}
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
                  {/* When it went up, on a line of its own (Tyler, 29 Nov 2026: "add date and time the video was added
                      here"): the day and time once read in full, else as much as is known ("Mar 2021", "About 2021"). */}
                  <span className="text-xs text-muted-foreground">{postedWords(video)}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="p-4 pl-6 text-sm text-muted-foreground">{empty}</p>
        )}
        {menu}
      </ScrollArea>
    )
  }
  return (
    <>
      <CrmTable<VideoColumn>
        columns={[
          { key: "title", label: "Video", column: "main", className: "min-w-40" },
          // The number columns are as wide as their figures (`TIGHT_COLUMN`), so the title takes what is left:
          // about 40 letters in a 908px middle where it had 22.
          { key: "views", label: "Views", column: "meta", className: TIGHT_COLUMN },
          { key: "money", label: "Earned", column: "meta", className: MONEY_COLUMN },
          ...(efforts ? [{ key: "effort" as const, label: "Effort", column: "meta" as const, className: EFFORT_COLUMN }] : []),
          { key: "length", label: "Length", column: "meta", className: LATE_COLUMN },
          { key: "likes", label: "Likes", column: "meta", className: LATE_COLUMN },
          // Sized to its dates, as the other columns are, so the last one keeps the table's 24px from the edge
          // (Misc 3: "col content is too close to the edge"; a fixed 176px column let "Jun 20, 2025, 10:50 PM" run past it).
          { key: "posted", label: "Posted", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell") },
        ]}
        // Every sort is biggest or newest first, as the header's sort dropdown has them.
        // Outliers first has no heading of its own, so the column marked is the views it is read against.
        sort={ORDER_COLUMN[order] ?? "views"}
        direction="desc"
        onSort={(column) => onOrder(COLUMN_ORDER[column])}
        empty={videos.length ? null : empty}
      >
        {videos.map((video) => {
          const money = videoMoneyText(moneyMap.get(video.id))
          return (
            <CrmTableRow
              key={video.id}
              open={video.id === openId}
              label={video.title}
              onOpen={() => onOpen(video.id)}
              cog={false}
              buttons={[pinRowButton(video.title, pins.has(video.id), () => onPin(video.id, !pins.has(video.id)))]}
              onRightClick={(x, y) => openMenu(video.id, x, y)}
            >
              <MainCell
                name={video.title}
                line={outlierMark(outliers.get(video.id)) ?? undefined}
                lead={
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
                }
              >
                {pins.has(video.id) ? <PinnedMark /> : null}
                <SortedFigure order={order} video={video} money={money?.text ?? null} effort={efforts?.get(video.id) ?? null} />
              </MainCell>
              <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
                {formatCount(video.views)}
              </TableCell>
              <TableCell column="mutedMeta" className={cn(MONEY_COLUMN, "tabular-nums")}>
                {money?.text ?? "-"}
              </TableCell>
              {efforts ? (
                <TableCell column="mutedMeta" className={cn(EFFORT_COLUMN, "tabular-nums")}>
                  <RatingBadge rating={effortPill(efforts.get(video.id))} />
                </TableCell>
              ) : null}
              <TableCell column="mutedMeta" className={cn(LATE_COLUMN, "tabular-nums")}>
                {formatDuration(video.durationSeconds) || "-"}
              </TableCell>
              <TableCell column="mutedMeta" className={cn(LATE_COLUMN, "tabular-nums")}>
                {formatCount(video.likes)}
              </TableCell>
              <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell")}>
                {postedWords(video)}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
      {menu}
    </>
  )
}

/**
 * The figure a row is sorted by, at the right of its title while that column is hidden at this width (Polish/10
 * Part 13), so a sort is never by a number nobody can see. Each class is the reverse of its column's own.
 */
function SortedFigure({
  order,
  video,
  money,
  effort,
}: {
  order: VideoOrder
  video: TallyVideo
  money: string | null
  effort: EffortScore | null
}) {
  const [text, hide] =
    order === "effort"
      ? [effort ? `Effort ${effort.effort}` : null, "@3xl:hidden"]
      : order === "length"
        ? [formatDuration(video.durationSeconds) || null, "@4xl:hidden"]
        : order === "likes"
          ? [`${formatCount(video.likes)} likes`, "@4xl:hidden"]
          : order === "earned"
            ? [money, "@2xl:hidden"]
            : [null, ""]
  if (!text) return null
  return <span className={cn("ml-auto shrink-0 text-xs text-muted-foreground tabular-nums", hide)}>{text}</span>
}

/** "3.2x usual" on an outlier, nothing on any other video. */
function outlierMark(times: number | undefined): string | null {
  return isOutlier(times) && times ? timesText(times) : null
}

/** What the Months chart counts, picked in the header. */
export const MONTH_MEASURES = ["videos", "views", "money"] as const
export type MonthMeasure = (typeof MONTH_MEASURES)[number]
// What a tally earned reads "Earned" everywhere it is shown (Tyler, 29 Nov 2026: "change this to "Earned"");
// the ⋮'s Money, which holds the CPMs, keeps its name.
export const MONTH_MEASURE_LABELS: Record<MonthMeasure, string> = { videos: "Videos posted", views: "Views", money: "Earned" }

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** The room the Months chart keeps for its numbers up the side. */
const Y_AXIS_PX = 56

function monthLabel(month: string) {
  const [year, index] = month.split("-").map(Number)
  return `${MONTH_NAMES[index - 1]} ${year}`
}

/** Months: a bar a month of long videos, Shorts and streams, counted as videos, views or money (Parts 15 and 16). */
export function MonthsPane({
  videos,
  effortList,
  moneyMap,
  money,
  measure,
  notRead,
  exact,
  countingMonths,
  onPickMonth,
}: {
  videos: TallyVideo[]
  /** The saved list's measures on each Effort check, which each month's long videos are ranked on. */
  effortList: EffortList | null
  moneyMap: Map<string, VideoMoney>
  money: TallyMoneySettings
  measure: MonthMeasure
  /** How far a read without a key has got reading the newest videos in full, or null with the key. */
  exact: { done: number; target: number; stopped: boolean } | null
  /** Months whose videos are still being found, "2021-03": listed as "Counting" rather than missing. */
  countingMonths: readonly string[]
  /** A month's row pressed: Videos opens on that month alone ("2026-11"). */
  onPickMonth: (month: string) => void
  /** No run has read the channel yet. */
  /** What a tally with no run says in place of its videos. */
  notRead: string | null
}) {
  // Only videos whose month is known: read in full, or placed between two read videos of one month. A video
  // known only as "5 years ago" is never counted in a month (Tyler, 29 Nov 2026: "remove the combined yearly
  // because that number makes no sense"); the line above the chart says how many are still being placed.
  const placed = videos.filter((video) => video.monthKnown)
  const unplaced = videos.length - placed.length
  const months = monthsOf(placed, moneyMap, money)
  const kinds = VIDEO_KINDS.filter((kind) => kind !== "stream" || videos.some((video) => video.kind === "stream"))
  const valueOf = (month: (typeof months)[number], kind: VideoKind) =>
    measure === "videos" ? month.videos[kind] : measure === "views" ? month.views[kind] : (month.dollars[kind] ?? 0)
  const config: ChartConfig = Object.fromEntries(kinds.map((kind, index) => [kind, { label: VIDEO_KIND_LABELS[kind], color: seriesColour(index * 2) }]))
  const data = months.map((month) => ({ label: monthLabel(month.month), ...Object.fromEntries(kinds.map((kind) => [kind, valueOf(month, kind)])) }))
  // Only the labels that fit the chart's own width, years alone on a phone (`month-ticks.ts`).
  const [chartBox, chartWidth] = useBoxWidth()
  const ticks = monthTicks(months.map((month) => month.month), chartWidth - Y_AXIS_PX)
  const format = (value: number) => (measure === "money" ? dollarsText(value) : measure === "views" ? formatCount(value) : value.toLocaleString("en-US"))
  const noMoney = measure === "money" && money.longCpm === null && money.shortsCpm === null

  // The months still being counted, inside the time shown: from the oldest video in it to the newest.
  const shownMonths = videos.map((video) => new Date(video.postedAt).toISOString().slice(0, 7))
  const counting = shownMonths.length
    ? countingMonths.filter((month) => month >= shownMonths.reduce((a, b) => (a < b ? a : b)) && month <= shownMonths.reduce((a, b) => (a > b ? a : b)))
    : []
  const showTable = !notRead && (months.length > 0 || counting.length > 0) && !noMoney
  // A month earned nothing when none of its videos was past YouTube's bar: it reads "Not monetized", as a video does.
  const monetizedMonths = new Set(placed.filter((video) => moneyMap.get(video.id)?.monetized).map((video) => new Date(video.postedAt).toISOString().slice(0, 7)))
  const hasCpm = money.longCpm !== null || money.shortsCpm !== null
  // Each month's Effort, from its long videos whose facts are known (Tyler, 7 Dec 2026, picking "Effort by month").
  const byMonth = new Map<string, TallyVideo[]>()
  for (const video of placed) {
    const month = new Date(video.postedAt).toISOString().slice(0, 7)
    const own = byMonth.get(month)
    if (own) own.push(video)
    else byMonth.set(month, [video])
  }
  const monthEfforts = new Map([...byMonth].map(([month, own]) => [month, effortFrom(effortFacts(own), effortList)]))

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-4 p-5 pl-6">
        {notRead ? (
          <p className="text-sm text-muted-foreground">{notRead}</p>
        ) : !months.length ? (
          <p className="text-sm text-muted-foreground">The channel posted nothing in this time.</p>
        ) : noMoney ? (
          <p className="text-sm text-muted-foreground">Type a CPM in the ⋮, under Money, to see what each month earned.</p>
        ) : (
          <>
            {/* A read without a key knows an older video only as "5 years ago". Those videos are left out of every
                month until their month is found: the newest 200 are read in full first, then a few older ones
                at a time to find where each month starts (`month-finder.ts`). */}
            {unplaced > 0 ? (
              <p className="text-xs text-muted-foreground">
                {unplaced.toLocaleString("en-US")} {unplaced === 1 ? "video is" : "videos are"} not in a month yet: read without a YouTube key, YouTube only says how many
                years ago {unplaced === 1 ? "it" : "they"} went up.{" "}
                {exact && exact.stopped
                  ? "Finding their months stopped; Run again starts it."
                  : "Content opens a few to find where each month starts, about 240 an hour shared by every channel, so a month says Counting until all its videos are found. A YouTube key in Settings → YouTube finds every month at once."}
              </p>
            ) : null}
            <div ref={chartBox} className="h-[260px] w-full min-w-0">
              <ChartContainer config={config} className="h-full w-full">
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10 }}
                    dy={8}
                    ticks={ticks.months.map(monthLabel)}
                    interval={0}
                    tickFormatter={(label: string) => (ticks.years ? label.slice(-4) : label)}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, dx: -5 }} width={Y_AXIS_PX} allowDecimals={measure === "money"} tickFormatter={format} />
                  <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => `${VIDEO_KIND_LABELS[name as VideoKind] ?? name}: ${format(Number(value))}`} />} />
                  {kinds.map((kind, index) => (
                    <Bar key={kind} dataKey={kind} stackId="month" fill={`var(--color-${kind})`} radius={index === kinds.length - 1 ? [3, 3, 0, 0] : undefined} maxBarSize={28} />
                  ))}
                </BarChart>
              </ChartContainer>
            </div>
            {/* The sides named beside their colour, so no side is told by colour alone. */}
            <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              {kinds.map((kind) => (
                <li key={kind} className="flex items-center gap-1.5">
                  <span aria-hidden className="size-2.5 rounded-sm" style={{ background: `var(--color-${kind}, ${config[kind]?.color})` }} />
                  {VIDEO_KIND_LABELS[kind]}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {/* Out of the padded box, so its header band runs to the panel's edges as every list's does
          (Tyler, 29 Nov 2026: "remove the gap"). */}
      {showTable ? (
        <MonthTable
          months={months}
          kinds={kinds}
          valueOf={valueOf}
          format={format}
          counting={counting}
          effort={(month) => monthEfforts.get(month.month) ?? null}
          earned={(month) => {
            if (!hasCpm) return { text: "-", value: -1 }
            if (!monetizedMonths.has(month.month)) return { text: "Not monetized", value: -1 }
            const dollars = Object.values(month.dollars).reduce<number>((sum, value) => sum + (value ?? 0), 0)
            return { text: dollarsText(dollars), value: dollars }
          }}
          onPick={onPickMonth}
        />
      ) : null}
    </ScrollArea>
  )
}

/** The Months table's sortable columns: the month, each side, and the month's views and earnings. */
type MonthColumn = "month" | VideoKind | "views" | "shortViews" | "effort" | "earned"
const MONTH_COLUMNS: readonly MonthColumn[] = ["month", ...VIDEO_KINDS, "views", "shortViews", "effort", "earned"]
const startsDown = () => "desc" as const
/** Each side's count, and the Shorts' views: left out of the Months table while the middle is as narrow as a phone. */
const MONTH_SIDE = cn(TIGHT_COLUMN, "hidden @lg:table-cell")
const MONTH_SHORTS = cn(TIGHT_COLUMN, "hidden @xl:table-cell")
/** A month's Effort: from a 672px middle, after each side and the Shorts' views. */
const MONTH_EFFORT = cn(TIGHT_COLUMN, "hidden @2xl:table-cell")

function MonthTable({
  months,
  kinds,
  valueOf,
  format,
  earned,
  effort,
  counting,
  onPick,
}: {
  months: ReturnType<typeof monthsOf>
  kinds: VideoKind[]
  valueOf: (month: ReturnType<typeof monthsOf>[number], kind: VideoKind) => number
  format: (value: number) => string
  /** What the month earned in words (dollars, "Not monetized", or "-" with no CPM) and as a number to sort by. */
  earned: (month: ReturnType<typeof monthsOf>[number]) => { text: string; value: number }
  /** The month's Effort, or null with no long video of it known. */
  effort: (month: ReturnType<typeof monthsOf>[number]) => EffortScore | null
  /** Months still being counted: a row each saying "Counting", at the foot of any sort but the month's. */
  counting: readonly string[]
  onPick: (month: string) => void
}) {
  // Every heading sorts (Tyler, 29 Nov 2026: "make table header sortable"); newest month first to begin with.
  // Kept as it was left, like every tally sort (Tyler, 29 Nov 2026: "the sorting does not save").
  const { sort, direction, toggleSort } = useRememberedTableSort<MonthColumn>("content-tally-months", MONTH_COLUMNS, { sort: "month", direction: "desc" }, startsDown)
  // Views are the long videos' and live streams' alone, and the Shorts' have a column of their own (Tyler, 29 Nov
  // 2026: "this should only count long form ... Add another col for short from views").
  const longViews = (month: ReturnType<typeof monthsOf>[number]) => month.views.long + month.views.stream
  const shortViews = (month: ReturnType<typeof monthsOf>[number]) => month.views.short
  // The empty months are left out of the table; the chart keeps them for the gaps.
  const kept = months.filter((month) => kinds.some((kind) => month.videos[kind] > 0))
  const rows = sortRows(kept, { sort, direction }, {
    month: (month) => month.month,
    long: (month) => valueOf(month, "long"),
    short: (month) => valueOf(month, "short"),
    stream: (month) => valueOf(month, "stream"),
    views: longViews,
    shortViews,
    effort: (month) => effort(month)?.effort ?? -1,
    earned: (month) => earned(month).value,
  })
  // Months still being counted, in among the others by month, or at the foot of any other sort.
  type Entry = { key: string; month: (typeof kept)[number] | null }
  const known = new Set(kept.map((month) => month.month))
  const waiting: Entry[] = counting.filter((key) => !known.has(key)).map((key) => ({ key, month: null }))
  const sorted: Entry[] = rows.map((month) => ({ key: month.month, month }))
  const entries: Entry[] =
    sort === "month"
      ? [...sorted, ...waiting].sort((a, b) => (direction === "asc" ? a.key.localeCompare(b.key) : b.key.localeCompare(a.key)))
      : [...sorted, ...waiting.sort((a, b) => b.key.localeCompare(a.key))]
  return (
    <Table>
      {/* Every side's views and what the month earned, whatever the bars count (Tyler, 29 Nov 2026:
          "Add 2 new col. Views and "Earned""). */}
      <SortableTableHeader<MonthColumn>
        columns={[
          // A phone shows Month, Views and Earned alone, inside the screen: each side's count comes back from
          // 512px and the Shorts' views from 576px (`MONTH_SIDE`, `MONTH_SHORTS`). The month's own column is as
          // wide as its words, where the table's first column is 320px at least.
          { key: "month", label: "Month", column: "main", className: "min-w-0" },
          ...kinds.map((kind) => ({ key: kind, label: VIDEO_KIND_LABELS[kind], column: "meta" as const, className: MONTH_SIDE })),
          { key: "views", label: "Views", column: "meta", className: TIGHT_COLUMN },
          { key: "shortViews", label: "Shorts views", column: "meta", className: MONTH_SHORTS },
          { key: "effort", label: "Effort", column: "meta", className: MONTH_EFFORT },
          { key: "earned", label: "Earned", column: "meta", className: TIGHT_COLUMN },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
      />
      <TableBody>
        {entries.map(({ key, month }) => (
          // The whole row opens that month's videos; its name is the button a keyboard reaches.
          <TableRow key={key} rowAction={() => onPick(key)}>
            <TableCell column="main" className="min-w-0">
              <button
                type="button"
                className={cn("rounded-sm text-left hover:underline", focusRing)}
                aria-label={`See the videos of ${monthLabel(key)}`}
                onClick={(event) => {
                  event.stopPropagation()
                  onPick(key)
                }}
              >
                {monthLabel(key)}
              </button>
            </TableCell>
            {!month ? (
              // Still being counted: one cell across the figures, so no number stands in for one not known yet.
              <TableCell column="mutedMeta" colSpan={kinds.length + 4}>
                Counting
              </TableCell>
            ) : (
              <>
            {kinds.map((kind) => (
              <TableCell key={kind} column="mutedMeta" className={cn(MONTH_SIDE, "tabular-nums")}>
                {format(valueOf(month, kind))}
              </TableCell>
            ))}
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
              {formatCount(longViews(month))}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(MONTH_SHORTS, "tabular-nums")}>
              {formatCount(shortViews(month))}
            </TableCell>
            <TableCell column="mutedMeta" className={cn(MONTH_EFFORT, "tabular-nums")}>
              <RatingBadge rating={effortPill(effort(month))} />
            </TableCell>
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
              {earned(month).text}
            </TableCell>
              </>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Runs: every run, newest first, and what changed between the newest and the one picked (Part 17). */
export function RunsPane({ tally, olderId }: { tally: TallyView; olderId: string | undefined }) {
  const newestFirst = [...tally.runs].reverse()
  const newest = newestFirst[0]
  const older = newestFirst.find((run) => run.id === olderId && run.id !== newest?.id) ?? newestFirst[1]
  const lines = newest && older ? whatChanged({ ...older.totals, subscribers: older.subscribers }, { ...newest.totals, subscribers: newest.subscribers }, formatCount) : []
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-4 p-5 pl-6">
        <section className="grid gap-1.5">
          <h3 className="text-sm font-medium">{older ? `What changed since ${formatDateTime(older.ranAt)}` : "What changed"}</h3>
          {!newest ? (
            <p className="text-sm text-muted-foreground">{notReadLine(tally)}</p>
          ) : !older ? (
            <p className="text-sm text-muted-foreground">
              {tally.saved ? "There is one run so far. Saved tallies run again every week, or press Run again." : "There is one run so far. Save the tally and it runs again every week."}
            </p>
          ) : lines.length ? (
            <ul className="grid gap-0.5 text-sm">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing changed between these two runs.</p>
          )}
        </section>
      </div>
      {/* Out of the padded box, so its header band runs to the panel's edges as every list's does, and every
          heading sorts, as IG Account Tracker's Runs table does (Tyler, 1 Dec 2026: "The YT channel tracker runs
          tab run table should be edge to edge and header should be sortable"). */}
      {newestFirst.length ? (
        <RunTable runs={tally.runs} list={tally.effortList} marked={new Set([newest?.id, older?.id].filter((id): id is string => Boolean(id)))} />
      ) : null}
    </ScrollArea>
  )
}

type RunColumn = "run" | "read" | "long" | "short" | "longViews" | "shortViews" | "subscribers" | "effort"
const RUN_COLUMNS: readonly RunColumn[] = ["run", "read", "long", "short", "longViews", "shortViews", "subscribers", "effort"]
/** A run's Effort: from a 576px middle, so a week-to-week change is in view before the views come in. */
const RUN_EFFORT = cn(TIGHT_COLUMN, "hidden @xl:table-cell")

/**
 * Every run, newest first to begin with, the sort kept in this browser as every tally sort is. Every column is as
 * wide as its figures, and the run's own no wider than its date: the table's first column is 320px at least,
 * which pushed "Shorts views" past the panel's edge at 1440. Read is the first to go as the middle narrows (under
 * 1024px: at 896 Effort ran 18px past the edge), then Subscribers (896px), then the two views (768px). The two
 * runs compared above read in full weight.
 */
function RunTable({ runs, list, marked }: { runs: TallyRun[]; list: EffortList | null; marked: Set<string> }) {
  const { sort, direction, toggleSort } = useRememberedTableSort<RunColumn>("content-yt-tally-runs", RUN_COLUMNS, { sort: "run", direction: "desc" }, startsDown)
  // Each run's Effort from the sums it kept, against the list as it is now (Tyler, 7 Dec 2026, picking "Effort in the Runs tab").
  const efforts = new Map(runs.map((run) => [run.id, effortFrom(run.effort, list)]))
  const rows = sortRows(runs, { sort, direction }, {
    run: (run) => run.ranAt,
    read: (run) => run.readBy,
    long: (run) => run.totals.long.videos,
    short: (run) => run.totals.short.videos,
    longViews: (run) => run.totals.long.views ?? -1,
    shortViews: (run) => run.totals.short.views ?? -1,
    subscribers: (run) => run.subscribers ?? -1,
    effort: (run) => efforts.get(run.id)?.effort ?? -1,
  })
  return (
    <Table>
      <SortableTableHeader<RunColumn>
        columns={[
          { key: "run", label: "Run", column: "main", className: "min-w-0" },
          { key: "read", label: "Read", column: "meta", className: cn(TIGHT_COLUMN, "hidden @5xl:table-cell") },
          { key: "long", label: "Long videos", column: "meta", className: TIGHT_COLUMN },
          { key: "short", label: "Shorts", column: "meta", className: TIGHT_COLUMN },
          { key: "longViews", label: "Long views", column: "meta", className: cn(TIGHT_COLUMN, "hidden @3xl:table-cell") },
          { key: "shortViews", label: "Shorts views", column: "meta", className: cn(TIGHT_COLUMN, "hidden @3xl:table-cell") },
          { key: "subscribers", label: "Subscribers", column: "meta", className: cn(TIGHT_COLUMN, "hidden @4xl:table-cell") },
          { key: "effort", label: "Effort", column: "meta", className: RUN_EFFORT },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
      />
      <TableBody>
        {rows.map((run) => (
          <RunRow key={run.id} run={run} effort={efforts.get(run.id) ?? null} marked={marked.has(run.id)} />
        ))}
      </TableBody>
    </Table>
  )
}

function RunRow({ run, effort, marked }: { run: TallyRun; effort: EffortScore | null; marked: boolean }) {
  return (
    <TableRow>
      <TableCell column="main" className={cn("min-w-0", marked && "font-medium")}>
        {formatDateTime(run.ranAt)}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden @5xl:table-cell")}>
        {/* Part 43: a run without the key has rounded views and no likes for its older videos. */}
        {run.readBy === "key" ? "With the key" : "Without a key"}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
        {run.totals.long.videos.toLocaleString("en-US")}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
        {run.totals.short.videos.toLocaleString("en-US")}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums @3xl:table-cell")}>
        {formatCount(run.totals.long.views)}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums @3xl:table-cell")}>
        {formatCount(run.totals.short.views)}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums @4xl:table-cell")}>
        {formatCount(run.subscribers)}
      </TableCell>
      <TableCell column="mutedMeta" className={cn(RUN_EFFORT, "tabular-nums")}>
        <RatingBadge rating={effortPill(effort)} />
      </TableCell>
    </TableRow>
  )
}
