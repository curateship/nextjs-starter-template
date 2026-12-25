import { useNavigate } from "@tanstack/react-router"
import { FilmIcon, FolderOpenIcon } from "lucide-react"

import { NewestHeader, useNewest } from "@/components/content-app/channel-tracker/newest-list"
import type { ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { ChannelAvatar, Figures, postedWords } from "@/components/content-app/channel-tracker/tally-parts"
import { NewChip, VideoCard, VideoRowPicture } from "@/components/content-app/channel-tracker/video-card"
import { useVideoPopup, VideoPlayer, watchRowButton } from "@/components/content-app/channel-tracker/video-player"
import { useContentLayout } from "@/components/content-app/content-layout"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell } from "@/components/ui/table"
import { FOOT_BUTTON } from "@/components/viral/send-to-video"
import { getTrackerErrorMessage, loadNewVideos, type NewVideo } from "@/lib/api/content-app/channel-tracker"
import { newAtLastRead } from "@/lib/content-app/channel-tracker/new-videos"
import { lengthWords, videoUrl } from "@/lib/content-app/channel-tracker/tally"
import type { ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { cn } from "@/lib/utils"
import { formatCount, formatDuration } from "@/lib/viral/creators"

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
  const [layout, setLayout] = useContentLayout("content-new-videos-layout")
  const { items: videos, openItem: openVideo, error, retry, pick, empty, foot, panels, opening } = useNewest({
    search,
    load: async (page) => {
      const { videos: items, total } = await loadNewVideos(projectId, page)
      return { items, total }
    },
    idOf: (video) => video.id,
    errorMessage: getTrackerErrorMessage,
    keys: [projectId, version],
    searched: "titles",
  })
  const { watch, popup } = useVideoPopup(false)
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
    ...panels,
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
          loading={opening}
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
          <Button type="button" variant="outline" className={FOOT_BUTTON} asChild>
            <a href={videoUrl(video)} target="_blank" rel="noreferrer noopener">
              <span className="truncate">Open on YouTube</span>
            </a>
          </Button>
          <Button type="button" className={FOOT_BUTTON} onClick={onOpenTally}>
            <FolderOpenIcon />
            <span className="truncate">Open tally</span>
          </Button>
        </>
      }
    />
  )
}
