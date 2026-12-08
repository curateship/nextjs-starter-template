import * as React from "react"

import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { listThumbnails } from "@/lib/api/video/thumbnails"
import { mainThumbnail } from "@/lib/video/main-thumbnail"

/**
 * The picture of the open video's main thumbnail, for a running export's
 * card in the editor (Polish/10 Part 2): an export has no cover until it is
 * made. Read only while `wanted`, so the editor asks nothing while no export
 * is running. Null with no thumbnail, one drawn but never pictured, while
 * reading, or when the read fails: the card then keeps its film icon.
 */
export function useMainThumbnailPicture(wanted: boolean): string | null {
  const { projectId, videoId } = useEditorRuntime()
  const [read, setRead] = React.useState<{ videoId: string; picture: string | null } | null>(null)
  React.useEffect(() => {
    if (!wanted) return
    let cancelled = false
    listThumbnails(projectId).then(
      (list) => {
        if (cancelled) return
        const own = list.thumbnails.filter((row) => row.video_id === videoId)
        setRead({ videoId, picture: mainThumbnail(own)?.picture_url ?? null })
      },
      // The film icon stands in; a failed read of a picture is not worth a toast.
      () => undefined
    )
    return () => {
      cancelled = true
    }
  }, [wanted, projectId, videoId])
  return read?.videoId === videoId ? read.picture : null
}
