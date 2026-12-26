import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { arrivalLevel } from "@/components/video-editor/media-clip"
import { PanelGroup } from "@/components/video-editor/panel-group"
import type { MusicShelfFile } from "@/lib/api/video/music"
import { showErrorToast } from "@/lib/toast/error-toast"
import { songsInVideo, swapSong, type SongInVideo } from "@/lib/video/songs-in-video"
import { editorId, formatClock, loadMediaDurationMs } from "@/lib/video/timeline-utils"

/**
 * "In this video", over the Music list once the video has a song: each song
 * once, how long it plays, and Swap, which changes it for another everywhere
 * in the video as one undo step (songs-in-video.ts, background-music.md).
 */
export function SongsInVideoGroup({ music }: { music: MusicShelfFile[] }) {
  const { store, dispatch } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const [swappingId, setSwappingId] = React.useState<string | null>(null)
  const musicIds = React.useMemo(() => new Set(music.map((file) => file.id)), [music])
  const songs = React.useMemo(() => songsInVideo(tracks, musicIds), [tracks, musicIds])
  if (!songs.length) return null

  async function swap(song: SongInVideo, file: MusicShelfFile) {
    if (store.refuseIfLocked()) return
    setSwappingId(song.mediaId)
    try {
      // A song dropped from Media plays evened out, so the new one does too (even-out-clip-volume.md).
      const evened = tracks.some((track) =>
        track.clips.some((clip) => clip.mediaId === song.mediaId && clip.levelDb !== undefined)
      )
      const [sourceDurationMs, levelDb] = await Promise.all([
        loadMediaDurationMs(file.url, "audio"),
        evened ? arrivalLevel(file.id) : undefined,
      ])
      const swapped = swapSong(
        store.getSnapshot().state.tracks,
        song.mediaId,
        { mediaId: file.id, name: file.original_name, url: file.url, sourceDurationMs, levelDb },
        musicIds,
        editorId
      )
      if (Array.isArray(swapped)) dispatch({ type: "SWAP_SONG", tracks: swapped })
      else showErrorToast(swapped.refusal)
    } catch {
      showErrorToast(`${file.original_name} could not be read, so nothing was swapped.`)
    } finally {
      setSwappingId(null)
    }
  }

  return (
    <PanelGroup title="In this video">
      <ul className="grid gap-2">
        {songs.map((song) => (
          <SongRow
            key={song.mediaId}
            song={song}
            others={music.filter((file) => file.id !== song.mediaId)}
            swapping={swappingId === song.mediaId}
            onSwap={(file) => void swap(song, file)}
          />
        ))}
      </ul>
    </PanelGroup>
  )
}

function SongRow({
  song,
  others,
  swapping,
  onSwap,
}: {
  song: SongInVideo
  others: MusicShelfFile[]
  swapping: boolean
  onSwap: (file: MusicShelfFile) => void
}) {
  const button = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={swapping}
      aria-label={`Swap ${song.name}`}
      onClick={others.length ? undefined : () => showErrorToast("Upload another song first.")}
    >
      {swapping ? <Loader2Icon className="animate-spin" /> : null}
      Swap
    </Button>
  )
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border p-2">
      <div className="grid min-w-0">
        <span className="line-clamp-2 text-xs font-medium [overflow-wrap:anywhere]">{song.name}</span>
        <span className="text-xs text-muted-foreground tabular-nums">Plays for {formatClock(song.playsMs)}</span>
      </div>
      {others.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {others.map((file) => (
              <DropdownMenuItem key={file.id} onSelect={() => onSwap(file)}>
                <span className="[overflow-wrap:anywhere]">{file.original_name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        button
      )}
    </li>
  )
}
