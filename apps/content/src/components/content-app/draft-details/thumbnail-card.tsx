import { ImageIcon, PencilIcon } from "lucide-react"

import { CardButtons, DraftCard, FactRows, WIDE_CARD_BUTTON } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { DownloadThumbnailButton } from "@/components/content-app/draft-details/video-thumbnail-card"
import { Button } from "@/components/ui/button"
import { editedWhen, upperFirst } from "@/lib/content-app/edited-when"
import { THUMBNAIL_SIZES, type ThumbnailShape } from "@/lib/video/thumbnails"

/**
 * What a thumbnail is (Part 24, `workspace/docs/draft-panel.md`): the video
 * it is for, its size and when it changed, the same card on a project's
 * Content tab and under the Thumbnail editor's Board card. Content adds Edit
 * and Download, the pair a video's Thumbnail card has (Polish/18 Part 7); the
 * Thumbnail editor is the editor, and has its own Download in its header.
 */
export function ThisThumbnailCard({
  thumbnail,
  onEdit,
}: {
  thumbnail: { id: string; shape: ThumbnailShape; forVideo: string | null; updatedAt: string }
  /** Opens it in the Thumbnail editor, from Content. */
  onEdit?: () => void
}) {
  const { where } = useDraftPlace()
  const size = THUMBNAIL_SIZES[thumbnail.shape]

  return (
    <DraftCard id="this-thumbnail" title="This thumbnail" icon={<ImageIcon />}>
      <FactRows
        rows={[
          ["For video", thumbnail.forVideo ?? "None"],
          ["Size", `${size.width} × ${size.height}`],
          ["Edited", upperFirst(editedWhen(thumbnail.updatedAt))],
        ]}
      />
      {where === "content" ? (
        <CardButtons>
          {onEdit ? (
            <Button type="button" variant="outline" className={WIDE_CARD_BUTTON} onClick={onEdit}>
              <PencilIcon />
              Edit
            </Button>
          ) : null}
          <DownloadThumbnailButton thumbnailId={thumbnail.id} />
        </CardButtons>
      ) : null}
    </DraftCard>
  )
}
