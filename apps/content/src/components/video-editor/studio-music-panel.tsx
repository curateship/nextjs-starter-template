import * as React from "react"
import { isBoolean, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { EMPTY_NOTE } from "@/components/video-editor/empty-note"
import {
  ListChecksIcon,
  ListMusicIcon,
  Loader2Icon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
  WandSparklesIcon,
} from "lucide-react"

import { getMediaErrorMessage, uploadMedia } from "@/lib/api/media/media"
import {
  addToMusicShelf,
  getMusicErrorMessage,
  loadMusicShelf,
  makeMusicToFit,
  removeFromMusicShelf,
  type MusicShelfFile,
} from "@/lib/api/video/music"
import {
  layAudioRepeats,
  laySongList,
  MUSIC_PICK_TWO_MESSAGE,
  MUSIC_UNREADABLE_MESSAGE,
  musicRefusal,
  planMusicClips,
  type MusicSource,
} from "@/lib/video/background-music"
import { songClipIds, withoutClips } from "@/lib/video/songs-in-video"
import { loadMediaDurationMs, formatClock } from "@/lib/video/timeline-utils"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import {
  AI_MUSIC_MAX_MS,
  AI_MUSIC_MOOD_MAX,
  AI_MUSIC_NO_MOOD_MESSAGE,
  aiMusicCostCents,
  aiMusicLengthMs,
} from "@/lib/video/ai-music"
import { withEstimate } from "@/lib/video/ai-estimates"
import { Hint } from "@/components/video-assets/hint"
import { PanelGroup } from "@/components/video-editor/panel-group"
import { SongsInVideoGroup } from "@/components/video-editor/songs-in-video-group"
import { SoundsTabActions } from "@/components/video-editor/sounds-tabs"
import {
  timelineDurationMs,
  useEditorDurationMs,
  useEditorRuntime,
} from "@/components/video-editor/editor-store"
import { forgetBeats, useBeatStatuses, type BeatStatus } from "@/components/video-editor/sound-tool-store"
import { LengthCounter } from "@/components/video-assets/length-counter"

/**
 * The Music panel: the tracks you uploaded as music, each with a + that lays it
 * under the whole project and a trash can that takes it off the list.
 *
 * Laying a track down is worked out in background-music.ts and lands as one
 * edit, so one undo takes the whole lane back off.
 */
export function MusicPanel() {
  const { store, dispatch } = useEditorRuntime()
  const [files, setFiles] = React.useState<MusicShelfFile[] | null>(null)
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [refresh, setRefresh] = React.useState(0)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  // Blend the repeats: a track shorter than the video fades into its next
  // copy instead of cutting (background-music.md).
  // Kept per person, as left (coming-back.md).
  const owner = useKeptOwner()
  const [blend, setBlend] = useKept(keptKey("music-blend", owner), false, isBoolean)
  const [uploading, setUploading] = React.useState(false)
  const [playingId, setPlayingId] = React.useState<string | null>(null)
  const [making, setMaking] = React.useState(false)
  // Music one after another: the songs ticked, in the order they were ticked. Null while Select is off.
  const [ticked, setTicked] = React.useState<string[] | null>(null)
  const [layingList, setLayingList] = React.useState(false)
  // The songs waiting on Replace the music or Keep both, when the video already has music.
  const [asking, setAsking] = React.useState<MusicSource[] | null>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    let active = true
    loadMusicShelf()
      .then((loaded) => {
        if (!active) return
        setFiles(loaded)
        setLoadFailed(false)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [refresh])

  const music = files ?? []
  // A song taken off the list since it was ticked is let go of.
  const tickedSongs = (ticked ?? []).flatMap((id) => music.find((file) => file.id === id) ?? [])
  const beatStatuses = useBeatStatuses(music.map((file) => file.id))

  async function layUnder(file: MusicShelfFile) {
    setBusyId(file.id)
    try {
      let sourceDurationMs: number
      try {
        sourceDurationMs = await loadMediaDurationMs(file.url, "audio")
      } catch {
        showErrorToast(MUSIC_UNREADABLE_MESSAGE)
        return
      }
      const tracks = store.getSnapshot().state.tracks
      const source = {
        mediaId: file.id,
        name: file.original_name,
        url: file.url,
        sourceDurationMs,
      }
      const projectMs = timelineDurationMs(tracks)
      const [clips, blended] =
        blend && projectMs > sourceDurationMs
          ? layAudioRepeats([source], { fromMs: 0, toMs: projectMs })
          : [planMusicClips(source, projectMs), []]
      const refusal = musicRefusal(tracks, clips, blended)
      if (refusal) {
        showErrorToast(refusal)
        return
      }
      dispatch({ type: "ADD_MUSIC_TRACK", clips, blended })
    } finally {
      setBusyId(null)
    }
  }

  function toggleTick(file: MusicShelfFile) {
    setTicked((now) => (now?.includes(file.id) ? now.filter((id) => id !== file.id) : [...(now ?? []), file.id]))
  }

  /** The clips of music in the video now, Clip preview's own left out. */
  function musicNow() {
    return songClipIds(store.getSnapshot().state.tracks, new Set(music.map((file) => file.id)))
  }

  async function playTicked() {
    if (tickedSongs.length < 2) {
      showErrorToast(MUSIC_PICK_TWO_MESSAGE)
      return
    }
    if (store.refuseIfLocked()) return
    dismissErrorToast()
    setLayingList(true)
    try {
      const songs: MusicSource[] = []
      for (const file of tickedSongs) {
        try {
          const sourceDurationMs = await loadMediaDurationMs(file.url, "audio")
          songs.push({ mediaId: file.id, name: file.original_name, url: file.url, sourceDurationMs })
        } catch {
          showErrorToast(`${file.original_name} could not be read, so nothing was added.`)
          return
        }
      }
      if (musicNow().length) setAsking(songs)
      else laySongs(songs, false)
    } finally {
      setLayingList(false)
    }
  }

  function laySongs(songs: MusicSource[], replace: boolean) {
    setAsking(null)
    const { tracks } = store.getSnapshot().state
    const replacing = replace ? musicNow() : []
    const kept = withoutClips(tracks, replacing)
    const [clips, blended] = laySongList(songs, timelineDurationMs(kept))
    const refusal = musicRefusal(kept, clips, blended)
    if (refusal) {
      showErrorToast(refusal)
      return
    }
    dispatch({ type: "ADD_MUSIC_TRACK", clips, blended, replacing })
    setTicked(null)
  }

  // A track AI made is on the Music list already; it goes under the video
  // straight away, the same as pressing its +.
  function made(file: MusicShelfFile) {
    forgetBeats(file.id)
    setRefresh((count) => count + 1)
    void layUnder(file)
  }

  async function takeOffShelf(file: MusicShelfFile) {
    setBusyId(file.id)
    try {
      await removeFromMusicShelf(file.id)
    } catch (error) {
      showErrorToast(getMusicErrorMessage(error))
    } finally {
      setBusyId(null)
      // After a failure too: a file deleted elsewhere is the usual cause, and
      // reloading takes its stale row off the list.
      setRefresh((count) => count + 1)
    }
  }

  async function handleUpload(list: FileList | null) {
    if (!list?.length) return
    setUploading(true)
    try {
      for (const file of Array.from(list)) {
        let mediaId: string
        try {
          mediaId = (await uploadMedia(file)).id
        } catch (error) {
          showErrorToast(`${file.name}: ${getMediaErrorMessage(error)}`)
          return
        }
        await addToMusicShelf(mediaId)
        forgetBeats(mediaId)
      }
    } catch (error) {
      showErrorToast(getMusicErrorMessage(error))
    } finally {
      setUploading(false)
      setRefresh((count) => count + 1)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SoundsTabActions>
        {music.length ? (
          <Hint label={ticked ? "Done selecting" : "Select songs"}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={ticked ? "Done selecting" : "Select songs"}
              aria-pressed={ticked !== null}
              className={cn(ticked && "bg-accent")}
              onClick={() => setTicked(ticked ? null : [])}
            >
              <ListChecksIcon />
            </Button>
          </Hint>
        ) : null}
        <DropdownMenu>
          <Hint label="Add music" disabled={uploading}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={uploading}
                aria-label="Add music"
              >
                {uploading ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end" className="w-52">
            {/* After the menu has closed, so it does not take the window's focus with it. */}
            <DropdownMenuItem onSelect={() => window.setTimeout(() => setMaking(true), 0)}>
              <WandSparklesIcon />
              Make music with AI
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
              <UploadIcon />
              Upload music
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          multiple
          hidden
          onChange={(event) => {
            void handleUpload(event.target.files)
            event.target.value = ""
          }}
        />
      </SoundsTabActions>

      <ScrollArea className="min-h-0 flex-1">
        <div className="grid gap-3 p-3">
          {ticked ? (
            <p className="text-xs text-muted-foreground">
              Tick songs in the order they should play. Each fades into the next, and they start again from the first
              until the video ends.
            </p>
          ) : (
            <div className="grid gap-1">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="music-blend">Blend the repeats</Label>
                <Switch id="music-blend" checked={blend} onCheckedChange={setBlend} />
              </div>
              <p className="text-xs text-muted-foreground">
                A track shorter than the video fades into its next copy instead of cutting, on two tracks.
              </p>
            </div>
          )}
          {files && !ticked ? <SongsInVideoGroup music={music} /> : null}
          {loadFailed ? (
            <ErrorRow
              message="The music shelf could not be loaded."
              onRetry={() => setRefresh((count) => count + 1)}
            />
          ) : files === null ? null : (
            music.length ? (
              <PanelGroup title="Your music">
                <ul className="grid gap-3">
                  {music.map((file) => (
                    <MusicRow
                      key={file.id}
                      file={file}
                      busy={busyId === file.id}
                      playing={playingId === file.id}
                      beats={beatStatuses.get(file.id)}
                      place={ticked ? ticked.indexOf(file.id) + 1 : null}
                      onTick={() => toggleTick(file)}
                      onPlayingChange={setPlayingId}
                      onAdd={() => void layUnder(file)}
                      onRemove={() => void takeOffShelf(file)}
                    />
                  ))}
                </ul>
              </PanelGroup>
            ) : (
              <p className={EMPTY_NOTE}>
                No music yet. Upload a track with the + above.
              </p>
            )
          )}
        </div>
      </ScrollArea>
      {ticked ? (
        <div className="border-t p-3">
          {/* The words wrap at the panel's narrowest, where one line of them is wider than the button. */}
          <Button
            type="button"
            className="h-auto min-h-8 w-full py-1.5 whitespace-normal"
            disabled={layingList}
            onClick={() => void playTicked()}
          >
            {layingList ? <Loader2Icon className="animate-spin" /> : <ListMusicIcon />}
            <span className="min-w-0">Play one after another</span>
          </Button>
        </div>
      ) : null}
      <MusicAlreadyDialog
        open={asking !== null}
        onCancel={() => setAsking(null)}
        onKeep={() => asking && laySongs(asking, false)}
        onReplace={() => asking && laySongs(asking, true)}
      />
      <MakeMusicDialog open={making} onOpenChange={setMaking} onMade={made} />
    </div>
  )
}

/** Asked only when songs one after another go into a video that has music (Tyler, 26 Dec 2026: "Ask me each time"). */
function MusicAlreadyDialog({
  open,
  onCancel,
  onKeep,
  onReplace,
}: {
  open: boolean
  onCancel: () => void
  onKeep: () => void
  onReplace: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>This video already has music</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>
            Replace the music takes out every song in the video and puts these in. Keep both plays these on top of it.
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" variant="outline" onClick={onKeep}>
            Keep both
          </Button>
          <Button type="button" onClick={onReplace}>
            Replace the music
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * "Make music with AI", from the Music panel's + menu: a few words of mood,
 * and ElevenLabs makes an instrumental track as long as the video, up to 5
 * minutes (ai-music.md). The length and the price show before pressing,
 * worked out from the timeline as it is now.
 */
function MakeMusicDialog({
  open,
  onOpenChange,
  onMade,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onMade: (file: MusicShelfFile) => void
}) {
  const { videoId, saveNow } = useEditorRuntime()
  const [mood, setMood] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const videoMs = useEditorDurationMs()
  const lengthMs = aiMusicLengthMs(videoMs)

  async function make() {
    if (!mood.trim()) {
      showErrorToast(AI_MUSIC_NO_MOOD_MESSAGE)
      return
    }
    setBusy(true)
    try {
      await saveNow()
      const result = await makeMusicToFit(videoId, mood)
      onOpenChange(false)
      setMood("")
      onMade(result.media)
    } catch (error) {
      showErrorToast(getMusicErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (busy ? undefined : onOpenChange(next))}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Make music with AI</DialogTitle>
          <DialogDescription>
            ElevenLabs makes a track with no singing, as long as the video.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Card size="sm">
            <CardHeader>
              <CardTitle>The music</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="ai-music-mood">What should it sound like?</Label>
                <Textarea
                  id="ai-music-mood"
                  rows={1}
                  maxLength={AI_MUSIC_MOOD_MAX}
                  placeholder="calm piano, hopeful"
                  value={mood}
                  disabled={busy}
                  onChange={(event) => setMood(event.target.value)}
                />
                <LengthCounter length={mood.length} max={AI_MUSIC_MOOD_MAX} />
              </div>
              <p className="text-sm text-muted-foreground">
                {videoMs <= 0
                  ? "Put something on the timeline first, so the music knows how long to be."
                  : `${formatClock(lengthMs)} long${
                      videoMs > AI_MUSIC_MAX_MS ? ", played again to cover the video" : ""
                    }. It lands on the Music list and under the video.`}
              </p>
            </CardContent>
          </Card>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={() => void make()}>
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            {busy
              ? "Making it… up to a couple of minutes"
              : withEstimate("Make music", videoMs > 0 ? aiMusicCostCents(lengthMs) : null)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * One track: a play button to hear it, its name and length, a + that lays it
 * under the video, and a trash can that takes it off the Music list. The file
 * itself stays in the media library. Only one track plays at a time; starting
 * another stops this one.
 */
function MusicRow({
  file,
  busy,
  playing,
  beats,
  place,
  onTick,
  onPlayingChange,
  onAdd,
  onRemove,
}: {
  file: MusicShelfFile
  busy: boolean
  playing: boolean
  /** Where finding its beats stands; clips snap to them (beat-snapping.md). */
  beats: BeatStatus | undefined
  /** Where it plays among the ticked songs, from 1, and 0 when it isn't ticked. Null while Select is off. */
  place: number | null
  onTick: () => void
  onPlayingChange: (mediaId: string | null) => void
  onAdd: () => void
  onRemove: () => void
}) {
  const audioRef = React.useRef<HTMLAudioElement>(null)
  const [lengthMs, setLengthMs] = React.useState(0)

  React.useEffect(() => {
    if (!playing) audioRef.current?.pause()
  }, [playing])

  // Closing the panel stops whatever is playing.
  React.useEffect(() => {
    const audio = audioRef.current
    return () => audio?.pause()
  }, [])

  async function togglePreview() {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      onPlayingChange(null)
      return
    }
    onPlayingChange(file.id)
    try {
      await audio.play()
    } catch {
      onPlayingChange(null)
      showErrorToast("This track could not be played.")
    }
  }

  return (
    <li
      className={cn(
        "relative grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1 rounded-lg border p-2",
        place ? "border-primary" : undefined
      )}
    >
      <Button
        type="button"
        variant="secondary"
        size="icon-sm"
        className="mr-1 shrink-0 rounded-full"
        aria-label={playing ? `Pause ${file.original_name}` : `Play ${file.original_name}`}
        onClick={() => void togglePreview()}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </Button>
      <div className="grid min-w-0">
        <span className="line-clamp-2 text-xs font-medium [overflow-wrap:anywhere]">
          {file.original_name}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {lengthMs ? formatClock(lengthMs) : "-"}
        </span>
        <BeatLine status={beats} onRetry={() => forgetBeats(file.id)} />
      </div>
      {place === null ? (
        <>
          <Hint label="Add to video" disabled={busy}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              aria-label={`Add ${file.original_name} to the video`}
              onClick={onAdd}
            >
              {busy ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
            </Button>
          </Hint>
          <Hint label="Remove from Music" disabled={busy}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              aria-label={`Remove ${file.original_name} from Music`}
              onClick={onRemove}
            >
              <Trash2Icon />
            </Button>
          </Hint>
        </>
      ) : (
        // The number is the order it plays in. The box covers the row but for the play button.
        <label className="col-span-2 flex cursor-pointer items-center gap-1.5 after:absolute after:inset-y-0 after:right-0 after:left-12">
          <span className="text-xs font-medium tabular-nums" aria-hidden="true">
            {place || null}
          </span>
          <Checkbox
            checked={place > 0}
            onCheckedChange={onTick}
            aria-label={place > 0 ? `${file.original_name}, plays ${place}` : `Tick ${file.original_name}`}
            // Space ticks the focused box instead of reaching the editor's play-and-pause key.
            onKeyDown={(event) => {
              if (event.code === "Space") event.stopPropagation()
            }}
          />
        </label>
      )}
      <audio
        hidden
        ref={audioRef}
        src={file.url}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const seconds = event.currentTarget.duration
          setLengthMs(Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0)
        }}
        onEnded={() => onPlayingChange(null)}
      />
    </li>
  )
}

/** One quiet line under a track saying where finding its beats stands. A track whose beats were found says nothing. */
function BeatLine({ status, onRetry }: { status: BeatStatus | undefined; onRetry: () => void }) {
  if (!status || status === "found") return null
  if (status === "not found") {
    return (
      <span className="flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
        Could not find the beat.
        <Button type="button" variant="link" size="xs" className="h-auto px-0" onClick={onRetry}>
          Try again
        </Button>
      </span>
    )
  }
  return (
    <span className="text-xs text-muted-foreground" role="status">
      {status === "finding" ? "Finding the beat" : "No steady beat found"}
    </span>
  )
}
