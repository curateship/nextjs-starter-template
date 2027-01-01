import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowDownAZIcon,
  ArrowLeftIcon,
  BookmarkPlusIcon,
  CalendarIcon,
  EyeIcon,
  HeartIcon,
  HistoryIcon,
  ImageIcon,
  ListIcon,
  Loader2Icon,
  MessageCircleIcon,
  MusicIcon,
  PercentIcon,
  RefreshCwIcon,
  SaveIcon,
  TrendingUpIcon,
  type LucideIcon,
  UserRoundIcon,
} from "lucide-react"

import { BackToList } from "@/components/content-app/channel-tracker/project-heading"
import { Fact } from "@/components/content-app/channel-tracker/tally-parts"
import { TallyTimeMenu } from "@/components/content-app/channel-tracker/tally-time-menu"
import { TrackerWaiting } from "@/components/content-app/channel-tracker/tracker-waiting"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { InView } from "@/components/content-app/empty-line"
import { AccountRecord } from "@/components/content-app/ig-tracker/account-record"
import { IgPostRecord } from "@/components/content-app/ig-tracker/ig-post-record"
import { POST_COLUMN_ORDER, type PostColumn, type PostRow, postSortColumn, postsTable, SOUND_COLUMNS, type SoundColumn, soundLine, soundStartsOn, soundsTable } from "@/components/content-app/ig-tracker/ig-tally-lists"
import { IgMonthsPane, IgRunsPane } from "@/components/content-app/ig-tracker/ig-tally-panes"
import { KIND_ICONS } from "@/components/content-app/ig-tracker/post-card"
import { useLocalList } from "@/components/content-app/local-list"
import { PickProject } from "@/components/content-app/pick-project"
import { SectionTabs } from "@/components/content-app/project-tabs"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { RecordFrame } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { Hint } from "@/components/social/hint"
import { getIgTrackerErrorMessage, keepIgTally, loadIgTallyView, pinPost, removeIgTallies, runIgAgain, saveIgTopToVaultFn } from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { askedName } from "@/lib/content-app/asked-name"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import { useRememberedTallyTime } from "@/lib/content-app/channel-tracker/remembered-time"
import { monthRange, videosInWindow } from "@/lib/content-app/channel-tracker/tally"
import { ACCOUNT_TOOL, customRange, IG_TALLY_TAB_LABELS, IG_TALLY_TABS, type IgTallyTab, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import {
  accountSounds,
  IG_MONTH_MEASURE_LABELS,
  IG_MONTH_MEASURES,
  type IgMonthMeasure,
  type IgPost,
  type IgTallyView,
  measureOf,
  notReadLine,
  orderLabel,
  outlierTimes,
  POST_KIND_LABELS,
  POST_KINDS,
  POST_ORDERS,
  type PostKind,
  type PostOrder,
  restByWords,
  searchPosts,
  sortPosts,
  soundKeyOfPost,
  TOP_TO_VAULT,
  TRACKER_WORDS,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { formatDateTime } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { focusRing } from "@/lib/layout/focus-ring"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import type { SoundRow } from "@/lib/viral/instagram"

const ORDER_ICONS: Record<PostOrder, LucideIcon> = {
  plays: EyeIcon,
  likes: HeartIcon,
  newest: CalendarIcon,
  comments: MessageCircleIcon,
  outlier: TrendingUpIcon,
  engagement: PercentIcon,
  title: ArrowDownAZIcon,
}
const MEASURE_ICONS: Record<IgMonthMeasure, LucideIcon> = { posts: ListIcon, plays: EyeIcon, likes: HeartIcon, engagement: PercentIcon }

/** While a read waits or runs, the open tally asks again this often. */
const READING_CHECK_MS = 5_000

/**
 * One IG tally open in the middle (`workspace/docs/ig-account-tracker.md`):
 * the account's reels, carousels and photos, read from Instagram.
 *
 * - **The header:** the arrow back to the saved list, Posts, Months, Runs and
 *   Sounds as tabs, the time dropdown, each tab's own dropdowns, and one
 *   primary button, Save while the tally is not kept yet and Run again once it
 *   is.
 * - **The right panel:** the account, whose project and Daily check change
 *   there and whose footer holds Find formats, Save the top 5 to Vault, Open
 *   on Instagram and Delete, or the post picked, or on Sounds the sound
 *   picked, with an arrow back to the account.
 */
export function IgTallyScreen({ id, search, projects, frame }: { id: string; search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const read = useLoad(() => loadIgTallyView(id), getIgTrackerErrorMessage, { keys: [id] })
  const tally = read.data?.id === id ? read.data : null
  if (!tally) return <TrackerWaiting frame={frame} noun="account" tabs={<BackToList search={search} />} error={read.error} onRetry={read.retry} words="Opening the tally" />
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
    setListSearch({ by: next === "plays" ? undefined : next, page: undefined })
  }
  const q = search.q ?? ""
  const [layout, setLayout] = useListLayout("content-ig-tally-layout", "list")
  const [measure, setMeasure] = useRememberedChoice<IgMonthMeasure>("content-ig-tally-months-measure", "posts", IG_MONTH_MEASURES)
  const [run, busy] = useAsyncAction(getIgTrackerErrorMessage)
  const [again, running] = useAsyncAction(getIgTrackerErrorMessage)
  const [picking, setPicking] = React.useState(false)
  const [vault, vaulting] = useAsyncAction(getIgTrackerErrorMessage)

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
    () => pinnedFirst(sortPosts(searchPosts(inWindow.filter((post) => post.kind === kind), q), order, outliers, tally.network), (post) => pins.has(post.code)).map((post): PostRow => ({ ...post, id: post.code })),
    [inWindow, kind, q, order, outliers, tally.network, pins]
  )
  const sounds = React.useMemo(() => accountSounds(inWindow, tally.handle), [inWindow, tally.handle])
  const kindCounts = Object.fromEntries(POST_KINDS.map((each) => [each, inWindow.filter((post) => post.kind === each).length])) as Record<PostKind, number>
  const openPost = tally.posts.find((post) => post.code === search.open) ?? null
  const openSound = tab === "sounds" && !openPost ? (sounds.find((sound) => sound.id === search.open) ?? null) : null
  // `one` is what the right panel shows, which the button that brings it back names.
  const showing = openPost ? "post" : openSound ? "sound" : "account"
  const time = `${since ?? ""}|${range ? `${range.from}:${range.to}` : ""}`

  const work = useRecordWork({ describeError: getIgTrackerErrorMessage, refresh: async () => undefined })
  const posts = useLocalList({
    noun: { one: showing, many: words.posts },
    rows: tab === "posts" ? listed : [],
    nameOf: (post) => post.title,
    search,
    known: openPost !== null,
    filterKey: `${tab}|${kind}|${time}|${q}`,
    sortKey: order,
    openFirst: false,
    work,
    describeError: getIgTrackerErrorMessage,
  })
  // Most used first; the headings sort by name or by views added up, kept as every tally sort is.
  const soundSort = useRememberedTableSort<SoundColumn>("content-ig-tally-sounds", SOUND_COLUMNS, { sort: "reels", direction: "desc" }, soundStartsOn)
  const soundList = useLocalList({
    noun: { one: showing, many: "sounds" },
    rows: tab === "sounds" ? sortRows(sounds, soundSort, { name: (sound) => sound.name.toLowerCase(), reels: (sound) => sound.reels, plays: (sound) => sound.plays }) : [],
    nameOf: (sound) => sound.name,
    search,
    known: openSound !== null,
    filterKey: `${tab}|${time}`,
    sortKey: `${soundSort.sort}|${soundSort.direction}`,
    openFirst: false,
    work,
    describeError: getIgTrackerErrorMessage,
  })
  const { list } = tab === "sounds" ? soundList : posts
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

  // The five best posts of the kind and time showing, for Save the top 5 to Vault.
  const topCodes = inWindow
    .filter((post) => post.kind === kind)
    .sort((a, b) => (measureOf(b) ?? -1) - (measureOf(a) ?? -1))
    .slice(0, TOP_TO_VAULT)
    .map((post) => post.code)
  const saveTop = (projectId: string) =>
    void vault(async () => {
      setPicking(false)
      const done = await saveIgTopToVaultFn(tally.id, projectId, topCodes)
      // Nothing pops up when it works; only the part not done is said (UI standard).
      if (done.failed.length) showErrorToast(`${done.failed.length} of ${topCodes.length} could not be saved: ${done.failed[0].reason}`)
    })
  const clickSaveTop = () => {
    if (tally.isSample) return showErrorToast(`A sample's posts are made up, so there is nothing on ${words.app} to save. Tally a real account first.`)
    if (!topCodes.length) return showErrorToast(`No ${words.kinds[kind].toLowerCase()} in this time to save.`)
    if (tally.projectId && projects.some((project) => project.id === tally.projectId)) saveTop(tally.projectId)
    else setPicking(true)
  }

  const notRead = notReadLine(tally)
  const fill = fillLine(tally)
  const busyReading = running || tally.reading
  /** What the header holds on every tab. */
  const header = {
    tabs: (
      <span className="flex min-w-0 flex-1 items-center gap-1 self-stretch">
        <BackToList search={search} open={tally.saved ? tally.id : undefined} project={tallyProject(tally)} />
        <SectionTabs
          label="Which tab"
          value={tab}
          onValueChange={(next) => setListSearch({ igtab: IG_TALLY_TABS.find((each) => each === next), open: undefined, q: undefined, run: undefined, page: undefined })}
          choices={(["posts", ...IG_TALLY_TABS] as const).map((each) => ({ value: each, label: IG_TALLY_TAB_LABELS[each] }))}
        />
      </span>
    ),
    notice:
      tally.saved && !fill ? null : (
        <div className="grid gap-1.5">
          {tally.saved ? null : <p>Not saved yet. Save keeps it in the list; it then runs again every week and reads its older posts too.</p>}
          {fill}
        </div>
      ),
    view: (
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
        {tab === "posts" ? (
          <>
            {tally.network === "instagram" ? (
              <IconChoiceMenu
                wide
                label="Which posts"
                value={kind}
                choices={POST_KINDS.map((each) => ({ value: each, label: POST_KIND_LABELS[each], icon: KIND_ICONS[each], count: kindCounts[each] }))}
                onPick={(next) => {
                  setLastKind(next)
                  setListSearch({ form: next === "reel" ? undefined : next, open: undefined, page: undefined })
                }}
              />
            ) : null}
            {/* Left out under 768px wide, as a YT tally's Sort is: the table's headings still sort there. */}
            <span className="hidden min-w-0 @3xl:flex">
              <IconChoiceMenu
                wide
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
      </>
    ),
    primary: (
      <>
        {!tally.saved ? (
          <DashboardToolbarButton type="button" onClick={save} disabled={busy} aria-label="Save this tally">
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : <SaveIcon className="size-4" />}
            <span className="@max-3xl:sr-only">Save</span>
          </DashboardToolbarButton>
        ) : tally.isSample ? null : (
          // The sample is never read, so it has no Run again.
          <DashboardToolbarButton type="button" onClick={runAgain} disabled={busyReading} aria-label="Run again">
            {busyReading ? <Loader2Icon className="size-4 animate-spin" /> : <RefreshCwIcon className="size-4" />}
            <span className="@max-3xl:sr-only">{busyReading ? "Running…" : "Run again"}</span>
          </DashboardToolbarButton>
        )}
        {/* Said to a screen reader alone and taking no room, as on a YT tally (Misc 4). */}
        {tally.reading && tally.runs.length ? (
          <span role="status" className="sr-only">
            {tally.readKind === "fill" ? "Reading older posts" : "Reading the account again"}
          </span>
        ) : null}
      </>
    ),
  }
  const waiting =
    tally.reading && !tally.runs.length ? (
      <div className="grid min-h-0 flex-1 place-items-center p-6">
        <div className="grid w-full max-w-72 justify-items-center gap-3 text-center text-sm text-muted-foreground">
          <Loader2Icon className="size-5 animate-spin" aria-hidden />
          {tally.network === "tiktok" ? "Reading its newest videos. This usually takes under a minute." : "Reading its newest posts. This usually takes a few minutes."}
        </div>
      </div>
    ) : undefined
  const base = { network: tally.network, followers: tally.followers }
  const table = postsTable({ kind, base, outliers, pins, onPin: pin })
  const soundTable = soundsTable(tally.network)

  const middle =
    tab === "sounds" ? (
      <RecordsList<SoundRow, SoundColumn>
        {...header}
        {...soundTable}
        name="content-ig-tally-sounds"
        list={soundList.list}
        rows={soundList.shown}
        search={null}
        sort={soundSort.sort}
        direction={soundSort.direction}
        onSort={soundSort.toggleSort}
        usualSort={soundSort.usualSort}
        onSortReset={soundSort.resetSort}
        instead={waiting}
        empty={<InView>{notRead ?? `No ${words.one} in this time uses a sound ${words.app} named.`}</InView>}
        pager={soundList.pager}
      />
    ) : (
      <RecordsList<PostRow, PostColumn>
        {...header}
        name={`content-${tally.network === "tiktok" ? "tiktok" : "ig"}-tally-posts`}
        list={posts.list}
        rows={posts.shown}
        search={tab === "posts" ? { value: q, label: "Search these posts by caption" } : null}
        main={table.main}
        columns={table.columns}
        sort={postSortColumn(order, kind)}
        direction={order === "title" ? "asc" : "desc"}
        onSort={(column) => pickOrder(POST_COLUMN_ORDER[column])}
        usualSort={{ sort: postSortColumn("plays", kind), direction: "desc" }}
        onSortReset={() => pickOrder("plays")}
        actions={table.actions}
        rowIcons={["pin"]}
        grid={tab === "posts" ? { layout, onLayout: setLayout, ...table.grid } : undefined}
        instead={
          waiting ??
          (tab === "months" ? (
            <IgMonthsPane
              posts={inWindow}
              base={base}
              measure={measure}
              notRead={notRead}
              onPickMonth={(month) => {
                const days = monthRange(month)
                setListSearch({ igtab: undefined, since: undefined, from: days.from, to: days.to, open: undefined, q: undefined, run: undefined, page: undefined })
              }}
            />
          ) : tab === "runs" ? (
            <IgRunsPane tally={tally} olderId={search.run} />
          ) : undefined)
        }
        empty={
          notRead || !q ? (
            <InView>{notRead ?? `No ${words.kinds[kind].toLowerCase()} in this time.`}</InView>
          ) : (
            <NoMatches words={q} noun={words.posts} onClear={() => setListSearch({ q: undefined, page: undefined })} />
          )
        }
        pager={posts.pager}
      />
    )
  const back = () => setListSearch({ open: undefined })

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: showing[0].toUpperCase() + showing.slice(1),
      showLabel: `Show the ${showing}`,
      content: openPost ? (
        <IgPostRecord key={openPost.code} post={openPost} tally={tally} projects={projects} outlier={outliers.get(openPost.code)} onBack={back} onFiled={reload} />
      ) : openSound ? (
        <SoundRecord
          key={openSound.id}
          sound={openSound}
          reelsWord={words.kinds.reel}
          posts={inWindow.filter((post) => soundKeyOfPost(post, tally.handle) === openSound.id)}
          onOpen={list.open}
          onBack={back}
        />
      ) : (
        <AccountRecord
          tally={tally}
          posts={inWindow}
          projects={projects}
          onTally={setTally}
          onOpenPost={(code) => setListSearch({ igtab: undefined, open: code })}
          actions={[
            { tick: "top", label: `Save the top ${TOP_TO_VAULT} to Vault`, icon: BookmarkPlusIcon, busy: vaulting, act: clickSaveTop },
            deleteAction({
              confirmLabel: "Delete tally",
              title: `Delete ${askedName(tally.name, "this account")}?`,
              description: `Every run and every post read goes too. The account on ${words.app} is not touched, and it can be tallied again any time.`,
              describeError: getIgTrackerErrorMessage,
              work: async () => {
                await removeIgTallies([tally.id])
                void navigate({ to: "/admin/projects", search: { tool: ACCOUNT_TOOL[tally.network] } })
              },
            }),
          ]}
        />
      ),
    },
    windows: (
      <PickProject
        open={picking}
        title="Save to which project's Vault?"
        description="This tally is filed under no project, and a Vault belongs to one."
        projects={projects}
        onPick={saveTop}
        onClose={() => setPicking(false)}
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
function fillLine(tally: IgTallyView): React.ReactNode {
  const { fill } = tally
  if (fill.done || !tally.runs.length || (fill.total === null && tally.network === "tiktok")) return null
  if (fill.total === null) {
    return (
      <p>
        {fill.read.toLocaleString("en-US")} {fill.read === 1 ? "post" : "posts"} read, {tally.saved ? "older ones still to come" : "older ones once it is saved"}. Older posts are read from the tracker&apos;s posts a day.
      </p>
    )
  }
  const share = Math.min(100, Math.round((fill.read / Math.max(1, fill.total)) * 100))
  return (
    <div className="grid gap-1.5">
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
      <p>
        {fill.read.toLocaleString("en-US")} of {fill.total.toLocaleString("en-US")} posts read,{" "}
        {tally.saved ? restByWords(fill.days) : "the rest once it is saved"}. Older posts are read from the tracker&apos;s posts a day.
      </p>
    </div>
  )
}

/** A sound on the right (Part 12): what it is, then the posts using it in the time picked, most viewed first, each opening on a click. */
function SoundRecord({ sound, reelsWord, posts, onOpen, onBack }: { sound: SoundRow; reelsWord: string; posts: IgPost[]; onOpen: (code: string) => void; onBack: () => void }) {
  const reels = [...posts].sort((a, b) => (b.plays ?? -1) - (a.plays ?? -1))
  return (
    <RecordFrame
      avatar={
        <Hint label="Back to the account">
          <button type="button" aria-label="Back to the account" onClick={onBack} className={cn("flex size-6 items-center justify-center rounded-md text-foreground hover:bg-accent", focusRing)}>
            <ArrowLeftIcon />
          </button>
        </Hint>
      }
      title={sound.name}
      line={soundLine(sound)}
      hideLabel="Hide the sound"
      body={
        <>
          <RecordDetails storageId="ig-tally-sound">
            <PropertyRows>
              <Fact icon={<UserRoundIcon />} label="By" value={sound.artist || null} />
              <Fact icon={<MusicIcon />} label="Original audio" value={sound.original ? "Yes" : "No"} />
              <Fact icon={<ListIcon />} label={reelsWord} value={sound.reels.toLocaleString("en-US")} />
              <Fact icon={<EyeIcon />} label="Views" value={formatCount(sound.plays)} />
            </PropertyRows>
          </RecordDetails>
          <PanelCard icon={<ImageIcon />} storageId="ig-tally-sound-reels" title="Posts using it" meta={reels.length}>
            <ol className="-mx-1.5 grid gap-0.5">
              {reels.map((post) => (
                <li key={post.code}>
                  <button type="button" className={cn("grid w-full gap-0.5 rounded-md px-1.5 py-1 text-left hover:bg-accent", focusRing)} onClick={() => onOpen(post.code)}>
                    <span className="truncate text-sm">{post.title}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {post.plays === null ? "Views hidden" : `${formatCount(post.plays)} views`} · {formatDateTime(post.postedAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </PanelCard>
        </>
      }
      footer={
        <RecordFooter
          kind="content-tracked-sound"
          defaults={["back"]}
          label="More for this sound"
          actions={[{ tick: "back", label: "Back to the account", short: "Back", icon: ArrowLeftIcon, act: onBack }]}
        />
      }
    />
  )
}
