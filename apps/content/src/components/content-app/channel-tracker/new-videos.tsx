import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { FilmIcon, FolderOpenIcon, ListVideoIcon, TvMinimalPlayIcon } from "lucide-react"

import type { ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { ProjectReadsMenu, ReadsNote } from "@/components/content-app/channel-tracker/project-reads"
import { ChannelAvatar, Figures, postedWords } from "@/components/content-app/channel-tracker/tally-parts"
import { BackToList } from "@/components/content-app/channel-tracker/tally-screen"
import { NewChip, VideoCard, VideoRowPicture } from "@/components/content-app/channel-tracker/video-card"
import { useVideoPopup, VideoPlayer, watchRowButton } from "@/components/content-app/channel-tracker/video-player"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { ContentLayoutSwitch, useContentLayout } from "@/components/content-app/content-layout"
import { ListHeader } from "@/components/content-app/list-header"
import { NoMatches } from "@/components/content-app/no-matches"
import { ProjectTabs } from "@/components/content-app/project-tabs"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { LoadMoreButton } from "@/components/shared/load-more-button"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell } from "@/components/ui/table"
import { getTrackerErrorMessage, loadNewVideos, type NewVideo } from "@/lib/api/content-app/channel-tracker"
import { NEW_VIDEOS_MOST, NEW_VIDEOS_PAGE, newAtLastRead } from "@/lib/content-app/channel-tracker/new-videos"
import { lengthWords, videoUrl } from "@/lib/content-app/channel-tracker/tally"
import { PROJECT_FEED_LABELS, type ProjectFeed, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"
import { formatCount, formatDuration } from "@/lib/viral/creators"

const FEEDS: ReadonlyArray<{ value: ProjectFeed; label: string; icon: typeof FilmIcon }> = [
  { value: "channels", label: PROJECT_FEED_LABELS.channels, icon: TvMinimalPlayIcon },
  { value: "new", label: PROJECT_FEED_LABELS.new, icon: ListVideoIcon },
]

/**
 * A YT project's heading: the way back, then its two tabs, Channels and New
 * videos (Tyler, 24 Dec 2026: "Add 2 tabs here"). The project's name was
 * between them until he asked for it to go the same day ("remove label"). In a
 * narrow header the tabs are one dropdown, as a tally's are.
 */
export function ProjectHeading({ search }: { search: ToolSearch }) {
  const navigate = useNavigate()
  const feed: ProjectFeed = search.feed ?? "channels"
  // Each tab has its own rows and its own search, so neither's comes along.
  const pick = (next: string) =>
    void navigate({ to: "/admin/projects", search: { tool: search.tool, project: search.project, ...(next === "new" ? { feed: "new" as const } : {}) } })
  return (
    <span className="flex min-w-0 items-center gap-3 self-stretch">
      <BackToList search={search} open={search.project} />
      <span className="hidden shrink-0 self-stretch @2xl:flex">
        <ProjectTabs value={feed} onValueChange={pick} choices={FEEDS.map(({ value, label }) => ({ value, label }))} />
      </span>
      <span className="flex min-w-0 shrink-0 @2xl:hidden">
        <IconChoiceMenu wordsAlone label="Which tab" value={feed} onPick={pick} choices={[...FEEDS]} />
      </span>
    </span>
  )
}

type Column = "title" | "views" | "length" | "posted"

/** The newest videos of every channel in the project, newest first (Tyler, 24 Dec 2026: "new videos is a tab that list newest videos from all channels"). */
export function NewVideos({
  search,
  projectId,
  frame,
  reads,
  version,
  newTally,
}: {
  search: ToolSearch
  /** Null for the channels in no project. */
  projectId: string | null
  frame: CrmFrame
  reads: ProjectReads
  /** Moves each time a channel is read, so the list reads again. */
  version: number
  newTally: React.ReactNode
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const [layout, setLayout] = useContentLayout("content-new-videos-layout")
  // Read again whole with each Load more, so a video that arrives meanwhile never shows twice or pushes one out.
  const [shown, setShown] = React.useState({ q, limit: NEW_VIDEOS_PAGE })
  const limit = shown.q === q ? shown.limit : NEW_VIDEOS_PAGE
  const read = useLoad(async () => ({ ...(await loadNewVideos(projectId, { q, limit })), q }), getTrackerErrorMessage, { keys: [projectId, q, limit, version] })
  const { watch, popup } = useVideoPopup(false)

  const videos = read.data?.videos
  const total = read.data?.total ?? 0
  const daily = Boolean(reads.state?.daily)
  const isNew = (video: NewVideo) => newAtLastRead(video.postedAt, video.channel, daily)
  const more = Math.min(total, NEW_VIDEOS_MOST) > (videos?.length ?? 0)
  const openVideo = videos?.find((video) => video.id === search.open) ?? null

  // The right panel is never empty: the first video opens while none of the list's is.
  const firstId = videos?.[0]?.id
  const openInList = openVideo !== null
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  // Nothing is said while another search's answer is still the one held.
  const empty = read.data?.q !== q ? null : q ? (
    <NoMatches words={q} noun="titles" clearLabel="Clear search" onClear={() => setListSearch({ q: undefined })} />
  ) : (
    "No videos yet. Add a channel with Tally a channel, and its videos list here."
  )
  const foot = more ? (
    <div className="flex justify-center p-3">
      <LoadMoreButton loading={!read.error && (videos?.length ?? 0) < Math.min(limit, total)} onClick={() => setShown({ q, limit: Math.min(limit + NEW_VIDEOS_PAGE, NEW_VIDEOS_MOST) })} />
    </div>
  ) : total > NEW_VIDEOS_MOST ? (
    <p className="p-3 text-center text-xs text-muted-foreground">The newest {NEW_VIDEOS_MOST.toLocaleString("en-US")} videos. Open a channel for its older ones.</p>
  ) : null

  const middle = (
    <>
      <ListHeader
        tabs={<ProjectHeading search={search} />}
        end={<PanelReopenButton side="right" label="Show the video" />}
        choices={<ContentLayoutSwitch layout={layout} onChange={setLayout} />}
        menuLabel="More for this project"
        search={{
          name: "new-videos-search",
          label: "Search new videos by title",
          placeholder: "Search titles",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={null}
        primary={
          <>
            {newTally}
            <ProjectReadsMenu reads={reads} />
          </>
        }
      />
      <ReadsNote reads={reads} />
      {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : null}
      {!videos ? (
        read.error ? null : (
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
          <CrmTable<Column>
            columns={[
              { key: "title", label: "Video", column: "main", className: "min-w-40", sortable: false },
              { key: "views", label: "Views", column: "meta", className: TIGHT_COLUMN, sortable: false },
              { key: "length", label: "Length", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"), sortable: false },
              { key: "posted", label: "Posted", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"), sortable: false },
            ]}
            sort="posted"
            direction="desc"
            onSort={() => undefined}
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
                  {formatDuration(video.durationSeconds) || "-"}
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
      {popup}
    </>
  )

  return frame({
    ids: videos?.map((video) => video.id) ?? [],
    showMiddleFor: `${q}|new`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Video",
      showLabel: "Show the video",
      content: openVideo ? (
        <NewVideoRecord
          key={openVideo.id}
          video={openVideo}
          onOpenTally={() => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: openVideo.channel.tallyId } })}
        />
      ) : (
        <EmptyRecord
          title="Video"
          icon={<FilmIcon aria-hidden />}
          line={videos?.length ? "Click a video to see it here." : "New videos show here."}
          loading={!videos || Boolean(firstId)}
          hideLabel="Hide the video"
        />
      ),
    },
  })
}

/** One new video on the right: the player, its numbers, and its channel's tally. */
function NewVideoRecord({ video, onOpenTally }: { video: NewVideo; onOpenTally: () => void }) {
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={video.channel.avatarUrl} className="size-6" />}
      title={video.title}
      line={`${video.channel.title} · ${postedWords(video)}`}
      hideLabel="Hide the video"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3.75 pt-3.75">
          <VideoPlayer video={video} sample={false} />
          <Figures
            items={[
              { label: "Views", value: formatCount(video.views) },
              { label: "Likes", value: formatCount(video.likes) },
              { label: "Comments", value: formatCount(video.comments) },
              { label: "Length", value: lengthWords(video.durationSeconds) },
            ]}
          />
        </div>
      }
      footer={
        <>
          <Button type="button" variant="outline" asChild>
            <a href={videoUrl(video)} target="_blank" rel="noreferrer noopener">
              Open on YouTube
            </a>
          </Button>
          <Button type="button" onClick={onOpenTally}>
            <FolderOpenIcon />
            Open tally
          </Button>
        </>
      }
    />
  )
}
