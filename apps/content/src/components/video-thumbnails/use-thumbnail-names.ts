import * as React from "react"

import { useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { nameThumbnails } from "@/lib/content-app/draft-thumbnails"

/**
 * Each thumbnail's name as the project's lists say it ("Frame rate check thumbnail", "Wide thumbnail 2"),
 * numbered across the whole project as every list numbers them. The Versions tiles and the board's header use it.
 */
export function useThumbnailNames(): Map<string, string> {
  const { projectId, list, videos } = useThumbnails()
  return React.useMemo(() => {
    const videoName = (videoId: string | null) => (videoId ? (videos?.find((one) => one.id === videoId)?.name ?? null) : null)
    return new Map(
      nameThumbnails(
        (list ?? []).map((row) => ({
          id: row.id,
          projectId,
          title: row.title,
          name: row.name,
          shape: row.shape,
          videoName: videoName(row.video_id),
          createdAt: new Date(row.created_at),
        }))
      ).map((one) => [one.id, one.name])
    )
  }, [projectId, list, videos])
}
