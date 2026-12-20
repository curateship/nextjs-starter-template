import * as React from "react"

import { ScrollArea } from "@/components/ui/scroll-area"
import {
  useEditorPreviewMedia,
  useEditorRuntime,
  useEditorSelector,
  useEditorStoreSelector,
} from "@/components/video-editor/editor-store"
import { buildMediaClip } from "@/components/video-editor/media-clip"
import { MediaFileTile } from "@/components/video-editor/media-file-tile"
import { useDragToTimeline } from "@/components/video-editor/use-drag-to-timeline"
import { useEditorSaves } from "@/components/video-editor/use-subtitle-export-fit"
import {
  getVideoMediaErrorMessage,
  listVideoMedia,
  retryMediaPreparation,
  type VideoMediaItem,
} from "@/lib/api/video/media"
import { showErrorToast } from "@/lib/toast/error-toast"
import { useEditorUploadsLanded } from "@/lib/video/editor-uploads"
import { announceFilmstripRequeued } from "@/lib/video/filmstrips"
import { mediaPreparation } from "@/lib/video/media-preparation"
import { MediaDurationError } from "@/lib/video/timeline-utils"

/** The most files one read sends. */
const PAGE_SIZE = 100
/** How long to wait before asking again while a file is still being got ready, as the Media panel waits. */
const RECHECK_MS = 5000

/** The files last shown, per video, so coming back to the tab draws them at once. Filled only in the browser. */
const lastShown = new Map<string, VideoMediaItem[]>()

/**
 * The right panel's Media tab: the open video's own files (draft-panel.md).
 * The same list as the left Media panel's This video, the files on its
 * timeline and the ones added while it was open, in the same tiles. A click
 * shows one in the player and a drag puts it on the timeline. Uploading,
 * collections and deleting stay in the left panel.
 */
export function VideoMediaTab() {
  const { dispatch, store, projectId, videoId } = useEditorRuntime()
  const key = `${projectId}|${videoId}`
  const [read, setRead] = React.useState<{ key: string; items: VideoMediaItem[] } | null>(null)
  const items = read?.key === key ? read.items : lastShown.get(key)
  const [soundId, setSoundId] = React.useState<string | null>(null)
  const [retryingId, setRetryingId] = React.useState<string | null>(null)
  const [refresh, setRefresh] = React.useState(0)
  const preview = useEditorPreviewMedia()
  // Read again when a file joins the project, and after each save, when the server knows the timeline's files.
  const shelfVersion = useEditorStoreSelector(store, (snapshot) => snapshot.mediaShelfVersion)
  const landed = useEditorUploadsLanded(projectId)
  const saves = useEditorSaves()
  const tracks = useEditorSelector((state) => state.tracks)
  const used = React.useMemo(
    () => new Set(tracks.flatMap((track) => track.clips.map((clip) => clip.mediaId))),
    [tracks]
  )

  React.useEffect(() => {
    let active = true
    async function load() {
      const all: VideoMediaItem[] = []
      for (let page = 1; ; page++) {
        const answer = await listVideoMedia({
          scope: { type: "project", id: projectId, videoId },
          page,
          pageSize: PAGE_SIZE,
          thisVideoOnly: true,
        })
        if (!active) return
        all.push(...answer.media)
        if (!answer.media.length || all.length >= answer.total) break
      }
      lastShown.set(key, all)
      setRead({ key, items: all })
    }
    load().catch((error) => {
      if (active) showErrorToast(getVideoMediaErrorMessage(error))
    })
    return () => {
      active = false
    }
  }, [key, projectId, videoId, shelfVersion, landed, saves, refresh])

  const preparing = items?.some((item) => mediaPreparation(item) === "preparing") ?? false
  React.useEffect(() => {
    if (!preparing) return
    const timer = setTimeout(() => setRefresh((count) => count + 1), RECHECK_MS)
    return () => clearTimeout(timer)
  }, [preparing, items])

  async function add(item: VideoMediaItem, atMs: number, trackId?: string) {
    try {
      dispatch({ type: "ADD_CLIP", clip: await buildMediaClip(item), atMs, trackId })
    } catch (error) {
      showErrorToast(error instanceof MediaDurationError ? error.message : getVideoMediaErrorMessage(error))
    }
  }

  async function retry(item: VideoMediaItem) {
    setRetryingId(item.id)
    try {
      await retryMediaPreparation(item.id)
      announceFilmstripRequeued(item.id)
      setRefresh((count) => count + 1)
    } catch (error) {
      showErrorToast(getVideoMediaErrorMessage(error))
    } finally {
      setRetryingId(null)
    }
  }

  const { dragHandlers, ghost } = useDragToTimeline<VideoMediaItem>({
    label: (item) => item.original_name,
    // The player goes back to the timeline, so the new clip shows.
    onDrop: (item, atMs, trackId) => {
      store.setPreviewMedia(null)
      void add(item, atMs, trackId)
    },
    // A sound has its own play button, and a click on it does nothing.
    onClick: (item) => {
      if (item.file_type === "audio") return
      setSoundId(null)
      store.setPreviewMedia({
        id: item.id,
        name: item.original_name,
        kind: item.file_type === "video" ? "video" : "image",
        url: item.file_type === "video" ? item.playback_url : item.url,
      })
    },
  })

  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        {items === undefined ? null : items.length ? (
          <div className="columns-2 gap-3 p-3">
            {items.map((item) => (
              <div
                key={item.id}
                data-keeps-media-preview={item.file_type === "audio" ? undefined : ""}
                className="mb-3 break-inside-avoid"
              >
                <MediaFileTile
                  item={item}
                  layout="grid"
                  picked={preview?.id === item.id}
                  onTimeline={used.has(item.id)}
                  selecting={false}
                  soundActive={soundId === item.id}
                  onSoundActiveChange={setSoundId}
                  retrying={retryingId === item.id}
                  onRetry={() => void retry(item)}
                  {...dragHandlers(item)}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="p-4 text-sm text-muted-foreground">No media in this video yet.</p>
        )}
      </ScrollArea>
      {ghost}
    </>
  )
}
