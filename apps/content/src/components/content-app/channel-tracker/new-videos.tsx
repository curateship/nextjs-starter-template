import { useNavigate } from "@tanstack/react-router"
import { FilmIcon } from "lucide-react"

import { NewestHeader, useNewest } from "@/components/content-app/channel-tracker/newest-list"
import type { ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { ChannelAvatar, postedWords } from "@/components/content-app/channel-tracker/tally-parts"
import { NewChip, VideoCard, VideoRowPicture } from "@/components/content-app/channel-tracker/video-card"
import { useWatchVideo, watchRowButton } from "@/components/content-app/channel-tracker/video-player"
import { VideoRecord } from "@/components/content-app/channel-tracker/video-record"
import { useContentLayout } from "@/components/content-app/content-layout"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { FilterPopover } from "@/components/shared/filter-popover"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell } from "@/components/ui/table"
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
  const [layout, setLayout] = useContentLayout("content-new-videos-layout")
  const setListSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, pickSort } = useRememberedTableSort<NewVideoColumn>("content-new-videos", NEW_VIDEO_COLUMNS, NEWEST_FIRST, sortStartsOn)
  const order = layout === "grid" ? NEWEST_FIRST : { sort, direction }
  const filters: NewVideoFilters = { channel: search.channel, kind: search.vkind, since: search.since }
  const clearFilters = { channel: undefined, vkind: undefined, since: undefined }
  const { items: videos, openItem: openVideo, error, retry, pick, empty, foot, panels, opening } = useNewest({
    search,
    load: async (page) => {
      const { videos: items, total } = await loadNewVideos(projectId, { ...page, order, filters })
      return { items, total }
    },
    idOf: (video) => video.id,
    errorMessage: getTrackerErrorMessage,
    keys: [projectId, version],
    searched: "titles",
    narrowed: {
      key: [order.sort, order.direction, filters.channel, filters.kind, filters.since].join("|"),
      filtered: countSet(filters) > 0,
      sorted: order.sort !== NEWEST_FIRST.sort || order.direction !== NEWEST_FIRST.direction,
      onClear: () => setListSearch({ ...clearFilters, q: undefined }),
    },
  })
  const watch = useWatchVideo(false)
  const daily = Boolean(reads.state?.daily)
  const isNew = (video: NewVideo) => newAtLastRead(video.postedAt, video.channel, daily)

  const middle = (
    <>
      <NewestHeader
        search={search}
        reads={reads}
        newTally={newTally}
        layout={layout}
        onLayout={setLayout}
        showLabel="Show the video"
        searchBox={{ name: "new-videos-search", label: "Search new videos by title", placeholder: "Search titles" }}
        filter={
          <NewVideosFilter
            filters={filters}
            channels={channels}
            onChange={setListSearch}
            onClear={() => setListSearch(clearFilters)}
            order={layout === "list" ? { value: order, onPick: (next) => pickSort(next.sort, next.direction) } : null}
          />
        }
      />
      {error ? <ErrorRow message={error} onRetry={retry} className="p-4" /> : null}
      {!videos ? (
        error ? null : (
          <LoadingRow label="Finding the newest videos" />
        )
      ) : layout === "grid" ? (
        <ScrollArea className="min-h-0 flex-1">
          {videos.length ? (
            // Every kind in one grid, so every picture is wide, a Short's too.
            <div className="grid grid-cols-[repeat(auto-fill,minmax(18.2rem,1fr))] items-start gap-3 p-3 pl-5">
              {videos.map((video) => (
                <VideoCard key={video.id} video={video} open={video.id === search.open} isNew={isNew(video)} onOpen={() => pick(video.id)} onWatch={() => watch(video)}>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <ChannelAvatar url={video.channel.avatarUrl} className="size-4 shrink-0" />
                    <span className="truncate">{video.channel.title}</span>
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatCount(video.views)} views · {postedWords(video)}
                  </span>
                </VideoCard>
              ))}
            </div>
          ) : (
            <p className="p-4 pl-6 text-sm text-muted-foreground">{empty}</p>
          )}
          {foot}
        </ScrollArea>
      ) : (
        <>
          <CrmTable<NewVideoColumn>
            columns={[
              { key: "title", label: "Video", column: "main", className: "min-w-40" },
              { key: "views", label: "Views", column: "meta", className: TIGHT_COLUMN },
              { key: "length", label: "Length", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell") },
              { key: "posted", label: "Posted", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell") },
            ]}
            sort={sort}
            direction={direction}
            onSort={toggleSort}
            empty={videos.length ? null : empty}
          >
            {videos.map((video) => (
              <CrmTableRow
                key={video.id}
                open={video.id === search.open}
                label={video.title}
                onOpen={() => pick(video.id)}
                cog={false}
                buttons={[watchRowButton(video.title, () => watch(video))]}
              >
                <MainCell name={video.title} line={video.channel.title} lead={<VideoRowPicture url={video.thumbnailUrl} />}>
                  {isNew(video) ? <NewChip /> : null}
                </MainCell>
                <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums")}>
                  {formatCount(video.views)}
                </TableCell>
                <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden tabular-nums md:hidden @2xl:table-cell")}>
                  {video.durationSeconds > 0 ? formatDuration(video.durationSeconds) : "-"}
                </TableCell>
                <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell")}>
                  {postedWords(video)}
                </TableCell>
              </CrmTableRow>
            ))}
          </CrmTable>
          {foot}
        </>
      )}
    </>
  )

  return frame({
    ...panels,
    middle,
    right: {
      label: "Video",
      showLabel: "Show the video",
      content: openVideo ? (
        <NewVideoRecord
          key={openVideo.id}
          video={openVideo}
          projectId={projectId}
          projects={projects}
          version={version}
          onOpenTally={() => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: openVideo.channel.tallyId } })}
        />
      ) : (
        <EmptyRecord
          title="Video"
          icon={<FilmIcon aria-hidden />}
          line={videos?.length ? "Click a video to see it here." : "New videos show here."}
          loading={opening}
          hideLabel="Hide the video"
        />
      ),
    },
  })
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
        any="Every channel"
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
        any="Every kind"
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
