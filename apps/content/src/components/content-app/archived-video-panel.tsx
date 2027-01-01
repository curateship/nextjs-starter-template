import type * as React from "react"
import { BotIcon, LanguagesIcon, MapIcon } from "lucide-react"

import { PostList, ViewsByDay } from "@/components/archive/archive-item-parts"
import type { ContentDraft } from "@/components/content-app/content-layout"
import type { DraftActions } from "@/components/content-app/draft-actions"
import { ArchiveAddressesCard } from "@/components/content-app/draft-details/archive-addresses-card"
import { DraftCard } from "@/components/content-app/draft-details/draft-card"
import { AiMadeLines, RetentionCard } from "@/components/content-app/draft-details/draft-export-cards"
import { MoveToLine, NameAndStatusLines, VideoLines } from "@/components/content-app/draft-details/draft-lines"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { RouteTab } from "@/components/content-app/draft-details/route-tab"
import { DescriptionCard, hasLanguages, hasOrigin, LanguagesList, OriginLines, SubtitlesCard } from "@/components/content-app/draft-details/video-draft-cards"
import { ThumbnailCard } from "@/components/content-app/draft-details/video-thumbnail-card"
import { CardsError, DraftFrame } from "@/components/content-app/draft-details/draft-frame"
import { PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { LoadingRow } from "@/components/ui/loading-row"
import { getDraftDetailsErrorMessage, loadVideoDraftDetails } from "@/lib/api/content-app/draft-details"
import { newestReadyExport, type VideoDraftDetails } from "@/lib/content-app/draft-details"
import { useLoad } from "@/lib/hooks/use-load"
import { routeStops } from "@/lib/video/route"
import { pressWhenText } from "@/lib/video/space-press"

/**
 * An Archived video's right panel (`workspace/docs/archived-videos.md`): a
 * video with its footage gone. Where it lives now comes first, then Details
 * and the cards a finished video has, less the player, the Video card, Exports
 * and Share link (Tyler, 19 Dec 2026: "The right panel should reflect a video
 * with its clips removed so it should not show the videos, export and share
 * links card"). Its description and subtitles are read here and not changed,
 * so nothing on it opens the video editor. The dot after its name says when its
 * files go, and Undo Archived is in the footer until then.
 */
export function ArchivedVideoPanel({
  projectId,
  draft,
  actions,
}: {
  projectId: string
  draft: Extract<ContentDraft, { kind: "video" }>
  actions: DraftActions
}) {
  const files = draft.archivedFiles
  const details = useLoad(() => loadVideoDraftDetails(draft.id, false), getDraftDetailsErrorMessage, {
    keys: [draft.id, draft.updatedAt, files?.goAt, files?.unfinished],
  })
  const shown = details.data?.id === draft.id ? details.data : null
  const posts = shown?.wentOut.flatMap((copy) => copy.posts) ?? []
  return (
    <DraftFrame
      draft={draft}
      actions={actions}
      body={
        <>
          {files?.goAt ? (
            <RecordNotice>
              Video files are deleted {pressWhenText(new Date(files.goAt), Intl.DateTimeFormat().resolvedOptions().timeZone)}. Undo Archived works until then.
            </RecordNotice>
          ) : files?.unfinished ? (
            <RecordNotice>Some of its files could not be deleted. Delete the rest of its files tries again.</RecordNotice>
          ) : null}
          {details.error ? <CardsError message={details.error} onRetry={details.retry} /> : !shown ? <LoadingRow label="Reading the video" /> : null}
          {shown?.archived ? (
            <ArchivedVideoCards details={shown} archived={shown.archived}>
              <RecordDetails
                storageId="content-draft-details"
                tabs={[
                  {
                    key: "general",
                    name: "General",
                    lines: (
                      <PropertyRows>
                        <NameAndStatusLines draft={draft} actions={actions} status={posts.length ? null : "Archived, not posted from this app"} />
                        <VideoLines details={shown} />
                        <MoveToLine projectId={projectId} busy={actions.busyId === draft.id} move={(target) => actions.move(draft, target)} />
                      </PropertyRows>
                    ),
                  },
                  hasOrigin(shown) ? { key: "came-from", name: "Came from", lines: <OriginLines details={shown} /> } : null,
                  posts.length
                    ? {
                        key: "went-out",
                        name: "Went out",
                        lines: (
                          <>
                            <PostList posts={posts} />
                            <ViewsByDay posts={posts} />
                          </>
                        ),
                      }
                    : null,
                ]}
              />
            </ArchivedVideoCards>
          ) : null}
        </>
      }
      footer={
        <RecordFooter kind="content-video-archived" defaults={["archive", "thumbnail"]} label="More for this video" actions={actions.actionsFor(draft)} />
      }
    />
  )
}

function ArchivedVideoCards({ details, archived, children }: { details: VideoDraftDetails; archived: NonNullable<VideoDraftDetails["archived"]>; /** Details, after where it lives now. */ children: React.ReactNode }) {
  const { showVideo } = useDraftPlace()
  const ready = newestReadyExport(details.exports)
  return (
    <>
      <ArchiveAddressesCard key={details.id} videoId={details.id} saved={archived} />
      {children}
      <DescriptionCard videoId={details.id} saved={details.description} />
      <ThumbnailCard details={details} />
      <SubtitlesCard videoId={details.id} lines={details.subtitles} />
      {/* A card of its own here, as there is no Video card to hold it. Only with its list: the other words say to
          export again, which an Archived video can't. */}
      {ready?.ai_parts ? (
        <DraftCard id="ai-made" title="What AI made" icon={<BotIcon />}>
          <AiMadeLines job={ready} />
        </DraftCard>
      ) : null}
      {hasLanguages(details) ? (
        <DraftCard id="languages" title="Languages" icon={<LanguagesIcon />}>
          <LanguagesList details={details} showVideo={showVideo} />
        </DraftCard>
      ) : null}
      {routeStops(details.subtitles).length ? (
        <DraftCard id="route" title="Route" icon={<MapIcon />}>
          <RouteTab videoId={details.id} subtitles={details.subtitles} />
        </DraftCard>
      ) : null}
      {details.youtubeExportId ? <RetentionCard exportId={details.youtubeExportId} /> : null}
    </>
  )
}
