import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowDownAZIcon,
  CalendarIcon,
  CircleDollarSignIcon,
  ClockIcon,
  EyeIcon,
  FilmIcon,
  HistoryIcon,
  ListVideoIcon,
  Loader2Icon,
  type LucideIcon,
  RadioIcon,
  SaveIcon,
  SmartphoneIcon,
  ThumbsUpIcon,
  TrendingUpIcon,
} from "lucide-react"

import { ChannelRecord, channelLink, firstRead } from "@/components/content-app/channel-tracker/channel-record"
import { BackToList } from "@/components/content-app/channel-tracker/project-heading"
import { RunAgainMenu } from "@/components/content-app/channel-tracker/run-again-menu"
import { MONTH_MEASURE_LABELS, MONTH_MEASURES, type MonthMeasure, MonthsPane, notReadLine, RunsPane } from "@/components/content-app/channel-tracker/tally-panes"
import { TallyTimeMenu } from "@/components/content-app/channel-tracker/tally-time-menu"
import { COLUMN_ORDER, ORDER_COLUMN, type VideoColumn, videosTable } from "@/components/content-app/channel-tracker/tally-videos"
import { TrackerWaiting } from "@/components/content-app/channel-tracker/tracker-waiting"
import { useWatchVideo } from "@/components/content-app/channel-tracker/video-player"
import { VideoRecord } from "@/components/content-app/channel-tracker/video-record"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { SectionTabs } from "@/components/content-app/project-tabs"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { getTrackerErrorMessage, keepTally, loadTallyView, pinVideo, removeTallies, runAgain, type TallyView } from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { askedName } from "@/lib/content-app/asked-name"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import { useRememberedTallyTime } from "@/lib/content-app/channel-tracker/remembered-time"
import {
  kindTotals,
  moneyByVideo,
  monthRange,
  searchVideos,
  sortVideos,
  type TallyVideo,
  VIDEO_KIND_LABELS,
  VIDEO_KINDS,
  VIDEO_ORDER_LABELS,
  VIDEO_ORDERS,
  type VideoKind,
  type VideoOrder,
  videoOutlierTimes,
  videosInWindow,
} from "@/lib/content-app/channel-tracker/tally"
import { customRange, TALLY_PANE_LABELS, TALLY_PANES, type TallyPane, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Each choice's icon, for the dropdowns that show the icon alone on a phone. */
const KIND_ICONS: Record<VideoKind, LucideIcon> = { long: FilmIcon, short: SmartphoneIcon, stream: RadioIcon }
const ORDER_ICONS: Record<VideoOrder, LucideIcon> = {
  views: EyeIcon,
  newest: CalendarIcon,
  length: ClockIcon,
  likes: ThumbsUpIcon,
  earned: CircleDollarSignIcon,
  outlier: TrendingUpIcon,
  title: ArrowDownAZIcon,
}
const MEASURE_ICONS: Record<MonthMeasure, LucideIcon> = { videos: ListVideoIcon, views: EyeIcon, money: CircleDollarSignIcon }

/** How often an open tally asks again while the worker reads it without a key: the quick read, then its newest videos one by one. */
const READING_CHECK_MS = 3_000
const EXACT_CHECK_MS = 15_000

/**
 * One tally open in the middle (`workspace/docs/tools.md`): the channel's
 * long videos, Shorts and live streams, read from YouTube.
 *
 * - **The header:** the arrow back to the saved list, Videos, Months and Runs
 *   as tabs, the time dropdown (Part 7, All time first), each tab's own
 *   dropdowns, then one primary button, Save while the tally is not kept yet
 *   and Run again once it is (Tyler, 29 Nov 2026: "the run again button should
 *   be a primary button outside of dropdown").
 * - **The right panel:** the channel, whose project and CPMs change there and
 *   whose footer holds Open on YouTube and Delete, or the video picked, with an
 *   arrow back to the channel. No video opens on its own, so a tally opens on
 *   its channel.
 */
export function TallyScreen({ id, search, projects, frame }: { id: string; search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const read = useLoad(() => loadTallyView(id), getTrackerErrorMessage, { keys: [id] })
  const tally = read.data?.id === id ? read.data : null
  if (!tally) return <TrackerWaiting frame={frame} noun="channel" tabs={<BackToList search={search} />} error={read.error} onRetry={read.retry} words="Opening the tally" />
  return <OpenTally tally={tally} setTally={(next) => read.setData((now) => (typeof next === "function" ? now && next(now) : next))} search={search} projects={projects} frame={frame} />
}

function OpenTally({
  tally,
  setTally,
  search,
  projects,
  frame,
}: {
  tally: TallyView
  /** The tally as it now is, or a change to it as it is when the change lands. */
  setTally: (next: TallyView | ((now: TallyView) => TallyView)) => void
  search: ToolSearch
  projects: ProjectRow[]
  frame: CrmFrame
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const pane: TallyPane = search.pane ?? "videos"
  // The time dropdown's and the kind dropdown's last picks, on any tally, hold until others are (Tyler, 29 Nov 2026:
  // "remember the time dropdown and long/shorts too"); a time or kind in the address, as a pasted link or a month
  // clicked on Months has, wins. A month clicked is a jump to that month, not a pick, so it is not kept.
  const [lastTime, setLastTime] = useRememberedTallyTime()
  const [lastKind, setLastKind] = useRememberedChoice<VideoKind>("content-tally-kind", "long", VIDEO_KINDS)
  const addressRange = React.useMemo(() => customRange({ from: search.from, to: search.to }), [search.from, search.to])
  const addressTime = Boolean(addressRange || search.since)
  const since = search.since ?? (!addressTime && "since" in lastTime ? lastTime.since : null)
  // Custom dates, or a month clicked on Months, in place of the presets.
  const range = addressRange ?? (!addressTime && "range" in lastTime ? lastTime.range : null)
  const timeframe = range ?? since
  const kind: VideoKind = search.kind ?? lastKind
  // The sort last picked, on any tally, holds until another is (Tyler, 29 Nov 2026: "the filter should be saved to
  // the last filter"); one in the address, as a pasted link has, wins.
  const [lastOrder, setLastOrder] = useRememberedChoice<VideoOrder>("content-tally-order", "views", VIDEO_ORDERS)
  const order: VideoOrder = search.order ?? lastOrder
  const pickOrder = (next: VideoOrder) => {
    setLastOrder(next)
    setListSearch({ order: next === "views" ? undefined : next, page: undefined })
  }
  const q = search.q ?? ""
  // A tally starts on the table, as Research's lists do; the switch still offers the grid.
  const [layout, setLayout] = useListLayout("content-tally-layout", "list")
  const [measure, setMeasure] = useRememberedChoice<MonthMeasure>("content-tally-months-measure", "videos", MONTH_MEASURES)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const [read, running] = useAsyncAction(getTrackerErrorMessage)
  const watch = useWatchVideo(tally.isSample)
  // A read without a key happens on the worker, so the tally asks again until it is done (Parts 39 and 40).
  const exactGoing = tally.exact !== null && !tally.exact.stopped && tally.exact.done < tally.exact.target
  const checkEvery = tally.reading ? READING_CHECK_MS : exactGoing ? EXACT_CHECK_MS : null
  const latestSet = React.useRef(setTally)
  React.useEffect(() => {
    latestSet.current = setTally
  })
  React.useEffect(() => {
    if (checkEvery === null) return
    const timer = window.setInterval(() => {
      void loadTallyView(tally.id)
        .then((next) => latestSet.current(next))
        .catch(() => {})
    }, checkEvery)
    return () => window.clearInterval(timer)
  }, [tally.id, checkEvery])
  // A pasted channel that turned out to be one already saved: the saved one opens in its place.
  React.useEffect(() => {
    if (tally.movedTo) void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: tally.movedTo }, replace: true })
  }, [tally.movedTo, navigate, search.tool])

  const money = tally.money
  // The money is worked out over every video, so a video earns the same in every window.
  const moneyMap = React.useMemo(() => moneyByVideo(tally.videos, money), [tally.videos, money])
  // Held against every video of its side, whatever the window, so a video is an outlier in every window alike.
  const outliers = React.useMemo(() => videoOutlierTimes(tally.videos), [tally.videos])
  const inWindow = React.useMemo(() => videosInWindow(tally.videos, timeframe), [tally.videos, timeframe])
  const pins = React.useMemo(() => new Set(tally.pinnedVideos), [tally.pinnedVideos])
  const sorted = React.useMemo(
    () =>
      sortVideos(
        searchVideos(
          inWindow.filter((video) => video.kind === kind),
          q
        ),
        order,
        (video) => moneyMap.get(video.id)?.dollars ?? null,
        outliers
      ),
    [inWindow, kind, q, order, moneyMap, outliers]
  )
  // Pin changes the order alone: a pinned video outside the time, side or search stays hidden.
  const listed = React.useMemo(() => pinnedFirst(sorted, (video) => pins.has(video.id)), [sorted, pins])
  const windowTotals = kindTotals(inWindow)
  const openVideo = tally.videos.find((video) => video.id === search.open) ?? null

  const work = useRecordWork({ describeError: getTrackerErrorMessage, refresh: async () => undefined })
  const { list, shown, pager } = useLocalList({
    // `one` is what the right panel shows, which the button that brings it back names.
    noun: { one: openVideo ? "video" : "channel", many: "videos" },
    rows: pane === "videos" ? listed : [],
    nameOf: (video) => video.title,
    search,
    known: openVideo !== null,
    filterKey: `${pane}|${kind}|${since ?? ""}|${range ? `${range.from}:${range.to}` : ""}|${q}`,
    sortKey: order,
    openFirst: false,
    work,
    describeError: getTrackerErrorMessage,
  })

  const save = () =>
    void run(async () => {
      await keepTally(tally.id)
      setTally((now) => ({ ...now, saved: true }))
    })
  /** The video moves at once, and goes back if the save is refused. */
  const pin = (videoId: string, pinned: boolean) => {
    const show = (on: boolean) =>
      setTally((now) => {
        const others = now.pinnedVideos.filter((each) => each !== videoId)
        return { ...now, pinnedVideos: on ? [...others, videoId] : others }
      })
    show(pinned)
    pinVideo(tally.id, videoId, pinned).catch((error: unknown) => {
      show(!pinned)
      showErrorToast(getTrackerErrorMessage(error))
    })
  }
  const again = (newOnly: boolean) =>
    void read(async () => {
      await runAgain(tally.id, { newOnly })
      setTally(await loadTallyView(tally.id))
    })

  const table = videosTable({ kind, order, moneyMap, outliers, pins, onPin: pin, onWatch: watch })
  const notRead = notReadLine(tally)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<TallyVideo, VideoColumn>
        name="content-tally-videos"
        list={list}
        rows={shown}
        tabs={
          <span className="flex min-w-0 flex-1 items-center gap-1 self-stretch">
            <BackToList search={search} open={tally.saved ? tally.id : undefined} project={tallyProject(tally)} />
            <SectionTabs
              label="Which tab"
              value={pane}
              onValueChange={(next) =>
                setListSearch({ pane: next === "months" || next === "runs" ? next : undefined, open: undefined, q: undefined, run: undefined, page: undefined })
              }
              choices={(["videos", ...TALLY_PANES] as const).map((each) => ({ value: each, label: TALLY_PANE_LABELS[each] }))}
            />
          </span>
        }
        notice={tally.saved ? null : "Not saved yet. Save keeps it in the list, and it then runs again every week."}
        search={pane === "videos" ? { value: q, label: "Search these videos by title" } : null}
        view={
          <>
            <TallyTimeMenu
              since={since}
              range={range}
              onPick={(choice) => {
                setLastTime(choice)
                setListSearch(
                  "range" in choice
                    ? { since: undefined, from: choice.range.from, to: choice.range.to, open: undefined, page: undefined }
                    : { since: choice.since ?? undefined, from: undefined, to: undefined, open: undefined, page: undefined }
                )
              }}
            />
            {pane === "videos" ? (
              <>
                <IconChoiceMenu
                  wide
                  label="Which videos"
                  value={kind}
                  choices={VIDEO_KINDS.map((each) => ({ value: each, label: VIDEO_KIND_LABELS[each], icon: KIND_ICONS[each], count: windowTotals[each].videos }))}
                  onPick={(next) => {
                    setLastKind(next)
                    setListSearch({ kind: next === "long" ? undefined : next, open: undefined, page: undefined })
                  }}
                />
                {/* Left out under 768px wide: a phone's header has no room for it beside Run again, and the
                    table's headings still sort there. */}
                <span className="hidden min-w-0 @3xl:flex">
                  <IconChoiceMenu
                    wide
                    label="Sort"
                    value={order}
                    choices={VIDEO_ORDERS.map((each) => ({ value: each, label: VIDEO_ORDER_LABELS[each], icon: ORDER_ICONS[each] }))}
                    onPick={pickOrder}
                  />
                </span>
              </>
            ) : null}
            {pane === "months" ? (
              <IconChoiceMenu
                label="What the bars count"
                value={measure}
                choices={MONTH_MEASURES.map((each) => ({ value: each, label: MONTH_MEASURE_LABELS[each], icon: MEASURE_ICONS[each] }))}
                onPick={setMeasure}
              />
            ) : null}
            {pane === "runs" && tally.runs.length > 2 ? (
              <IconChoiceMenu
                label="Compared with"
                value={search.run ?? tally.runs[tally.runs.length - 2].id}
                choices={tally.runs.slice(0, -1).reverse().map((each) => ({ value: each.id, label: formatDateTime(each.ranAt), icon: HistoryIcon }))}
                onPick={(next) => setListSearch({ run: next })}
              />
            ) : null}
          </>
        }
        primary={
          <>
            {!tally.saved ? (
              <DashboardToolbarButton type="button" onClick={save} disabled={busy} aria-label="Save this tally">
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : <SaveIcon className="size-4" />}
                <span className="@max-3xl:sr-only">Save</span>
              </DashboardToolbarButton>
            ) : tally.isSample ? null : (
              // The sample never runs again, so it has no Run again.
              <RunAgainMenu running={running || tally.reading} onRun={again} />
            )}
            {/* Said to a screen reader alone and taking no room: the button already reads "Running…", and the blank
                strip a loading row leaves pushed the list down while it ran (Misc 4, Tyler, 5 Dec 2026: "When I press
                run again, there is a gap here"). */}
            {running || (tally.reading && tally.runs.length) ? (
              <span role="status" className="sr-only">
                Reading the channel again
              </span>
            ) : null}
          </>
        }
        main={table.main}
        columns={table.columns}
        // Every sort is biggest or newest first, as the header's sort dropdown has them. Outliers first has no
        // heading of its own, so the column marked is the views it is read against.
        sort={ORDER_COLUMN[order] ?? "views"}
        direction={order === "title" ? "asc" : "desc"}
        onSort={(column) => pickOrder(COLUMN_ORDER[column])}
        usualSort={{ sort: "views", direction: "desc" }}
        onSortReset={() => pickOrder("views")}
        actions={table.actions}
        rowIcons={["watch", "pin"]}
        grid={pane === "videos" ? { layout, onLayout: setLayout, ...table.grid } : undefined}
        instead={
          firstRead(tally) ? (
            <FirstRead progress={tally.readProgress} />
          ) : pane === "months" ? (
            <MonthsPane
              videos={inWindow}
              moneyMap={moneyMap}
              money={money}
              measure={measure}
              notRead={notRead}
              exact={tally.exact}
              countingMonths={tally.countingMonths}
              // A month clicked opens Videos with that month's days alone (Tyler, 29 Nov 2026).
              onPickMonth={(month) => {
                const days = monthRange(month)
                setListSearch({ pane: undefined, since: undefined, from: days.from, to: days.to, open: undefined, q: undefined, run: undefined, page: undefined })
              }}
            />
          ) : pane === "runs" ? (
            <RunsPane tally={tally} olderId={search.run} />
          ) : undefined
        }
        empty={
          notRead || !q ? (
            <InView>{notRead ?? `No ${VIDEO_KIND_LABELS[kind].toLowerCase()} in this time.`}</InView>
          ) : (
            <NoMatches words={q} noun="videos" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          )
        }
        pager={pager}
      />
    ),
    right: openVideo
      ? {
          label: "Video",
          showLabel: "Show the video",
          content: (
            <VideoRecord
              key={openVideo.id}
              video={openVideo}
              tally={tally}
              projects={projects}
              money={moneyMap.get(openVideo.id) ?? null}
              outlier={outliers.get(openVideo.id)}
              onBack={() => setListSearch({ open: undefined })}
            />
          ),
        }
      : {
          label: "Channel",
          showLabel: "Show the channel",
          content: (
            <ChannelRecord
              tally={tally}
              videos={inWindow}
              projects={projects}
              onTally={setTally}
              actions={[
                ...channelLink(tally),
                deleteAction({
                  confirmLabel: "Delete tally",
                  title: `Delete ${askedName(tally.title, "this channel")}?`,
                  description: "Every run goes too. The channel on YouTube is not touched, and it can be tallied again any time.",
                  describeError: getTrackerErrorMessage,
                  work: async () => {
                    await removeTallies([tally.id])
                    void navigate({ to: "/admin/projects", search: { tool: search.tool } })
                  },
                }),
              ]}
            />
          ),
        },
  })
}

/**
 * The first read of a new channel: a bar that fills as the worker finishes each step, with "Tallying videos" under
 * it, and the right panel the channel's name alone (Tyler, 29 Nov 2026: "The middle and right panel should be
 * empty", then "instead of the circle loading, can you add a bar that fills up so we can know the progression").
 */
function FirstRead({ progress }: { progress: number }) {
  return (
    <div className="grid min-h-0 flex-1 place-items-center p-6">
      <div className="grid w-full max-w-72 justify-items-center gap-3 text-sm text-muted-foreground">
        <div
          role="progressbar"
          aria-label="Tallying videos"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="h-2 w-full overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${progress}%` }} />
        </div>
        Tallying videos
      </div>
    </div>
  )
}
