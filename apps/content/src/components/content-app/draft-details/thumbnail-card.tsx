import { ImageIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { DraftCard, FactRows } from "@/components/content-app/draft-details/draft-card"
import { THUMBNAIL_SIZES, type ThumbnailShape } from "@/lib/video/thumbnails"

/**
 * What a thumbnail is, under the Thumbnail editor's Board card
 * (`workspace/docs/draft-panel.md`): the video it is for, its size and when it
 * changed. On a dashboard the same lines are its Details.
 */
export function ThisThumbnailCard({ thumbnail }: { thumbnail: { shape: ThumbnailShape; forVideo: string | null; updatedAt: string } }) {
  const size = THUMBNAIL_SIZES[thumbnail.shape]
  return (
    <DraftCard id="this-thumbnail" title="This thumbnail" icon={<ImageIcon />}>
      <FactRows
        rows={[
          ["For video", thumbnail.forVideo ?? "None"],
          ["Size", `${size.width} × ${size.height}`],
          ["Edited", listTimeText(thumbnail.updatedAt)],
        ]}
      />
    </DraftCard>
  )
}
