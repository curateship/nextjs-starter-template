import { DownloadIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { downloadThumbnailJpeg } from "@/lib/api/video/thumbnails"

const DRAWING = "Drawing the download…"

/**
 * The YouTube-ready JPEG of the open thumbnail (part 14), the main button of
 * the board's header, right of Preview (Tyler, 3 Dec 2026: "move the download
 * button here in primary style"; thumbnails.md). Shown while a thumbnail is
 * open, as Preview is.
 */
export function ThumbnailDownloadButton() {
  const { open, run, busy } = useThumbnails()
  if (!open) return null
  return (
    <Button
      type="button"
      disabled={busy !== null}
      onClick={() =>
        void run(DRAWING, async () => {
          const file = await downloadThumbnailJpeg(open.id)
          const link = document.createElement("a")
          link.href = file.data_url
          link.download = file.file_name
          link.click()
        })
      }
    >
      {busy === DRAWING ? <Loader2Icon className="animate-spin" /> : <DownloadIcon />}
      {/* On a phone the icon alone, as Add and Preview are, so the project's name reads: at 390 "Sample: desk
          workouts" read "Sample: d…" (Polish/07 Part 38). */}
      <span className="max-sm:sr-only">Download</span>
    </Button>
  )
}
