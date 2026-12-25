import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  BookmarkPlusIcon,
  ArrowDownAZIcon,
  CalendarIcon,
  ChartColumnIcon,
  ExternalLinkIcon,
  EyeIcon,
  HeartIcon,
  HistoryIcon,
  ListIcon,
  Loader2Icon,
  MessageCircleIcon,
  MusicIcon,
  PercentIcon,
  RotateCwIcon,
  SaveIcon,
  SparklesIcon,
  Trash2Icon,
  TrendingUpIcon,
  type LucideIcon,
  ImageIcon,
  UserRoundIcon,
} from "lucide-react"

import { TallyNotesCard } from "@/components/content-app/channel-tracker/tally-notes"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { AddressText, addressHref } from "@/components/content-app/address-text"
import { ContentLayoutSwitch, useContentLayout } from "@/components/content-app/content-layout"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { PickProjectDialog } from "@/components/content-app/pick-project-dialog"
import { ProjectTabs } from "@/components/content-app/project-tabs"
import { ChannelAvatar } from "@/components/content-app/channel-tracker/tally-parts"
import { BackToList } from "@/components/content-app/channel-tracker/tally-screen"
import { TallyTimeMenu } from "@/components/content-app/channel-tracker/tally-time-menu"
import { IgPostRecord } from "@/components/content-app/ig-tracker/ig-post-record"
import { AccountSummary, IgMonthsPane, IgRunsPane, PostsPane, SoundsPane } from "@/components/content-app/ig-tracker/ig-tally-panes"
import { KIND_ICONS } from "@/components/content-app/ig-tracker/post-card"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup, PickMenuRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { InspectorCollapseAllButton, InspectorCollapseAllProvider, useInspectorCollapseAll } from "@/components/shared/inspector-card"
import { PanelCard } from "@/components/shared/panel-card"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { InlineError } from "@/components/ui/inline-error"
import { LoadingRow } from "@/components/ui/loading-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  fileIgTally,
  findIgFormatsFn,
  getIgTrackerErrorMessage,
  keepIgTally,
  loadIgTallyView,
  pinPost,
  removeIgTallies,
  runIgAgain,
  saveIgTallyNotes,
  saveIgTopToVaultFn,
  setIgDailyCheckFn,
} from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import { monthRange, videosInWindow } from "@/lib/content-app/channel-tracker/tally"
import { useRememberedTallyTime } from "@/lib/content-app/channel-tracker/remembered-time"
import { ACCOUNT_TOOL, customRange, IG_TALLY_TAB_LABELS, IG_TALLY_TABS, type IgTallyTab, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import {
  accountSounds,
  IG_MONTH_MEASURE_LABELS,
  IG_MONTH_MEASURES,
  measureOf,
  notReadLine,
  orderLabel,
  outlierTimes,
  POST_KIND_LABELS,
  POST_KINDS,
  POST_ORDERS,
  profileUrl,
  restByWords,
  searchPosts,
  sortPosts,
  soundKeyOfPost,
  TOP_TO_VAULT,
  TRACKER_WORDS,
  type IgMonthMeasure,
  type IgPost,
  type IgTallyView,
  type PostKind,
  type PostOrder,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { formatDateTime } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import { ProjectChoice } from "@/components/content-app/record-picture"
import { plural } from "@/lib/format/plural"

const ORDER_ICONS: Record<PostOrder, LucideIcon> = {
  plays: EyeIcon,
  likes: HeartIcon,
  newest: CalendarIcon,
  comments: MessageCircleIcon,
  outlier: TrendingUpIcon,
  engagement: PercentIcon,
  title: ArrowDownAZIcon,
}
const TAB_ICONS: Record<IgTallyTab, LucideIcon> = { posts: ListIcon, months: ChartColumnIcon, runs: HistoryIcon, sounds: MusicIcon }
const MEASURE_ICONS: Record<IgMonthMeasure, LucideIcon> = { posts: ListIcon, plays: EyeIcon, likes: HeartIcon, engagement: PercentIcon }

/** While a read waits or runs, the open tally asks again this often. */
const READING_CHECK_MS = 5_000

/**
 * One IG tally open in the middle (`workspace/docs/ig-account-tracker.md`):
 * the account's reels, carousels and photos, read from Instagram.
 *
 * - **The header:** the arrow back to the saved list, Posts, Months, Runs and
 *   Sounds as tabs, the time dropdown, each tab's own dropdowns, one primary
 *   button (Save while the tally is not kept yet, Run again once it is), and
 *   the ⋮ last: Project, Daily check, Find formats, Save the top 5 to Vault,
 *   Open on Instagram and Delete.
 * - **The right panel:** the account and its summary, or the post picked,
 *   or on Sounds the sound picked, with an arrow back to the account.
 */
export function IgTallyScreen({ id, search, projects, frame }: { id: string; search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const read = useLoad(() => loadIgTallyView(id), getIgTrackerErrorMessage, { keys: [id] })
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
      right: { label: "Account", showLabel: "Show the account", content: <EmptyRecord title="Account" icon={null} line="" loading hideLabel="Hide the account" /> },
    })
  }
  return <OpenIgTally tally={tally} setTally={(next) => read.setData((now) => (typeof next === "function" ? now && next(now) : next))} search={search} projects={projects} frame={frame} />
}

function OpenIgTally({
  tally,
  setTally,
  search,
  projects,
  frame,
}: {
  tally: IgTallyView
  /** The tally as it now is, or a change to it as it is when the change lands. */
  setTally: (next: IgTallyView | ((now: IgTallyView) => IgTallyView)) => void
  search: ToolSearch
  projects: ProjectRow[]
  frame: CrmFrame
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const tab: IgTallyTab = search.igtab ?? "posts"
  // The time dropdown's last pick holds on any tally, YT's and Instagram's alike; one in the address wins.
  const [lastTime, setLastTime] = useRememberedTallyTime()
  const [lastKind, setLastKind] = useRememberedChoice<PostKind>("content-ig-tally-kind", "reel", POST_KINDS)
  const addressRange = React.useMemo(() => customRange({ from: search.from, to: search.to }), [search.from, search.to])
  const addressTime = Boolean(addressRange || search.since)
  const since = search.since ?? (!addressTime && "since" in lastTime ? lastTime.since : null)
  const range = addressRange ?? (!addressTime && "range" in lastTime ? lastTime.range : null)
  const timeframe = range ?? since
  // TikTok's posts are videos alone, kept as reels.
  const kind: PostKind = tally.network === "tiktok" ? "reel" : (search.form ?? lastKind)
  const words = TRACKER_WORDS[tally.network]
  const [lastOrder, setLastOrder] = useRememberedChoice<PostOrder>("content-ig-tally-order", "plays", POST_ORDERS)
  const order: PostOrder = search.by ?? lastOrder
  const pickOrder = (next: PostOrder) => {
    setLastOrder(next)
    setListSearch({ by: next === "plays" ? undefined : next })
  }
  const q = search.q ?? ""
  const [layout, setLayout] = useContentLayout("content-ig-tally-layout", "list")
  const [measure, setMeasure] = useRememberedChoice<IgMonthMeasure>("content-ig-tally-months-measure", "posts", IG_MONTH_MEASURES)
  const [run, busy] = useAsyncAction(getIgTrackerErrorMessage)
  const [again, running] = useAsyncAction(getIgTrackerErrorMessage)
  const [deleting, setDeleting] = React.useState(false)

  const latestSet = React.useRef(setTally)
  React.useEffect(() => {
    latestSet.current = setTally
  })
  const reload = React.useCallback(async () => latestSet.current(await loadIgTallyView(tally.id)), [tally.id])
  // A read happens away from this page, so the tally asks again until it is done.
  React.useEffect(() => {
    if (!tally.reading) return
    const timer = window.setInterval(() => void reload().catch(() => {}), READING_CHECK_MS)
    return () => window.clearInterval(timer)
  }, [tally.reading, reload])

  const outliers = React.useMemo(() => outlierTimes(tally.posts), [tally.posts])
  const inWindow = React.useMemo(() => videosInWindow(tally.posts, timeframe), [tally.posts, timeframe])
  const pins = React.useMemo(() => new Set(tally.pinnedPosts), [tally.pinnedPosts])
  // Pin changes the order alone: a pinned post outside the time, kind or search stays hidden.
  const listed = React.useMemo(
    () => pinnedFirst(sortPosts(searchPosts(inWindow.filter((post) => post.kind === kind), q), order, outliers, tally.network), (post) => pins.has(post.code)),
    [inWindow, kind, q, order, outliers, tally.network, pins]
  )
  const sounds = React.useMemo(() => accountSounds(inWindow, tally.handle), [inWindow, tally.handle])
  const kindCounts = Object.fromEntries(POST_KINDS.map((each) => [each, inWindow.filter((post) => post.kind === each).length])) as Record<PostKind, number>
  const openPost = tally.posts.find((post) => post.code === search.open) ?? null
  const openSound = tab === "sounds" && !openPost ? (sounds.find((sound) => sound.id === search.open) ?? null) : null
  const ids = tab === "posts" ? listed.map((post) => post.code) : tab === "sounds" ? sounds.map((sound) => sound.id) : []
  const [pressedId, setPressedId] = React.useState<string>()
  const openOne = (code: string) => {
    setPressedId(code)
    setListSearch({ open: code })
  }

  const save = () =>
    void run(async () => {
      await keepIgTally(tally.id)
      setTally((now) => ({ ...now, saved: true }))
    })
  /** The post moves at once, and goes back if the save is refused. */
  const pin = (code: string, pinned: boolean) => {
    const show = (on: boolean) =>
      setTally((now) => {
        const others = now.pinnedPosts.filter((each) => each !== code)
        return { ...now, pinnedPosts: on ? [...others, code] : others }
      })
    show(pinned)
    pinPost(tally.id, code, pinned).catch((error: unknown) => {
      show(!pinned)
      showErrorToast(getIgTrackerErrorMessage(error))
    })
  }
  const runAgain = () =>
    void again(async () => {
      await runIgAgain(tally.id)
      await reload()
    })
  const remove = async () => {
    const ok = await run(async () => {
      await removeIgTallies([tally.id])
      void navigate({ to: "/admin/projects", search: { tool: ACCOUNT_TOOL[tally.network] } })
    })
    if (ok) setDeleting(false)
  }

  const tabChoices = (["posts", ...IG_TALLY_TABS] as const).map((each) => ({ value: each, label: IG_TALLY_TAB_LABELS[each] }))
  const pickTab = (next: IgTallyTab) => setListSearch({ igtab: next === "posts" ? undefined : next, open: undefined, q: undefined, run: undefined })

  const choices = (
    <HeaderChoice>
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
        {tab === "posts" ? (
          <>
            {tally.network === "instagram" ? (
              <IconChoiceMenu
                label="Which posts"
                value={kind}
                choices={POST_KINDS.map((each) => ({ value: each, label: POST_KIND_LABELS[each], icon: KIND_ICONS[each], count: kindCounts[each] }))}
                onPick={(next) => {
                  setLastKind(next)
                  setListSearch({ form: next === "reel" ? undefined : next, open: undefined })
                }}
              />
            ) : null}
            {/* Left out under 768px wide, as a YT tally's Sort is: the table's headings still sort there. */}
            <span className="hidden min-w-0 @3xl:flex">
              <IconChoiceMenu
                label="Sort"
                value={order}
                choices={POST_ORDERS.map((each) => ({ value: each, label: orderLabel(each, kind), icon: ORDER_ICONS[each] }))}
                onPick={pickOrder}
              />
            </span>
          </>
        ) : null}
        {tab === "months" ? (
          <IconChoiceMenu
            label="What the bars count"
            value={measure}
            choices={IG_MONTH_MEASURES.map((each) => ({ value: each, label: IG_MONTH_MEASURE_LABELS[each], icon: MEASURE_ICONS[each] }))}
            onPick={setMeasure}
          />
        ) : null}
        {tab === "runs" && tally.runs.length > 2 ? (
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

  const notRead = notReadLine(tally)
  const firstRead = tally.reading && !tally.runs.length
  const middle = (
    <>
      <ListHeader
        tabs={
          <span className="flex shrink-0 items-center gap-1 self-stretch">
            <BackToList search={search} open={tally.saved ? tally.id : undefined} project={tallyProject(tally)} />
            {/* Tabs from a 1,024px header, as a YT tally's; narrower, the same tabs are one dropdown. */}
            <span className="hidden shrink-0 self-stretch @5xl:flex">
              <ProjectTabs value={tab} onValueChange={(next) => pickTab(next as IgTallyTab)} choices={tabChoices} />
            </span>
            <span className="flex min-w-0 shrink-0 @5xl:hidden">
              <IconChoiceMenu wordsAlone label="Which tab" value={tab} onPick={pickTab} choices={tabChoices.map((each) => ({ ...each, icon: TAB_ICONS[each.value] }))} />
            </span>
          </span>
        }
        choices={choices}
        end={<PanelReopenButton side="right" label={openPost ? "Show the post" : openSound ? "Show the sound" : "Show the account"} />}
        menuLabel="More for this tally"
        search={
          tab === "posts"
            ? {
                name: "ig-tally-post-search",
                label: "Search these posts by caption",
                placeholder: "Search captions",
                value: q,
                onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, open: undefined }),
              }
            : null
        }
        massSelect={null}
        primary={
          <>
            {tab === "posts" ? <ContentLayoutSwitch layout={layout} onChange={setLayout} /> : null}
            {!tally.saved ? (
              <DashboardToolbarButton type="button" onClick={save} disabled={busy} aria-label="Save this tally">
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : <SaveIcon className="size-4" />}
                <span className="@max-3xl:sr-only">Save</span>
              </DashboardToolbarButton>
            ) : tally.isSample ? null : (
              // The sample is never read, so it has no Run again.
              <DashboardToolbarButton type="button" onClick={runAgain} disabled={running || tally.reading} aria-label="Run again">
                {running || tally.reading ? <Loader2Icon className="size-4 animate-spin" /> : <RotateCwIcon className="size-4" />}
                <span className="@max-3xl:sr-only">{running || tally.reading ? "Running…" : "Run again"}</span>
              </DashboardToolbarButton>
            )}
            <IgTallyMenu
              tally={tally}
              projects={projects}
              busy={busy || running}
              topCodes={inWindow
                .filter((post) => post.kind === kind)
                .sort((a, b) => (measureOf(b) ?? -1) - (measureOf(a) ?? -1))
                .slice(0, TOP_TO_VAULT)
                .map((post) => post.code)}
              kind={kind}
              onTally={setTally}
              onDelete={() => setDeleting(true)}
            />
          </>
        }
      />
      {!tally.saved ? (
        <p className="border-b px-6 py-2 text-xs text-muted-foreground">Not saved yet. Save keeps it in the list; it then runs again every week and reads its older posts too.</p>
      ) : null}
      <FillLine tally={tally} />
      {/* Said to a screen reader alone and taking no room, as on a YT tally: a loading row's blank strip pushed the
          list down while it ran (Misc 4). */}
      {tally.reading && tally.runs.length ? (
        <span role="status" className="sr-only">
          {tally.readKind === "fill" ? "Reading older posts" : "Reading the account again"}
        </span>
      ) : null}
      {firstRead ? (
        <div className="grid min-h-0 flex-1 place-items-center p-6">
          <div className="grid w-full max-w-72 justify-items-center gap-3 text-center text-sm text-muted-foreground">
            <Loader2Icon className="size-5 animate-spin" aria-hidden />
            {tally.network === "tiktok" ? "Reading its newest videos. This usually takes under a minute." : "Reading its newest posts. This usually takes a few minutes."}
          </div>
        </div>
      ) : tab === "posts" ? (
        <PostsPane
          posts={listed}
          kind={kind}
          layout={layout}
          base={{ network: tally.network, followers: tally.followers }}
          outliers={outliers}
          openId={search.open}
          searching={Boolean(q)}
          notRead={notRead}
          order={order}
          onOrder={pickOrder}
          onOpen={openOne}
          pins={pins}
          onPin={pin}
        />
      ) : tab === "months" ? (
        <IgMonthsPane
          posts={inWindow}
          base={{ network: tally.network, followers: tally.followers }}
          measure={measure}
          notRead={notRead}
          onPickMonth={(month) => {
            const days = monthRange(month)
            setListSearch({ igtab: undefined, since: undefined, from: days.from, to: days.to, open: undefined, q: undefined, run: undefined })
          }}
        />
      ) : tab === "runs" ? (
        <IgRunsPane tally={tally} olderId={search.run} />
      ) : (
        <SoundsPane sounds={sounds} network={tally.network} openId={search.open} notRead={notRead} onOpen={openOne} />
      )}
    </>
  )

  return frame({
    ids,
    showMiddleFor: `${tab}|${kind}|${since ?? ""}|${range ? `${range.from}:${range.to}` : ""}|${q}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: openPost
      ? {
          label: "Post",
          showLabel: "Show the post",
          content: (
            <IgPostRecord
              key={openPost.code}
              post={openPost}
              tally={tally}
              projects={projects}
              outlier={outliers.get(openPost.code)}
              onBack={() => setListSearch({ open: undefined })}
              onFiled={reload}
            />
          ),
        }
      : openSound
        ? {
            label: "Sound",
            showLabel: "Show the sound",
            content: (
              <SoundRecord
                key={openSound.id}
                name={openSound.name}
                line={openSound.original ? `Original · ${openSound.artist}` : openSound.artist}
                posts={inWindow.filter((post) => soundKeyOfPost(post, tally.handle) === openSound.id)}
                onOpen={openOne}
                onBack={() => setListSearch({ open: undefined })}
              />
            ),
          }
        : {
            label: "Account",
            showLabel: "Show the account",
            content: (
              <AccountRecord
                tally={tally}
                summary={
                  <AccountSummary
                    tally={tally}
                    posts={inWindow}
                    outliers={outliers}
                    onOpenPost={(code) => setListSearch({ igtab: undefined, open: code })}
                    onFormats={(formats) => setTally((now) => ({ ...now, formats }))}
                  />
                }
              />
            ),
          },
    windows: (
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${tally.name}?`}
        description={`Every run and every post read of it goes too. The account on ${words.app} is not touched, and it can be tallied again any time.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => void remove()}
      />
    ),
  })
}

/**
 * Part 3: how far reading the older posts has got, with a bar that fills, and
 * when the rest should be in: "340 of 820 posts read, rest by Thursday".
 * Instagram tells nobody signed out how many posts an account has, so one
 * only ever read that way has no bar: "340 posts read, older ones still to
 * come".
 */
function FillLine({ tally }: { tally: IgTallyView }) {
  const { fill } = tally
  if (fill.done || !tally.runs.length || (fill.total === null && tally.network === "tiktok")) return null
  if (fill.total === null) {
    return (
      <p className="border-b px-6 py-2 text-xs text-muted-foreground">
        {fill.read.toLocaleString("en-US")} {fill.read === 1 ? "post" : "posts"} read, {tally.saved ? "older ones still to come" : "older ones once it is saved"}. Older posts are read from the tracker&apos;s posts a day.
      </p>
    )
  }
  const share = Math.min(100, Math.round((fill.read / Math.max(1, fill.total)) * 100))
  return (
    <div className="grid gap-1.5 border-b px-6 py-2">
      <div
        role="progressbar"
        aria-label="Older posts read"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={share}
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${share}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">
        {fill.read.toLocaleString("en-US")} of {fill.total.toLocaleString("en-US")} posts read,{" "}
        {tally.saved ? restByWords(fill.days) : "the rest once it is saved"}. Older posts are read from the tracker&apos;s posts a day.
      </p>
    </div>
  )
}

/** The project row's "no project" choice. */
const NO_PROJECT_PICK = "none"

/**
 * The tally's ⋮, the record ⋮ every ⋮ in Content shares (`record-menu.md`):
 * the Account group's Project and Daily check, each picked at one press, then
 * Find formats, Save the top 5 to Vault, Open on Instagram and Delete in red.
 * Run again is the header's own button.
 */
function IgTallyMenu({
  tally,
  projects,
  busy,
  topCodes,
  kind,
  onTally,
  onDelete,
}: {
  tally: IgTallyView
  projects: ProjectRow[]
  busy: boolean
  /** The five best posts of the kind and time showing, for Save the top 5 to Vault. */
  topCodes: string[]
  kind: PostKind
  onTally: (next: IgTallyView) => void
  onDelete: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [picking, setPicking] = React.useState(false)
  const [act, acting] = useAsyncAction(getIgTrackerErrorMessage)
  // A project deleted since reads as none, as the tally's own row does.
  const projectId = tally.projectId && projects.some((project) => project.id === tally.projectId) ? tally.projectId : null
  const projectName = projectId ? (projects.find((project) => project.id === projectId)?.name ?? tally.projectName) : null

  const changeProject = (projectId: string | null) => {
    const was = tally
    onTally({ ...tally, projectId, projectName: projects.find((project) => project.id === projectId)?.name ?? null })
    fileIgTally(tally.id, projectId).catch((error: unknown) => {
      onTally(was)
      showErrorToast(getIgTrackerErrorMessage(error))
    })
  }
  const changeDaily = (on: boolean) => {
    const was = tally
    onTally({ ...tally, dailyCheck: on })
    setIgDailyCheckFn(tally.id, on).catch((error: unknown) => {
      onTally(was)
      showErrorToast(getIgTrackerErrorMessage(error))
    })
  }
  const close = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  const findFormats = () => {
    if (tally.isSample) {
      showErrorToast("This is a sample, so its posts are made up. Tally a real account to find its formats.")
      return
    }
    void act(async () => onTally({ ...tally, formats: await findIgFormatsFn(tally.id) }))
  }
  const saveTop = (projectId: string) =>
    void act(async () => {
      setPicking(false)
      const done = await saveIgTopToVaultFn(tally.id, projectId, topCodes)
      // Nothing pops up when it works; only the part not done is said (UI standard).
      if (done.failed.length) {
        showErrorToast(`${done.failed.length} of ${topCodes.length} could not be saved: ${done.failed[0].reason}`)
      }
    })
  const pressSaveTop = () => {
    if (tally.isSample) {
      showErrorToast(`A sample's posts are made up, so there is nothing on ${TRACKER_WORDS[tally.network].app} to save. Tally a real account first.`)
      return
    }
    if (!topCodes.length) {
      showErrorToast(`No ${TRACKER_WORDS[tally.network].kinds[kind].toLowerCase()} in this time to save.`)
      return
    }
    if (tally.projectId && projects.some((project) => project.id === tally.projectId)) saveTop(tally.projectId)
    else setPicking(true)
  }

  return (
    <>
      {/* The ⋮ shuts as Find formats or Save the top 5 starts, so the spinner beside it says one is running. Save
          and Run again turn their own, so they never turn this one too (Tyler, 13 Dec 2026: "remove this extra
          loading animation"). */}
      {acting ? <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-label="Working" /> : null}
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
                <PickGroup
                  title="Account"
                  after={
                    tally.isSample ? null : (
                      <p className="px-0.5 text-xs text-muted-foreground">
                        {tally.network === "tiktok"
                          ? "Daily check reads the newest 12 videos every day, in place of every week."
                          : "Daily check reads the profile and the newest 12 posts every day, in place of every week: 12 of the tracker's posts a day."}
                      </p>
                    )
                  }
                >
                  <PickMenuRow
                    label="Project"
                    value={projectName ?? "None"}
                    empty={!projectName}
                    options={[{ value: NO_PROJECT_PICK, label: "No project" }, ...projects.map((project) => ({ value: project.id, label: <ProjectChoice projectId={project.id} name={project.name} /> }))]}
                    selected={projectId ?? NO_PROJECT_PICK}
                    onPick={(next) => changeProject(next === NO_PROJECT_PICK ? null : next)}
                  />
                  {tally.isSample ? null : (
                    <PickMenuRow
                      label="Daily check"
                      value={tally.dailyCheck ? "On" : "Off"}
                      options={[
                        { value: "on", label: "On, read it every day" },
                        { value: "off", label: "Off, read it every week" },
                      ]}
                      selected={tally.dailyCheck ? "on" : "off"}
                      onPick={(next) => changeDaily(next === "on")}
                    />
                  )}
                </PickGroup>
                <RecordMenuActions>
                  <MenuAction icon={<SparklesIcon className="size-4" />} disabled={busy || acting} onClick={close(findFormats)}>
                    Find formats
                  </MenuAction>
                  <MenuAction icon={<BookmarkPlusIcon className="size-4" />} disabled={busy || acting} onClick={close(pressSaveTop)}>
                    Save the top {TOP_TO_VAULT} to Vault
                  </MenuAction>
                  {tally.isSample ? null : (
                    <MenuAction
                      icon={<ExternalLinkIcon className="size-4" />}
                      onClick={close(() => window.open(profileUrl(tally.handle, tally.network), "_blank", "noopener,noreferrer"))}
                    >
                      Open on {TRACKER_WORDS[tally.network].app}
                    </MenuAction>
                  )}
                  <MenuAction destructive icon={<Trash2Icon className="size-4" />} disabled={busy} onClick={close(onDelete)}>
                    Delete
                  </MenuAction>
                </RecordMenuActions>
              </RecordMenuBody>
            ),
          },
        ]}
      />
      <PickProjectDialog
        open={picking}
        title="Save to which project's Vault?"
        description="This tally is filed under no project, and a Vault belongs to one."
        projects={projects}
        onPick={saveTop}
        onClose={() => setPicking(false)}
      />
    </>
  )
}

/** The account on the right while no post is picked: its notes, its facts, then its summary. Its name alone during the first read. */
function AccountRecord({ tally, summary }: { tally: IgTallyView; summary: React.ReactNode }) {
  const last = tally.runs[tally.runs.length - 1]
  const collapseAll = useInspectorCollapseAll()
  const waiting = tally.reading && !tally.runs.length
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={tally.avatarUrl} className="size-6" />}
      title={tally.name}
      line={tally.isSample ? "Sample" : `@${tally.handle}`}
      hideLabel="Hide the account"
      actions={waiting ? null : <InspectorCollapseAllButton nextOpen={collapseAll.nextOpen} onPress={() => collapseAll.setAll(collapseAll.nextOpen)} noun="card" />}
      body={
        waiting ? null : (
          <InspectorCollapseAllProvider signal={collapseAll.signal}>
            <div className="grid grid-cols-[minmax(0,1fr)]">
              <TallyNotesCard id={tally.id} notes={tally.notes} save={saveIgTallyNotes} />
              <PanelCard icon={<UserRoundIcon />} storageId="ig-tally-account" title="Account" meta={`${tally.runs.length} ${tally.runs.length === 1 ? "run" : "runs"}`}>
                <DetailRows>
                  <DetailRow label="Followers" value={formatCount(tally.followers)} />
                  <DetailRow label="Following" value={formatCount(tally.following)} />
                  <DetailRow label={`Posts on ${TRACKER_WORDS[tally.network].app}`} value={tally.mediaCount === null ? "-" : tally.mediaCount.toLocaleString("en-US")} />
                  {tally.category ? <DetailRow label="Category" value={tally.category} /> : null}
                  {tally.link ? (
                    <DetailRow
                      label="Link in bio"
                      value={
                        <a href={addressHref(tally.link)} target="_blank" rel="noreferrer noopener" className="underline-offset-2 hover:underline">
                          <AddressText text={tally.link} />
                        </a>
                      }
                    />
                  ) : null}
                  <DetailRow label="Last run" value={last ? formatDateTime(last.ranAt) : tally.reading ? "Reading now" : "Waiting to be read"} />
                  <DetailRow label="Project" value={tally.projectName ?? "None"} />
                  <DetailRow label="Saved" value={tally.saved ? (tally.dailyCheck ? "Yes, checked every day" : "Yes, runs again every week") : "Not yet"} />
                </DetailRows>
                {tally.bio ? <p className="pt-3 text-xs whitespace-pre-line text-muted-foreground">{tally.bio}</p> : null}
                {tally.network === "tiktok" && tally.followers === null && !tally.isSample ? (
                  <DetailNote>TikTok shows its followers only in its app, so they are read when a read goes to one of your TikTok accounts on a phone.</DetailNote>
                ) : null}
                {tally.readError && tally.runs.length ? <InlineError className="pt-3">{tally.readError}</InlineError> : null}
              </PanelCard>
              {summary}
            </div>
          </InspectorCollapseAllProvider>
        )
      }
      footer={
        waiting ? undefined : (
          <>
            <FooterState>
              <span className="text-muted-foreground">
                {tally.isSample ? "Made-up numbers" : `${tally.posts.length.toLocaleString("en-US")} ${plural(tally.posts.length, tally.network === "tiktok" ? "video" : "post")} counted`}
              </span>
            </FooterState>
            {tally.isSample ? null : (
              <Button type="button" variant="outline" asChild>
                <a href={profileUrl(tally.handle, tally.network)} target="_blank" rel="noreferrer noopener">
                  <ExternalLinkIcon />
                  Open on {TRACKER_WORDS[tally.network].app}
                </a>
              </Button>
            )}
          </>
        )
      }
    />
  )
}

/** A sound on the right (Part 12): the reels using it in the time picked, most played first, each opening on a press. */
function SoundRecord({ name, line, posts, onOpen, onBack }: { name: string; line: string; posts: IgPost[]; onOpen: (code: string) => void; onBack: () => void }) {
  const reels = [...posts].sort((a, b) => (b.plays ?? -1) - (a.plays ?? -1))
  return (
    <RecordFrame
      avatar={
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" aria-label="Back to the account" onClick={onBack} className={cn("flex size-6 items-center justify-center rounded-md text-foreground hover:bg-accent", focusRing)}>
              <ArrowLeftIcon />
            </button>
          </TooltipTrigger>
          <TooltipContent>Back to the account</TooltipContent>
        </Tooltip>
      }
      title={name}
      line={line}
      hideLabel="Hide the sound"
      body={
        <PanelCard icon={<ImageIcon />} storageId="ig-tally-sound-reels" title="Posts using it" meta={reels.length}>
          <ol className="-mx-1.5 grid gap-0.5">
            {reels.map((post) => (
              <li key={post.code}>
                <button type="button" className={cn("grid w-full gap-0.5 rounded-md px-1.5 py-1 text-left hover:bg-accent", focusRing)} onClick={() => onOpen(post.code)}>
                  <span className="truncate text-sm">{post.title}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatCount(post.plays)} views · {formatDateTime(post.postedAt)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </PanelCard>
      }
    />
  )
}
