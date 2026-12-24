import * as React from "react"
import { BotIcon, HardDriveIcon, Loader2Icon, SendIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import { PostList, ViewsByDay } from "@/components/archive/archive-item-panel"
import type { ContentDraft } from "@/components/content-app/content-layout"
import { ArchiveAddressesCard } from "@/components/content-app/draft-details/archive-addresses-card"
import { CardNote, DraftCard } from "@/components/content-app/draft-details/draft-card"
import { AiMadeLines, RetentionCard } from "@/components/content-app/draft-details/draft-export-cards"
import { DraftPanelFrame } from "@/components/content-app/draft-details/draft-panel-frame"
import { MoveToRow } from "@/components/content-app/draft-details/move-to-row"
import { RouteTab } from "@/components/content-app/draft-details/route-tab"
import { DescriptionCard, OriginCard, SubtitlesCard } from "@/components/content-app/draft-details/video-draft-cards"
import { ThumbnailCard } from "@/components/content-app/draft-details/video-thumbnail-card"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { useArchiveVideo } from "@/components/content-app/use-archive-video"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { binThings, getArchiveErrorMessage } from "@/lib/api/archive/items"
import { getDraftDetailsErrorMessage, loadVideoDraftDetails } from "@/lib/api/content-app/draft-details"
import { moveProjectVideos, renameProjectVideo } from "@/lib/api/video/project-videos"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { BIN_LABEL } from "@/lib/content-app/deleting"
import { newestReadyExport, type VideoDraftDetails } from "@/lib/content-app/draft-details"
import { useLoad } from "@/lib/hooks/use-load"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { routeStops } from "@/lib/video/route"
import { pressWhenText } from "@/lib/video/space-press"

type Draft = Extract<ContentDraft, { kind: "video" }>

/**
 * An Archived video's right panel (`workspace/docs/archived-videos.md`): a
 * video with its footage gone. Where it lives now comes first, then the cards
 * a finished video has, less the player, the Video card, Exports and Share
 * link (Tyler, 19 Dec 2026: "The right panel should reflect a video with its
 * clips removed so it should not show the videos, export and share links
 * card"). Its description and subtitles are read here and not changed, so
 * nothing on it opens the video editor.
 */
export function ArchivedVideoPanel({
  projectId,
  draft,
  onChanged,
  onLeft,
}: {
  projectId: string
  draft: Draft
  /** Reads the list again: renamed, or put back by Undo. */
  onChanged: () => void
  /** It went to another project or to the Bin. */
  onLeft: () => void
}) {
  const details = useLoad(() => loadVideoDraftDetails(draft.id, false), getDraftDetailsErrorMessage, {
    keys: [draft.id, draft.updatedAt, draft.archivedFiles?.goAt, draft.archivedFiles?.unfinished],
  })
  const shown = details.data?.id === draft.id ? details.data : null
  const files = draft.archivedFiles
  // One for the panel, so its button and the ⋮ share the window and the wait.
  const archive = useArchiveVideo({ onChanged })
  return (
    <DraftPanelFrame
      draft={draft}
      menu={<ArchivedVideoMenu projectId={projectId} draft={draft} details={shown} archive={archive} onChanged={onChanged} onLeft={onLeft} />}
      top={
        <>
          {files?.goAt ? (
            <div className="grid justify-items-start gap-2">
              <p className="text-sm text-muted-foreground">
                Video files are deleted {pressWhenText(new Date(files.goAt), Intl.DateTimeFormat().resolvedOptions().timeZone)}. Undo works until then.
              </p>
              <Button type="button" variant="outline" size="sm" disabled={archive.busy} onClick={() => archive.undo(draft.id)}>
                {archive.busy ? <Loader2Icon className="motion-safe:animate-spin" /> : <Undo2Icon />}
                Undo Archived
              </Button>
            </div>
          ) : files?.unfinished ? (
            <div className="grid justify-items-start gap-2">
              <p className="text-sm text-muted-foreground">Some of its files could not be deleted.</p>
              <Button type="button" variant="outline" size="sm" disabled={archive.busy} onClick={() => archive.ask([draft.id])}>
                {archive.busy ? <Loader2Icon className="motion-safe:animate-spin" /> : <HardDriveIcon />}
                Delete the rest of its files
              </Button>
            </div>
          ) : null}
          {archive.dialog}
          {details.error ? <ErrorRow message={details.error} onRetry={details.retry} /> : !shown ? <LoadingRow label="Reading the video" /> : null}
        </>
      }
    >
      {shown?.archived ? <ArchivedVideoCards details={shown} archived={shown.archived} /> : null}
    </DraftPanelFrame>
  )
}

function ArchivedVideoCards({ details, archived }: { details: VideoDraftDetails; archived: NonNullable<VideoDraftDetails["archived"]> }) {
  const posts = details.wentOut.flatMap((copy) => copy.posts)
  const ready = newestReadyExport(details.exports)
  return (
    <>
      <ArchiveAddressesCard key={details.id} videoId={details.id} saved={archived} />
      <DraftCard id="archived-posted" title="Status" icon={<SendIcon />}>
        {posts.length ? (
          <>
            <PostList posts={posts} />
            <ViewsByDay posts={posts} />
          </>
        ) : (
          <CardNote>Archived, not posted from this app.</CardNote>
        )}
      </DraftCard>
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
      <OriginCard details={details} />
      {details.youtubeExportId ? <RetentionCard exportId={details.youtubeExportId} /> : null}
    </>
  )
}

/**
 * Its ⋮: Name and Move to, then Undo while the day lasts, or the rest of its files once some were left, then Delete.
 * A walk's has the Route tab too.
 */
function ArchivedVideoMenu({
  projectId,
  draft,
  details,
  archive,
  onChanged,
  onLeft,
}: {
  projectId: string
  draft: Draft
  details: VideoDraftDetails | null
  archive: ReturnType<typeof useArchiveVideo>
  onChanged: () => void
  onLeft: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  async function rename(text: string) {
    const clean = text.trim()
    if (!clean) {
      showErrorToast("A video needs a name.")
      return false
    }
    try {
      await renameProjectVideo(draft.id, clean)
      dismissErrorToast()
      onChanged()
      return true
    } catch (failure) {
      showErrorToast(getProjectErrorMessage(failure))
      return false
    }
  }

  /** To the project's Bin for 30 days, as any finished video goes, so it doesn't ask first. */
  async function remove() {
    setBusy(true)
    dismissErrorToast()
    try {
      await binThings([{ kind: "video", id: draft.id }])
      setOpen(false)
      onLeft()
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const spinner = <Loader2Icon className="size-4 motion-safe:animate-spin" />
  const general = (
    <RecordMenuBody>
      <PickGroup title="Video">
        <TextPickRow id={`draft-name-${draft.id}`} label="Name" value={draft.name} onSave={rename} />
        <MoveToRow
          projectId={projectId}
          move={(target) => moveProjectVideos([draft.id], target)}
          onMoved={() => {
            setOpen(false)
            onLeft()
          }}
        />
      </PickGroup>
      <RecordMenuActions>
        {draft.archivedFiles?.goAt ? (
          <MenuAction
            icon={archive.busy ? spinner : <Undo2Icon className="size-4" />}
            disabled={busy || archive.busy}
            onClick={() => archive.undo(draft.id, { onDone: () => setOpen(false) })}
          >
            Undo Archived
          </MenuAction>
        ) : draft.archivedFiles?.unfinished ? (
          <MenuAction
            icon={archive.busy ? spinner : <HardDriveIcon className="size-4" />}
            disabled={busy || archive.busy}
            onClick={() => archive.ask([draft.id], { onAsked: () => setOpen(false) })}
          >
            Delete the rest of its files
          </MenuAction>
        ) : null}
        <MenuAction icon={busy ? spinner : <Trash2Icon className="size-4" />} destructive disabled={busy || archive.busy} onClick={() => void remove()}>
          {BIN_LABEL}
        </MenuAction>
      </RecordMenuActions>
    </RecordMenuBody>
  )
  return (
    <TabbedMenu
      label="More for this video"
      align="end"
      width="20.4rem"
      open={open}
      onOpenChange={setOpen}
      tabs={[
        { value: "general", label: "General", content: general },
        ...(details && routeStops(details.subtitles).length
          ? [{ value: "route", label: "Route", content: <RouteTab videoId={details.id} subtitles={details.subtitles} /> }]
          : []),
      ]}
    />
  )
}
