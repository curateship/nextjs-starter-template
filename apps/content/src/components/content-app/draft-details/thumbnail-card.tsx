import * as React from "react"
import { DownloadIcon, ImageIcon, Loader2Icon } from "lucide-react"

import { CARD_BUTTON, DraftCard, FactRows } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { Button } from "@/components/ui/button"
import { downloadThumbnailJpeg, getThumbnailErrorMessage } from "@/lib/api/video/thumbnails"
import { editedWhen, upperFirst } from "@/lib/content-app/edited-when"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { THUMBNAIL_SIZES, type ThumbnailShape } from "@/lib/video/thumbnails"

/**
 * What a thumbnail is (Part 24, `workspace/docs/draft-panel.md`): the video
 * it is for, its size and when it changed, the same card on a project's
 * Content tab and under the Thumbnail editor's Board card. Content adds
 * Download; the Thumbnail editor has its own in its header.
 */
export function ThisThumbnailCard({
  thumbnail,
}: {
  thumbnail: { id: string; shape: ThumbnailShape; forVideo: string | null; updatedAt: string }
}) {
  const { where } = useDraftPlace()
  const [busy, setBusy] = React.useState(false)
  const size = THUMBNAIL_SIZES[thumbnail.shape]

  async function download() {
    setBusy(true)
    dismissErrorToast()
    try {
      const file = await downloadThumbnailJpeg(thumbnail.id)
      const link = document.createElement("a")
      link.href = file.data_url
      link.download = file.file_name
      link.click()
    } catch (error) {
      showErrorToast(getThumbnailErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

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
        <div>
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} disabled={busy} onClick={() => void download()}>
            {busy ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
            Download
          </Button>
        </div>
      ) : null}
    </DraftCard>
  )
}
