import { useNavigate } from "@tanstack/react-router"
import { FilmIcon } from "lucide-react"

import { NewestList } from "@/components/content-app/channel-tracker/newest-list"
import type { ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { ChannelAvatar, postedWords } from "@/components/content-app/channel-tracker/tally-parts"
import { NewChip, VideoCard, videoCardWidth, VideoRowPicture, videoShape } from "@/components/content-app/channel-tracker/video-card"
import { useWatchVideo, watchAction } from "@/components/content-app/channel-tracker/video-player"
import { VideoRecord } from "@/components/content-app/channel-tracker/video-record"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { FilterPopover } from "@/components/shared/filter-popover"
import { NoneCell } from "@/components/shared/table-cells"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { getTrackerErrorMessage, loadNewVideoFigures, loadNewVideos, type NewVideo } from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { NEW_VIDEO_COLUMNS, newAtLastRead, NEW_VIDEO_SORT_LABELS, NEWEST_FIRST, sortKeyOf, sortOfKey, type NewVideoColumn, type NewVideoFilters, type NewVideoSort } from "@/lib/content-app/channel-tracker/new-videos"
import { TALLY_WINDOW_LABELS, TALLY_WINDOWS, VIDEO_KIND_LABELS, VIDEO_KINDS } from "@/lib/content-app/channel-tracker/tally"
import type { ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"
import { formatCount, formatDuration } from "@/lib/viral/creators"

/** A title starts A to Z; the rest start biggest or newest first. */
const sortStartsOn = (column: NewVideoColumn) => (column === "title" ? "asc" : "desc")

/**
 * The videos of every channel in the project, newest first (Tyler, 24 Dec 2026: "new videos is a tab that list
 * newest videos from all channels"). The table's headings sort it (Tyler, 28 Dec 2026: "Should be sortable"); the
 * grid has no headings to show or undo a sort, so it is always newest first.
 */
export function NewVideos({
  search,
  projectId,
  projects,
  channels,
  frame,
  reads,
  version,
  newTally,
}: {
  search: ToolSearch
  /** Null for the channels in no project. */
  projectId: string | null
  projects: ProjectRow[]
  /** The project's channels, for the Filter. */
  channels: { id: string; title: string }[]
  frame: CrmFrame
  reads: ProjectReads
  /** Moves each time a channel is read, so the list reads again. */
  version: number
  newTally: React.ReactNode
}) {
  const navigate = useNavigate()
  const [layout, setLayout] = useListLayout("content-new-videos-layout", "grid")
  const setListSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, pickSort, usualSort, resetSort } = useRememberedTableSort<NewVideoColumn>("content-new-videos", NEW_VIDEO_COLUMNS, NEWEST_FIRST, sortStartsOn)
  const order = layout === "grid" ? NEWEST_FIRST : { sort, direction }
  const filters: NewVideoFilters = { channel: search.channel, kind: search.vkind, since: search.since }
  const clearFilters = { channel: undefined, vkind: undefined, since: undefined, page: undefined }
  const watch = useWatchVideo(false)
  const daily = Boolean(reads.state?.daily)
  const isNew = (video: NewVideo) => newAtLastRead(video.postedAt, video.channel, daily)

  return (
    <NewestList<NewVideo, NewVideoColumn>
      name="content-new-videos"
      one="video"
      icon={FilmIcon}
      search={search}
      frame={frame}
      reads={reads}
      newTally={newTally}
      load={async (page) => {
        const { videos: items, total } = await loadNewVideos(projectId, { ...page, order, filters })
        return { items, total }
      }}
      nameOf={(video) => video.title}
      errorMessage={getTrackerErrorMessage}
      keys={[projectId, version]}
      searched="title"
      narrowed={{
        key: [order.sort, order.direction, filters.channel, filters.kind, filters.since].join("|"),
        filtered: countSet(filters) > 0,
        sorted: order.sort !== NEWEST_FIRST.sort || order.direction !== NEWEST_FIRST.direction,
        onClear: () => setListSearch({ ...clearFilters, q: undefined }),
      }}
      filter={
        <NewVideosFilter
          filters={filters}
          channels={channels}
          onChange={(patch) => setListSearch({ ...patch, page: undefined })}
          onClear={() => setListSearch(clearFilters)}
          order={layout === "list" ? { value: order, onPick: (next) => pickSort(next.sort, next.direction) } : null}
        />
      }
      grid={{
        layout,
        onLayout: setLayout,
        // Every kind in one grid, so every picture is wide, a Short's too.
        columns: videoCardWidth(false),
        picture: (video) => ({ label: `Watch ${video.title}`, shape: videoShape(false), onPress: () => watch(video) }),
        card: (video) => (
          <VideoCard video={video} isNew={isNew(video)}>
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <ChannelAvatar url={video.channel.avatarUrl} className="size-4 shrink-0" />
              <span className="truncate">{video.channel.title}</span>
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatCount(video.views)} views · {postedWords(video)}
            </span>
          </VideoCard>
        ),
      }}
      main={{
        key: "title",
        label: "Video",
        cell: (video) => ({
          name: video.title,
          line: video.channel.title,
          lead: <VideoRowPicture url={video.thumbnailUrl} />,
          children: isNew(video) ? <NewChip /> : null,
        }),
      }}
      columns={[
        { key: "views", label: "Views", className: TIGHT_COLUMN, cellClassName: "tabular-nums", cell: (video) => formatCount(video.views) },
        {
          key: "length",
          label: "Length",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"),
          cellClassName: "tabular-nums",
          cell: (video) => (video.durationSeconds > 0 ? formatDuration(video.durationSeconds) : <NoneCell />),
        },
        { key: "posted", label: "Posted", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"), cell: (video) => postedWords(video) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={(video) => [watchAction(() => watch(video))]}
      rowIcons={["watch"]}
      renderRecord={(video) => (
        <NewVideoRecord
          key={video.id}
          video={video}
          projectId={projectId}
          projects={projects}
          version={version}
          onOpenTally={() => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: video.channel.tallyId } })}
        />
      )}
    />
  )
}

/** One new video on the right, as its channel's tally shows it, with Open tally in place of the way back. */
function NewVideoRecord({ video, projectId, projects, version, onOpenTally }: { video: NewVideo; projectId: string | null; projects: ProjectRow[]; version: number; onOpenTally: () => void }) {
  const { tallyId, title, avatarUrl } = video.channel
  // The money and the usual are worked out over all the channel's videos, which this tab does not hold.
  const figures = useLoad(() => loadNewVideoFigures(tallyId, video.id), getTrackerErrorMessage, { keys: [tallyId, video.id, version] })
  return (
    <VideoRecord
      video={video}
      tally={{ isSample: false, projectId }}
      projects={projects}
      money={figures.data?.money ?? null}
      outlier={figures.data ? (figures.data.outlier ?? undefined) : null}
      figuresError={figures.error ? { message: figures.error, onRetry: figures.retry } : undefined}
      from={{ title, avatarUrl, onOpenTally }}
    />
  )
}

/** The tab's Filter (Tyler, 28 Dec 2026: "Add a filter button here"): Channel, Kind and Posted, kept in the address. */
function NewVideosFilter({
  filters,
  channels,
  onChange,
  onClear,
  order,
}: {
  filters: NewVideoFilters
  channels: { id: string; title: string }[]
  onChange: (patch: Partial<ToolSearch>) => void
  onClear: () => void
  /** The headings' sort as a row, since a narrow table hides Posted and Length; null on the grid. Never counted or cleared. */
  order: { value: NewVideoSort; onPick: (next: NewVideoSort) => void } | null
}) {
  const gone = filters.channel !== undefined && !channels.some((each) => each.id === filters.channel)
  return (
    <FilterPopover count={countSet(filters)} onClear={onClear} save={null} contentClassName="w-64">
      <FilterPick
        id="new-videos-channel"
        label="Channel"
        value={filters.channel}
        any="All channels"
        options={[
          ...channels.map((each): [string, string] => [each.id, each.title]).sort((a, b) => a[1].localeCompare(b[1])),
          // An old link can name a channel deleted or moved since.
          ...(gone && filters.channel ? [[filters.channel, "A channel no longer here"] as [string, string]] : []),
        ]}
        onChange={(channel) => onChange({ channel })}
      />
      <FilterPick
        id="new-videos-kind"
        label="Kind"
        value={filters.kind}
        any="All kinds"
        options={VIDEO_KINDS.map((each): [string, string] => [each, VIDEO_KIND_LABELS[each]])}
        onChange={(vkind) => onChange({ vkind })}
      />
      <FilterPick
        id="new-videos-since"
        label="Posted"
        value={filters.since}
        any={TALLY_WINDOW_LABELS.all}
        options={TALLY_WINDOWS.map((each): [string, string] => [each, TALLY_WINDOW_LABELS[each]])}
        onChange={(since) => onChange({ since })}
      />
      {order ? (
        <FilterPick
          id="new-videos-sort"
          label="Sort"
          value={sortKeyOf(order.value)}
          any="Newest first"
          options={Object.entries(NEW_VIDEO_SORT_LABELS)}
          onChange={(next) => order.onPick(sortOfKey(next))}
        />
      ) : null}
    </FilterPopover>
  )
}

const countSet = (filters: NewVideoFilters) => Object.values(filters).filter(Boolean).length
