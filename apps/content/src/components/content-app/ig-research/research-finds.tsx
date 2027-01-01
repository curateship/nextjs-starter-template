import * as React from "react"
import { ArrowLeftIcon, CopyIcon, DownloadIcon, EyeOffIcon, SearchIcon, SparklesIcon } from "lucide-react"

import { SettingsWords } from "@/components/content-app/settings-words"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useResearchFilters } from "@/components/content-app/ig-research/research-filters"
import { type ResearchTabProps, settingsItem } from "@/components/content-app/ig-research/research-tabs"
import { useLocalList } from "@/components/content-app/local-list"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { RecordAction } from "@/components/shared/record-footer"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { deleteSavedVideosAction } from "@/components/viral/delete-saved-videos"
import { type Find, FIND_CARD_WIDTH, FindCard, findCell, findColumns, findCreator, FindThumb } from "@/components/viral/find-parts"
import type { SavedView } from "@/lib/api/saved-views"
import type { SameIdeaView } from "@/lib/api/viral/viral-finding"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { OUTLIER_BADGE_MIN, type ViralVideo } from "@/lib/viral/viral"
import { formatTimecode } from "@/lib/viral/viral-breakdown"
import { VIRAL_CARD_SIZES, type ViralCardSize, type ViralShow, type ViralSort } from "@/lib/viral/viral-view"

export type SameIdeaState = { state: "searching" } | { state: "ready"; view: SameIdeaView | null } | { state: "failed"; error: string }

/** "Same idea, other creators": the find it started from, and how its search stands. */
export type SameIdea = { original: ViralVideo | null; found: SameIdeaState | undefined; busy: boolean; search: (video: ViralVideo) => void }

/**
 * Found videos, and Hooks, the opening words of every analysed reel
 * (`workspace/docs/ig-research.md`). Both are the same finds under the same
 * Filter: a click plays one on the right, a hook from its first moment.
 * "Same idea, other creators" takes the same place with what one search found.
 */
export function FindsTab({
  tab,
  finds,
  mediaChoice,
  views,
  counts,
  sound,
  same,
  empty,
  onSave,
  onHide,
  onDeleted,
  openVideo,
  renderPlayer,
  ...rest
}: ResearchTabProps & {
  tab: "videos" | "hooks"
  /** The finds left by the search and Filter, in order. */
  finds: ViralVideo[]
  /** Reels or Carousels, on Found videos. */
  mediaChoice: React.ReactNode
  views: SavedView[]
  counts: { downloaded: number; analysed: number }
  sound: string | null
  same: SameIdea | null
  /** What an empty list says while no filter is on. */
  empty: React.ReactNode
  /** Downloads these reels, and with `analyse` has the AI watch them. */
  onSave: (videos: ViralVideo[], analyse: boolean) => Promise<unknown>
  /** Hides the creators of these from the project. */
  onHide: (videos: ViralVideo[]) => Promise<unknown>
  onDeleted: (keys: string[]) => Promise<unknown>
  /** The find the address has open, which Filter may have hidden since. */
  openVideo: ViralVideo | null
  renderPlayer: (video: ViralVideo | null) => React.ReactNode
}) {
  const { screen, search, work, frame } = rest
  const { project } = screen
  const setSearch = useListSearchNavigate()
  const hooks = tab === "hooks"
  // The list for a browser that never chose (Tyler, 20 Oct 2026).
  const [layout, setLayout] = useListLayout("viral-layout", "list")
  const [size, setSize] = useRememberedChoice<ViralCardSize>("viral-card-size", "medium", VIRAL_CARD_SIZES)
  const show: ViralShow | null = hooks || same ? null : (search.saved ?? null)
  const sort: ViralSort = search.sort ?? "score"
  const direction = search.direction ?? "desc"

  const rows = React.useMemo(() => finds.map((video): Find => ({ ...video, id: video.key })), [finds])
  const words = (video: ViralVideo) => (hooks ? (video.hook?.text ?? video.title) : video.title)
  const filters = useResearchFilters({
    projectId: project.id,
    search,
    keywords: screen.keywords,
    views,
    counts: hooks ? undefined : counts,
    sound,
    cards: layout === "grid" && !hooks ? { size, onSize: setSize } : null,
  })
  const { list, shown, pager } = useLocalList({
    noun: hooks ? { one: "hook", many: "hooks" } : { one: "find", many: "finds" },
    rows,
    nameOf: words,
    search,
    known: openVideo !== null || rest.settings !== null,
    filterKey: [tab, search.media, search.q, search.src, search.fit, search.keyword, search.fmin, search.fmax, search.saved, search.sound, search.same].join("|"),
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getViralErrorMessage,
  })

  /** A made-up post and a carousel have no video to save. */
  const saves = (video: ViralVideo) => !project.sample && !video.sample && video.kind === "reel"
  const saveAction = (videos: Find[], analyse: boolean): RecordAction => ({
    tick: analyse ? "analyse" : "save",
    label: analyse ? "Analyse with AI" : "Download, no AI",
    icon: analyse ? SparklesIcon : DownloadIcon,
    act: () =>
      void work.run(() =>
        list.changeMany(
          videos.map((video) => video.id),
          async () => {
            const taken = videos.filter(saves)
            if (taken.length) await onSave(taken, analyse)
            return {
              done: taken.map((video) => video.id),
              same: [],
              kept: videos.filter((video) => !saves(video)).map((video) => ({ id: video.id, reason: "a carousel has no video" })),
            }
          },
          { could: "could not be saved" }
        )
      ),
  })
  const hideAction = (videos: Find[], label: string): RecordAction => ({
    tick: "hide",
    label,
    icon: EyeOffIcon,
    act: () => void work.run(() => list.changeMany(videos.map((video) => video.id), async () => (await onHide(videos), { done: videos.map((video) => video.id), same: [], kept: [] }), { leave: true })),
  })
  const copyAction = (text: string): RecordAction => ({
    tick: "copy",
    label: "Copy the hook",
    icon: CopyIcon,
    act: () => void navigator.clipboard.writeText(text).catch(() => showErrorToast("The hook could not be copied. Select the words and copy them instead.")),
  })
  const savedOf = (videos: Find[]) => videos.flatMap((video) => (video.savedVideoId ? [{ savedVideoId: video.savedVideoId, title: video.title }] : []))
  const deleteThese = (videos: Find[]) =>
    deleteSavedVideosAction(savedOf(videos), (ids) => onDeleted(videos.filter((video) => video.savedVideoId && ids.includes(video.savedVideoId)).map((video) => video.key)))

  const actionsOf = (video: Find): RecordAction[] => [
    ...(hooks && video.hook ? [copyAction(video.hook.text)] : []),
    ...(!hooks && saves(video) ? [...(video.analysed ? [] : [saveAction([video], true)]), ...(video.savedVideoId ? [] : [saveAction([video], false)])] : []),
    hideAction([video], `Hide ${findCreator(video)}`),
    ...(show !== null && video.savedVideoId ? [deleteThese([video])] : []),
  ]
  const ticked = rows.filter((row) => list.ticked.includes(row.id))
  const canSave = ticked.some(saves)
  const bulk = hooks
    ? null
    : {
        actions: [
          ...(canSave && show !== "analysed" ? [saveAction(ticked, true)] : []),
          ...(canSave && show === null ? [saveAction(ticked, false)] : []),
          hideAction(ticked, "Hide their creators"),
          ...(show !== null && savedOf(ticked).length ? [deleteThese(ticked)] : []),
        ],
      }

  const ready = same?.found?.state === "ready" ? same.found.view : null
  const middle = (
    <RecordsList<Find, ViralSort>
      name={hooks ? "content-ig-hooks" : "content-ig-finds"}
      list={list}
      rows={shown}
      tabs={same ? <SameIdeaHeading title={same.original?.title} onBack={() => setSearch({ same: undefined, page: undefined })} /> : rest.tabs}
      notice={same ? (ready && !ready.reading ? sameIdeaWords(ready) : null) : rest.notice}
      search={same ? null : { value: search.q ?? "", label: hooks ? "Search hooks by their words or creator" : "Search finds by caption or creator" }}
      filter={same ? null : filters.filter}
      view={
        same ? null : (
          <>
            {mediaChoice}
            {filters.view}
          </>
        )
      }
      menuItems={same ? undefined : settingsItem(rest, list.open)}
      primary={
        same ? (
          same.original && same.found?.state !== "searching" && !ready?.reading ? (
            <DashboardToolbarButton type="button" disabled={same.busy} onClick={() => same.original && same.search(same.original)}>
              <SearchIcon className="size-4" />
              {ready ? "Search again" : "Search"}
            </DashboardToolbarButton>
          ) : null
        ) : (
          rest.primary
        )
      }
      main={{
        key: "title",
        label: hooks ? "Hook" : "Post",
        cell: (video) =>
          hooks && video.hook
            ? { name: `"${video.hook.text}"`, lead: <FindThumb video={video} />, line: `${findCreator(video)} · ${formatTimecode(video.hook.startMs)} to ${formatTimecode(video.hook.endMs)}` }
            : findCell(video),
      }}
      columns={findColumns(rows)}
      sort={sort}
      direction={direction}
      // A title or a creator sorts A to Z first; a number, biggest first.
      onSort={(column) =>
        setSearch(
          column === sort
            ? { direction: direction === "desc" ? "asc" : undefined, page: undefined }
            : { sort: column === "score" ? undefined : column, direction: column === "title" || column === "creator" ? "asc" : undefined, page: undefined }
        )
      }
      actions={actionsOf}
      rowIcons={hooks ? ["copy"] : []}
      bulk={bulk}
      grid={hooks ? undefined : { layout, onLayout: setLayout, columns: FIND_CARD_WIDTH[size], card: (video) => <FindCard video={video} /> }}
      empty={
        same ? (
          "Instagram found no other creator's post for that search line."
        ) : filters.count || search.q?.trim() ? (
          <NoMatches words={search.q ?? ""} noun={hooks ? "hooks" : "finds"} onClear={filters.clearAll} />
        ) : (
          <InView>{empty}</InView>
        )
      }
      instead={same ? sameIdeaInstead(same) : undefined}
      pager={pager}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: { label: "Video", showLabel: "Show the video", content: rest.settings ?? renderPlayer(openVideo) },
    windows: filters.window,
  })
}

/** What an empty Found videos says, and how to fill it. */
export function FindsEmpty({ line, onAdd }: { line: string; onAdd?: () => void }) {
  return onAdd ? <EmptyLine line={line} action={<EmptyLineButton label="Add" onClick={onAdd} />} /> : line
}

function SameIdeaHeading({ title, onBack }: { title: string | undefined; onBack: () => void }) {
  return (
    <span className="flex min-w-0 items-center gap-1">
      <Hint label="Back to the finds">
        <Button type="button" variant="ghost" size="icon" aria-label="Back to the finds" onClick={onBack}>
          <ArrowLeftIcon className="size-4" />
        </Button>
      </Hint>
      <span className="grid min-w-0 leading-tight">
        <span className="truncate text-sm font-medium">Same idea</span>
        {title ? <span className="truncate text-xs text-muted-foreground">{title}</span> : null}
      </span>
    </span>
  )
}

function sameIdeaWords({ videos, searchLine }: SameIdeaView) {
  const creators = new Set(videos.map((video) => video.channelId))
  const doubled = new Set(videos.filter((video) => video.outlier.times !== null && video.outlier.times >= OUTLIER_BADGE_MIN).map((video) => video.channelId))
  return `${creators.size ? `${creators.size} other ${plural(creators.size, "creator")} made this, ${doubled.size} doubled their usual.` : "No other creator made this."} Searched Instagram for "${searchLine}".`
}

/** What stands in the list's place until a search has answered. Nothing once it has. */
function sameIdeaInstead({ original, found, search }: SameIdea) {
  const quiet = (line: string) => <p className="px-4 py-10 text-center text-sm text-muted-foreground"><SettingsWords words={line} /></p>
  if (!found) return <LoadingRow label="Opening the search" />
  if (found.state === "searching") return quiet("Asking the AI for a search line…")
  if (found.state === "failed") {
    return (
      <div className="p-3">
        <ErrorRow message={found.error} onRetry={original ? () => search(original) : undefined} />
      </div>
    )
  }
  if (!found.view) return quiet("Not searched yet. Search asks the writer picked in the ⋮ of Projects, under AI writer, for one search line, about 1¢, then reads it on a reading account.")
  if (found.view.reading) return quiet(`Waiting for a reading account to search Instagram for "${found.view.searchLine}"…`)
  return undefined
}
