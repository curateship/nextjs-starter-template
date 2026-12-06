import * as React from "react"
import { CopyIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useEditorRuntime } from "@/components/video-editor/editor-store"
import type { RenderJobSummary } from "@/lib/api/video/exports"
import { loadSubtitleExport } from "@/lib/api/video/subtitles"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * An export's description (`workspace/docs/youtube-description.md`, Part
 * 15): the video's words as they are now. It took the place of the old
 * Chapters card.
 */
export function ExportDescriptionCard({ item }: { item: RenderJobSummary }) {
  const { videoId } = useEditorRuntime()
  const [busy, setBusy] = React.useState(false)

  async function copy() {
    setBusy(true)
    try {
      const read = await loadSubtitleExport(videoId, item.id)
      const text = read.description.trim()
      if (!text) return showErrorToast("There is nothing to copy yet. Write it in the Description tab of the Subtitles panel first.")
      await navigator.clipboard.writeText(text)
    } catch {
      showErrorToast("The description could not be copied. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Description</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          The video's YouTube description, as typed in the Description tab of the Subtitles panel.
        </p>
        <div>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void copy()}>
            {busy ? <Loader2Icon className="animate-spin" /> : <CopyIcon />}
            Copy description
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
