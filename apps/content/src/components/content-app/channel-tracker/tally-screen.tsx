import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  BookmarkPlusIcon,
  ArrowDownAZIcon,
  CalendarIcon,
  ChartColumnIcon,
  CircleDollarSignIcon,
  ClockIcon,
  ExternalLinkIcon,
  EyeIcon,
  FilmIcon,
  GaugeIcon,
  HistoryIcon,
  ListFilterIcon,
  ListVideoIcon,
  Loader2Icon,
  PlayIcon,
  RadioIcon,
  SaveIcon,
  SmartphoneIcon,
  SubtitlesIcon,
  ThumbsUpIcon,
  Trash2Icon,
  TrendingUpIcon,
  type LucideIcon,
  ClapperboardIcon,
  DollarSignIcon,
  TvIcon,
} from "lucide-react"

import { TallyNotesCard } from "@/components/content-app/channel-tracker/tally-notes"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ContentLayoutSwitch, useContentLayout } from "@/components/content-app/content-layout"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { PickProjectDialog } from "@/components/content-app/pick-project-dialog"
import { ProjectTabs } from "@/components/content-app/project-tabs"
import { ChannelAvatar, Figures, postedWords, videoMoneyText } from "@/components/content-app/channel-tracker/tally-parts"
import {
  MONTH_MEASURE_LABELS,
  MONTH_MEASURES,
  ChannelSummary,
  notReadLine,
  MonthsPane,
  RunsPane,
  VideosPane,
  type MonthMeasure,
} from "@/components/content-app/channel-tracker/tally-panes"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup, PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { InspectorCollapseAllButton, InspectorCollapseAllProvider, useInspectorCollapseAll } from "@/components/shared/inspector-card"
import { PanelCard } from "@/components/shared/panel-card"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { RunAgainMenu } from "@/components/content-app/channel-tracker/run-again-menu"
import { TallyTimeMenu } from "@/components/content-app/channel-tracker/tally-time-menu"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { InlineError } from "@/components/ui/inline-error"
import { LoadingRow } from "@/components/ui/loading-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import {
  fileTally,
  getTrackerErrorMessage,
  keepTally,
  loadTallyView,
  pinVideo,
  removeTallies,
  runAgain,
  saveTallyMoney,
  saveTallyNotes,
  type TallyView,
} from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { saveToVaultFn } from "@/lib/api/viral/viral-vault"
import {
  DEFAULT_WATCHED_OUT_OF_100,
  kindTotals,
  lengthWords,
  MONETIZED_WORDS,
  moneyByVideo,
  monetizedGuess,
  readCpm,
  searchVideos,
  sortVideos,
  monthRange,
  VIDEO_KIND_LABELS,
  VIDEO_KINDS,
  VIDEO_ORDER_LABELS,
  VIDEO_ORDERS,
  usualLength,
  videoOutlierTimes,
  videosInWindow,
  videoUrl,
  type TallyMoneySettings,
  type TallyVideo,
  type VideoKind,
  type VideoMoney,
  type VideoOrder,
} from "@/lib/content-app/channel-tracker/tally"
import { isOutlier, OUTLIER_TIMES, timesText } from "@/lib/content-app/outliers"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import {
  customRange,
  EFFORT_GAP_LABELS,
  EFFORT_GAPS,
  TALLY_PANE_LABELS,
  TALLY_PANES,
  type EffortGap,
  type TallyPane,
  type ToolSearch,
} from "@/lib/content-app/channel-tracker/tools-search"
import {
  EFFORT_CHECK_LABELS,
  EFFORT_CHECKS,
  outlierEffortWords,
  outliersEffort,
  videoEffort,
  type EffortScore,
} from "@/lib/content-app/channel-tracker/effort"
import { formatDateTime } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedTallyTime } from "@/lib/content-app/channel-tracker/remembered-time"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import { ProjectChoice } from "@/components/content-app/record-picture"

/** Each choice's icon, for the dropdowns that show the icon alone on a phone. */
const KIND_ICONS: Record<VideoKind, LucideIcon> = { long: FilmIcon, short: SmartphoneIcon, stream: RadioIcon }
const ORDER_ICONS: Record<VideoOrder, LucideIcon> = {
  views: EyeIcon,
  newest: CalendarIcon,
  length: ClockIcon,
  likes: ThumbsUpIcon,
  earned: CircleDollarSignIcon,
  outlier: TrendingUpIcon,
  effort: GaugeIcon,
  title: ArrowDownAZIcon,
}
const GAP_ICONS: Record<EffortGap | "all", LucideIcon> = { all: ListFilterIcon, subtitles: SubtitlesIcon, timestamps: ClockIcon }
const PANE_ICONS: Record<TallyPane, LucideIcon> = { videos: ListVideoIcon, months: ChartColumnIcon, runs: HistoryIcon }
const MEASURE_ICONS: Record<MonthMeasure, LucideIcon> = { videos: ListVideoIcon, views: EyeIcon, money: CircleDollarSignIcon }

/** How long after the last letter a money box saves. */
const SAVE_DELAY_MS = 700

/** How often an open tally asks again while the worker reads it without a key: the quick read, then its newest videos one by one. */
const READING_CHECK_MS = 3_000
const EXACT_CHECK_MS = 15_000

/**
 * One tally open in the middle (`workspace/docs/tools.md`): the channel's
 * long videos, Shorts and live streams, read from YouTube.
 *
 * - **The header:** the arrow back to the saved list, the channel's name,
 *   Videos, Months and Runs as tabs, then the time dropdown (Part 7, All time
 *   first), each tab's own dropdowns, then one primary button, Save while the
 *   tally is not kept yet and Run again once it is (Tyler, 29 Nov 2026: "the
 *   run again button should be a primary button outside of dropdown"), which
 *   opens its two choices, Get new videos and Refresh everything
 *   (`RunAgainMenu`), and
 *   the ⋮ last: Money (the two CPMs and the share watched), Project, Open on
 *   YouTube and Delete.
 * - **The right panel:** the channel and its summary, or the video picked,
 *   with an arrow back to the channel. No video opens on its own, so a tally
 *   opens on its summary.
 */
export function TallyScreen({ id, search, projects, frame }: { id: string; search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const read = useLoad(() => loadTallyView(id), getTrackerErrorMessage, { keys: [id] })
  const tally = read.data?.id === id ? read.data : null
  if (!tally) {
    return frame({
      ids: [],
      middle: (
        <>
          <ListHeader tabs={<BackToList search={search} />} search={null} massSelect={null} menuLabel="More for this tally" />
          {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Opening the tally" />}
        </>
      ),
      right: { label: "Channel", showLabel: "Show the channel", content: <EmptyRecord title="Channel" icon={null} line="" loading hideLabel="Hide the channel" /> },
    })
  }
  return <OpenTally tally={tally} setTally={(next) => read.setData((now) => (typeof next === "function" ? now && next(now) : next))} search={search} projects={projects} frame={frame} />
}

/**
 * The way back, then a title when there is one. A tally has none: the right panel names the channel (Misc 3,
 * 29 Nov 2026: "Remove the title"). The way back is the tracker's Projects table, or with `project` the project's
 * tallies (Tyler, 2 Dec 2026: "a project table instead of all the channels", then of IG Account Tracker, "do the
 * same feature"). `open` is the row picked on arrival: the tally just left, or the project.
 */
export function BackToList({
  search,
  title,
  open,
  project,
}: {
  search: ToolSearch
  title?: string
  open?: string
  /** The project whose channels Back opens: its id, or `NO_PROJECT`, and its name. */
  project?: { id: string; name: string }
}) {
  const navigate = useNavigate()
  const label = project ? `Back to ${project.name}` : "Back to projects"
  const back = { tool: search.tool, ...(project ? { project: project.id } : {}), ...(open ? { open } : {}) }
  return (
    <span className="flex min-w-0 items-center gap-1">
      <PanelReopenButton side="left" label="Show the Projects page" />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={() => void navigate({ to: "/admin/projects", search: back })}>
            <ArrowLeftIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      {title ? <h2 className="min-w-0 truncate text-[0.891rem] font-medium">{title}</h2> : null}
    </span>
  )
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
  // pressed on Months has, wins. A month pressed is a jump to that month, not a pick, so it is not kept.
  const [lastTime, setLastTime] = useRememberedTallyTime()
  const [lastKind, setLastKind] = useRememberedChoice<VideoKind>("content-tally-kind", "long", VIDEO_KINDS)
  const addressRange = React.useMemo(() => customRange({ from: search.from, to: search.to }), [search.from, search.to])
  const addressTime = Boolean(addressRange || search.since)
  const since = search.since ?? (!addressTime && "since" in lastTime ? lastTime.since : null)
  // Custom dates, or a month pressed on Months, in place of the presets.
  const range = addressRange ?? (!addressTime && "range" in lastTime ? lastTime.range : null)
  const timeframe = range ?? since
  const kind: VideoKind = search.kind ?? lastKind
  // Effort is long videos' alone (Tyler, 7 Dec 2026: "Long videos only"): on Shorts and streams its sort and filter
  // are not offered, and a sort or filter picked on long videos is set aside there.
  const effortSide = kind === "long"
  // The sort last picked, on any tally, holds until another is (Tyler, 29 Nov 2026: "the filter should be saved to
  // the last filter"); one in the address, as a pasted link has, wins.
  const [lastOrder, setLastOrder] = useRememberedChoice<VideoOrder>("content-tally-order", "views", VIDEO_ORDERS)
  const picked: VideoOrder = search.order ?? lastOrder
  const pickOrder = (next: VideoOrder) => {
    setLastOrder(next)
    setListSearch({ order: next === "views" ? undefined : next })
  }
  const order: VideoOrder = picked === "effort" && !effortSide ? "views" : picked
  const gap = effortSide ? search.gap : undefined
  const q = search.q ?? ""
  // A tally starts on the table, as Research's lists do; the switch still offers the grid.
  const [layout, setLayout] = useContentLayout("content-tally-layout", "list")
  const [measure, setMeasure] = useRememberedChoice<MonthMeasure>("content-tally-months-measure", "videos", MONTH_MEASURES)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const [read, running] = useAsyncAction(getTrackerErrorMessage)
  const [deleting, setDeleting] = React.useState(false)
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
  // Each long video's Effort ranked on the saved list, the same in every window.
  const efforts = React.useMemo(() => new Map(tally.videos.map((video) => [video.id, videoEffort(video, tally.effortList)])), [tally.videos, tally.effortList])
  const inWindow = React.useMemo(() => videosInWindow(tally.videos, timeframe), [tally.videos, timeframe])
  // Long videos the Effort filter cannot judge yet, as their subtitles or timestamps are not read (Polish/10 Part 14).
  const unread = React.useMemo(
    () =>
      gap
        ? searchVideos(
            inWindow.filter((video) => video.kind === "long" && (gap === "subtitles" ? video.subtitleLines === null : video.timestamps === null)),
            q
          ).length
        : 0,
    [gap, inWindow, q]
  )
  const pins = React.useMemo(() => new Set(tally.pinnedVideos), [tally.pinnedVideos])
  const sorted = React.useMemo(
    () =>
      sortVideos(
        searchVideos(
          inWindow.filter((video) => video.kind === kind && (!gap || (gap === "subtitles" ? video.subtitleLines === 0 : video.timestamps === 0))),
          q
        ),
        order,
        (video) => moneyMap.get(video.id)?.dollars ?? null,
        outliers,
        (video) => efforts.get(video.id)?.effort ?? null
      ),
    [inWindow, kind, gap, q, order, moneyMap, outliers, efforts]
  )
  // Pin changes the order alone: a pinned video outside the time, side or search stays hidden.
  const listed = React.useMemo(() => pinnedFirst(sorted, (video) => pins.has(video.id)), [sorted, pins])
  // What the outliers listed had in common (Tyler, 7 Dec 2026, picking "Outliers' effort"), with Outliers first picked.
  const outlierLines = React.useMemo(
    () =>
      order === "outlier" && effortSide
        ? outliersEffort(
            listed.filter((video) => isOutlier(outliers.get(video.id))),
            usualLength(tally.videos, "long")
          )
        : [],
    [order, effortSide, listed, outliers, tally.videos]
  )
  const windowTotals = kindTotals(inWindow)
  const openVideo = tally.videos.find((video) => video.id === search.open) ?? null
  const ids = pane === "videos" ? listed.map((video) => video.id) : []
  const [pressedId, setPressedId] = React.useState<string>()
  const openOne = (videoId: string) => {
    setPressedId(videoId)
    setListSearch({ open: videoId })
  }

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
  const remove = async () => {
    const ok = await run(async () => {
      await removeTallies([tally.id])
      void navigate({ to: "/admin/projects", search: { tool: search.tool } })
    })
    if (ok) setDeleting(false)
  }

  const paneChoices = (["videos", ...TALLY_PANES] as const).map((each) => ({ value: each, label: TALLY_PANE_LABELS[each] }))
  const pickPane = (next: TallyPane) =>
    setListSearch({ pane: next === "months" || next === "runs" ? next : undefined, open: undefined, q: undefined, run: undefined })

  const choices = (
    <HeaderChoice>
      {/* Each dropdown cuts its words short before anything is pushed past the header's edge, and is its icon
          alone in a narrow header (`IconChoiceMenu`). */}
      <span className="flex min-w-0 shrink items-center gap-1">
        <TallyTimeMenu
          since={since}
          range={range}
          onPick={(choice) => {
            setLastTime(choice)
            setListSearch(
              "range" in choice
                ? { since: undefined, from: choice.range.from, to: choice.range.to, open: undefined }
                : { since: choice.since ?? undefined, from: undefined, to: undefined, open: undefined }
            )
          }}
        />
        {pane === "videos" ? (
          <>
            {/* The icon alone in a header under 768px wide, as Content's kind dropdowns are (`list-header.md`). */}
            <IconChoiceMenu
              wide
              label="Which videos"
              value={kind}
              choices={VIDEO_KINDS.map((each) => ({ value: each, label: VIDEO_KIND_LABELS[each], icon: KIND_ICONS[each], count: windowTotals[each].videos }))}
              onPick={(next) => {
                setLastKind(next as VideoKind)
                setListSearch({ kind: next === "long" ? undefined : next, open: undefined })
              }}
            />
            {/* Left out under 768px wide: a phone's header has no room for it beside Run again, and the
                table's Views heading still sorts there. */}
            <span className="hidden min-w-0 @3xl:flex">
              <IconChoiceMenu
                wide
                label="Sort"
                value={order}
                choices={VIDEO_ORDERS.filter((each) => each !== "effort" || effortSide).map((each) => ({ value: each, label: VIDEO_ORDER_LABELS[each], icon: ORDER_ICONS[each] }))}
                onPick={(next) => pickOrder(next as VideoOrder)}
              />
            </span>
            {/* Long videos missing subtitles or timestamps (Tyler, 7 Dec 2026, picking "Missing-effort filter"). At
                every width, the icon alone under 768px as the kind is: unlike Sort, no heading stands in for it. */}
            {effortSide ? (
              <IconChoiceMenu
                wide
                label="Effort filter"
                value={gap ?? "all"}
                choices={(["all", ...EFFORT_GAPS] as const).map((each) => ({ value: each, label: EFFORT_GAP_LABELS[each], icon: GAP_ICONS[each] }))}
                onPick={(next) => setListSearch({ gap: next === "all" ? undefined : next, open: undefined })}
              />
            ) : null}
          </>
        ) : null}
        {/* Months' and Runs' own dropdowns are the icon alone on a phone too, where their words were cut short
            ("Videos p..."). */}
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
      </span>
    </HeaderChoice>
  )

  const middle = (
    <>
      <ListHeader
        tabs={
          // Never narrower than the back arrow and the tabs, so neither is drawn over: the dropdowns after them cut
          // their words short instead.
          <span className="flex shrink-0 items-center gap-1 self-stretch">
            <BackToList search={search} open={tally.saved ? tally.id : undefined} project={tallyProject(tally)} />
            {/* Tabs from a 1,024px header, the narrowest that holds the arrow, the three tabs and every button
                with its words whole. Below that the same tabs are a dropdown in their place, as the Commenting
                block's lists are (`network-panes.tsx`): at 768px the tabs ran under the search icon and over the
                arrow (polish batch 7, 30 Nov 2026). */}
            <span className="hidden shrink-0 self-stretch @5xl:flex">
              <ProjectTabs value={pane} onValueChange={(next) => pickPane(next as TallyPane)} choices={paneChoices} />
            </span>
            <span className="flex min-w-0 shrink-0 @5xl:hidden">
              <IconChoiceMenu wordsAlone label="Which tab" value={pane} onPick={pickPane} choices={paneChoices.map((each) => ({ ...each, icon: PANE_ICONS[each.value] }))} />
            </span>
          </span>
        }
        choices={choices}
        end={<PanelReopenButton side="right" label={openVideo ? "Show the video" : "Show the channel"} />}
        menuLabel="More for this tally"
        search={
          pane === "videos"
            ? {
                name: "tally-video-search",
                label: "Search these videos by title",
                placeholder: "Search titles",
                value: q,
                onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, open: undefined }),
              }
            : null
        }
        massSelect={null}
        primary={
          <>
            {pane === "videos" ? <ContentLayoutSwitch layout={layout} onChange={setLayout} /> : null}
            {!tally.saved ? (
              <DashboardToolbarButton type="button" onClick={save} disabled={busy} aria-label="Save this tally">
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : <SaveIcon className="size-4" />}
                <span className="@max-3xl:sr-only">Save</span>
              </DashboardToolbarButton>
            ) : tally.isSample ? null : (
              // The sample never runs again, so it has no Run again.
              <RunAgainMenu running={running || tally.reading} onRun={again} />
            )}
            <TallyMenu tally={tally} projects={projects} busy={busy || running} onTally={setTally} onDelete={() => setDeleting(true)} />
          </>
        }
      />
      {!tally.saved ? (
        <p className="border-b px-6 py-2 text-xs text-muted-foreground">Not saved yet. Save keeps it in the list, and it then runs again every week.</p>
      ) : null}
      {/* Said to a screen reader alone and taking no room: the button already reads "Running…", and the blank
          strip a loading row leaves pushed the list down while it ran (Misc 4, Tyler, 5 Dec 2026: "When I press
          run again, there is a gap here"). */}
      {running || (tally.reading && tally.runs.length) ? (
        <span role="status" className="sr-only">
          {tally.reading ? "Reading the channel again without a YouTube key" : "Reading the channel again"}
        </span>
      ) : null}
      {/* The first read of a new channel: the middle holds a bar that fills as the worker finishes each step,
          with "Tallying videos" under it, and the right panel the channel's name alone (Tyler, 29 Nov 2026: "The
          middle and right panel should be empty", then "instead of the circle loading, can you add a bar that
          fills up so we can know the progression"). */}
      {firstRead(tally) ? (
        <div className="grid min-h-0 flex-1 place-items-center p-6">
          <div className="grid w-full max-w-72 justify-items-center gap-3 text-sm text-muted-foreground">
            <div
              role="progressbar"
              aria-label="Tallying videos"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={tally.readProgress}
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${tally.readProgress}%` }} />
            </div>
            Tallying videos
          </div>
        </div>
      ) : pane === "videos" ? (
        <>
        {outlierLines.length ? (
          <p className="border-b px-6 py-2 text-xs text-muted-foreground">{outlierLines.map(outlierEffortWords).join(" · ")}.</p>
        ) : null}
        {unread ? (
          <p className="border-b px-6 py-2 text-xs text-muted-foreground">
            {unread.toLocaleString("en-US")} long {unread === 1 ? "video" : "videos"} not read yet {unread === 1 ? "is" : "are"} left out.
          </p>
        ) : null}
        <VideosPane
          videos={listed}
          efforts={effortSide ? efforts : null}
          kind={kind}
          layout={layout}
          moneyMap={moneyMap}
          outliers={outliers}
          openId={search.open}
          searching={Boolean(q)}
          notRead={notReadLine(tally)}
          order={order}
          onOrder={pickOrder}
          onOpen={openOne}
          pins={pins}
          onPin={pin}
        />
        </>
      ) : pane === "months" ? (
        <MonthsPane
          videos={inWindow}
          effortList={tally.effortList}
          moneyMap={moneyMap}
          money={money}
          measure={measure}
          notRead={notReadLine(tally)}
          exact={tally.exact}
          countingMonths={tally.countingMonths}
          // A month pressed opens Videos with that month's days alone (Tyler, 29 Nov 2026).
          onPickMonth={(month) => {
            const days = monthRange(month)
            setListSearch({ pane: undefined, since: undefined, from: days.from, to: days.to, open: undefined, q: undefined, run: undefined })
          }}
        />
      ) : (
        <RunsPane tally={tally} olderId={search.run} />
      )}
    </>
  )

  return frame({
    ids,
    showMiddleFor: `${pane}|${kind}|${since ?? ""}|${range ? `${range.from}:${range.to}` : ""}|${q}|${gap ?? ""}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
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
              effort={efforts.get(openVideo.id) ?? null}
              onBack={() => setListSearch({ open: undefined })}
            />
          ),
        }
      : {
          label: "Channel",
          showLabel: "Show the channel",
          content: <ChannelRecord tally={tally} summary={<ChannelSummary tally={tally} videos={inWindow} moneyMap={moneyMap} money={money} onOpenVideo={openOne} />} />,
        },
    windows: (
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${tally.title}?`}
        description="Every run of it goes too. The channel on YouTube is not touched, and it can be tallied again any time."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => void remove()}
      />
    ),
  })
}

/** The project row's "no project" choice. */
const NO_PROJECT_PICK = "none"

/**
 * The tally's ⋮, the record ⋮ every ⋮ in Content shares (`record-menu.md`):
 * the Channel group's Money, which opens a small box with the CPMs and saves
 * them itself, and Project, picked at one press; then Open on YouTube and
 * Delete in red. Run again is the header's own button.
 */
function TallyMenu({
  tally,
  projects,
  busy,
  onTally,
  onDelete,
}: {
  tally: TallyView
  projects: ProjectRow[]
  busy: boolean
  onTally: (next: TallyView) => void
  onDelete: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const money = tally.money
  // A project deleted since reads as none, as the tally's own row does.
  const projectId = tally.projectId && projects.some((project) => project.id === tally.projectId) ? tally.projectId : null
  const projectName = projectId ? (projects.find((project) => project.id === projectId)?.name ?? tally.projectName) : null
  const moneyValue = [money.longCpm === null ? null : `$${money.longCpm}`, money.shortsCpm === null ? null : `$${money.shortsCpm}`].filter(Boolean).join(" · ") || "No CPM"

  const changeProject = (next: string | null) => {
    const was = tally
    onTally({ ...tally, projectId: next, projectName: projects.find((project) => project.id === next)?.name ?? null })
    fileTally(tally.id, next).catch((error: unknown) => {
      onTally(was)
      showErrorToast(getTrackerErrorMessage(error))
    })
  }
  const act = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  return (
    <>
      {/* No spinner beside this ⋮: nothing in it runs long, and Save and Run again turn their own (Tyler, 13 Dec
          2026: "remove this extra loading animation"). */}
      <TabbedMenu
        label="More for this tally"
        align="end"
        width="20.4rem"
        open={open}
        onOpenChange={setOpen}
        tabs={[
          {
            value: "general",
            label: "General",
            content: (
              <RecordMenuBody>
                <PickGroup title="Channel">
                  <PickRow label="Money" value={moneyValue} empty={moneyValue === "No CPM"}>
                    <MoneyFields tally={tally} onTally={onTally} />
                  </PickRow>
                  <PickMenuRow
                    label="Project"
                    value={projectName ?? "None"}
                    empty={!projectName}
                    options={[{ value: NO_PROJECT_PICK, label: "No project" }, ...projects.map((project) => ({ value: project.id, label: <ProjectChoice projectId={project.id} name={project.name} /> }))]}
                    selected={projectId ?? NO_PROJECT_PICK}
                    onPick={(next) => changeProject(next === NO_PROJECT_PICK ? null : next)}
                  />
                </PickGroup>
                <RecordMenuActions>
                  {/* The sample's channel is made up, and a pasted @handle has no channel until the worker reads it. */}
                  {tally.isSample || !tally.channelId ? null : (
                    <MenuAction
                      icon={<ExternalLinkIcon className="size-4" />}
                      onClick={act(() => window.open(`https://www.youtube.com/channel/${tally.channelId}`, "_blank", "noopener,noreferrer"))}
                    >
                      Open on YouTube
                    </MenuAction>
                  )}
                  <MenuAction destructive icon={<Trash2Icon className="size-4" />} disabled={busy} onClick={act(onDelete)}>
                    Delete
                  </MenuAction>
                </RecordMenuActions>
              </RecordMenuBody>
            ),
          },
        ]}
      />
    </>
  )
}

/**
 * The two CPMs and the share watched (Part 13), saving 700ms after the last
 * letter and at once when a box is left. A box that fails its check keeps
 * what was typed, is marked, and is not sent.
 */
function MoneyFields({ tally, onTally }: { tally: TallyView; onTally: (next: TallyView) => void }) {
  const cpmText = (value: number | null) => (value === null ? "" : String(value))
  const [longText, setLongText] = React.useState(cpmText(tally.money.longCpm))
  const [shortsText, setShortsText] = React.useState(cpmText(tally.money.shortsCpm))
  const [watchedText, setWatchedText] = React.useState(String(tally.money.watchedOutOf100))
  const [bad, setBad] = React.useState<Set<string>>(new Set())
  const { later } = useSaveAfterTyping(SAVE_DELAY_MS)
  // The latest tally, so a save that waited sends the newest boxes onto the newest tally.
  const latest = React.useRef(tally)
  React.useLayoutEffect(() => {
    latest.current = tally
  })

  function read(texts: { long: string; shorts: string; watched: string }): TallyMoneySettings | null {
    const longCpm = readCpm(texts.long)
    const shortsCpm = readCpm(texts.shorts)
    const watched = Number(texts.watched)
    const wrong = new Set<string>()
    if (longCpm === "bad") wrong.add("long")
    if (shortsCpm === "bad") wrong.add("shorts")
    if (!Number.isInteger(watched) || watched < 1 || watched > 100) wrong.add("watched")
    setBad(wrong)
    if (wrong.size || longCpm === "bad" || shortsCpm === "bad") return null
    return { longCpm, shortsCpm, watchedOutOf100: watched }
  }

  function send(texts: { long: string; shorts: string; watched: string }) {
    const money = read(texts)
    if (!money) return
    const was = latest.current
    if (JSON.stringify(money) === JSON.stringify(was.money)) return
    onTally({ ...was, money })
    saveTallyMoney(was.id, money).catch((error: unknown) => {
      onTally(was)
      showErrorToast(getTrackerErrorMessage(error))
    })
  }

  const change = (patch: Partial<{ long: string; shorts: string; watched: string }>) => {
    const texts = { long: longText, shorts: shortsText, watched: watchedText, ...patch }
    if (patch.long !== undefined) setLongText(patch.long)
    if (patch.shorts !== undefined) setShortsText(patch.shorts)
    if (patch.watched !== undefined) setWatchedText(patch.watched)
    later(() => send(texts))
  }
  const leave = () => {
    const texts = { long: longText, shorts: shortsText, watched: watchedText }
    if (read(texts)) send(texts)
    else showErrorToast("A CPM is dollars per 1,000 views, from 0 to 1,000, and watched out of 100 is a whole number from 1 to 100.")
  }

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-2">
          <Label htmlFor="tally-long-cpm">Long CPM, $</Label>
          <Input id="tally-long-cpm" inputMode="decimal" value={longText} aria-invalid={bad.has("long") || undefined} onChange={(event) => change({ long: event.target.value })} onBlur={leave} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="tally-shorts-cpm">Shorts CPM, $</Label>
          <Input id="tally-shorts-cpm" inputMode="decimal" value={shortsText} aria-invalid={bad.has("shorts") || undefined} onChange={(event) => change({ shorts: event.target.value })} onBlur={leave} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="tally-watched">Watched out of 100</Label>
        <Input
          id="tally-watched"
          inputMode="numeric"
          placeholder={String(DEFAULT_WATCHED_OUT_OF_100)}
          value={watchedText}
          aria-invalid={bad.has("watched") || undefined}
          onChange={(event) => change({ watched: event.target.value })}
          onBlur={leave}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Dollars per 1,000 views. Watched out of 100 is how much of a long video a viewer sits through; your own 50-minute video was about 5.
      </p>
    </div>
  )
}

/** A new channel's first read, before it has any videos: both panels wait, empty. */
function firstRead(tally: Pick<TallyView, "reading" | "runs">): boolean {
  return tally.reading && tally.runs.length === 0
}

/** The channel on the right while no video is picked: its notes, its facts, then its summary when one is given. Its name alone during the first read. */
export function ChannelRecord({ tally, summary }: { tally: TallyView; summary?: React.ReactNode }) {
  const last = tally.runs[tally.runs.length - 1]
  // Shut or open every card at once, the shell's button for a panel of cards (Misc 3, 29 Nov 2026: "Add
  // collapase and uncollapsed icon here"). Each card still remembers its own state after a reload.
  const collapseAll = useInspectorCollapseAll()
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={tally.avatarUrl} className="size-6" />}
      title={tally.title}
      line={tally.isSample ? "Sample" : tally.handle ? `@${tally.handle}` : null}
      hideLabel="Hide the channel"
      actions={
        firstRead(tally) ? null : (
          <InspectorCollapseAllButton nextOpen={collapseAll.nextOpen} onPress={() => collapseAll.setAll(collapseAll.nextOpen)} noun="card" />
        )
      }
      body={
        firstRead(tally) ? null : (
        <InspectorCollapseAllProvider signal={collapseAll.signal}>
          <div className="grid grid-cols-[minmax(0,1fr)]">
            {tally.notes === null ? null : <TallyNotesCard id={tally.id} notes={tally.notes} save={saveTallyNotes} />}
            <PanelCard icon={<TvIcon />} storageId="channel-tally-channel-runs" title="Channel" meta={`${tally.runs.length} ${tally.runs.length === 1 ? "run" : "runs"}`}>
              <DetailRows>
                <DetailRow label="Subscribers" value={formatCount(tally.subscribers)} />
                {/* Part 45: YouTube does not say, so a Join button, else YouTube's bar over the counted videos. */}
                {last ? <DetailRow label="Monetized" value={MONETIZED_WORDS[monetizedGuess(tally, tally.money.watchedOutOf100)]} /> : null}
                <DetailRow label="Last run" value={last ? formatDateTime(last.ranAt) : tally.reading ? "Reading now" : "Not read yet"} />
              {last ? <DetailRow label="Read" value={last.readBy === "key" ? "With the YouTube key" : "Without a key"} /> : null}
              {tally.exact ? (
                <DetailRow
                  label="Exact numbers"
                  value={`${tally.exact.stopped ? "Stopped at " : ""}${tally.exact.done.toLocaleString("en-US")} of the newest ${tally.exact.target.toLocaleString("en-US")}`}
                />
              ) : null}
                <DetailRow label="Project" value={tally.projectName ?? "None"} />
                <DetailRow label="Saved" value={tally.saved ? "Yes, runs again every week" : "Not yet"} />
              </DetailRows>
              {/* Why the last read without a key failed (Part 42). With no run yet, the middle says it instead. */}
              {tally.readError && tally.runs.length ? <InlineError className="pt-3">{tally.readError}</InlineError> : null}
            </PanelCard>
            {summary}
          </div>
        </InspectorCollapseAllProvider>
        )
      }
      footer={
        firstRead(tally) ? undefined : (
        <>
          <FooterState>
            <span className="text-muted-foreground">{tally.isSample ? "Made-up numbers" : `${tally.videos.length.toLocaleString("en-US")} videos counted`}</span>
          </FooterState>
          {tally.isSample || !tally.channelId ? null : (
            <Button type="button" variant="outline" asChild>
              <a href={`https://www.youtube.com/channel/${tally.channelId}`} target="_blank" rel="noreferrer noopener">
                Open on YouTube
              </a>
            </Button>
          )}
        </>
        )
      }
    />
  )
}

/**
 * The video itself, playing in YouTube's own embed as Research's videos do (Misc 3, 29 Nov 2026:
 * "embedde youtube video here"): free, and the nocookie address, so watching asks YouTube for nothing.
 * Upright for a Short, wide for the rest. The sample's videos are made up, so it says there is nothing to play.
 */
function VideoPlayer({ video, sample }: { video: TallyVideo; sample: boolean }) {
  const shape = video.kind === "short" ? "aspect-[9/16] max-h-[60vh]" : "aspect-video"
  if (sample) {
    return (
      <div className={cn("flex w-full flex-col items-center justify-center gap-2 rounded-xl bg-neutral-900 p-6 text-center", shape)}>
        <span aria-hidden className="grid size-10 place-items-center rounded-full bg-white/10 text-white">
          <PlayIcon className="size-4 fill-current" />
        </span>
        <p className="text-xs text-white/70">A sample has nothing to play.</p>
      </div>
    )
  }
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}`}
      title={video.title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
      allowFullScreen
      className={cn("w-full rounded-xl border-0 bg-black", shape)}
    />
  )
}

/** One video on the right: the player, its numbers, its money, Save to Vault (Part 27) and Open on YouTube. */
function VideoRecord({
  video,
  tally,
  projects,
  money,
  outlier,
  effort,
  onBack,
}: {
  video: TallyVideo
  tally: TallyView
  projects: ProjectRow[]
  money: VideoMoney | null
  /** Its views against its side's usual video, or undefined with too few videos to say. */
  outlier: number | undefined
  /** Its Effort against the saved list, null while its facts are not read or it is not a long video. */
  effort: EffortScore | null
  /** Back to the channel's summary. */
  onBack: () => void
}) {
  const [picking, setPicking] = React.useState(false)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const [savedTo, setSavedTo] = React.useState<string | null>(null)
  const url = videoUrl(video)

  const saveTo = (projectId: string) =>
    void run(async () => {
      await saveToVaultFn({ projectId, url, analysisId: null, notes: "" })
      setSavedTo(projects.find((project) => project.id === projectId)?.name ?? "the project")
      setPicking(false)
    })
  const pressSave = () => {
    if (tally.isSample) {
      showErrorToast("This is a sample video, so there is nothing on YouTube to save. Tally a real channel first.")
      return
    }
    if (tally.projectId && projects.some((project) => project.id === tally.projectId)) saveTo(tally.projectId)
    else setPicking(true)
  }

  return (
    <>
      <RecordFrame
        avatar={
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label="Back to the channel" onClick={onBack} className={cn("flex size-6 items-center justify-center rounded-md text-foreground hover:bg-accent", focusRing)}>
                <ArrowLeftIcon />
              </button>
            </TooltipTrigger>
            <TooltipContent>Back to the channel</TooltipContent>
          </Tooltip>
        }
        title={video.title}
        line={`${VIDEO_KIND_LABELS[video.kind]} · ${postedWords(video)}`}
        hideLabel="Hide the video"
        body={
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3.75 pt-3.75">
            <VideoPlayer video={video} sample={tally.isSample} />
            <Figures
              items={[
                { label: "Views", value: formatCount(video.views) },
                { label: "Likes", value: formatCount(video.likes) },
                { label: "Comments", value: formatCount(video.comments) },
                { label: "Length", value: lengthWords(video.durationSeconds) },
              ]}
            />
            <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <PanelCard icon={<ClapperboardIcon />} storageId="channel-tally-video-details" title="This video">
                <DetailRows>
                  <DetailRow
                    label="Against the usual"
                    value={outlier === undefined ? "Too few videos to say" : isOutlier(outlier) ? `Outlier, ${timesText(outlier)}` : timesText(outlier)}
                  />
                </DetailRows>
                <DetailNote>
                  An outlier got {OUTLIER_TIMES} times the views of its side&apos;s usual video or more: a long video against long videos, a Short against Shorts.
                </DetailNote>
              </PanelCard>
              {video.kind === "long" ? <VideoEffortCard video={video} effort={effort} sample={tally.isSample} /> : null}
              <PanelCard icon={<DollarSignIcon />} storageId="channel-tally-video-money" title="Earned" meta={videoMoneyText(money ?? undefined)?.text}>
                <DetailRows>
                  <DetailRow label="Unpaid views" value={money ? formatCount(money.unpaidViews) : "-"} />
                  <DetailRow label="Paid views" value={money ? formatCount(video.views - money.unpaidViews) : "-"} />
                  <DetailRow label="Estimate" value={videoMoneyText(money ?? undefined)?.text ?? "-"} />
                </DetailRows>
                {money && !money.monetized ? (
                  <DetailNote>Not monetized: every view of it came before the channel passed YouTube&apos;s bar, so it earned nothing.</DetailNote>
                ) : null}
              </PanelCard>
            </div>
            {savedTo ? <p className="text-xs text-muted-foreground">Saved to {savedTo}'s Vault.</p> : null}
          </div>
        }
        footer={
          <>
            <Button type="button" variant="outline" disabled={busy} onClick={pressSave}>
              {busy ? <Loader2Icon className="animate-spin" /> : <BookmarkPlusIcon />}
              Save to Vault
            </Button>
            {tally.isSample ? null : (
              <Button type="button" asChild>
                <a href={url} target="_blank" rel="noreferrer noopener">
                  Open on YouTube
                </a>
              </Button>
            )}
          </>
        }
      />
      <PickProjectDialog
        open={picking}
        title="Save to which project's Vault?"
        description="This tally is filed under no project, and a Vault belongs to one."
        projects={projects}
        onPick={saveTo}
        onClose={() => setPicking(false)}
      />
    </>
  )
}

/**
 * A long video's Effort on the right (Tyler, 7 Dec 2026, picking "Effort ticks
 * on each video"): each check's number against the saved list, and what it
 * counted. "Not read yet" until a full read finds its subtitles.
 */
function VideoEffortCard({ video, effort, sample }: { video: TallyVideo; effort: EffortScore | null; sample: boolean }) {
  const counts: Record<(typeof EFFORT_CHECKS)[number], string> = {
    subtitles: video.subtitleLines === null ? "" : `${video.subtitleLines.toLocaleString("en-US")} lines`,
    timestamps: video.timestamps === null ? "" : video.timestamps.toLocaleString("en-US"),
    length: lengthWords(video.durationSeconds),
  }
  return (
    <PanelCard icon={<GaugeIcon />} storageId="channel-tally-video-effort" title="Effort" meta={effort ? String(effort.effort) : sample ? "-" : "Not read yet"}>
      {effort ? (
        <>
          <DetailRows>
            {EFFORT_CHECKS.map((check) => (
              <DetailRow key={check} label={EFFORT_CHECK_LABELS[check]} value={`${effort.checks[check]} · ${counts[check]}`} />
            ))}
          </DetailRows>
          <DetailNote>Each check is ranked against the channels on the list: subtitle lines a minute, timestamps a minute and length. The most on the list is a 10.</DetailNote>
        </>
      ) : (
        <DetailNote>
          {sample
            ? "A sample has made-up videos, so no Effort."
            : "Not read yet. Its subtitles and timestamps come from a full read of the video, a few at a time in the background."}
        </DetailNote>
      )}
    </PanelCard>
  )
}
