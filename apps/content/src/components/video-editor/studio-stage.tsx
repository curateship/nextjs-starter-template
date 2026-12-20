import * as React from "react"
import {
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Loader2Icon,
  Maximize,
  Minimize,
  Pause,
  Play,
  SquareDashed,
} from "lucide-react"

import { useNavigate } from "@tanstack/react-router"

import { showErrorToast } from "@/lib/toast/error-toast"
import { MediaPreviewTransport } from "@/lib/video/media-preview-transport"
import {
  usePlaybackPlaying,
  type PlaybackClock,
  type Transport,
} from "@/lib/video/playback-clock"
import { formatClock, formatClockWithFrame, parseTypedTime } from "@/lib/video/timeline-utils"
import { ASPECT_RATIOS, type AspectRatio } from "@/lib/video/timeline-schema"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EditorPreview } from "@/components/video-editor/editor-preview"
import {
  useEditorDurationMs,
  useEditorPreviewMedia,
  useEditorRuntime,
  useEditorSelector,
  type EditorTrack,
} from "@/components/video-editor/editor-store"
import { MediaPreviewPlayer } from "@/components/video-editor/media-preview-player"
import { Hint } from "@/components/video-assets/hint"
import { FRAME_MS, FRAMES_PER_SECOND, keyBelongsElsewhere, playheadKeyTarget } from "@/components/video-editor/editor-keys"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { SubtitlesOnPlayerButton } from "@/components/video-editor/subtitle-overlay"
import { usePlayerGuides } from "@/components/video-editor/player-guides"
import { useCaptionSettings } from "@/components/video-editor/caption-settings-context"
import { END_SCREEN_ASPECT } from "@/lib/video/end-screen"
import { SAFE_BOX_ASPECT } from "@/lib/video/safe-box"

const RATES = [1, 1.5, 2, 0.5]

/**
 * The middle of the editor: the picture and the transport, which ends with
 * the video's shape. The name of the shot the playhead is over is in the
 * header (`CurrentScene`). Everything that changes with time subscribes to the
 * clock on its own, so only that piece redraws per frame.
 *
 * A file clicked in the Media panel shows here in place of the timeline's
 * picture, and the transport then drives that file (media-preview.md). The
 * timeline's picture stays underneath, hidden, so going back to it is
 * instant.
 */
/** `endScreen` draws YouTube's end screen guide over the player (youtube/end-screen.md). */
export function StudioStage({ endScreen = false }: { endScreen?: boolean }) {
  const { clock, store } = useEditorRuntime()
  const preview = useEditorPreviewMedia()
  const [mediaTransport] = React.useState(() => new MediaPreviewTransport())
  const transport: Transport = preview?.kind === "video" ? mediaTransport : clock
  const playing = usePlaybackPlaying(transport)
  const timelineMs = useEditorDurationMs()
  const fileMs = React.useSyncExternalStore(mediaTransport.subscribe, () => mediaTransport.durationMs, () => 0)
  // The timeline stops while a file plays in its place.
  React.useEffect(() => {
    if (preview) clock.pause()
  }, [clock, preview])
  useBackToTimeline(Boolean(preview), store.setPreviewMedia, mediaTransport)
  // The picture's box, which Full screen fills the screen with (Polish/14 Part 32).
  const pictureRef = React.useRef<HTMLDivElement>(null)

  // A press on the empty part round the picture lets go of the picked clips (Tyler, 20 Dec 2026: "Clicking
  // anywhere on the empty part outside the player"). The picture, Play and the bar keep them, and so does an
  // open list of the bar's, which React reports here although it is drawn outside.
  function letGoOutsidePicture(event: React.PointerEvent<HTMLElement>) {
    const pressed = event.target as Element
    if (event.button !== 0 || !event.currentTarget.contains(pressed)) return
    if (pressed.closest("[data-player-frame], [data-stage-play], [data-keeps-media-preview]")) return
    store.dispatch({ type: "SELECT_CLIP", clipId: null })
  }

  return (
    <main
      data-screen-label="Preview stage"
      onPointerDown={letGoOutsidePicture}
      style={{
        position: "relative",
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        // White like the panels, and the panels' dark grey in the dark theme (Tyler, 12 Dec 2026: "make it white and remove the shadow"; editor-chrome.md).
        background: "var(--panel)",
      }}
    >
      <div ref={pictureRef} style={{ flex: 1, minHeight: 0, position: "relative" }}>
        {/* The preview measures its own container to fit the frame, so it has
            to fill this padded box directly — any shrink-to-fit wrapper in
            between breaks that measurement. */}
        <div
          className="studio-stage-preview"
          data-media-preview={preview ? "" : undefined}
          data-keeps-media-preview={preview ? "" : undefined}
          style={{
            position: "absolute",
            top: 18,
            right: 26,
            bottom: 8,
            left: 26,
          }}
        >
          <EditorPreview endScreen={endScreen} />
          {preview ? <MediaPreviewPlayer media={preview} transport={mediaTransport} /> : null}
          {!playing && preview?.kind !== "image" ? (
            <button
              type="button"
              data-stage-play
              onClick={() => transport.play()}
              aria-label="Play"
              style={{
                position: "absolute",
                inset: 0,
                margin: "auto",
                height: 60,
                width: 60,
                borderRadius: "50%",
                background: "rgba(255,255,255,.16)",
                backdropFilter: "blur(7px)",
                border: "1px solid rgba(255,255,255,.4)",
                color: "#fff",
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
                zIndex: 8,
              }}
            >
              <Play size={20} fill="currentColor" />
            </button>
          ) : null}
        </div>
      </div>

      <TransportBar
        endScreen={endScreen}
        transport={transport}
        playing={playing}
        durationMs={preview?.kind === "video" ? fileMs : timelineMs}
        showing={preview?.kind ?? "timeline"}
        pictureRef={pictureRef}
      />
    </main>
  )
}

/**
 * While a Media panel file shows in the player, a press anywhere else sends
 * the player back to the timeline (Tyler, 5 Dec 2026: "clicking on the
 * timeline changes the video or clicking on anywhere unselect the media
 * video to go back to timeline video"), as does Escape. A press on the
 * player, the bar under it, or a video or picture in the Media panel keeps
 * it: each is marked `data-keeps-media-preview`. Space plays and pauses the
 * file rather than the timeline, and does nothing over a picture; the arrows,
 * Home and End step the file (editor-keys.md).
 */
function useBackToTimeline(
  showing: boolean,
  setPreviewMedia: (media: null) => void,
  transport: MediaPreviewTransport
) {
  React.useEffect(() => {
    if (!showing) return
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Element && event.target.closest("[data-keeps-media-preview]")) return
      setPreviewMedia(null)
    }
    // Before the editor's own handler, which would play the timeline instead.
    function onKeyDown(event: KeyboardEvent) {
      if (keyBelongsElsewhere(event.target)) return
      const playheadAt = keyBelongsElsewhere(event.target, { arrows: true })
        ? null
        : playheadKeyTarget(event, transport.getTime(), transport.durationMs)
      if (event.key === "Escape") {
        setPreviewMedia(null)
      } else if (event.code === "Space") {
        event.preventDefault()
        event.stopPropagation()
        transport.toggle()
      } else if (playheadAt !== null) {
        // The arrows, Home and End step the file, not the timeline behind it.
        event.preventDefault()
        event.stopPropagation()
        transport.seek(playheadAt)
      }
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [setPreviewMedia, showing, transport])
}

/**
 * Which shot is on screen, "| SCENE 03 · DJI_0005.MP4", after the title in the
 * Timeline's header and on its line (Tyler, 5 Dec 2026: "move the scene and file name here
 * instead"); it sat over the top left of the picture until then. The
 * boundaries are worked out once per edit, so the clock only has to
 * binary-search them; between two shots the value does not change and React
 * skips the re-render. An empty timeline shows nothing.
 */
export function CurrentScene() {
  const tracks = useEditorSelector((state) => state.tracks)
  const { clock } = useEditorRuntime()
  return <SceneLine tracks={tracks} clock={clock} />
}

function SceneLine({
  tracks,
  clock,
}: {
  tracks: EditorTrack[]
  clock: PlaybackClock
}) {
  const scenes = React.useMemo(() => {
    type Scene = { id: string; index: number; z: number; name: string }
    const events = new Map<number, { enter: Scene[]; leave: Scene[] }>()
    tracks.forEach((track, trackIndex) => {
      const z = tracks.length - trackIndex
      track.clips.forEach((clip, index) => {
        if (clip.kind !== "video") return
        const scene = { id: clip.id, index, z, name: clip.name }
        const start = events.get(clip.startMs) ?? { enter: [], leave: [] }
        start.enter.push(scene)
        events.set(clip.startMs, start)
        const endMs = clip.startMs + clip.durationMs
        const end = events.get(endMs) ?? { enter: [], leave: [] }
        end.leave.push(scene)
        events.set(endMs, end)
      })
    })
    if (!events.has(0)) events.set(0, { enter: [], leave: [] })

    const active = new Map<string, Scene>()
    const index: { startMs: number; snapshot: string }[] = []
    for (const startMs of [...events.keys()].sort((a, b) => a - b)) {
      const event = events.get(startMs)!
      for (const scene of event.leave) active.delete(scene.id)
      for (const scene of event.enter) active.set(scene.id, scene)
      let top: Scene | null = null
      for (const scene of active.values()) {
        if (!top || scene.z > top.z) top = scene
      }
      const snapshot = top ? `${top.index} ${top.name}` : ""
      if (index.at(-1)?.snapshot !== snapshot) index.push({ startMs, snapshot })
    }
    return index
  }, [tracks])

  const snapshot = React.useSyncExternalStore(
    clock.subscribe,
    () => sceneAt(scenes, clock.getTime()),
    () => sceneAt(scenes, 0)
  )
  if (!snapshot) return null
  const separator = snapshot.indexOf(" ")
  const sceneIndex = String(Number(snapshot.slice(0, separator)) + 1).padStart(
    2,
    "0"
  )
  const sceneName = snapshot.slice(separator + 1)

  // Words on the title's own line, so they share its baseline (Tyler, 5 Dec 2026: "its not aligned middle"),
  // after a thin upright line that parts them from the title ("there needs to be some separater"). The heading
  // cuts a long file name with "…".
  return (
    <span className="font-sans">
      {/* Halfway between the SCENE word's grey and the dot's: the divider lines' colour was too faint and the
          SCENE word's too dark (Tyler, 5 Dec 2026). */}
      <span
        aria-hidden
        className="mx-3 inline-block h-3.5 w-px align-[-0.15em]"
        style={{ background: "color-mix(in oklch, var(--mut), var(--line2))" }}
      />
      <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".08em", color: "var(--mut)" }}>
        SCENE {sceneIndex}
      </span>
      <span
        aria-hidden
        className="mx-2 inline-block align-middle"
        style={{ height: 4, width: 4, borderRadius: "50%", background: "var(--line2)" }}
      />
      <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink2)" }}>{sceneName}</span>
    </span>
  )
}

function sceneAt(
  scenes: { startMs: number; snapshot: string }[],
  timeMs: number
) {
  let low = 0
  let high = scenes.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (scenes[middle].startMs <= timeMs) low = middle + 1
    else high = middle
  }
  return scenes[Math.max(0, low - 1)]?.snapshot ?? ""
}

const transportBtn: React.CSSProperties = {
  height: 34,
  width: 34,
  display: "grid",
  placeItems: "center",
  background: "transparent",
  border: "none",
  borderRadius: 10,
  color: "var(--ink2)",
  cursor: "pointer",
}

/**
 * The bar under the picture. It drives the timeline, or the Media panel's
 * file while one shows in the player (media-preview.md): then the frame
 * steps, play, the time and the speed are the file's, and the thumbnail
 * button and the shape, which belong to the edit, step out. A picture has
 * nothing to play, so the bar keeps its room with nothing in it.
 */
function TransportBar({
  transport: clock,
  playing,
  durationMs,
  showing,
  endScreen,
  pictureRef,
}: {
  transport: Transport
  playing: boolean
  durationMs: number
  showing: "timeline" | "video" | "image"
  endScreen: boolean
  pictureRef: React.RefObject<HTMLDivElement | null>
}) {
  const rate = React.useSyncExternalStore(clock.subscribe, () => clock.rate, () => 1)

  function cycleRate() {
    clock.setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length] ?? 1)
  }

  return (
    // On a phone the bar takes two rows rather than running past the edge of the screen and cutting off Shape.
    <div
      data-keeps-media-preview
      aria-hidden={showing === "image" || undefined}
      inert={showing === "image" || undefined}
      className="max-sm:flex-wrap max-sm:justify-center"
      style={{
        visibility: showing === "image" ? "hidden" : undefined,
        alignSelf: "center",
        width: "fit-content",
        maxWidth: "calc(100% - 20px)",
        flex: "none",
        marginBottom: 16,
        zIndex: 10,
        display: "flex",
        alignItems: "center",
        columnGap: 3,
        rowGap: 4,
        padding: "6px 9px",
        background: "var(--panel)",
        border: "1px solid var(--line)",
        borderRadius: 15,
        boxShadow: "var(--sh)",
      }}
    >
      <Hint label="Back one frame" keys="←">
        <button
          type="button"
          className="st-hovbg"
          style={transportBtn}
          aria-label="Back one frame"
          aria-keyshortcuts="ArrowLeft"
          onClick={() => clock.seek(clock.getTime() - FRAME_MS)}
        >
          <ChevronLeft size={16} />
        </button>
      </Hint>
      <Hint label={playing ? "Pause" : "Play"} keys="Space">
        <button
          type="button"
          className="st-hovbright"
          aria-keyshortcuts="Space"
          onClick={() => clock.toggle()}
          style={{
            height: 38,
            width: 38,
            display: "grid",
            placeItems: "center",
            background: "var(--ink)",
            color: "var(--paper)",
            border: "none",
            borderRadius: "50%",
            cursor: "pointer",
            margin: "0 2px",
            // A crowded bar on a phone never squashes Play out of round.
            flexShrink: 0,
          }}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </button>
      </Hint>
      <Hint label="Forward one frame" keys="→">
        <button
          type="button"
          className="st-hovbg"
          style={transportBtn}
          aria-label="Forward one frame"
          aria-keyshortcuts="ArrowRight"
          onClick={() => clock.seek(clock.getTime() + FRAME_MS)}
        >
          <ChevronRight size={16} />
        </button>
      </Hint>
      <FullScreenButton pictureRef={pictureRef} />
      <div
        className="max-sm:hidden"
        style={{
          width: 1,
          height: 20,
          background: "var(--line)",
          margin: "0 5px",
        }}
      />
      <Timecode clock={clock} durationMs={durationMs} />
      <Hint label="Playback speed">
        <button
          type="button"
          className="st-hovbg"
          onClick={cycleRate}
          style={{
            height: 32,
            padding: "0 8px",
            background: "transparent",
            border: "none",
            borderRadius: 8,
            color: "var(--ink2)",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
            fontVariantNumeric: "tabular-nums",
            marginLeft: 2,
          }}
          aria-label={`Playback speed, now ${rate} times`}
        >
          {rate}×
        </button>
      </Hint>
      {showing === "timeline" ? (
        <>
          <div
            className="max-sm:hidden"
            style={{
              width: 1,
              height: 20,
              background: "var(--line)",
              margin: "0 5px",
            }}
          />
          <SubtitlesOnPlayerButton style={transportBtn} />
          <GuidesOnPlayerButton endScreen={endScreen} />
          <ThumbnailFromFrameButton />
          <div
            className="max-sm:hidden"
            style={{
              width: 1,
              height: 20,
              background: "var(--line)",
              margin: "0 5px",
            }}
          />
          <ShapeDropdown />
        </>
      ) : null}
    </div>
  )
}

function subscribeFullScreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange)
  return () => document.removeEventListener("fullscreenchange", onChange)
}

/**
 * The picture alone on the whole screen, with the browser's own full screen
 * (Polish/14 Part 32). Escape comes back, as the browser does it. Space and
 * the arrows still play and step, because the editor listens on the whole
 * window. The bar stays behind: its menus open outside the picture and could
 * not show over it. Not drawn where the browser has no full screen for a box,
 * as on an iPhone.
 */
function FullScreenButton({ pictureRef }: { pictureRef: React.RefObject<HTMLDivElement | null> }) {
  const supported = React.useSyncExternalStore(subscribeFullScreen, () => document.fullscreenEnabled, () => false)
  const full = React.useSyncExternalStore(
    subscribeFullScreen,
    () => Boolean(pictureRef.current) && document.fullscreenElement === pictureRef.current,
    () => false
  )
  if (!supported) return null
  const label = full ? "Leave full screen" : "Full screen"
  // Not on a phone, as Guides: the bar has no room for it there, and the Shape dropdown would be cut off.
  return (
    <span className="max-sm:hidden">
    <Hint label={label}>
      <button
        type="button"
        className="st-hovbg"
        style={transportBtn}
        aria-label={label}
        onClick={() => {
          if (full) {
            void document.exitFullscreen()
            return
          }
          pictureRef.current?.requestFullscreen().catch(() => showErrorToast("This browser would not go full screen."))
        }}
      >
        {full ? <Minimize size={16} /> : <Maximize size={16} />}
      </button>
    </Hint>
    </span>
  )
}

/**
 * Guides on or off: YouTube's end screen boxes and the caption platform's safe box, drawn over the picture and
 * never exported (Tyler, 11 Dec 2026: "Add a Guides toggle"; Polish/13 Part 4). Lit while they show, as CC is.
 * Shown only on a video that has one of them, and not at phone width.
 */
function GuidesOnPlayerButton({ endScreen }: { endScreen: boolean }) {
  const [shown, setShown] = usePlayerGuides()
  // Only where there is a guide to hide: a wide video's end screen, or a tall one's safe box.
  const aspect = useEditorSelector((state) => state.aspect)
  const { look } = useCaptionSettings()
  if (!(endScreen && aspect === END_SCREEN_ASPECT) && !(look.platform && aspect === SAFE_BOX_ASPECT)) return null
  const label = shown ? "Hide the guides on the player" : "Show the guides on the player"
  // Not on a phone: the bar has no room for it there, and the Shape dropdown would be cut off.
  return (
    <span className="max-sm:hidden">
    <Hint label={label}>
      <button
        type="button"
        className="st-hovbg"
        aria-label={label}
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
        style={{ ...transportBtn, color: shown ? "var(--ink)" : "var(--mut)" }}
      >
        <SquareDashed size={16} />
      </button>
    </Hint>
    </span>
  )
}

/**
 * What shape the finished video is, as a dropdown at the end of the bar under
 * the picture (Tyler, 5 Dec 2026: "move this down here as a dropdown"). It
 * was four tabs in the middle of the editor's header until then, and a
 * dropdown there on a phone.
 */
function ShapeDropdown() {
  const aspect = useEditorSelector((state) => state.aspect)
  const { dispatch } = useEditorRuntime()
  return (
    <Select value={aspect} onValueChange={(next) => dispatch({ type: "SET_ASPECT", aspect: next as AspectRatio })}>
      <SelectTrigger aria-label="Shape" className="border-transparent tabular-nums">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ASPECT_RATIOS.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * Opens the Thumbnail editor on a new thumbnail for this video, made from the
 * frame under the playhead at full size (Tyler, 5 Dec 2026: "Clicking on the
 * icon should select that frame (in high res) and redirect to the thumbnail
 * editor"). It took the place of Save this frame as a picture and of the
 * header's Thumbnail button. The frame is drawn from the saved video, so an
 * edit still waiting to save is sent first. A 9:16 video gets a tall
 * thumbnail, any other shape a wide one.
 */
function ThumbnailFromFrameButton() {
  const { clock, projectId, videoId, saveNow, store } = useEditorRuntime()
  const guest = useProjectGuest() !== null
  const navigate = useNavigate()
  const [busy, setBusy] = React.useState(false)

  async function openThumbnail() {
    // Stopped, so the picture on screen is the one the thumbnail starts from.
    clock.pause()
    const frame = Math.round(clock.getTime())
    const shape = store.getSnapshot().state.aspect === "9:16" ? "tall" : "wide"
    setBusy(true)
    try {
      await saveNow()
      if (store.getSnapshot().saveStatus === "error") {
        showErrorToast("The latest edits are not saved, so the frame cannot be drawn yet.")
        return
      }
      const search = { video: videoId, frame, shape } as const
      await (guest
        ? navigate({ to: "/guest/thumbnails/$projectId", params: { projectId }, search })
        : navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Hint label="Make a thumbnail from this frame" disabled={busy}>
      <button
        type="button"
        className="st-hovbg"
        style={transportBtn}
        aria-label="Make a thumbnail from this frame"
        disabled={busy}
        onClick={() => void openThumbnail()}
      >
        {busy ? <Loader2Icon size={16} className="animate-spin" /> : <ImageIcon size={16} />}
      </button>
    </Hint>
  )
}

/**
 * The time under the picture. Paused, it shows the frame after a dot, so a
 * one-frame step always changes it (Polish/14 Part 17). Pressed, it becomes a
 * box: a time typed there and Enter moves the playhead, Escape or a click
 * away leaves it (Part 12, editor-keys.md).
 */
/** The time in whole seconds, and the frame after its dot ("" while playing), drawn apart so a phone can hide the frame. */
function timeParts(clock: Transport): [string, string] {
  if (clock.playing) return [formatClock(clock.getTime()), ""]
  const withFrame = formatClockWithFrame(clock.getTime(), FRAMES_PER_SECOND)
  const dot = withFrame.lastIndexOf(".")
  return [withFrame.slice(0, dot), withFrame.slice(dot)]
}

function Timecode({ clock, durationMs }: { clock: Transport; durationMs: number }) {
  const secondsRef = React.useRef<HTMLSpanElement>(null)
  const frameRef = React.useRef<HTMLSpanElement>(null)
  const [typing, setTyping] = React.useState<string | null>(null)
  const [refused, setRefused] = React.useState(false)
  React.useEffect(() => {
    if (typing !== null) return
    let previous = ""
    const paint = () => {
      const [seconds, frame] = timeParts(clock)
      if (seconds + frame === previous) return
      previous = seconds + frame
      if (secondsRef.current) secondsRef.current.textContent = seconds
      if (frameRef.current) frameRef.current.textContent = frame
    }
    paint()
    return clock.subscribe(paint)
  }, [clock, typing])
  const [firstSeconds, firstFrame] = timeParts(clock)

  function jump() {
    const atMs = parseTypedTime(typing ?? "", FRAMES_PER_SECOND)
    if (atMs === null) {
      setRefused(true)
      showErrorToast("Type a time like 95, 12:40 or 1:02:15.")
      return
    }
    // A time past the end lands on the end, for the timeline and for a file in the player alike.
    clock.seek(Math.min(atMs, durationMs))
    setTyping(null)
    setRefused(false)
  }

  const total = (
    <span style={{ color: "var(--mut)", fontWeight: 500 }}>
      {" "}
      / {formatClock(durationMs)}
    </span>
  )
  if (typing !== null) {
    return (
      <span style={{ display: "flex", alignItems: "center", whiteSpace: "nowrap", fontSize: 12.5, fontWeight: 600 }}>
        <Input
          autoFocus
          value={typing}
          aria-label="Go to a time"
          aria-invalid={refused || undefined}
          className="h-7 w-24 tabular-nums"
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setTyping(event.target.value)
            setRefused(false)
          }}
          onBlur={() => {
            setTyping(null)
            setRefused(false)
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              jump()
            } else if (event.key === "Escape") {
              setTyping(null)
              setRefused(false)
            }
          }}
        />
        {total}
      </span>
    )
  }
  return (
    <Hint label="Go to a time">
      <button
        type="button"
        className="st-hovbg"
        onClick={() => setTyping(timeParts(clock).join(""))}
        style={{
          height: 32,
          padding: "0 6px",
          background: "transparent",
          border: "none",
          borderRadius: 8,
          color: "inherit",
          cursor: "text",
          fontSize: 12.5,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
        }}
      >
        {/* As wide as the longest time this video can show, so the bar keeps still when Play drops the frame.
            A phone shows no frame, the bar having no room for it, so the box is narrower there. */}
        <span
          className="inline-block min-w-(--time-narrow) text-right sm:min-w-(--time-wide)"
          style={
            {
              "--time-wide": `${formatClockWithFrame(durationMs, FRAMES_PER_SECOND).length}ch`,
              "--time-narrow": `${formatClock(durationMs).length}ch`,
            } as React.CSSProperties
          }
        >
          <span ref={secondsRef}>{firstSeconds}</span>
          <span ref={frameRef} className="max-sm:hidden">
            {firstFrame}
          </span>
        </span>
        {total}
      </button>
    </Hint>
  )
}
