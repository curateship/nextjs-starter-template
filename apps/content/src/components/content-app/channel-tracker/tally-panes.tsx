import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { FilmIcon } from "lucide-react"

import { dollarsText, postedWords, totalDollars } from "@/components/content-app/channel-tracker/tally-parts"
import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CoverImage } from "@/components/viral/cover-image"
import type { TallyRun, TallyView } from "@/lib/api/content-app/channel-tracker"
import {
  averageViews,
  bestDay,
  BEST_DAY_MIN_VIDEOS,
  EXACT_NEWEST,
  kindTotals,
  lengthBands,
  lengthWords,
  LONG_BAR_HOURS,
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
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { formatDateTime } from "@/lib/format/format-time"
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
          <PanelCard key={kind} storageId={`channel-tally-side-${kind}`} title={VIDEO_KIND_LABELS[kind]} meta={totals[kind].videos.toLocaleString("en-US")}>
            <DetailRows>
              <DetailRow label="Views" value={formatCount(totals[kind].views)} />
              <DetailRow label="Average views" value={formatCount(averageViews(totals[kind]))} />
              <DetailRow label="Usually runs" value={length === null ? "-" : lengthWords(length)} />
              <DetailRow label={`A week, last ${PACE_DAYS} days`} value={String(pace[kind])} />
            </DetailRows>
          </PanelCard>
        )
      })}
      <PanelCard storageId="channel-tally-split" title="Shorts' share">
        <div className="grid gap-2">
          <DetailRows>
            <DetailRow label="Of every 100 views" value={share === null ? "-" : String(share)} />
          </DetailRows>
          <p className="text-xs text-muted-foreground">{splitWords(tally)}</p>
        </div>
      </PanelCard>
      <PanelCard storageId="channel-tally-money" title="Money" meta={total === null ? undefined : dollarsText(total)}>
        {total === null ? (
          <p className="text-sm text-muted-foreground">Type a CPM for long videos or Shorts in the ⋮, under Money, to see what the channel made.</p>
        ) : (
          <div className="grid gap-2">
            <DetailRows>
              {shown.map((kind) => (
                <DetailRow key={kind} label={VIDEO_KIND_LABELS[kind]} value={dollarsText(dollars[kind])} />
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
        <PanelCard key={kind} storageId={`channel-tally-top-${kind}`} title={`Top 5 ${name(kind)}`}>
          <TopList videos={topVideos(videos, kind)} moneyMap={moneyMap} onOpen={onOpenVideo} empty={`No ${name(kind)} in this time.`} />
        </PanelCard>
      ))}
      <PanelCard storageId="channel-tally-lengths" title="Best length for views" meta="Long videos">
        {bands.length ? (
          <DetailRows>
            {bands.map((band) => (
              <DetailRow key={band.label} label={band.label} value={`${formatCount(band.averageViews)} views · ${band.videos}`} />
            ))}
          </DetailRows>
        ) : (
          <p className="text-sm text-muted-foreground">No long videos in this time.</p>
        )}
      </PanelCard>
      <PanelCard storageId="channel-tally-best-day" title="Best day to post" meta="Days in UTC">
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
      </PanelCard>
      {(["long", "short"] as const).map((kind) => {
        const words = titleWordsThatWin(videos, kind)
        return (
          <PanelCard key={kind} storageId={`channel-tally-words-${kind}`} title={`Title words that win, ${name(kind)}`}>
            {words.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {words.map((word) => (
                  <li key={word.word} className="rounded-md border px-2 py-0.5 text-xs">
                    {word.word} <span className="text-muted-foreground tabular-nums">{word.inBest} of {word.best}</span>
                  </li>
                ))}
              </ul>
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

function TopList({ videos, moneyMap, onOpen, empty }: { videos: TallyVideo[]; moneyMap: Map<string, VideoMoney>; onOpen: (id: string) => void; empty: string }) {
  if (!videos.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ol className="-mx-1.5 grid gap-0.5">
      {videos.map((video, index) => {
        const dollars = moneyMap.get(video.id)?.dollars ?? null
        return (
          <li key={video.id}>
            <button type="button" className={cn("grid w-full grid-cols-[1rem_minmax(0,1fr)] gap-x-2 rounded-md px-1.5 py-1 text-left hover:bg-accent", focusRing)} onClick={() => onOpen(video.id)}>
              <span className="text-xs text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="truncate text-sm">{video.title}</span>
              <span className="col-start-2 text-xs text-muted-foreground tabular-nums">
                {formatCount(video.views)} views{dollars === null ? "" : ` · ${dollarsText(dollars)}`}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

type VideoColumn = "views" | "length" | "posted" | "likes"

/** Each sortable heading's sort, the same as the header's sort dropdown. */
const COLUMN_ORDER: Record<VideoColumn, VideoOrder> = { views: "views", length: "length", posted: "newest", likes: "likes" }
const ORDER_COLUMN: Record<VideoOrder, VideoColumn> = { views: "views", length: "length", newest: "posted", likes: "likes" }

/** Videos: every video of one side in the time window, sorted and searched in the header (Parts 9 to 12, 14). */
export function VideosPane({
  videos,
  kind,
  layout,
  moneyMap,
  openId,
  searching,
  notRead,
  order,
  onOrder,
  onOpen,
}: {
  /** Already narrowed to the side, the window and the search, and sorted. */
  videos: TallyVideo[]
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
}) {
  const empty = notRead ?? (searching ? "No titles match that search." : `No ${VIDEO_KIND_LABELS[kind].toLowerCase()} in this time.`)
  if (layout === "grid") {
    // One side's videos share one shape, so the cards stretch to fill the middle's whole width (Misc 3:
    // "Fill the whole width of the middle panel"): wide ones at least 14rem, upright Shorts at least 8rem,
    // about four and nine across a 1,000px middle.
    const columns = kind === "short" ? "grid-cols-[repeat(auto-fill,minmax(8rem,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]"
    return (
      <ScrollArea className="min-h-0 flex-1">
        {videos.length ? (
          <div className={cn("grid items-start gap-3 p-3 pl-5", columns)}>
            {videos.map((video) => {
              const dollars = moneyMap.get(video.id)?.dollars ?? null
              return (
                <button
                  key={video.id}
                  type="button"
                  aria-pressed={video.id === openId}
                  onClick={() => onOpen(video.id)}
                  className={cn(SHAPED_CARD, "w-full text-left", focusRing, video.id === openId ? "bg-accent" : "hover:bg-accent/60")}
                >
                  <span className={cn("flex w-full items-center justify-center overflow-hidden rounded-md bg-muted", kind === "short" ? "aspect-[9/16]" : "aspect-video")}>
                    <CoverImage src={video.thumbnailUrl} className="size-full object-cover" fallback={<FilmIcon className="size-6 text-muted-foreground" />} />
                  </span>
                  <span className={CARD_NAME}>{video.title}</span>
                  {/* Views, the money in green, then the length, as the table's Length column writes it; a Short
                      read without a key has no length yet. The pieces wrap whole, so a Short's narrow card shows all three. */}
                  <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground tabular-nums">
                    <span>{formatCount(video.views)} views</span>
                    {dollars === null ? null : (
                      <span>
                        <span aria-hidden>· </span>
                        <span className="text-emerald-600 dark:text-emerald-400">{dollarsText(dollars)}</span>
                      </span>
                    )}
                    {video.durationSeconds > 0 ? (
                      <span>
                        <span aria-hidden>· </span>
                        {formatDuration(video.durationSeconds)}
                      </span>
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="p-4 pl-6 text-sm text-muted-foreground">{empty}</p>
        )}
      </ScrollArea>
    )
  }
  return (
    <CrmTable<VideoColumn>
      columns={[
        { key: "title", label: "Video", column: "main", className: "min-w-40", sortable: false },
        { key: "views", label: "Views", column: "meta" },
        { key: "money", label: "Money", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
        { key: "length", label: "Length", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
        { key: "likes", label: "Likes", column: "meta", className: "hidden md:hidden @3xl:table-cell" },
        // Sized to its dates, as the other columns are, so the last one keeps the table's 24px from the edge
        // (Misc 3: "col content is too close to the edge"; a fixed 176px column let "Jun 20, 2025, 10:50 PM" run past it).
        { key: "posted", label: "Posted", column: "meta", className: "hidden md:hidden @lg:table-cell" },
      ]}
      // Every sort is biggest or newest first, as the header's sort dropdown has them.
      sort={ORDER_COLUMN[order]}
      direction="desc"
      onSort={(column) => onOrder(COLUMN_ORDER[column])}
      actions={false}
      empty={videos.length ? null : empty}
    >
      {videos.map((video) => {
        const dollars = moneyMap.get(video.id)?.dollars ?? null
        return (
          <CrmTableRow key={video.id} open={video.id === openId} label={video.title} onOpen={() => onOpen(video.id)} cog={false}>
            <MainCell
              name={video.title}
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
            />
            <TableCell column="mutedMeta" className="tabular-nums">
              {formatCount(video.views)}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @xl:table-cell">
              {dollarsText(dollars)}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @2xl:table-cell">
              {formatDuration(video.durationSeconds) || "-"}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @3xl:table-cell">
              {formatCount(video.likes)}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              {postedWords(video)}
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
  )
}

/** What the Months chart counts, picked in the header. */
export const MONTH_MEASURES = ["videos", "views", "money"] as const
export type MonthMeasure = (typeof MONTH_MEASURES)[number]
export const MONTH_MEASURE_LABELS: Record<MonthMeasure, string> = { videos: "Videos posted", views: "Views", money: "Money" }

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function monthLabel(month: string) {
  const [year, index] = month.split("-").map(Number)
  return `${MONTH_NAMES[index - 1]} ${year}`
}

/** Months: a bar a month of long videos, Shorts and streams, counted as videos, views or money (Parts 15 and 16). */
export function MonthsPane({
  videos,
  moneyMap,
  money,
  measure,
  notRead,
}: {
  videos: TallyVideo[]
  moneyMap: Map<string, VideoMoney>
  money: TallyMoneySettings
  measure: MonthMeasure
  /** No run has read the channel yet. */
  /** What a tally with no run says in place of its videos. */
  notRead: string | null
}) {
  const months = monthsOf(videos, moneyMap, money)
  const kinds = VIDEO_KINDS.filter((kind) => kind !== "stream" || videos.some((video) => video.kind === "stream"))
  const valueOf = (month: (typeof months)[number], kind: VideoKind) =>
    measure === "videos" ? month.videos[kind] : measure === "views" ? month.views[kind] : (month.dollars[kind] ?? 0)
  const config: ChartConfig = Object.fromEntries(kinds.map((kind, index) => [kind, { label: VIDEO_KIND_LABELS[kind], color: seriesColour(index * 2) }]))
  const data = months.map((month) => ({ label: monthLabel(month.month), ...Object.fromEntries(kinds.map((kind) => [kind, valueOf(month, kind)])) }))
  const format = (value: number) => (measure === "money" ? dollarsText(value) : measure === "views" ? formatCount(value) : value.toLocaleString("en-US"))
  const noMoney = measure === "money" && money.longCpm === null && money.shortsCpm === null

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-4 p-5 pl-6">
        {notRead ? (
          <p className="text-sm text-muted-foreground">{notRead}</p>
        ) : !months.length ? (
          <p className="text-sm text-muted-foreground">The channel posted nothing in this time.</p>
        ) : noMoney ? (
          <p className="text-sm text-muted-foreground">Type a CPM in the ⋮, under Money, to see each month's money.</p>
        ) : (
          <>
            {/* Part 40: past the newest videos read in full, a read without a key knows only "5 years ago". */}
            {videos.some((video) => video.roughDate) ? (
              <p className="text-xs text-muted-foreground">
                Read without a YouTube key: videos older than the newest {EXACT_NEWEST} have rough dates, so their months are only roughly right.
              </p>
            ) : null}
            <div className="h-[260px] w-full min-w-0">
              <ChartContainer config={config} className="h-full w-full">
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="0" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} dy={8} interval={data.length > 24 ? 5 : data.length > 12 ? 2 : 0} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, dx: -5 }} width={56} allowDecimals={measure === "money"} tickFormatter={format} />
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
            <MonthTable months={months} kinds={kinds} valueOf={valueOf} format={format} />
          </>
        )}
      </div>
    </ScrollArea>
  )
}

function MonthTable({
  months,
  kinds,
  valueOf,
  format,
}: {
  months: ReturnType<typeof monthsOf>
  kinds: VideoKind[]
  valueOf: (month: ReturnType<typeof monthsOf>[number], kind: VideoKind) => number
  format: (value: number) => string
}) {
  // Newest month first, and the empty months left out of the table; the chart keeps them for the gaps.
  const rows = [...months].reverse().filter((month) => kinds.some((kind) => month.videos[kind] > 0))
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead column="main">Month</TableHead>
          {kinds.map((kind) => (
            <TableHead key={kind} column="meta">
              {VIDEO_KIND_LABELS[kind]}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((month) => (
          <TableRow key={month.month}>
            <TableCell column="main">{monthLabel(month.month)}</TableCell>
            {kinds.map((kind) => (
              <TableCell key={kind} column="mutedMeta" className="tabular-nums">
                {format(valueOf(month, kind))}
              </TableCell>
            ))}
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
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead column="main">Run</TableHead>
              <TableHead column="meta" className="hidden @lg:table-cell">
                Read
              </TableHead>
              <TableHead column="meta">Long videos</TableHead>
              <TableHead column="meta">Shorts</TableHead>
              <TableHead column="meta" className="hidden @xl:table-cell">
                Long views
              </TableHead>
              <TableHead column="meta" className="hidden @xl:table-cell">
                Shorts views
              </TableHead>
              <TableHead column="meta" className="hidden @2xl:table-cell">
                Subscribers
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {newestFirst.map((run) => (
              <RunRow key={run.id} run={run} marked={run.id === newest?.id || run.id === older?.id} />
            ))}
          </TableBody>
        </Table>
      </div>
    </ScrollArea>
  )
}

function RunRow({ run, marked }: { run: TallyRun; marked: boolean }) {
  return (
    <TableRow>
      <TableCell column="main" className={cn(marked && "font-medium")}>
        {formatDateTime(run.ranAt)}
      </TableCell>
      <TableCell column="mutedMeta" className="hidden @lg:table-cell">
        {/* Part 43: a run without the key has rounded views and no likes for its older videos. */}
        {run.readBy === "key" ? "With the key" : "Without a key"}
      </TableCell>
      <TableCell column="mutedMeta" className="tabular-nums">
        {run.totals.long.videos.toLocaleString("en-US")}
      </TableCell>
      <TableCell column="mutedMeta" className="tabular-nums">
        {run.totals.short.videos.toLocaleString("en-US")}
      </TableCell>
      <TableCell column="mutedMeta" className="hidden tabular-nums @xl:table-cell">
        {formatCount(run.totals.long.views)}
      </TableCell>
      <TableCell column="mutedMeta" className="hidden tabular-nums @xl:table-cell">
        {formatCount(run.totals.short.views)}
      </TableCell>
      <TableCell column="mutedMeta" className="hidden tabular-nums @2xl:table-cell">
        {formatCount(run.subscribers)}
      </TableCell>
    </TableRow>
  )
}
