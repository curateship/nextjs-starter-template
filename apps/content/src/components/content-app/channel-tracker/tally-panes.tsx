import type * as React from "react"
import { CalendarDaysIcon, ChartNoAxesColumnIcon, EyeIcon, FilmIcon, RadioIcon, SmartphoneIcon, TimerIcon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { SettingsWords } from "@/components/content-app/settings-words"
import { CountCell, dollarsText, Fact, NO_CPM_LINE, SideMoney, totalDollars } from "@/components/content-app/channel-tracker/tally-parts"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PropertyRows } from "@/components/shared/property-rows"
import { SortableTableHeader } from "@/components/shared/sortable-table-header"
import { NoneCell } from "@/components/shared/table-cells"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import type { TallyRun, TallyView } from "@/lib/api/content-app/channel-tracker"
import {
  averageViews,
  kindTotals,
  lengthWords,
  monetizedSides,
  monthsOf,
  moneyTotals,
  postingPace,
  usualLength,
  VIDEO_KINDS,
  VIDEO_KIND_LABELS,
  whatChanged,
  type TallyMoneySettings,
  type TallyVideo,
  type VideoKind,
  type VideoMoney,
} from "@/lib/content-app/channel-tracker/tally"
import { monthTicks } from "@/lib/content-app/channel-tracker/month-ticks"
import { useBoxWidth } from "@/lib/content-app/use-box-width"
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { formatDateTime } from "@/lib/format/format-time"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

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
  if (tally.reading) return "Reading the channel. This takes under a minute, longer for a big channel."
  return tally.readError ?? NOT_READ_YET
}

/**
 * The channel's figures, under its facts in the Details card while no video is open (Tyler, 28 Dec 2026: "Combine
 * the rest of the cards (except notes) into the channel card"): what it earned and each side's videos. A tally's
 * time dropdown narrows all of it but the pace, which counts the last 90 days.
 */
export function ChannelSummary({
  tally,
  videos,
  moneyMap,
  money,
}: {
  tally: TallyView
  /** The videos in the time window. */
  videos: TallyVideo[]
  moneyMap: Map<string, VideoMoney>
  money: TallyMoneySettings
}) {
  const unread = notReadLine(tally)
  if (unread) return <DetailNote>{unread}</DetailNote>
  const totals = kindTotals(videos)
  const pace = postingPace(tally.videos)
  const dollars = moneyTotals(videos, moneyMap, money)
  const earning = monetizedSides(videos, moneyMap)
  const total = totalDollars(dollars)
  const shown = VIDEO_KINDS.filter((kind) => kind !== "stream" || totals.stream.videos > 0)

  return (
    <>
      {videos.length ? null : (
        <DetailNote>{tally.videos.length ? "The channel posted nothing in this time. Pick a longer one in the time dropdown." : "The channel has no videos."}</DetailNote>
      )}
      <ChannelGroup title="Earned" value={total === null ? "None" : dollarsText(total)}>
        {total === null ? (
          <DetailNote>{NO_CPM_LINE}</DetailNote>
        ) : (
          <PropertyRows>
            {shown.map((kind) => (
              <Fact
                key={kind}
                icon={KIND_ICONS[kind]}
                label={VIDEO_KIND_LABELS[kind]}
                value={<SideMoney videos={totals[kind].videos} dollars={dollars[kind]} monetized={earning[kind]} />}
              />
            ))}
          </PropertyRows>
        )}
      </ChannelGroup>
      {shown.map((kind) => {
        const length = usualLength(videos, kind)
        return (
          <ChannelGroup key={kind} title={VIDEO_KIND_LABELS[kind]} value={totals[kind].videos.toLocaleString("en-US")}>
            <PropertyRows>
              <Fact icon={<EyeIcon />} label="Views" value={formatCount(totals[kind].views)} />
              <Fact icon={<ChartNoAxesColumnIcon />} label="Average views" value={formatCount(averageViews(totals[kind]))} />
              <Fact icon={<TimerIcon />} label="Usually runs" value={length === null ? null : lengthWords(length)} />
              <Fact icon={<CalendarDaysIcon />} label="Videos a week" value={String(pace[kind])} />
            </PropertyRows>
          </ChannelGroup>
        )
      })}
    </>
  )
}

const KIND_ICONS: Record<VideoKind, React.ReactNode> = { long: <FilmIcon />, short: <SmartphoneIcon />, stream: <RadioIcon /> }

/**
 * One group of the Channel card, under a line that reaches the card's edges: its name, its figure on grey right
 * after it (Tyler, 1 Jan 2027, of Earned: "move the amount here with a bg"), then its rows.
 */
function ChannelGroup({ title, value, children }: { title: string; value: string; children: React.ReactNode }) {
  return (
    <section className="-mx-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t px-4 pt-4">
      {/* In a panel too narrow for both, the figure goes under the name, as a row's does. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
        <h3 className="text-sm">{title}</h3>
        <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums">{value}</span>
      </div>
      {children}
    </section>
  )
}

/** What the Months chart counts, picked in the header. */
export const MONTH_MEASURES = ["videos", "views", "money"] as const
export type MonthMeasure = (typeof MONTH_MEASURES)[number]
// What a tally earned reads "Earned" everywhere it is shown (Tyler, 29 Nov 2026: "change this to "Earned"");
// the channel's Money card, which holds the CPMs, keeps its name.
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
  moneyMap,
  money,
  measure,
  notRead,
  exact,
  countingMonths,
  onPickMonth,
}: {
  videos: TallyVideo[]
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

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-4 p-5 pl-6">
        {notRead ? (
          <p className="text-sm text-muted-foreground">{notRead}</p>
        ) : !months.length ? (
          <p className="text-sm text-muted-foreground">The channel posted nothing in this time.</p>
        ) : noMoney ? (
          <p className="text-sm text-muted-foreground">Type a CPM on the channel, under Money, to see what each month earned.</p>
        ) : (
          <>
            {/* A read without a key knows an older video only as "5 years ago". Those videos are left out of every
                month until their month is found: the newest 200 are read in full first, then a few older ones
                at a time to find where each month starts (`month-finder.ts`). */}
            {unplaced > 0 ? (
              <p className="text-xs text-muted-foreground">
                {unplaced.toLocaleString("en-US")} {unplaced === 1 ? "video is" : "videos are"} not in a month yet: read without a YouTube key, YouTube only says how many
                years ago {unplaced === 1 ? "it" : "they"} went up.{" "}
                <SettingsWords
                  words={
                    exact && exact.stopped
                      ? "Finding their months stopped; Run again starts it."
                      : "Content opens a few to find where each month starts, about 240 an hour shared by every channel, so a month says Counting until all its videos are found. A YouTube key in Settings → YouTube finds every month at once."
                  }
                />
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
          earned={(month) => {
            if (!hasCpm) return { text: null, value: -1 }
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
type MonthColumn = "month" | VideoKind | "views" | "shortViews" | "earned"
const MONTH_COLUMNS: readonly MonthColumn[] = ["month", ...VIDEO_KINDS, "views", "shortViews", "earned"]
const startsDown = () => "desc" as const
/** Each side's count, and the Shorts' views: left out of the Months table while the middle is as narrow as a phone. */
const MONTH_SIDE = cn(TIGHT_COLUMN, "hidden @lg:table-cell")
const MONTH_SHORTS = cn(TIGHT_COLUMN, "hidden @xl:table-cell")

function MonthTable({
  months,
  kinds,
  valueOf,
  format,
  earned,
  counting,
  onPick,
}: {
  months: ReturnType<typeof monthsOf>
  kinds: VideoKind[]
  valueOf: (month: ReturnType<typeof monthsOf>[number], kind: VideoKind) => number
  format: (value: number) => string
  /** What the month earned in words (dollars, "Not monetized", or null with no CPM) and as a number to sort by. */
  earned: (month: ReturnType<typeof monthsOf>[number]) => { text: string | null; value: number }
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
              <TableCell column="mutedMeta" colSpan={kinds.length + 3}>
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
            <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
              {earned(month).text ?? <NoneCell />}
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
              {tally.saved ? "There is one run so far. Saved tallies run again every week, or click Run again." : "There is one run so far. Save the tally and it runs again every week."}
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
        <RunTable runs={tally.runs} marked={new Set([newest?.id, older?.id].filter((id): id is string => Boolean(id)))} />
      ) : null}
    </ScrollArea>
  )
}

type RunColumn = "run" | "read" | "long" | "short" | "longViews" | "shortViews" | "subscribers"
const RUN_COLUMNS: readonly RunColumn[] = ["run", "read", "long", "short", "longViews", "shortViews", "subscribers"]

/**
 * Every run, newest first to begin with, the sort kept in this browser as every tally sort is. Every column is as
 * wide as its figures, and the run's own no wider than its date: the table's first column is 320px at least,
 * which pushed "Shorts views" past the panel's edge at 1440. Read is the first to go as the middle narrows (under
 * 1024px), then Subscribers (896px), then the two views (768px). The two
 * runs compared above read in full weight.
 */
function RunTable({ runs, marked }: { runs: TallyRun[]; marked: Set<string> }) {
  const { sort, direction, toggleSort } = useRememberedTableSort<RunColumn>("content-yt-tally-runs", RUN_COLUMNS, { sort: "run", direction: "desc" }, startsDown)
  const rows = sortRows(runs, { sort, direction }, {
    run: (run) => run.ranAt,
    read: (run) => run.readBy,
    long: (run) => run.totals.long.videos,
    short: (run) => run.totals.short.videos,
    longViews: (run) => run.totals.long.views ?? -1,
    shortViews: (run) => run.totals.short.views ?? -1,
    subscribers: (run) => run.subscribers ?? -1,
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
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
      />
      <TableBody>
        {rows.map((run) => (
          <RunRow key={run.id} run={run} marked={marked.has(run.id)} />
        ))}
      </TableBody>
    </Table>
  )
}

function RunRow({ run, marked }: { run: TallyRun; marked: boolean }) {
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
        <CountCell value={run.subscribers} />
      </TableCell>
    </TableRow>
  )
}
