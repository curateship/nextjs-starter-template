import { DownloadIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { SubtitleDownloadMenu } from "@/components/video-editor/subtitle-file-actions"
import type { RenderJobSummary } from "@/lib/api/video/exports"
import { plural } from "@/lib/format/plural"

/**
 * An export's subtitle file (`workspace/docs/subtitles.md`, Part 9): the
 * video's lines as they are now, timed to the part this export drew and
 * moved later by its intro.
 */
export function ExportSubtitlesCard({ item }: { item: RenderJobSummary }) {
  const { videoId, saveNow } = useEditorRuntime()
  const lines = useEditorSelector((state) => state.subtitles)
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Subtitles</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          {lines.length
            ? `The video's ${lines.length} ${plural(lines.length, "line", "lines")}, timed to fit this export's file. Upload it on YouTube under Subtitles.`
            : "This video has no subtitles yet. Add them in the Subtitles tab, then download them here."}
        </p>
        {lines.length && item.status === "ready" ? (
          <div>
            <SubtitleDownloadMenu
              videoId={videoId}
              lines={lines}
              exportId={item.id}
              beforeRead={saveNow}
              trigger={
                <Button type="button" variant="outline">
                  <DownloadIcon />
                  Download subtitles
                </Button>
              }
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
