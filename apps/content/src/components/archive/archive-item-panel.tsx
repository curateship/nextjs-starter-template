import { CalendarIcon, CaptionsIcon, ClapperboardIcon, SendIcon } from "lucide-react"

import {
  CaptionsCard,
  copyStatus,
  ItemFactLines,
  ItemPreview,
  ItemTextLines,
  ShapeTabs,
  useArchiveItem,
  type CopyStatus,
  type Item,
} from "@/components/archive/archive-item-parts"
import { ITEM_ICONS } from "@/components/archive/item-card"
import { downloadActions, type UploadActions } from "@/components/archive/upload-actions"
import { openInEditorAction } from "@/components/content-app/draft-actions"
import { CardTile } from "@/components/content-app/draft-details/draft-card"
import { MoveToLine } from "@/components/content-app/draft-details/draft-lines"
import { CardPlayer, StandingLine } from "@/components/content-app/draft-details/video-thumbnail-card"
import { When } from "@/components/content-app/when"
import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { ArchiveCard } from "@/lib/api/archive/items"
import { ARCHIVE_KIND_LABELS } from "@/lib/archive/items"
import { archiveItemStatus, CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"
import { STATUS_DOT_COLOURS } from "@/lib/video/status-chip-colours"

/** What its row says of it. The panel reads it again when one of these changes, such as a newer export landing on it. */
export const cardSeen = (card: ArchiveCard) => JSON.stringify([card.status, card.title, card.coverUrl, card.fileSize, card.posted])

/**
 * The right panel of a card with no video or carousel of this project behind
 * it: an upload, and every card of a guest's Content
 * (`workspace/docs/archive.md`). The item played, swiped or shown (part 22),
 * then Details, where it has gone out and the drafts waiting for it (parts 35
 * and 41) and its captions per network (part 36). What can be done to it is the
 * footer; a guest gets Download and Captions.
 */
export function ArchiveItemPanel({
  card,
  canManage,
  work,
  actions,
  skip,
}: {
  /** The item as its row has it. */
  card: ArchiveCard
  canManage: boolean
  work: RecordWork
  actions: UploadActions
  /** It is gone. */
  skip: () => void
}) {
  const { item, error, retry, pickShape, patch } = useArchiveItem(card.id, cardSeen(card))
  const Icon = ITEM_ICONS[card.kind]
  const title = card.title || "Untitled"
  const noun = ARCHIVE_KIND_LABELS[card.kind].toLowerCase()
  if (!item) return <OpeningRecord title={title} icon={<Icon />} noun={noun} error={error} onRetry={retry} gone={false} onGone={skip} />

  const status = copyStatus(item, canManage, patch)
  const stands = archiveItemStatus(item)
  const isVideo = item.kind === "video"
  return (
    <RecordFrame
      avatar={<Icon />}
      title={title}
      status={{ label: CONTENT_STATUS_LABELS[stands], dot: STATUS_DOT_COLOURS[stands] }}
      hideLabel={`Hide the ${noun}`}
      onRename={canManage ? (name) => actions.rename(item.id, name) : undefined}
      body={
        <>
          <ShapeTabs item={item} onPick={pickShape} />
          {/* A video plays in its Video card (Tyler, 19 Dec 2026: "we already have the video in the video card"). */}
          {isVideo && item.status !== "copying" ? (
            <FileVideoCard item={item} status={status} />
          ) : (
            <div className="py-3">
              <ItemPreview item={item} />
            </div>
          )}
          <RecordDetails storageId="content-item-details">
            <PropertyRows>
              <ItemFactLines item={item} />
              <PropertyFact icon={<CalendarIcon />} label="Added" value={<When at={item.createdAt} />} />
              {canManage ? <ItemTextLines item={item} patch={patch} /> : null}
              {canManage && !item.owner ? (
                <MoveToLine projectId={item.projectId} busy={work.busy} move={(target) => actions.move(item.id, target)} />
              ) : null}
            </PropertyRows>
          </RecordDetails>
          <EditorCaption item={item} />
          {isVideo ? null : <ItemStatusCard item={item} status={status} />}
          {item.status === "ready" ? <CaptionsCard key={item.id} item={item} onSaved={(captions) => patch({ captions })} /> : null}
        </>
      }
      footer={
        <RecordFooter
          kind="content-item"
          defaults={["download", "pin"]}
          label={`More for this ${noun}`}
          actions={[
            ...(canManage && item.videoEditUrl ? [openInEditorAction(() => window.open(item.videoEditUrl, "_blank", "noopener"))] : []),
            ...downloadActions(item),
            ...(canManage ? actions.actionsFor(card) : []),
          ]}
        />
      }
    />
  )
}

/** The caption written in the editor, as the export carried it. */
export function EditorCaption({ item }: { item: Item }) {
  if (!item.caption) return null
  return (
    <PanelCard icon={<CaptionsIcon />} storageId="promo-archive-caption" title="Caption from the editor">
      <p className="text-sm whitespace-pre-wrap">{item.caption}</p>
    </PanelCard>
  )
}

/** A carousel's or an image's Status card; a video's is in its Video card (Tyler, 20 Dec 2026: "Move the status card into the video card"). */
export function ItemStatusCard({ item, status }: { item: Item; status: CopyStatus }) {
  return (
    <PanelCard icon={<SendIcon />} storageId="promo-archive-posted" title="Status" badge={item.posts.length ? item.posts.length : undefined}>
      {item.posts.length ? null : <p className="text-sm text-muted-foreground">{status.words}.</p>}
      {status.more}
    </PanelCard>
  )
}

/**
 * The Video card of a video with no editor behind it here, laid out as an
 * editor video's is (`ThisVideoCard`; Tyler, 20 Dec 2026, picking the same
 * Video card for uploads): the file playing, where it stands and Download.
 * They share one fold.
 */
function FileVideoCard({ item, status }: { item: Item; status: CopyStatus }) {
  const line = <StandingLine standing={status.words} when={null} />
  return (
    <PanelCard icon={<ClapperboardIcon />} storageId="draft-this-video" title="Video">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {item.fileUrl ? (
          <CardPlayer
            id={item.id}
            src={item.fileUrl}
            poster={item.coverUrl || undefined}
            durationMs={item.durationMs}
            download={item.canDownload ? item.fileUrl : null}
            line={line}
          />
        ) : (
          line
        )}
        {status.more ? <CardTile label="Status">{status.more}</CardTile> : null}
      </div>
    </PanelCard>
  )
}
