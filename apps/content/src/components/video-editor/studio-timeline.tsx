import * as React from "react"
import {
  ClipboardPaste,
  Copy,
  Eye,
  Film,
  Layers as LayersIcon,
  GripVertical,
  Loader2,
  Lock,
  LockOpen,
  Megaphone,
  Image as ImageIcon,
  Maximize2,
  Music2,
  Plus,
  Redo2,
  Scissors,
  Trash2,
  Shapes,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react"

import { showErrorToast } from "@/lib/toast/error-toast"
import { clipSpeed, sourceSpanMs } from "@/lib/video/clip-playback"
import {
  resolveIncomingTransition,
  TRANSITION_OPTIONS,
  type ClipTransition,
} from "@/lib/video/clip-transitions"
import {
  FilmstripFailedError,
  filmstripFrameStyle,
  getVideoFilmstrip,
  onFilmstripRequeued,
  type FilmstripFrame,
} from "@/lib/video/filmstrips"
import type { PlaybackClock } from "@/lib/video/playback-clock"
import {
  buildSnapIndex,
  candidatesForTrack,
  snapClipMove,
  snapEdge,
  snapThresholdMs,
  type SnapIndex,
} from "@/lib/video/timeline-snapping"
import { beatTimelineTimes } from "@/lib/video/beats"
import { CurrentScene } from "@/components/video-editor/studio-stage"
import { cleanSoundKey, soundRecipe } from "@/lib/video/voice-clean"
import {
  beatTimesOnTimeline,
  useCleanSounds,
  useMusicBeats,
} from "@/components/video-editor/sound-tool-store"
import { previewOf } from "@/lib/video/clip-preview"
import {
  CUT_CURSOR,
  formatClipLength,
  formatClock,
  formatClockWithFrame,
  MAX_PX_PER_SECOND,
  MIN_CLIP_MS,
  MIN_PX_PER_SECOND,
  msToPx,
  pxToMs,
  rulerLabel,
  rulerLabelStep,
  waveformDataUrl,
} from "@/lib/video/timeline-utils"
import {
  metricsCovered,
  padWindow,
  scrollToRevealClip,
  visibleClips,
  visibleTickSeconds,
  visibleTimeRange,
  type ScrollMetrics,
  type TimelineWindow,
} from "@/lib/video/timeline-virtualization"
import {
  getWaveform,
  waveformPlacement,
  type Waveform,
} from "@/lib/video/waveforms"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { Slider } from "@/components/ui/slider"
import { Hint } from "@/components/video-assets/hint"
import {
  useEditorDurationMs,
  useEditorRuntime,
  useEditorSelector,
  planGroupMove,
  type EditorClip,
  type EditorTrack,
} from "@/components/video-editor/editor-store"
import { useFindingScenes } from "@/components/video-editor/scene-splits"
import { StillMarker } from "@/components/video-editor/moving-stills"
import { ClipContextMenu } from "@/components/video-editor/remake-clips"
import { PunchInBands } from "@/components/video-editor/punch-in-bands"
import { ClipFadeHandles } from "@/components/video-editor/clip-fade-handles"
import { SubtitleLane, SUBTITLE_LANE_H, useSubtitleLaneShown } from "@/components/video-editor/timeline-subtitle-lane"
import { useClipClipboard } from "@/components/video-editor/use-clip-clipboard"
import { useRememberedTimelineView } from "@/components/video-editor/use-remembered-view"
import { FRAME_MS, FRAMES_PER_SECOND } from "@/components/video-editor/editor-keys"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"

/**
 * The timeline: lanes of clips under a ruler, with a playhead.
 *
 * Two things keep it quick on a long project. Only the clips near the scroll
 * window are drawn at all, and everything that moves with the pointer — the
 * playhead, a dragged clip, the snapping guide — moves by touching the element
 * rather than by re-rendering, so a project with hundreds of clips drags as
 * smoothly as one with three.
 */

// Nothing outside this file needs these: the panel around the timeline is the
// app's own, and sizes it.
const GUTTER = 120
const ROW_H = 52
const RULER_H = 28
// A box held this close to an edge of the timeline scrolls it, by up to this
// many pixels a frame.
const EDGE_PX = 40
const EDGE_STEP_PX = 18
// The narrowest a frame along a video clip is drawn.
const FRAME_CELL_PX = 48

// From an hour in 72 pixels to 90 pixels a second. The slider and the zoom
// buttons move by a share of the zoom rather than a fixed number of pixels,
// so one press means as much fully zoomed out as fully in.
const ZOOM_MIN = MIN_PX_PER_SECOND
const ZOOM_MAX = MAX_PX_PER_SECOND
const ZOOM_STEP = 1.25
// Wheel events further apart than this belong to separate swipes.
const SWIPE_GAP_MS = 150
// The playhead's line is 2 pixels wide, so the strip that takes hold of it
// reaches 3 past each side. Any wider would cover the trim handles of two
// clips cut at the playhead.
const PLAYHEAD_GRAB_PX = 8
function clampZoom(pxPerSecond: number) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, pxPerSecond))
}

// The sound shape's colour, the same for the placeholder and the real thing so
// nothing changes colour when the real shape arrives.
const AUDIO_WAVE_COLOR = "#16a34a"
// The same green, lighter, so it reads on the dark band over a video's frames.
const VIDEO_WAVE_COLOR = "#86efac"

const ACCENTS = {
  video: "var(--acc)",
  text: "var(--warn)",
  audio: "var(--good)",
  image: "var(--violet)",
  shape: "var(--warn)",
  // The Ads lane and every ad on it (workspace/docs/ads.md).
  ad: "var(--coral)",
  mixed: "var(--mut)",
} as const

// Turn a vertical drag into whole lanes, clamped to the lanes that exist.
function clampRowDelta(dy: number, trackIndex: number, trackCount: number) {
  return Math.min(
    Math.max(Math.round(dy / ROW_H), -trackIndex),
    trackCount - 1 - trackIndex
  )
}

// A lane has no kind of its own — read it off its clips, so the gutter can
// colour-code lanes.
function trackKind(track: EditorTrack): keyof typeof ACCENTS {
  if (track.ads) return "ad"
  if (!track.clips.length) return "mixed"
  const kinds = new Set(track.clips.map((clip) => clip.kind))
  if (kinds.size === 1) {
    const only = track.clips[0].kind
    return only === "video"
      ? "video"
      : only === "audio"
        ? "audio"
        : only === "image"
          ? "image"
          : only === "shape"
            ? "shape"
            : "text"
  }
  return "mixed"
}

// The kind icon shown in the gutter instead of a label — the lane's name is a
// tooltip. A lane holding more than one kind falls back to a layers glyph.
function trackIcon(kind: keyof typeof ACCENTS, size = 16) {
  switch (kind) {
    case "video":
      return <Film size={size} />
    case "audio":
      return <Music2 size={size} />
    case "image":
      return <ImageIcon size={size} />
    case "text":
      return <Type size={size} />
    case "shape":
      return <Shapes size={size} />
    case "ad":
      return <Megaphone size={size} />
    default:
      return <LayersIcon size={size} />
  }
}

/**
 * Every lane's name, top to bottom. The first of a kind keeps the kind's name
 * and the next read "Audio 2", "Audio 3", so the tooltips and a screen reader
 * tell two lanes apart (Polish/14 Part 19).
 */
function trackNames(tracks: EditorTrack[]) {
  const seen = new Map<string, number>()
  return tracks.map((track, index) => {
    const name = trackName(track, index)
    const count = (seen.get(name) ?? 0) + 1
    seen.set(name, count)
    return count > 1 ? `${name} ${count}` : name
  })
}

function trackName(track: EditorTrack, index: number) {
  switch (trackKind(track)) {
    case "video":
      return "Video"
    case "audio":
      return "Audio"
    case "image":
      return "Pictures"
    case "text":
      return "Text"
    case "shape":
      return "Shapes"
    case "ad":
      return "Ads"
    default:
      return `Track ${index + 1}`
  }
}

const NO_MEDIA: string[] = []

/** One short tick per beat inside the clip, as an SVG path in pixels. */
function beatTicksPath(clip: EditorClip, beats: number[], pps: number) {
  return beatTimelineTimes(clip, beats)
    .map((ms) => `M${(msToPx(ms - clip.startMs, pps) + 0.5).toFixed(1)} 0V7`)
    .join("")
}

function clipLabel(clip: EditorClip) {
  const label = clip.kind === "text" ? clip.text || clip.name : clip.name
  // The tag that tells an ad from the clip next to it.
  return clip.ad ? `Ad · ${label}` : label
}

/**
 * A clip's name on its chip. Cut short with "…", it shows whole on hover; a
 * name that fits gets no tooltip (Polish/14 Part 20). Whether it is cut is
 * measured as the pointer comes over it, so a chip that is never hovered
 * measures nothing.
 */
function ClipName({ name, style }: { name: string; style: React.CSSProperties }) {
  const [cut, setCut] = React.useState(false)
  const label = (
    <span
      style={style}
      onPointerEnter={(event) => setCut(event.currentTarget.scrollWidth > event.currentTarget.clientWidth)}
    >
      {name}
    </span>
  )
  return cut ? <Hint label={name}>{label}</Hint> : label
}

const iconBtn: React.CSSProperties = {
  height: 32,
  minWidth: 32,
  padding: "0 7px",
  display: "grid",
  placeItems: "center",
  background: "transparent",
  border: "none",
  borderRadius: 9,
  color: "var(--ink2)",
  cursor: "pointer",
}

// The line a snapping clip locks onto. A clip deep inside a lane has to reach
// one element spanning every lane, and has to do it without a re-render on each
// pointer move — so the line is driven through this handle instead of state.
// `leftPx` already includes the gutter, because the caller knows the zoom.
type SnapGuideApi = { show: (leftPx: number) => void; hide: () => void }
const SnapGuideContext = React.createContext<SnapGuideApi | null>(null)

// Every drawn clip's element by clip id, so a clip dragged with others picked
// can carry their chips along without a re-render on each pointer move
// (timeline-box-select.md). A clip scrolled out of view is not drawn and has
// no entry; it simply lands with the rest on letting go.
const ClipElementsContext = React.createContext<Map<string, HTMLDivElement> | null>(null)
type GroupChipStyle = Pick<CSSStyleDeclaration, "left" | "transform" | "zIndex" | "outline" | "outlineOffset" | "cursor">
const GROUP_CHIP_KEYS = ["left", "transform", "zIndex", "outline", "outlineOffset", "cursor"] as const

/** Put each chip a group drag moved back as it was drawn. */
function restoreGroupChips(styles: Map<HTMLDivElement, GroupChipStyle>) {
  for (const [element, saved] of styles) {
    for (const key of GROUP_CHIP_KEYS) element.style[key] = saved[key]
  }
  styles.clear()
}

/**
 * `readOnly` is the History preview (studio-history-panel.tsx): the same lanes
 * on a locked copy of an old version, with no toolbar, and none of its zoom or
 * scroll written over the real timeline's.
 */
export function StudioTimeline({ readOnly = false }: { readOnly?: boolean }) {
  const tracks = useEditorSelector((state) => state.tracks)
  const previewEndMs = React.useMemo(() => previewOf(tracks).endMs, [tracks])
  // Every sound clip's beats are asked for here, once for the whole
  // timeline, so a music clip scrolled out of view still gives a dragged
  // clip its beats to snap to.
  const soundMediaIds = React.useMemo(
    () =>
      tracks.flatMap((track) =>
        track.clips
          .filter((clip) => clip.kind === "audio" && clip.mediaId && !clip.cover)
          .map((clip) => clip.mediaId!)
      ),
    [tracks]
  )
  useMusicBeats(soundMediaIds)
  const pps = useEditorSelector((state) => state.pxPerSecond)
  const durationMs = useEditorDurationMs()
  const { store, dispatch, clock } = useEditorRuntime()
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const innerRef = React.useRef<HTMLDivElement>(null)

  // Time zero sits one gutter in from the left edge of the scrolled content.
  const timeOriginX = React.useCallback(() => {
    const inner = innerRef.current
    return inner ? inner.getBoundingClientRect().left + GUTTER : 0
  }, [])
  const msAtClientX = React.useCallback(
    (clientX: number) => Math.max(0, pxToMs(clientX - timeOriginX(), pps)),
    [pps, timeOriginX]
  )

  // Fit the whole project across the visible lane width once, when it first
  // has a length — the stored default zoom is deliberately conservative.
  const fittedRef = React.useRef(false)
  const fit = React.useCallback(() => {
    const scroll = scrollRef.current
    if (!scroll || durationMs <= 0) return
    const laneWidth = scroll.clientWidth - GUTTER - 48
    // Not rounded: an hour fits at well under one pixel a second.
    const next = clampZoom(laneWidth / (durationMs / 1000))
    dispatch({ type: "SET_ZOOM", pxPerSecond: next })
  }, [dispatch, durationMs])

  React.useEffect(() => {
    if (fittedRef.current || durationMs <= 0) return
    fittedRef.current = true
    fit()
  }, [durationMs, fit])

  useRememberedTimelineView({
    scrollRef,
    fittedRef,
    pps,
    clampZoom,
    enabled: !readOnly,
  })

  // --- Scrubbing on the ruler and the empty parts of a lane ----------------
  const scrub = React.useRef<{ pointerId: number; lastMs: number } | null>(null)
  // With the cut tool on, the playhead follows the pointer over the timeline,
  // as when it is dragged, so the picture shows the frame a click would cut
  // at (Tyler, 5 Dec 2026: "when I hover over the clip timeline, I want live
  // preview where it gets cut. Basically the cut tool acts like the drag
  // playhead"). It stays where the pointer leaves it, as a drag does, and a
  // video playing pauses while it follows and plays on after.
  const cutMode = useEditorSelector((state) => state.cutMode)
  const cutHover = React.useRef(false)
  const endCutHover = React.useCallback(() => {
    if (!cutHover.current) return
    cutHover.current = false
    clock.endScrub()
  }, [clock])
  React.useEffect(() => {
    if (!cutMode) endCutHover()
  }, [cutMode, endCutHover])
  function seekDown(event: React.PointerEvent) {
    if (event.button !== 0) return
    // A press that lands on a clip belongs to the clip.
    if ((event.target as HTMLElement).closest("[data-clip]")) return
    // A press on an empty spot drags the playhead itself, which ends the following.
    cutHover.current = false
    dispatch({ type: "SELECT_CLIP", clipId: null })
    const timeMs = msAtClientX(event.clientX)
    scrub.current = { pointerId: event.pointerId, lastMs: timeMs }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    clock.beginScrub(timeMs)
  }
  function seekMove(event: React.PointerEvent) {
    const active = scrub.current
    if (!active) {
      // A finger has no hover: on a touch screen a tap with the cut tool still cuts where it lands.
      if (!cutMode || readOnly || event.pointerType === "touch") return
      const timeMs = msAtClientX(event.clientX)
      if (cutHover.current && clock.scrubbing) clock.updateScrub(timeMs)
      else {
        cutHover.current = true
        clock.beginScrub(timeMs)
      }
      return
    }
    if (active.pointerId !== event.pointerId) return
    active.lastMs = msAtClientX(event.clientX)
    clock.updateScrub(active.lastMs)
  }
  function seekUp(event: React.PointerEvent) {
    const active = scrub.current
    if (!active || active.pointerId !== event.pointerId) return
    active.lastMs = msAtClientX(event.clientX)
    scrub.current = null
    clock.endScrub(active.lastMs)
    try {
      ;(event.currentTarget as HTMLElement).releasePointerCapture(
        event.pointerId
      )
    } catch {
      /* the capture may already be gone */
    }
  }
  function seekCancel(event: React.PointerEvent) {
    const active = scrub.current
    if (!active || active.pointerId !== event.pointerId) return
    scrub.current = null
    clock.endScrub(active.lastMs)
  }

  // --- A box drawn on the empty parts of the lanes picks clips ------------
  // (timeline-box-select.md). Tyler, 6 Dec 2026: "Drag on empty lane space
  // draws a box. A click without dragging still moves the playhead." The
  // ruler and the subtitle lane still scrub. So do the lanes with the cut
  // tool on, on a touch screen, where a drag scrolls, and in the History
  // preview, which picks nothing.
  const box = React.useRef<null | {
    pointerId: number
    // Where it was pressed, in pixels across and down the scrolled content,
    // so the box stays pinned to the timeline as it scrolls.
    fromX: number
    fromY: number
    pressX: number
    pressY: number
    lastX: number
    lastY: number
    additive: boolean
    // What was picked before, which Shift or Cmd adds to.
    before: string[]
    drawing: boolean
    frame: number
  }>(null)
  const boxRef = React.useRef<HTMLDivElement>(null)

  function laneDown(event: React.PointerEvent) {
    if (event.button !== 0) return
    if ((event.target as HTMLElement).closest("[data-clip]")) return
    const inner = innerRef.current
    if (readOnly || cutMode || event.pointerType === "touch" || !inner) {
      seekDown(event)
      return
    }
    const rect = inner.getBoundingClientRect()
    box.current = {
      pointerId: event.pointerId,
      fromX: event.clientX - rect.left,
      fromY: event.clientY - rect.top,
      pressX: event.clientX,
      pressY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      additive: event.shiftKey || event.metaKey || event.ctrlKey,
      before: store.getSnapshot().state.selectedClipIds,
      drawing: false,
      frame: 0,
    }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  // Draw the box from the press to the pointer, and pick every clip it
  // touches. The clips come from the store, not the page, because only those
  // near the scroll window are drawn and a box can reach past them.
  function paintBox() {
    const active = box.current
    const inner = innerRef.current
    const scroll = scrollRef.current
    const element = boxRef.current
    if (!active || !inner || !scroll || !element) return
    const rect = inner.getBoundingClientRect()
    const x = active.lastX - rect.left
    const y = active.lastY - rect.top
    const left = Math.max(GUTTER, Math.min(x, active.fromX))
    const right = Math.max(GUTTER, x, active.fromX)
    const top = Math.min(y, active.fromY)
    const bottom = Math.max(y, active.fromY)
    // Drawn only right of the lane names, which stay put as the lanes scroll.
    const drawnLeft = Math.max(left, scroll.scrollLeft + GUTTER)
    element.style.display = right > drawnLeft ? "block" : "none"
    element.style.left = `${drawnLeft}px`
    element.style.top = `${top}px`
    element.style.width = `${Math.max(0, right - drawnLeft)}px`
    element.style.height = `${bottom - top}px`

    const fromMs = pxToMs(left - GUTTER, pps)
    const toMs = pxToMs(right - GUTTER, pps)
    const { tracks } = store.getSnapshot().state
    const hits: string[] = []
    for (const lane of inner.querySelectorAll<HTMLElement>("[data-track-lane]")) {
      const band = lane.getBoundingClientRect()
      // A clip sits 6px in from the top and bottom of its lane.
      if (band.bottom - rect.top - 6 <= top || band.top - rect.top + 6 >= bottom) continue
      const track = tracks.find((candidate) => candidate.id === lane.dataset.trackId)
      for (const clip of track?.clips ?? []) {
        if (clip.startMs < toMs && clip.startMs + clip.durationMs > fromMs) hits.push(clip.id)
      }
    }
    const picks = active.additive
      ? [...active.before, ...hits.filter((id) => !active.before.includes(id))]
      : hits
    dispatch({ type: "SELECT_CLIPS", clipIds: picks })
  }

  // Held near an edge of the timeline, the box scrolls it, so a box can cover
  // more than fits on screen. Faster the closer the pointer is to the edge.
  function scrollAtEdge() {
    const active = box.current
    const scroll = scrollRef.current
    if (!active || !scroll) return
    const view = scroll.getBoundingClientRect()
    const lanesTop = view.top + RULER_H + (subtitleLane ? SUBTITLE_LANE_H : 0)
    const push = (distance: number) => Math.ceil((Math.min(EDGE_PX, distance) / EDGE_PX) * EDGE_STEP_PX)
    const dx =
      active.lastX < view.left + GUTTER + EDGE_PX
        ? -push(view.left + GUTTER + EDGE_PX - active.lastX)
        : active.lastX > view.right - EDGE_PX
          ? push(active.lastX - (view.right - EDGE_PX))
          : 0
    const dy =
      active.lastY < lanesTop + EDGE_PX
        ? -push(lanesTop + EDGE_PX - active.lastY)
        : active.lastY > view.bottom - EDGE_PX
          ? push(active.lastY - (view.bottom - EDGE_PX))
          : 0
    const beforeLeft = scroll.scrollLeft
    const beforeTop = scroll.scrollTop
    if (dx) scroll.scrollLeft += dx
    if (dy) scroll.scrollTop += dy
    if (scroll.scrollLeft !== beforeLeft || scroll.scrollTop !== beforeTop) paintBox()
    active.frame = requestAnimationFrame(scrollAtEdge)
  }

  function endBox() {
    const active = box.current
    box.current = null
    if (active?.frame) cancelAnimationFrame(active.frame)
    if (boxRef.current) boxRef.current.style.display = "none"
    return active
  }
  // A timeline closed mid-box stops scrolling, and Escape, which drops the
  // picks (studio-editor.tsx), ends the box too, so the next move does not
  // pick again.
  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") endBox()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      endBox()
    }
  }, [])

  function laneMove(event: React.PointerEvent) {
    const active = box.current
    if (!active) {
      seekMove(event)
      return
    }
    if (active.pointerId !== event.pointerId) return
    active.lastX = event.clientX
    active.lastY = event.clientY
    if (!active.drawing) {
      if (Math.hypot(event.clientX - active.pressX, event.clientY - active.pressY) < 4) return
      active.drawing = true
      active.frame = requestAnimationFrame(scrollAtEdge)
    }
    paintBox()
  }

  function laneUp(event: React.PointerEvent) {
    if (!box.current) {
      seekUp(event)
      return
    }
    if (box.current.pointerId !== event.pointerId) return
    const active = endBox()!
    try {
      ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
    } catch {
      /* the capture may already be gone */
    }
    // A box has already picked its clips. A click drops the picks, unless
    // Shift or Cmd was held, and moves the playhead to where it landed.
    if (active.drawing) return
    if (!active.additive) dispatch({ type: "SELECT_CLIP", clipId: null })
    // The same jump a press on the ruler makes, so a playing video plays on
    // from there.
    const timeMs = msAtClientX(event.clientX)
    clock.beginScrub(timeMs)
    clock.endScrub(timeMs)
  }

  function laneCancel(event: React.PointerEvent) {
    if (!box.current) {
      seekCancel(event)
      return
    }
    if (box.current.pointerId === event.pointerId) endBox()
  }

  const subtitleLane = useSubtitleLaneShown()
  const names = React.useMemo(() => trackNames(tracks), [tracks])
  useWheelZoom(scrollRef, pps, dispatch)
  useFollowPlayhead(scrollRef, clock, pps)
  const contentWidth = GUTTER + msToPx(Math.max(durationMs, 1000), pps) + 48
  const range = useTimelineWindow(scrollRef, pps)

  const guideRef = React.useRef<HTMLDivElement>(null)
  const [clipElements] = React.useState(() => new Map<string, HTMLDivElement>())
  const guide = React.useMemo<SnapGuideApi>(
    () => ({
      show(leftPx) {
        const element = guideRef.current
        if (!element) return
        element.style.left = `${leftPx}px`
        element.style.display = "block"
      },
      hide() {
        const element = guideRef.current
        if (element) element.style.display = "none"
      },
    }),
    []
  )

  return (
    <section
      data-screen-label="Timeline"
      className="studio-flat-timeline flex h-full min-h-0 flex-col"
      style={{ position: "relative" }}
    >
      {readOnly ? null : <TimelineToolbar fit={fit} />}

      <div
        ref={scrollRef}
        // A file dragged from a panel lands on the nearest lane wherever it is
        // let go in here (use-drag-to-timeline.tsx).
        data-timeline-drop
        onPointerLeave={endCutHover}
        style={{ flex: 1, minHeight: 0, overflow: "auto", position: "relative" }}
      >
        <div
          ref={innerRef}
          // The blank space under the last lane starts a box too, so a box
          // can be drawn from the bottom up (Tyler, 6 Dec 2026: "i can only
          // drag it top down and not bottoms up"). Only a press on this box
          // itself counts: a lane's press and the ruler's bubble up to here
          // and are theirs.
          onPointerDown={(event) => event.target === event.currentTarget && laneDown(event)}
          onPointerMove={(event) => event.target === event.currentTarget && laneMove(event)}
          onPointerUp={(event) => event.target === event.currentTarget && laneUp(event)}
          onPointerCancel={(event) => event.target === event.currentTarget && laneCancel(event)}
          onLostPointerCapture={(event) => event.target === event.currentTarget && laneCancel(event)}
          // Full height of the scroll box even when the lanes do not fill it,
          // so the playhead and the snapping guide run to the bottom edge of
          // the panel instead of stopping under the last lane.
          style={{
            position: "relative",
            minWidth: "100%",
            width: contentWidth,
            minHeight: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              height: RULER_H,
              position: "sticky",
              top: 0,
              zIndex: 6,
              background: "var(--panel)",
            }}
          >
            <div
              style={{
                width: GUTTER,
                flex: "none",
                background: "var(--panel)",
                position: "sticky",
                left: 0,
                zIndex: 2,
              }}
            />
            <div
              onPointerDown={seekDown}
              onPointerMove={seekMove}
              onPointerUp={seekUp}
              onPointerCancel={seekCancel}
              onLostPointerCapture={seekCancel}
              style={{ position: "relative", flex: 1, cursor: "pointer" }}
            >
              <PreviewBand pps={pps} endMs={previewEndMs} />
              <RulerTicks
                pps={pps}
                durationMs={durationMs}
                range={range}
                labelsFromPx={previewLabelled(previewEndMs, pps) ? msToPx(previewEndMs, pps) : 0}
              />
            </div>
          </div>

          {/* The video's subtitles, right under the ruler and above every lane (subtitles.md). */}
          {subtitleLane ? (
            <SubtitleLane
              pps={pps}
              range={range}
              gutterPx={GUTTER}
              readOnly={readOnly}
              guide={guide}
              seek={{ down: seekDown, move: seekMove, up: seekUp, cancel: seekCancel }}
            />
          ) : null}

          <SnapGuideContext.Provider value={guide}>
            <ClipElementsContext.Provider value={clipElements}>
              {tracks.map((track, index) => (
                <TimelineRow
                  key={track.id}
                  track={track}
                  name={names[index]}
                  index={index}
                  range={range}
                  readOnly={readOnly}
                  onLaneDown={laneDown}
                  onLaneMove={laneMove}
                  onLaneUp={laneUp}
                  onLaneCancel={laneCancel}
                />
              ))}
            </ClipElementsContext.Provider>
          </SnapGuideContext.Provider>

          {/* The box being drawn to pick clips, in the picked outline's colour. */}
          <div
            ref={boxRef}
            data-timeline-box
            aria-hidden="true"
            style={{
              position: "absolute",
              display: "none",
              border: "1px solid var(--acc)",
              background: "color-mix(in oklch, var(--acc), transparent 86%)",
              borderRadius: 2,
              zIndex: 5,
              pointerEvents: "none",
            }}
          />

          {/* A video with nothing on it says how to start, where three blank lanes said nothing (polish
              batch 14). It lets every press through to the lanes and goes when the first clip lands. */}
          {!readOnly && tracks.every((track) => track.clips.length === 0) ? (
            <p
              className="pointer-events-none absolute text-xs text-muted-foreground"
              style={{ top: RULER_H + (subtitleLane ? SUBTITLE_LANE_H : 0) + 12, left: GUTTER + 16 }}
            >
              Nothing here yet. Drag a file from Media onto a lane.
            </p>
          ) : null}

          {/* The alignment line, shown only while a dragged clip is locked onto
              an edge. It sits under the playhead so the two never fight over
              the same pixel. */}
          <div
            ref={guideRef}
            data-snap-guide="timeline"
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: GUTTER,
              width: 1,
              background: "var(--acc)",
              boxShadow:
                "0 0 0 1px color-mix(in oklch, var(--acc), transparent 72%)",
              zIndex: 7,
              pointerEvents: "none",
              display: "none",
            }}
          />

          <MarkBands clock={clock} pps={pps} />
          <ClockPlayhead clock={clock} pps={pps} />
        </div>
      </div>

      <ClipReveal scrollRef={scrollRef} topPx={RULER_H + (subtitleLane ? SUBTITLE_LANE_H : 0)} />
    </section>
  )
}

/**
 * The mouse wheel, a two-finger swipe up or down, or a pinch zooms the
 * timeline and keeps the second under the pointer where it is (Tyler, 20 Dec
 * 2026: "use the mouse wheel to zoom in and out the timeline"; editor-keys.md).
 * A Mac sends a pinch as the wheel with Control held. Sideways still scrolls,
 * as does the wheel over the track names, which is how lanes out of view are
 * reached. The listener is added by hand because React's own wheel listener
 * cannot stop the browser scrolling or zooming the whole page.
 */
function useWheelZoom(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  pps: number,
  dispatch: (action: { type: "SET_ZOOM"; pxPerSecond: number }) => void
) {
  // The zoom the timeline is drawn at, for a listener added once.
  const ppsRef = React.useRef(pps)
  // The second to hold under the pointer, until the new zoom is drawn.
  const anchorRef = React.useRef<{ ms: number; offsetPx: number; fromPps: number; toPps: number } | null>(null)
  // The swipe under way: one that starts sideways never zooms on a wobble, nor the other way round.
  const swipeRef = React.useRef({ at: -Infinity, sideways: false })

  useEffectBeforePaint(() => {
    ppsRef.current = pps
    const anchor = anchorRef.current
    const scroll = scrollRef.current
    if (!anchor || !scroll || pps === anchor.fromPps) return
    anchorRef.current = null
    scroll.scrollLeft = GUTTER + msToPx(anchor.ms, pps) - anchor.offsetPx
  })

  React.useEffect(() => {
    const scroll = scrollRef.current
    if (!scroll) return
    function onWheel(event: WheelEvent) {
      if (!scroll) return
      const offsetPx = event.clientX - scroll.getBoundingClientRect().left
      const pinch = event.ctrlKey || event.metaKey
      if (!pinch) {
        const swipe = swipeRef.current
        if (event.timeStamp - swipe.at > SWIPE_GAP_MS) {
          swipe.sideways = Math.abs(event.deltaX) >= Math.abs(event.deltaY)
        }
        swipe.at = event.timeStamp
        // With a button held, something is being dragged, and a new zoom would move it from under the pointer.
        if (swipe.sideways || event.shiftKey || event.buttons !== 0 || offsetPx < GUTTER) return
      }
      event.preventDefault()
      const pending = anchorRef.current
      const from = pending?.toPps ?? ppsRef.current
      // A pinch sends small steps, a swipe or a wheel big ones. Either way one
      // event zooms at most about as much as the Zoom in button.
      const [most, share] = pinch ? [25, 0.01] : [60, 0.004]
      const delta = Math.max(-most, Math.min(most, event.deltaY))
      const to = clampZoom(from * Math.exp(-delta * share))
      if (to === from) return
      anchorRef.current = {
        ms: pending?.ms ?? pxToMs(scroll.scrollLeft + offsetPx - GUTTER, from),
        offsetPx,
        fromPps: pending?.fromPps ?? ppsRef.current,
        toPps: to,
      }
      dispatch({ type: "SET_ZOOM", pxPerSecond: to })
    }
    scroll.addEventListener("wheel", onWheel, { passive: false })
    return () => scroll.removeEventListener("wheel", onWheel)
  }, [dispatch, scrollRef])
}

/**
 * While the video plays, the timeline turns the page when the playhead reaches
 * the right edge, so it stays in view at any zoom (Polish/14 Part 11). Scrolling
 * sideways by hand stops this until the next Play.
 */
function useFollowPlayhead(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  clock: PlaybackClock,
  pps: number
) {
  const ppsRef = React.useRef(pps)
  React.useEffect(() => {
    ppsRef.current = pps
  }, [pps])

  React.useEffect(() => {
    const scroll = scrollRef.current
    if (!scroll) return
    let following = true
    let wasPlaying = clock.playing
    let lastLeft = scroll.scrollLeft
    // The scroll this hook asked for, so its own scroll event is not taken for a hand.
    let ownLeft: number | null = null

    function onClock() {
      const playing = clock.playing
      if (playing && !wasPlaying) following = true
      wasPlaying = playing
      // A timeline not laid out yet has no edge to turn the page at.
      if (!playing || !following || !scroll || scroll.clientWidth === 0) return
      const x = GUTTER + msToPx(clock.getTime(), ppsRef.current)
      const left = scroll.scrollLeft
      if (x >= left + GUTTER && x <= left + scroll.clientWidth - 24) return
      // The playhead lands just right of the lane names, with the page ahead of it.
      scroll.scrollLeft = x - GUTTER - 24
      ownLeft = scroll.scrollLeft === left ? null : scroll.scrollLeft
    }
    function onScroll() {
      if (!scroll) return
      const now = scroll.scrollLeft
      if (now === lastLeft) return
      lastLeft = now
      if (ownLeft !== null && Math.abs(now - ownLeft) < 1) {
        ownLeft = null
        return
      }
      if (clock.playing) following = false
    }
    const unsubscribe = clock.subscribe(onClock)
    scroll.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      unsubscribe()
      scroll.removeEventListener("scroll", onScroll)
    }
  }, [clock, scrollRef])
}

/**
 * Measure the scroll box and turn it into the range of time the lanes draw.
 * Scroll and resize are collapsed to one measurement per frame, and a new one
 * is only taken once the viewport reaches the edge of what is already drawn —
 * so scrolling inside the margin costs nothing.
 *
 * What is stored is the scroll offset and width, not the time range: a zoom
 * changes every time but no offset, so the range recomputes in the same render
 * rather than a frame later, when the lanes would already have been painted at
 * the wrong scale.
 */
function useTimelineWindow(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  pps: number
) {
  // The box cannot be measured before the first paint and always starts at the
  // left edge, so assume a generous width and correct it immediately.
  const [metrics, setMetrics] = React.useState<ScrollMetrics>({
    scrollLeft: 0,
    viewportPx: 2000,
  })
  const metricsRef = React.useRef(metrics)
  const frameRef = React.useRef(0)

  React.useEffect(() => {
    const scroll = scrollRef.current
    if (!scroll) return
    function measure(force: boolean) {
      const next = {
        scrollLeft: scroll!.scrollLeft,
        viewportPx: scroll!.clientWidth,
      }
      if (!force && metricsCovered(metricsRef.current, next)) return
      metricsRef.current = next
      setMetrics(next)
    }
    measure(true)
    function schedule() {
      if (frameRef.current) return
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = 0
        measure(false)
      })
    }
    scroll.addEventListener("scroll", schedule, { passive: true })
    const observer = new ResizeObserver(schedule)
    observer.observe(scroll)
    return () => {
      scroll.removeEventListener("scroll", schedule)
      observer.disconnect()
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
      frameRef.current = 0
    }
  }, [scrollRef])

  return React.useMemo(
    () =>
      padWindow(
        visibleTimeRange({ ...metrics, gutterPx: GUTTER, pxPerSecond: pps }),
        pps
      ),
    [metrics, pps]
  )
}

/**
 * Scroll a newly added clip into view. Adding a clip selects it, so a selected
 * clip that was not in the previous list has just arrived. It may not be drawn
 * anywhere yet, so the offsets come from its place on the timeline rather than
 * from an element. Draws nothing: keeping the selection out of the timeline
 * body is what stops a plain click re-rendering every lane.
 */
function ClipReveal({
  scrollRef,
  topPx,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>
  /** The ruler, and the subtitle lane when it shows, above the first lane. */
  topPx: number
}) {
  const { store } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const selectedClipId = useEditorSelector((state) => state.selectedClipId)
  const knownClipIds = React.useRef<Set<string> | null>(null)

  React.useEffect(() => {
    const ids = new Set<string>()
    let selectedClip: EditorClip | null = null
    let selectedTrackIndex = -1
    for (let trackIndex = 0; trackIndex < tracks.length; trackIndex += 1) {
      for (const clip of tracks[trackIndex].clips) {
        ids.add(clip.id)
        if (clip.id === selectedClipId) {
          selectedClip = clip
          selectedTrackIndex = trackIndex
        }
      }
    }
    const known = knownClipIds.current
    knownClipIds.current = ids
    // The first pass has nothing to compare against, so nothing counts as new.
    if (!known || !selectedClipId || known.has(selectedClipId)) return
    const scroll = scrollRef.current
    if (!scroll || !selectedClip) return
    scroll.scrollTo(
      scrollToRevealClip({
        clip: selectedClip,
        trackIndex: selectedTrackIndex,
        pxPerSecond: store.getSnapshot().state.pxPerSecond,
        scrollLeft: scroll.scrollLeft,
        scrollTop: scroll.scrollTop,
        viewportWidth: scroll.clientWidth,
        viewportHeight: scroll.clientHeight,
        gutterPx: GUTTER,
        rulerPx: topPx,
        rowHeightPx: ROW_H,
      })
    )
  }, [scrollRef, selectedClipId, store, topPx, tracks])

  return null
}

/**
 * The Clip preview's band on the ruler (clip-preview.md): a wash over the
 * preview at the start, a line along its foot, and "Preview 0:00 to 0:15"
 * once there is room for the words. Nothing shows with no preview.
 */
/** The preview's band is wide enough to carry its words. */
function previewLabelled(endMs: number, pps: number) {
  return endMs > 0 && msToPx(endMs, pps) >= PREVIEW_LABEL_MIN_PX
}
const PREVIEW_LABEL_MIN_PX = 120

/**
 * The Clip preview's band on the ruler, "Preview 0:00 to 0:15"
 * (`workspace/docs/clip-preview.md`). Its words take the place of the
 * ruler's own second labels under it, so the two never print over each other.
 */
function PreviewBand({ pps, endMs }: { pps: number; endMs: number }) {
  if (!endMs) return null
  const width = msToPx(endMs, pps)
  const label = `Preview 0:00 to ${formatClock(endMs)}`
  return (
    <div
      aria-label={label}
      role="img"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        bottom: 0,
        width,
        background: "var(--acc-soft)",
        borderBottom: "2px solid var(--acc)",
        pointerEvents: "none",
      }}
    >
      {previewLabelled(endMs, pps) ? (
        <span
          aria-hidden
          style={{
            position: "absolute",
            right: 6,
            top: 5,
            fontSize: 9.5,
            fontWeight: 500,
            color: "var(--acc)",
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>
      ) : null}
    </div>
  )
}

function RulerTicks({
  pps,
  durationMs,
  range,
  labelsFromPx = 0,
}: {
  pps: number
  durationMs: number
  range: TimelineWindow
  /** Second labels before this point are left out: the preview's band speaks for them. */
  labelsFromPx?: number
}) {
  const labelStep = rulerLabelStep(pps)
  return (
    <>
      {visibleTickSeconds(range, durationMs, labelStep).map((second) => {
        const left = msToPx(second * 1000, pps)
        return (
          <React.Fragment key={second}>
            <div
              style={{
                position: "absolute",
                bottom: 5,
                left,
                width: 1,
                height: 4,
                background: "var(--line2)",
              }}
            />
            {left + 5 < labelsFromPx ? null : (
              <span
                style={{
                  position: "absolute",
                  top: 5,
                  // "0s" clears the playhead's handle, which reaches 12px past the start and sits there
                  // whenever a video opens; the other marks sit 5px after their tick (polish batch 15).
                  left: left + (second === 0 ? 14 : 5),
                  fontSize: 9.5,
                  color: "var(--mut)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {rulerLabel(second)}
              </span>
            )}
          </React.Fragment>
        )
      })}
    </>
  )
}

function TimelineRow({
  track,
  name,
  index,
  range,
  readOnly,
  onLaneDown,
  onLaneMove,
  onLaneUp,
  onLaneCancel,
}: {
  track: EditorTrack
  /** The lane's name, numbered when another lane has the same kind (trackNames). */
  name: string
  index: number
  range: TimelineWindow
  /** No grip, mute or delete: only a muted lane's icon, to show it was. */
  readOnly: boolean
  // A press on the lane's empty space: a box, or a click that moves the
  // playhead (laneDown in StudioTimeline).
  onLaneDown: (event: React.PointerEvent) => void
  onLaneMove: (event: React.PointerEvent) => void
  onLaneUp: (event: React.PointerEvent) => void
  onLaneCancel: (event: React.PointerEvent) => void
}) {
  const { store, dispatch } = useEditorRuntime()
  const kind = trackKind(track)
  const accent = ACCENTS[kind]
  const rowRef = React.useRef<HTMLDivElement>(null)
  const reorder = React.useRef<{ startY: number; rowDelta: number } | null>(null)

  function gripDown(event: React.PointerEvent) {
    if (event.button !== 0) return
    event.stopPropagation()
    reorder.current = { startY: event.clientY, rowDelta: 0 }
    try {
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    } catch {
      /* capture is best effort */
    }
  }
  // Lift the whole lane and let it follow the pointer; the new order is
  // committed on release.
  function gripMove(event: React.PointerEvent) {
    const active = reorder.current
    const row = rowRef.current
    if (!active || !row) return
    const dy = event.clientY - active.startY
    active.rowDelta = clampRowDelta(
      dy,
      index,
      store.getSnapshot().state.tracks.length
    )
    row.style.transform = `translateY(${dy}px)`
    row.style.position = "relative"
    row.style.zIndex = "35"
    row.style.opacity = "0.9"
  }
  function gripUp(event: React.PointerEvent) {
    const active = reorder.current
    reorder.current = null
    const row = rowRef.current
    if (row) {
      row.style.transform = ""
      row.style.position = ""
      row.style.zIndex = ""
      row.style.opacity = ""
    }
    if (!active) return
    try {
      ;(event.currentTarget as HTMLElement).releasePointerCapture(
        event.pointerId
      )
    } catch {
      /* noop */
    }
    if (active.rowDelta !== 0) {
      dispatch({
        type: "MOVE_TRACK",
        trackId: track.id,
        toIndex: index + active.rowDelta,
      })
    }
  }

  return (
    <div ref={rowRef} style={{ display: "flex", height: ROW_H }}>
      <div
        style={{
          width: GUTTER,
          flex: "none",
          display: "flex",
          alignItems: "center",
          gap: 2,
          padding: "0 6px",
          background: "var(--panel)",
          position: "sticky",
          left: 0,
          zIndex: 2,
        }}
      >
        {/* The Ads lane always stays on top, so it has no grip to move it. */}
        {readOnly || track.ads ? null : (
          <Hint label="Drag to reorder track">
            <span
              onPointerDown={gripDown}
              onPointerMove={gripMove}
              onPointerUp={gripUp}
              style={{
                ...gutterCell,
                color: "var(--mut)",
                cursor: "grab",
                touchAction: "none",
              }}
            >
              <GripVertical size={13} />
            </span>
          </Hint>
        )}
        <Hint label={name}>
          <span
            style={{ ...gutterCell, color: accent }}
          >
            {trackIcon(kind)}
          </span>
        </Hint>
        {readOnly ? (
          track.muted ? (
            <span
              role="img"
              aria-label="Muted track"
              style={{ ...gutterCell, color: "var(--mut)" }}
            >
              <VolumeX size={13} />
            </span>
          ) : null
        ) : (
          <>
            <Hint label={track.muted ? "Unmute this track" : "Mute this track"}>
              <button
                type="button"
                className="st-hovbg"
                onClick={() =>
                  dispatch({ type: "TOGGLE_TRACK_MUTE", trackId: track.id })
                }
                style={gutterIconBtn}
                aria-label={track.muted ? "Unmute this track" : "Mute this track"}
              >
                {track.muted ? (
                  <VolumeX size={13} />
                ) : kind === "audio" ? (
                  <Volume2 size={13} />
                ) : (
                  <Eye size={13} />
                )}
              </button>
            </Hint>
            {track.ads ? (
              <Hint label={track.locked ? "Unlock the ads" : "Lock the ads"}>
                <button
                  type="button"
                  className="st-hovbg"
                  onClick={() =>
                    dispatch({ type: "TOGGLE_TRACK_LOCK", trackId: track.id })
                  }
                  style={{
                    ...gutterIconBtn,
                    color: track.locked ? "var(--ink)" : "var(--mut)",
                  }}
                  aria-label={track.locked ? "Unlock the ads" : "Lock the ads"}
                  aria-pressed={!!track.locked}
                >
                  {track.locked ? <Lock size={13} /> : <LockOpen size={13} />}
                </button>
              </Hint>
            ) : null}
            <Hint label="Delete this track">
              <button
                type="button"
                className="st-hovbg"
                onClick={() => dispatch({ type: "DELETE_TRACK", trackId: track.id })}
                style={gutterIconBtn}
                aria-label="Delete this track"
              >
                <Trash2 size={13} />
              </button>
            </Hint>
          </>
        )}
      </div>

      <div
        data-track-lane
        data-track-id={track.id}
        onPointerDown={onLaneDown}
        onPointerMove={onLaneMove}
        onPointerUp={onLaneUp}
        onPointerCancel={onLaneCancel}
        onLostPointerCapture={onLaneCancel}
        style={{ position: "relative", flex: 1, background: "transparent" }}
      >
        {/* Only the clips near the scroll window are drawn. A seam still reads
            the clip before it from the whole lane, which may be off screen. */}
        {visibleClips(track.clips, range).map(({ clip, index: clipIndex }) => {
          const transition = resolveIncomingTransition(
            clip,
            clipIndex > 0 ? track.clips[clipIndex - 1] : null
          )
          return (
            <React.Fragment key={clip.id}>
              <ClipChip
                clip={clip}
                trackIndex={index}
                accent={accent}
                trackMuted={track.muted}
                trackLocked={!!track.locked}
                readOnly={readOnly}
              />
              {transition ? (
                <SeamBadge clip={clip} transition={transition} />
              ) : null}
            </React.Fragment>
          )
        })}
      </div>
    </div>
  )
}

const gutterIconBtn: React.CSSProperties = {
  color: "var(--mut)",
  cursor: "pointer",
  padding: 5,
  borderRadius: 6,
  display: "inline-grid",
  placeItems: "center",
  background: "transparent",
  border: "none",
}

// The two icons that are not buttons share the button footprint, so all four
// cells in the gutter keep an even rhythm.
const gutterCell: React.CSSProperties = {
  display: "grid",
  placeItems: "center",
  padding: 5,
  flex: "none",
}

// Kept from re-rendering: a scroll that widens the drawn range re-renders every
// lane, and only the chips just entering it have anything new to draw.
const ClipChip = React.memo(function ClipChip({
  clip,
  trackIndex,
  accent,
  trackMuted,
  trackLocked,
  readOnly,
}: {
  clip: EditorClip
  trackIndex: number
  accent: string
  trackMuted: boolean
  /** A locked lane's clips can be picked but not dragged, trimmed or cut. */
  trackLocked: boolean
  readOnly: boolean
}) {
  const selected = useEditorSelector((state) =>
    state.selectedClipIds.includes(clip.id)
  )
  const pps = useEditorSelector((state) => state.pxPerSecond)
  const cutMode = useEditorSelector((state) => state.cutMode)
  const { store, dispatch, clock } = useEditorRuntime()
  const snapGuide = React.useContext(SnapGuideContext)
  const clipElements = React.useContext(ClipElementsContext)
  const ref = React.useRef<HTMLDivElement>(null)
  // The length in the chip's corner, which a trim updates as it goes.
  const lengthRef = React.useRef<HTMLSpanElement>(null)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!clipElements || !element) return
    clipElements.set(clip.id, element)
    return () => {
      if (clipElements.get(clip.id) === element) clipElements.delete(clip.id)
    }
  }, [clipElements, clip.id])

  // Real frames along a video clip, sampled across the part of the file this
  // clip uses. Until they arrive the flat placeholder shows through, marked
  // with why when the worker is still making them or gave up.
  const [frames, setFrames] = React.useState<FilmstripFrame[]>([])
  const [stripState, setStripState] = React.useState<
    "waiting" | "building" | "failed"
  >("waiting")
  // Bumped when a failed strip is put back in the queue, to start waiting again.
  const [stripRequeues, setStripRequeues] = React.useState(0)
  // The file, and the stretch of it this strip covers. Pulled out of the clip
  // here so the effect below only reruns when one of them really changes; the
  // clip object itself is new on every drag.
  const { kind, mediaId, trimStartMs } = clip
  const sourceSpan = sourceSpanMs(clip)
  // How many frames fit along the clip as drawn: one every 48 pixels, so an
  // hour-long clip zoomed in shows every frame its strip holds.
  const frameRoom = Math.max(1, Math.round(msToPx(clip.durationMs, pps) / FRAME_CELL_PX))
  React.useEffect(() => {
    if (kind !== "video" || !mediaId) return
    const controller = new AbortController()
    getVideoFilmstrip(
      mediaId,
      { startMs: trimStartMs, durationMs: sourceSpan },
      controller.signal,
      () => {
        if (!controller.signal.aborted) setStripState("building")
      },
      frameRoom
    )
      .then((loaded) => {
        if (controller.signal.aborted) return
        setFrames(loaded)
        setStripState("waiting")
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && error instanceof FilmstripFailedError) {
          setStripState("failed")
        }
      })
    return () => {
      controller.abort()
    }
  }, [kind, mediaId, trimStartMs, sourceSpan, stripRequeues, frameRoom])

  React.useEffect(() => {
    if (stripState !== "failed" || !mediaId) return
    return onFilmstripRequeued(mediaId, () => {
      setStripState("waiting")
      setStripRequeues((count) => count + 1)
    })
  }, [stripState, mediaId])

  // The real shape of the sound along an audio or video clip. Until it
  // arrives an audio clip keeps the made-up pattern below, and the swap
  // happens in one paint. A video clip draws nothing until then.
  const [waveform, setWaveform] = React.useState<Waveform | null>(null)
  React.useEffect(() => {
    if ((kind !== "audio" && kind !== "video") || !mediaId) return
    let cancelled = false
    getWaveform(mediaId)
      .then((loaded) => {
        if (!cancelled) setWaveform(loaded)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [kind, mediaId])

  const drag = React.useRef<null | {
    mode: "move" | "trim-start" | "trim-end"
    startX: number
    startY: number
    moved: boolean
    origin: { startMs: number; durationMs: number; trimStartMs: number }
    // The snap candidates are frozen when the drag starts: the clips they come
    // from cannot move mid-drag, and rebuilding them on every pointer move is
    // the one thing that would make a long timeline stutter.
    snap: SnapIndex
    // Set when the clip pressed is one of several picked: the whole group
    // moves (planGroupMove), and each chip's own style is kept to put back.
    group: null | {
      clipIds: string[]
      styles: Map<HTMLDivElement, GroupChipStyle>
    }
    // Where the playhead was when a trim began. The picture follows the edge
    // being trimmed, and the playhead goes back here on letting go.
    scrubFromMs: number | null
    /** Stops listening for the Escape that puts the clip back (editor-keys.md). */
    stopEscape: () => void
  }>(null)

  // A chip can be dropped mid-drag when the zoom or the lane width changes
  // under the pointer. Its handlers go with it, so nothing would ever take the
  // guide back down — do it here.
  React.useEffect(
    () => () => {
      if (!drag.current) return
      // The other picked chips are still on screen, parked where the drag
      // left them.
      if (drag.current.group) restoreGroupChips(drag.current.group.styles)
      drag.current.stopEscape()
      if (drag.current.scrubFromMs !== null) clock.endScrub(drag.current.scrubFromMs)
      drag.current = null
      snapGuide?.hide()
    },
    [clock, snapGuide]
  )

  // The cleaned copy of this clip's sound, while the worker makes it.
  const cleanClips = React.useMemo(
    () => [{ kind, mediaId, voiceClean: clip.voiceClean, wind: clip.wind }],
    [kind, mediaId, clip.voiceClean, clip.wind]
  )
  const cleanStates = useCleanSounds(cleanClips)
  const recipe = soundRecipe(clip)
  const cleanState = mediaId && recipe ? cleanStates.get(cleanSoundKey(mediaId, recipe)) : undefined
  // A music clip's beats, drawn as ticks along it.
  const beats = useMusicBeats(kind === "audio" && mediaId && !clip.cover ? [mediaId] : NO_MEDIA)
  const clipBeats = mediaId ? beats.get(mediaId) : undefined

  // The clip's sound is off: its own switch, its lane's, or its volume at 0.
  const silent = trackMuted || !!clip.muted || clip.volume === 0
  const left = msToPx(clip.startMs, pps)
  const width = Math.max(6, msToPx(clip.durationMs, pps))
  const showDuration = width > 76
  const showLabel = width > 34
  const framesNote =
    kind === "video" && frames.length === 0 && width > 60
      ? stripState === "building"
        ? "Getting frames ready"
        : stripState === "failed"
          ? "Frames failed, retry in Media"
          : null
      : null
  // The frames come first: a clip with neither shows the one note it has.
  const cleanNote =
    width > 60 && cleanState
      ? cleanState.status === "preparing"
        ? "Cleaning the voice"
        : cleanState.status === "failed"
          ? "Cleaning failed, retry on the right"
          : null
      : null
  // Split at scene changes being read for this clip (scene-splits.md) says so above all else.
  const findingScenes = useFindingScenes(clip.id)
  const scenesNote = findingScenes && width > 60 ? "Finding scene changes" : null
  const stripNote = scenesNote ?? framesNote ?? cleanNote
  const noteBusy = scenesNote
    ? true
    : framesNote
      ? stripState === "building"
      : cleanState?.status === "preparing"

  // The fill: video and pictures get a tinted block, audio a waveform, text a
  // card with a coloured edge.
  let fill: React.CSSProperties
  let overlay: React.CSSProperties | null = null
  let labelColor: string
  if (clip.kind === "video" || clip.kind === "image") {
    fill = {
      position: "absolute",
      inset: 0,
      background:
        clip.kind === "image" && clip.url
          ? `center/cover no-repeat url("${clip.url}")`
          : `linear-gradient(135deg, color-mix(in oklch, ${accent}, black 34%), color-mix(in oklch, ${accent}, black 12%))`,
    }
    overlay = {
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      background:
        "linear-gradient(180deg,rgba(255,255,255,.16),transparent 42%)",
    }
    labelColor = "#fff"
  } else if (clip.kind === "audio") {
    fill = {
      position: "absolute",
      inset: 0,
      background: `color-mix(in oklch, ${accent}, var(--clip-fill-mix) 82%)`,
    }
    overlay = waveform
      ? null
      : {
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: waveformDataUrl(AUDIO_WAVE_COLOR),
          backgroundSize: "auto 56%",
          backgroundRepeat: "repeat-x",
          backgroundPosition: "left center",
          opacity: 0.85,
        }
    labelColor = `color-mix(in oklch, ${accent}, var(--clip-label-mix) 42%)`
  } else {
    fill = {
      position: "absolute",
      inset: 0,
      background: `color-mix(in oklch, ${accent}, var(--clip-fill-mix) 80%)`,
    }
    overlay = {
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      borderLeft: `3px solid ${accent}`,
      boxShadow: "inset 0 1px 0 var(--clip-bevel)",
    }
    labelColor = `color-mix(in oklch, ${accent}, var(--clip-label-mix) 50%)`
  }

  // The way into a drag, for the body of the clip and for the two trim grips.
  // A plain handler rather than one built during render, so the ref is only
  // ever written inside the event.
  function begin(
    mode: "move" | "trim-start" | "trim-end",
    event: React.PointerEvent
  ) {
    if (event.button !== 0) return
    event.stopPropagation()
    if (trackLocked) {
      dispatch({ type: "SELECT_CLIP", clipId: clip.id })
      return
    }
    // With the cut tool on, a click on the body splits instead of dragging.
    if (cutMode && mode === "move") {
      const rect = ref.current!.getBoundingClientRect()
      dispatch({
        type: "SPLIT_CLIP",
        clipId: clip.id,
        atMs: clip.startMs + pxToMs(event.clientX - rect.left, pps),
      })
      return
    }
    // Shift or Cmd adds the clip to the group, or takes it out, and does not
    // start a drag.
    if (mode === "move" && (event.shiftKey || event.metaKey || event.ctrlKey)) {
      dispatch({ type: "SELECT_CLIP", clipId: clip.id, additive: true })
      return
    }
    // Pressing one of several picked clips keeps the picks, and a drag moves
    // them all (timeline-box-select.md). A press that never moves picks this
    // clip alone, on letting go.
    const { tracks, selectedClipIds } = store.getSnapshot().state
    const grouped =
      mode === "move" && selectedClipIds.length > 1 && selectedClipIds.includes(clip.id)
    const groupIds = new Set(grouped ? selectedClipIds : [])
    // The group's own edges and beats are nothing to snap to.
    const snapTracks = grouped
      ? tracks.map((track) => ({
          ...track,
          clips: track.clips.filter((candidate) => !groupIds.has(candidate.id)),
        }))
      : tracks
    if (!grouped) dispatch({ type: "SELECT_CLIP", clipId: clip.id })
    drag.current = {
      mode,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      origin: {
        startMs: clip.startMs,
        durationMs: clip.durationMs,
        trimStartMs: clip.trimStartMs,
      },
      snap: buildSnapIndex({
        tracks: snapTracks,
        excludeClipId: clip.id,
        // The start of the project, the playhead and the music's beats are
        // worth landing on too.
        extraMs: [0, clock.getTime(), ...beatTimesOnTimeline(snapTracks, clip.id)],
      }),
      group: grouped ? { clipIds: selectedClipIds, styles: new Map() } : null,
      scrubFromMs: null,
      stopEscape: () => window.removeEventListener("keydown", onEscape, true),
    }
    // Escape mid-drag puts the clip back and saves nothing. Caught before the
    // editor's own Escape, which would let go of the picked clips too.
    function onEscape(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== "Escape") return
      keyEvent.preventDefault()
      keyEvent.stopPropagation()
      onCancel()
    }
    window.addEventListener("keydown", onEscape, true)
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  // One place turns a pointer position into the edit it means, so the chip
  // being watched and the value saved on release can never disagree. Holding
  // Alt sets the threshold to zero, which makes every candidate miss.
  function resolveDrag(
    active: NonNullable<typeof drag.current>,
    event: React.PointerEvent
  ) {
    const deltaMs = pxToMs(event.clientX - active.startX, pps)
    const thresholdMs = event.altKey ? 0 : snapThresholdMs(pps)

    if (active.mode === "move") {
      const rows = Math.round((event.clientY - active.startY) / ROW_H)
      const toIndex = trackIndex + rows
      const snapped = snapClipMove({
        candidates: candidatesForTrack(active.snap, toIndex),
        startMs: Math.max(0, active.origin.startMs + deltaMs),
        durationMs: active.origin.durationMs,
        thresholdMs,
      })
      return {
        kind: "move" as const,
        rows,
        toIndex,
        startMs: snapped.ms,
        guideMs: snapped.guideMs,
      }
    }

    const candidates = candidatesForTrack(active.snap, trackIndex)
    const speed = clipSpeed(clip)
    if (active.mode === "trim-start") {
      const snapped = snapEdge({
        candidates,
        valueMs: active.origin.startMs + deltaMs,
        thresholdMs,
      })
      // Dragging the left edge back walks into the file, and the file has a
      // beginning: at 2x every millisecond of timeline costs two of recording,
      // so the edge stops twice as soon.
      const earliestMs =
        active.origin.startMs - active.origin.trimStartMs / speed
      const startMs = Math.min(
        active.origin.startMs + active.origin.durationMs - MIN_CLIP_MS,
        Math.max(0, earliestMs, snapped.ms)
      )
      const delta = startMs - active.origin.startMs
      return {
        kind: "trim-start" as const,
        startMs,
        durationMs: active.origin.durationMs - delta,
        trimStartMs: Math.max(0, active.origin.trimStartMs + delta * speed),
        // A snap the clamp then overrode is no longer on the line, so the
        // guide has to go with it.
        guideMs: startMs === snapped.ms ? snapped.guideMs : null,
      }
    }

    const snapped = snapEdge({
      candidates,
      valueMs: active.origin.startMs + active.origin.durationMs + deltaMs,
      thresholdMs,
    })
    const wanted = snapped.ms - active.origin.startMs
    // What is left of the file after the trim, in timeline room. A still has
    // no end to run past, and a looped clip starts its file again
    // (clip-loop.md), so only timed media played once is capped.
    const longestMs =
      clip.sourceDurationMs && clip.kind !== "image" && !clip.loop
        ? (clip.sourceDurationMs - active.origin.trimStartMs) / speed
        : Number.POSITIVE_INFINITY
    const durationMs = Math.max(MIN_CLIP_MS, Math.min(wanted, longestMs))
    return {
      kind: "trim-end" as const,
      durationMs,
      guideMs: durationMs === wanted ? snapped.guideMs : null,
    }
  }

  function paintGuide(guideMs: number | null) {
    if (guideMs === null) snapGuide?.hide()
    else snapGuide?.show(GUTTER + msToPx(guideMs, pps))
  }

  // Where the picked group would land for this pointer position: the clip
  // under the pointer snaps, and the rest keep their distance from it.
  function planGroup(
    active: NonNullable<typeof drag.current>,
    next: { startMs: number; rows: number }
  ) {
    return planGroupMove(
      store.getSnapshot().state.tracks,
      active.group!.clipIds,
      next.startMs - active.origin.startMs,
      next.rows
    )
  }

  // Each picked chip drawn where it would land. When the group cannot land,
  // the outlines turn dashed in the warning colour and the pointer says no,
  // so it is not told by colour alone.
  function paintGroup(
    active: NonNullable<typeof drag.current>,
    plan: ReturnType<typeof planGroupMove>
  ) {
    const group = active.group!
    const ids = new Set(group.clipIds)
    for (const track of store.getSnapshot().state.tracks) {
      for (const member of track.clips) {
        const element = ids.has(member.id) ? clipElements?.get(member.id) : undefined
        if (!element) continue
        if (!group.styles.has(element)) {
          const saved = {} as GroupChipStyle
          for (const key of GROUP_CHIP_KEYS) saved[key] = element.style[key]
          group.styles.set(element, saved)
        }
        element.style.left = `${msToPx(member.startMs + plan.deltaMs, pps)}px`
        element.style.transform = `translateY(${plan.deltaLanes * ROW_H}px)`
        element.style.zIndex = "6"
        element.style.outline = plan.fits ? "" : "2px dashed var(--warn)"
        element.style.outlineOffset = plan.fits ? "" : "1px"
        element.style.cursor = plan.fits ? "grabbing" : "not-allowed"
      }
    }
  }

  function onMove(event: React.PointerEvent) {
    const active = drag.current
    const element = ref.current
    if (!active || !element) return
    if (
      !active.moved &&
      Math.hypot(event.clientX - active.startX, event.clientY - active.startY) <
        4
    ) {
      return
    }
    active.moved = true
    const next = resolveDrag(active, event)
    if (next.kind === "move" && active.group) {
      const plan = planGroup(active, next)
      paintGroup(active, plan)
      // A snap the clamp at 0:00 overrode is no longer on the line.
      paintGuide(
        plan.deltaMs === next.startMs - active.origin.startMs ? next.guideMs : null
      )
      return
    }
    if (next.kind === "move") {
      element.style.left = `${msToPx(next.startMs, pps)}px`
      element.style.transform = `translateY(${next.rows * ROW_H}px)`
      element.style.zIndex = "6"
    } else {
      if (next.kind === "trim-start") element.style.left = `${msToPx(next.startMs, pps)}px`
      element.style.width = `${Math.max(6, msToPx(next.durationMs, pps))}px`
      // The length counts as the edge moves (Polish/14 Part 15).
      if (lengthRef.current) lengthRef.current.textContent = formatClipLength(next.durationMs)
      // The picture shows the frame at the edge being trimmed: the first one
      // kept, or the last (Polish/14 Part 14).
      const edgeMs =
        next.kind === "trim-start"
          ? next.startMs
          : active.origin.startMs + Math.max(0, next.durationMs - FRAME_MS)
      if (active.scrubFromMs === null) {
        active.scrubFromMs = clock.getTime()
        clock.beginScrub(edgeMs)
      } else {
        clock.updateScrub(edgeMs)
      }
    }
    paintGuide(next.guideMs)
  }

  // Put the chip back where the store says it is, and take the guide down. An
  // edit that changes the clip re-renders over these styles; one the store
  // refuses (a move with no room, a trim clamped to the same length) renders
  // nothing at all, and without this the chip would stay where it was dragged.
  function resetDragStyles(active: NonNullable<typeof drag.current>) {
    const element = ref.current
    active.stopEscape()
    if (active.group) restoreGroupChips(active.group.styles)
    else if (element) {
      element.style.transform = ""
      element.style.zIndex = ""
      element.style.left = `${left}px`
      element.style.width = `${width}px`
    }
    if (lengthRef.current) lengthRef.current.textContent = formatClipLength(clip.durationMs)
    // The playhead goes back to where it was before the trim.
    if (active.scrubFromMs !== null) clock.endScrub(active.scrubFromMs)
    snapGuide?.hide()
  }

  function onUp(event: React.PointerEvent) {
    const active = drag.current
    drag.current = null
    if (!active) return
    try {
      ;(event.currentTarget as HTMLElement).releasePointerCapture(
        event.pointerId
      )
    } catch {
      /* noop */
    }
    resetDragStyles(active)
    if (active.group && !active.moved) {
      dispatch({ type: "SELECT_CLIP", clipId: clip.id })
      return
    }
    if (!active.moved) return
    const next = resolveDrag(active, event)
    if (next.kind === "move" && active.group) {
      // The store clamps and checks the move as the preview did, and leaves
      // everything where it was when the group cannot land. Then it says why
      // (Polish/10 Part 12), unless the group was let go where it started.
      const plan = planGroup(active, next)
      if (!plan.fits && plan.why && (plan.deltaMs !== 0 || plan.deltaLanes !== 0)) showErrorToast(plan.why)
      dispatch({
        type: "MOVE_CLIPS",
        clipIds: active.group.clipIds,
        deltaMs: next.startMs - active.origin.startMs,
        deltaLanes: next.rows,
      })
    } else if (next.kind === "move") {
      const tracks = store.getSnapshot().state.tracks
      const toIndex = Math.min(Math.max(next.toIndex, 0), tracks.length - 1)
      dispatch({
        type: "MOVE_CLIP",
        clipId: clip.id,
        toTrackId: tracks[toIndex].id,
        startMs: next.startMs,
        // Footage dragged along its lane closes the hole it leaves (close-gaps.md).
        ripple: true,
      })
    } else if (next.kind === "trim-start") {
      dispatch({
        type: "UPDATE_CLIP",
        clipId: clip.id,
        patch: {
          startMs: next.startMs,
          durationMs: next.durationMs,
          trimStartMs: next.trimStartMs,
        },
        ripple: true,
      })
    } else {
      dispatch({
        type: "UPDATE_CLIP",
        clipId: clip.id,
        patch: { durationMs: next.durationMs },
        ripple: true,
      })
    }
  }

  // A cancelled pointer — a system gesture, the tab losing it — must not leave
  // the chip parked where it was dragged with the guide still lit.
  function onCancel() {
    const active = drag.current
    if (!active) return
    drag.current = null
    resetDragStyles(active)
  }

  const grip: React.CSSProperties = {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    width: 8,
    height: "60%",
    zIndex: 4,
    cursor: "col-resize",
    display: selected ? "grid" : "none",
    placeItems: "center",
  }
  const gripBar: React.CSSProperties = {
    width: 3,
    height: "62%",
    borderRadius: 3,
    background:
      clip.kind === "video" || clip.kind === "image"
        ? "rgba(255,255,255,.85)"
        : "rgba(0,0,0,.28)",
  }

  const chip = (
    <div
      ref={ref}
      data-clip
      className="group/clip"
      onPointerDown={(event) => begin("move", event)}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      style={{
        position: "absolute",
        top: 6,
        bottom: 6,
        left,
        width,
        borderRadius: clip.kind === "text" ? 5 : 8,
        overflow: "hidden",
        // A Shift-click to add a clip to the group would otherwise highlight
        // the names between the two clicks as text, and Cmd+C would copy those
        // words instead of the clips.
        userSelect: "none",
        cursor: cutMode ? CUT_CURSOR : "grab",
        boxShadow: selected
          ? "0 0 0 2px var(--acc),0 8px 18px -6px color-mix(in oklch,var(--acc),transparent 50%)"
          : "var(--sh-sm)",
        border: selected ? "1px solid transparent" : "1px solid rgba(0,0,0,.1)",
        zIndex: selected ? 4 : 1,
        transition: "box-shadow .12s",
        touchAction: "none",
      }}
    >
      <div style={fill} />
      {clip.kind === "video" && frames.length > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            pointerEvents: "none",
          }}
        >
          {frames.map((frame) => (
            <div
              key={frame.index}
              style={{
                flex: 1,
                height: "100%",
                ...filmstripFrameStyle(
                  frame,
                  width / frames.length / (ROW_H - 12)
                ),
              }}
            />
          ))}
        </div>
      ) : null}
      {clip.kind === "audio" && waveform?.path ? (
        <svg
          aria-hidden
          viewBox={`0 0 ${waveform.pointCount} 2`}
          preserveAspectRatio="none"
          style={{
            position: "absolute",
            top: "22%",
            height: "56%",
            ...waveformPlacement(
              waveform,
              { trimStartMs: clip.trimStartMs, speed: clipSpeed(clip) },
              pps
            ),
            pointerEvents: "none",
            opacity: 0.85,
          }}
        >
          <path d={waveform.path} fill={AUDIO_WAVE_COLOR} />
        </svg>
      ) : null}
      {clip.kind === "video" && waveform?.path ? (
        // A thin strip along the bottom third, over the frames, on a dark
        // band so it reads over any picture. Faded when the clip's sound is
        // off, so a muted clip still shows where its words are.
        <div
          data-clip-waveform
          data-muted={silent || undefined}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: "33%",
            overflow: "hidden",
            pointerEvents: "none",
            background: "rgba(0,0,0,.38)",
            opacity: silent ? 0.4 : 1,
          }}
        >
          <svg
            aria-hidden
            viewBox={`0 0 ${waveform.pointCount} 2`}
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              top: "8%",
              height: "84%",
              ...waveformPlacement(
                waveform,
                { trimStartMs: clip.trimStartMs, speed: clipSpeed(clip) },
                pps
              ),
            }}
          >
            <path d={waveform.path} fill={VIDEO_WAVE_COLOR} />
          </svg>
        </div>
      ) : null}
      {clipBeats ? (
        // The music's beats, as faint ticks a dragged edge snaps to.
        <svg
          aria-hidden
          data-clip-beats={clipBeats.length}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            overflow: "hidden",
          }}
        >
          <path
            d={beatTicksPath(clip, clipBeats, pps)}
            stroke="currentColor"
            strokeWidth={1}
            opacity={0.45}
            style={{ color: labelColor }}
          />
        </svg>
      ) : null}
      {kind === "video" ? (
        <PunchInBands clip={clip} pps={pps} readOnly={readOnly || trackLocked} />
      ) : null}
      {overlay ? <div style={overlay} /> : null}
      <ClipFadeHandles
        clip={clip}
        pps={pps}
        widthPx={width}
        selected={selected}
        editable={!readOnly && !trackLocked && !cutMode}
      />
      {showLabel ? (
        <ClipName
          style={{
            position: "absolute",
            left: clip.kind === "text" ? 10 : 8,
            top: 6,
            right: 8,
            fontSize: 10.5,
            fontWeight: 600,
            color: labelColor,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            zIndex: 3,
            textShadow:
              clip.kind === "video" || clip.kind === "image"
                ? "0 1px 3px rgba(0,0,0,.6)"
                : undefined,
          }}
          name={clipLabel(clip)}
        />
      ) : null}
      {stripNote ? (
        <Hint label={stripNote}>
          <span
            role="status"
            style={{
              position: "absolute",
              left: 8,
              right: showDuration ? 44 : 8,
              bottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 9,
              fontWeight: 600,
              color: "#fff",
              whiteSpace: "nowrap",
              overflow: "hidden",
              zIndex: 3,
              pointerEvents: "none",
              textShadow: "0 1px 3px rgba(0,0,0,.6)",
            }}
          >
            {noteBusy ? (
              <Loader2
                aria-hidden
                className="shrink-0 motion-safe:animate-spin"
                size={10}
              />
            ) : null}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {stripNote}
            </span>
          </span>
        </Hint>
      ) : null}
      {showDuration ? (
        <span
          ref={lengthRef}
          style={{
            position: "absolute",
            right: 6,
            bottom: 5,
            fontSize: 8.5,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            padding: "1px 5px",
            borderRadius: 5,
            zIndex: 3,
            background:
              clip.kind === "video" || clip.kind === "image"
                ? "rgba(0,0,0,.4)"
                : "var(--clip-badge-bg)",
            color:
              clip.kind === "video" || clip.kind === "image"
                ? "#fff"
                : labelColor,
          }}
        >
          {formatClipLength(clip.durationMs)}
        </span>
      ) : null}
      <div
        style={{ ...grip, left: 1 }}
        onPointerDown={(event) => begin("trim-start", event)}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
      >
        <span style={gripBar} />
      </div>
      <div
        style={{ ...grip, right: 1 }}
        onPointerDown={(event) => begin("trim-end", event)}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
      >
        <span style={gripBar} />
      </div>
      {clip.kind === "image" || clip.kind === "video" ? (
        <StillMarker
          clipId={clip.id}
          roomy={width > 110}
          again={clip.kind === "video"}
        />
      ) : null}
    </div>
  )
  // A picture can be made to move, anything the AI made can be made again,
  // and a picture or video can have a spot blurred, from the right-click
  // menu (remake-clips.tsx).
  return (
    <ClipContextMenu clip={clip} readOnly={readOnly}>
      {chip}
    </ClipContextMenu>
  )
})

// A small diamond straddling the seam between two clips, marking a blend.
// Clicking it selects the incoming clip, so the inspector shows the controls.
// It is drawn in the lane rather than inside the clip, which clips its own
// overflow, so it can sit exactly on the boundary.
function SeamBadge({
  clip,
  transition,
}: {
  clip: EditorClip
  transition: ClipTransition
}) {
  const pps = useEditorSelector((state) => state.pxPerSecond)
  const selected = useEditorSelector(
    (state) => state.selectedClipId === clip.id
  )
  const { dispatch } = useEditorRuntime()
  // While the clip is selected the inspector owns the blend and the clip shows
  // its trim grips — one of which sits on this seam — so the badge steps aside.
  if (selected) return null
  const label =
    TRANSITION_OPTIONS.find((option) => option.id === transition.kind)?.label ??
    "Transition"
  const seconds = (transition.durationMs / 1000).toFixed(1)
  return (
    <Hint label={`${label} · ${seconds}s`}>
      <button
        type="button"
        aria-label={`${label} transition, ${seconds} seconds`}
        onPointerDown={(event) => {
          event.stopPropagation()
          dispatch({ type: "SELECT_CLIP", clipId: clip.id })
        }}
        style={{
          position: "absolute",
          left: msToPx(clip.startMs, pps),
          top: "50%",
          width: 13,
          height: 13,
          padding: 0,
          border: "1.5px solid var(--panel)",
          borderRadius: 4,
          background: "var(--acc)",
          transform: "translate(-50%,-50%) rotate(45deg)",
          cursor: "pointer",
          zIndex: 5,
          boxShadow: "var(--sh-sm)",
        }}
      />
    </Hint>
  )
}

/**
 * The stretches marked with I and O (review-list.md): a shaded band down the
 * lanes from where each starts to where it ends, never a pin (Tyler's rule in
 * timeline-markers.md). One being marked runs from its I to the playhead,
 * moved straight from the clock as the playhead is. Presses go through to the
 * lanes under it.
 */
function MarkBands({ clock, pps }: { clock: PlaybackClock; pps: number }) {
  const marks = useEditorSelector((state) => state.marks)
  const openAt = useEditorSelector((state) => state.markStartMs)
  const openRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (openAt === null) return
    function paint() {
      const box = openRef.current
      if (!box) return
      const now = clock.getTime()
      const from = Math.min(openAt!, now)
      box.style.left = `${GUTTER + msToPx(from, pps)}px`
      box.style.width = `${Math.max(1, msToPx(Math.abs(now - openAt!), pps))}px`
    }
    paint()
    return clock.subscribe(paint)
  }, [clock, openAt, pps])
  const band: React.CSSProperties = {
    position: "absolute",
    top: 0,
    bottom: 0,
    background: "color-mix(in oklch, var(--destructive), transparent 88%)",
    borderLeft: "1px solid color-mix(in oklch, var(--destructive), transparent 50%)",
    borderRight: "1px solid color-mix(in oklch, var(--destructive), transparent 50%)",
    pointerEvents: "none",
    zIndex: 4,
  }
  return (
    <>
      {marks.map((mark) => (
        <div
          key={mark.id}
          data-review-mark={mark.id}
          aria-hidden
          style={{ ...band, left: GUTTER + msToPx(mark.startMs, pps), width: Math.max(1, msToPx(mark.endMs - mark.startMs, pps)) }}
        />
      ))}
      {openAt !== null ? <div ref={openRef} data-review-mark="open" aria-hidden style={{ ...band, borderStyle: "dashed" }} /> : null}
    </>
  )
}

// The playhead, moved straight from the clock so the timeline never re-renders
// per frame. Its head and its whole line drag it (Tyler, 20 Dec 2026: "drag by
// hovering at anywhere on the playhead").
function ClockPlayhead({ clock, pps }: { clock: PlaybackClock; pps: number }) {
  const cutMode = useEditorSelector((state) => state.cutMode)
  const lineRef = React.useRef<HTMLDivElement>(null)
  const knobRef = React.useRef<HTMLDivElement>(null)
  const stripRef = React.useRef<HTMLDivElement>(null)
  const labelRef = React.useRef<HTMLSpanElement>(null)
  // `grabPx` is how far from the line it was pressed, kept so a press alone never moves it.
  const dragging = React.useRef<{ pointerId: number; lastMs: number; grabPx: number } | null>(
    null
  )

  // The label sits right of the head, or left of it near the right edge of
  // what is in view, so it never runs off the timeline.
  const paintLabel = React.useCallback(
    (x: number) => {
      const label = labelRef.current
      const scroll = knobRef.current?.parentElement?.parentElement
      if (!label || !scroll || !dragging.current) return
      label.textContent = formatClockWithFrame(clock.getTime(), FRAMES_PER_SECOND)
      const width = label.offsetWidth
      const rightEdge = scroll.scrollLeft + scroll.clientWidth - 4
      label.style.left = `${x + 12 + width > rightEdge ? x - 12 - width : x + 12}px`
      // Beside the ruler, which stays put while the lanes scroll up and down.
      label.style.top = `${scroll.scrollTop}px`
    },
    [clock]
  )

  React.useEffect(() => {
    function paint() {
      const x = GUTTER + msToPx(clock.getTime(), pps)
      if (lineRef.current) lineRef.current.style.left = `${x}px`
      if (knobRef.current) knobRef.current.style.left = `${x - 10}px`
      const strip = stripRef.current
      if (strip) {
        strip.style.left = `${x + 1 - PLAYHEAD_GRAB_PX / 2}px`
        // Scrolled behind the track names, it lets their buttons be pressed.
        // Never mid-drag, which hiding it would end.
        if (!dragging.current) {
          strip.style.display = scroll && x < scroll.scrollLeft + GUTTER ? "none" : "block"
        }
      }
      paintLabel(x)
    }
    const scroll = knobRef.current?.parentElement?.parentElement
    paint()
    scroll?.addEventListener("scroll", paint, { passive: true })
    const unsubscribe = clock.subscribe(paint)
    return () => {
      scroll?.removeEventListener("scroll", paint)
      unsubscribe()
    }
  }, [clock, cutMode, paintLabel, pps])

  function showLabel(shown: boolean) {
    if (!labelRef.current) return
    labelRef.current.style.display = shown ? "block" : "none"
    if (shown) paintLabel(GUTTER + msToPx(clock.getTime(), pps))
  }

  function down(event: React.PointerEvent) {
    if (event.button !== 0) return
    event.stopPropagation()
    const timeMs = clock.getTime()
    dragging.current = {
      pointerId: event.pointerId,
      lastMs: timeMs,
      grabPx: event.clientX - originX() - msToPx(timeMs, pps),
    }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    clock.beginScrub(timeMs)
    showLabel(true)
  }
  // Where 0:00 is on screen.
  function originX() {
    return (knobRef.current?.parentElement?.getBoundingClientRect().left ?? 0) + GUTTER
  }
  function timeAtPointer(clientX: number, grabPx: number) {
    return Math.max(0, pxToMs(clientX - grabPx - originX(), pps))
  }
  function move(event: React.PointerEvent) {
    const active = dragging.current
    if (!active || active.pointerId !== event.pointerId) return
    active.lastMs = timeAtPointer(event.clientX, active.grabPx)
    clock.updateScrub(active.lastMs)
  }
  function up(event: React.PointerEvent) {
    const active = dragging.current
    if (!active || active.pointerId !== event.pointerId) return
    active.lastMs = timeAtPointer(event.clientX, active.grabPx)
    dragging.current = null
    showLabel(false)
    clock.endScrub(active.lastMs)
    try {
      ;(event.currentTarget as HTMLElement).releasePointerCapture(
        event.pointerId
      )
    } catch {
      /* noop */
    }
  }
  function cancel(event: React.PointerEvent) {
    const active = dragging.current
    if (!active || active.pointerId !== event.pointerId) return
    dragging.current = null
    showLabel(false)
    clock.endScrub(active.lastMs)
  }

  const drag = {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
  }

  return (
    <>
      <div
        ref={lineRef}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: GUTTER,
          width: 2,
          background: "var(--coral)",
          zIndex: 8,
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            position: "absolute",
            top: -2,
            left: -8,
            width: 18,
            height: 20,
            background: "var(--coral)",
            borderRadius: 5,
            clipPath: "polygon(0 0,100% 0,100% 65%,50% 100%,0 65%)",
            boxShadow: "0 2px 5px rgba(0,0,0,.35)",
          }}
        />
      </div>
      {/* The whole line drags too. Over the clips, a picked one included, and under the transition diamonds.
          Gone with the cut tool on, when the playhead follows the pointer and would take every cut's press. */}
      {cutMode ? null : (
        <div
          ref={stripRef}
          data-playhead-line
          {...drag}
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            width: PLAYHEAD_GRAB_PX,
            zIndex: 4,
            cursor: "grab",
            touchAction: "none",
          }}
        />
      )}
      {/* No tooltip: "Drag playhead" said what the shape already does (Polish/14 Part 31). */}
      <div
        ref={knobRef}
        {...drag}
        style={{
          position: "absolute",
          top: -3,
          left: GUTTER - 10,
          width: 22,
          height: 24,
          zIndex: 9,
          cursor: "grab",
          touchAction: "none",
        }}
      />
      {/* The time beside the head while it is dragged (Polish/14 Part 13). */}
      <span
        ref={labelRef}
        aria-hidden
        style={{
          position: "absolute",
          top: 0,
          display: "none",
          padding: "1px 6px",
          borderRadius: 5,
          background: "var(--coral)",
          color: "#fff",
          fontSize: 10.5,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          zIndex: 9,
          pointerEvents: "none",
        }}
      />
    </>
  )
}

function TimelineToolbar({ fit }: { fit: () => void }) {
  const pps = useEditorSelector((state) => state.pxPerSecond)
  const canUndo = useEditorSelector((state) => state.past.length > 0)
  const canRedo = useEditorSelector((state) => state.future.length > 0)
  const cutMode = useEditorSelector((state) => state.cutMode)
  const selectedClipIds = useEditorSelector((state) => state.selectedClipIds)
  const { dispatch } = useEditorRuntime()
  const { copy, paste } = useClipClipboard()

  function setZoom(value: number) {
    dispatch({
      type: "SET_ZOOM",
      pxPerSecond: clampZoom(value),
    })
  }

  return (
    <DashboardCardTitleHeader
      className="@container/timeline"
      icon={<LayersIcon className="size-4" />}
      // The shot the playhead is over follows the title on its line, which it sat over the picture's top left
      // until 5 Dec 2026 (`studio-stage.tsx`). On a phone the icon stands alone, as the header buttons do, and
      // the words are only read out: cut, they read "T…" (Polish/07 Part 24).
      title={
        <span className="@max-xl/timeline:sr-only">
          Timeline
          <CurrentScene />
        </span>
      }
      action={
        // On a phone the buttons wrap, Zoom out, Zoom in and Fit on a line of their own, so every one is on
        // screen: in one line that scrolled sideways, Zoom in and Fit were past the edge at 390 (Tyler, 19 Dec
        // 2026, picking "Zoom is easy to find on a phone"). 3.5rem leaves the header's icon and gap their room.
        <div className="flex items-center gap-1 @max-xl/timeline:max-w-[calc(100cqw-3.5rem)] @max-xl/timeline:flex-wrap @max-xl/timeline:justify-end">
          <ToolbarButton
            label="Undo"
            keys={{ shown: "⌘Z", spoken: "Meta+Z" }}
            disabled={!canUndo}
            onClick={() => dispatch({ type: "UNDO" })}
          >
            <Undo2 size={16} />
          </ToolbarButton>
          <ToolbarButton
            label="Redo"
            keys={{ shown: "⇧⌘Z", spoken: "Shift+Meta+Z" }}
            disabled={!canRedo}
            onClick={() => dispatch({ type: "REDO" })}
          >
            <Redo2 size={16} />
          </ToolbarButton>
          <span className="mx-1 h-5 w-px bg-foreground/10" aria-hidden />
          <ToolbarButton
            label="Split with the cut tool"
            pressed={cutMode}
            onClick={() => dispatch({ type: "SET_CUT_MODE", on: !cutMode })}
          >
            <Scissors size={16} />
          </ToolbarButton>
          <ToolbarButton
            label="Delete the selected clips"
            keys={{ shown: "⌫", spoken: "Delete" }}
            disabled={selectedClipIds.length === 0}
            onClick={() =>
              dispatch({ type: "DELETE_CLIPS", clipIds: selectedClipIds })
            }
          >
            <Trash2 size={16} />
          </ToolbarButton>
          <ToolbarButton label="Copy the selected clips" keys={{ shown: "⌘C", spoken: "Meta+C" }} onClick={copy}>
            <Copy size={16} />
          </ToolbarButton>
          <ToolbarButton label="Paste clips at the playhead" keys={{ shown: "⌘V", spoken: "Meta+V" }} onClick={paste}>
            <ClipboardPaste size={16} />
          </ToolbarButton>
          <ToolbarButton
            label="Add a track"
            onClick={() => dispatch({ type: "ADD_TRACK" })}
          >
            <Plus size={16} />
          </ToolbarButton>
          <span className="mx-1 h-5 w-px bg-foreground/10 @max-xl/timeline:h-0 @max-xl/timeline:w-full" aria-hidden />
          <ToolbarButton label="Zoom out" onClick={() => setZoom(pps / ZOOM_STEP)}>
            <ZoomOut size={16} />
          </ToolbarButton>
          {/* Not on a phone (a header under 36rem), where it pushed Zoom out past the screen at 390; Zoom in,
              Zoom out and Fit still zoom there (polish batch 15). */}
          <Slider
            className="mx-1 w-26 @max-xl/timeline:hidden"
            min={Math.log(ZOOM_MIN)}
            max={Math.log(ZOOM_MAX)}
            step={0.01}
            value={[Math.log(clampZoom(pps))]}
            onValueChange={([value]) => setZoom(Math.exp(value))}
            aria-label="Zoom"
          />
          <ToolbarButton label="Zoom in" onClick={() => setZoom(pps * ZOOM_STEP)}>
            <ZoomIn size={16} />
          </ToolbarButton>
          <ToolbarButton label="Fit the whole project" onClick={fit}>
            <Maximize2 size={16} />
          </ToolbarButton>
        </div>
      }
    />
  )
}

/**
 * One button on the timeline's toolbar. They are icons only, so the name is
 * what a screen reader reads and what the tooltip says — one prop, so the two
 * cannot drift apart.
 */
function ToolbarButton({
  label,
  keys,
  disabled,
  pressed,
  onClick,
  children,
}: {
  label: string
  /** The key that does the same, as the tooltip shows it and a screen reader is told it. */
  keys?: { shown: string; spoken: string }
  disabled?: boolean
  pressed?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Hint label={label} keys={keys?.shown} disabled={disabled}>
      <button
        type="button"
        className="st-hovbg"
        aria-label={label}
        aria-keyshortcuts={keys?.spoken}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={onClick}
        style={{
          ...iconBtn,
          background: pressed ? "var(--acc-soft)" : "transparent",
          color: pressed ? "var(--acc)" : "var(--ink2)",
          opacity: disabled ? 0.4 : 1,
          cursor: disabled ? "default" : "pointer",
        }}
      >
        {children}
      </button>
    </Hint>
  )
}
