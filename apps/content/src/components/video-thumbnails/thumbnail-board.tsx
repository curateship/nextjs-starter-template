import * as React from "react"
import { HighlighterIcon, ImageIcon, Loader2Icon, Redo2Icon, RotateCwIcon, ScanEyeIcon, Undo2Icon } from "lucide-react"

import { Hint } from "@/components/video-assets/hint"
import { Button } from "@/components/ui/button"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Slider } from "@/components/ui/slider"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import {
  ShapesLayer,
  ThumbnailLayerView,
} from "@/components/video-thumbnails/thumbnail-layer"
import { useDeletePicked, useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { uploadMedia, getMediaErrorMessage } from "@/lib/api/media/media"
import { useRememberedChoice } from "@/lib/remembered-choice"
import type { SnapGap, SnapLine } from "@/lib/video/carousel-snap"
import { letterSpacingOf, lineHeightOf } from "@/lib/video/carousel-text"
import {
  arrowEnds,
  keepOnBoard,
  nudgeLayers,
  pasteLayers,
  resizeFromCorner,
  snapCornerResize,
  snapGroupMove,
  tiltToward,
  withArrowEnd,
  type Box,
} from "@/lib/video/thumbnail-board-moves"
import { requireTextFont } from "@/lib/video/text-fonts"
import { resizedWordsBox } from "@/lib/video/thumbnail-words-box"
import {
  carryMarks,
  fullPictureLayer,
  THUMBNAIL_LAYER_MAX,
  THUMBNAIL_SIZES,
  toggleAccentRange,
  topZ,
  type ThumbnailDesign,
  type ThumbnailLayer,
  type ThumbnailText,
} from "@/lib/video/thumbnails"
import { COVERED_SPOTS_CHOICES, COVERED_SPOTS_KEY, YOUTUBE_COVERED_SPOTS } from "@/lib/video/youtube-covered"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * The Thumbnail board (thumbnails.md): the open thumbnail at the biggest size
 * that fits, its layers picked, dragged and resized by hand. It is the middle
 * of the Thumbnail editor, with the play bar under it while the thumbnail is
 * for a video, where the frame "This frame" takes is found.
 */
export function ThumbnailBoard() {
  const { list, loadError, open, design, busy, reload, video } = useThumbnails()

  if (loadError) {
    return (
      <BoardMessage>
        <p className="text-sm text-muted-foreground">{loadError}</p>
        <Button type="button" variant="outline" onClick={reload}>
          <RotateCwIcon />
          Try again
        </Button>
      </BoardMessage>
    )
  }
  if (!list) {
    return (
      <BoardMessage>
        <LoadingRow label="Loading the thumbnails" />
      </BoardMessage>
    )
  }
  if (!open || !design) {
    return (
      <BoardMessage>
        <ImageIcon className="size-6 text-muted-foreground" />
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          {video
            ? `No thumbnail for ${video.name} yet. The + at the top of the Thumbnail panel makes one from the frame on the play bar.`
            : list.length
              ? "Pick a version on the left, or click the + at the top of the Thumbnail panel to make one."
              : "No thumbnail yet. The + at the top of the Thumbnail panel makes one."}
        </p>
      </BoardMessage>
    )
  }
  return <OpenBoard design={{ ...design, shape: open.shape }} busy={busy} />
}

/**
 * The open board, as big as fits both across and down, so with the preview
 * strip under it the whole board is still in view. How it looks on YouTube is
 * the Preview button in the editor's top bar (thumbnail-preview-button.tsx).
 */
function OpenBoard({
  design,
  busy,
}: {
  design: ThumbnailDesign
  busy: string | null
}) {
  const { saving, retrySave } = useThumbnails()
  const areaRef = React.useRef<HTMLDivElement>(null)
  // Measured here, outside the scroll area: its content never gets narrower
  // than the board inside it, so a board measured from in there grew with the
  // window and never shrank back.
  const [room, setRoom] = React.useState({ across: 0, down: 0 })
  React.useLayoutEffect(() => {
    const node = areaRef.current
    if (!node) return
    const measure = () => setRoom({ across: node.clientWidth, down: node.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={areaRef} className="flex min-h-0 flex-1 flex-col">
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-4 p-4">
        {/* The busy line's room (20px, and the 16px gap) is kept out of the board's height at all times, so a
            job starting never pushes the board or brings a scrollbar (Polish/13 Part 29). */}
        <Board design={design} maxWidth={Math.max(0, room.across - 32)} maxHeight={Math.max(120, room.down - 32 - BUSY_LINE_ROOM)} />
        <p role="status" className="flex min-h-5 items-center justify-center gap-2 text-sm text-muted-foreground">
          {busy ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              {busy}
            </>
          ) : saving === "stopped" ? (
            "Not saved."
          ) : saving === "error" ? (
            // The reason is in the error toast; the way back stays here, in view at every width.
            <>
              Not saved.
              <Button type="button" variant="link" size="xs" className="h-5 px-0" onClick={retrySave}>
                Try again
              </Button>
            </>
          ) : null}
        </p>
      </div>
    </ScrollArea>
    </div>
  )
}

/** The busy line's own height and the gap above it, in pixels. */
const BUSY_LINE_ROOM = 36

function BoardMessage({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-0 flex-1 place-content-center justify-items-center gap-3 p-6">{children}</div>
}

/**
 * A drag under way: every layer it carries with where each started, and
 * whether the pointer has moved yet. A press on one of several picked layers
 * that never moves narrows the pick to that one, the way design tools do.
 * "tilt" turns the one layer; "tail" and "tip" pull an arrow's end.
 */
type Drag = {
  layerId: string
  mode: "move" | "resize" | "tilt" | "tail" | "tip"
  startX: number
  startY: number
  starts: (Box & { id: string })[]
  moved: boolean
}

/** Layers copied with Cmd+C, kept for this tab, so they paste into another thumbnail too. */
let copiedLayers: ThumbnailLayer[] = []

const NO_GUIDES = { lines: [] as SnapLine[], gaps: [] as SnapGap[] }
/** Room above a layer, in screen pixels, that its turn dot and stem need. */
const TILT_DOT_ROOM_PX = 28

/**
 * Whether a key press is meant for a box being typed in, a control that uses the arrows or Backspace itself
 * (a slider, a tab, a choice, a closed Select), or a menu or window, rather than the board.
 */
function typingElsewhere(target: EventTarget | null) {
  const element = target as HTMLElement | null
  return Boolean(
    element &&
      (element.tagName === "INPUT" ||
        element.tagName === "TEXTAREA" ||
        element.tagName === "SELECT" ||
        element.isContentEditable ||
        element.closest(
          '[role="slider"], [role="tab"], [role="radio"], [role="spinbutton"], [role="combobox"], [role="dialog"], [role="alertdialog"], [role="menu"], [data-slot=popover-content], [data-slot=select-content]'
        ))
  )
}

function Board({ design, maxWidth, maxHeight }: { design: ThumbnailDesign; maxWidth: number; maxHeight: number }) {
  const { change, beginStep, endStep, cancelStep, undo, redo, selectedLayerIds, selectLayer, toggleLayer, setSelectedLayers, beforeAfter, setBeforeAfter, run } =
    useThumbnails()
  const deleteLayers = useDeletePicked()
  const boardRef = React.useRef<HTMLDivElement>(null)
  const dragRef = React.useRef<Drag | null>(null)
  // The words layer being typed into on the board, after a double-click.
  const [editingId, setEditingId] = React.useState<string | null>(null)
  // The words box being typed in, read by Yellow under the board.
  const wordsBoxRef = React.useRef<HTMLTextAreaElement | null>(null)
  // The lines a dragged layer snapped to, shown while it is held (Snap lines).
  const [guides, setGuides] = React.useState(NO_GUIDES)
  const [covered, setCovered] = useRememberedChoice(COVERED_SPOTS_KEY, "on", COVERED_SPOTS_CHOICES)
  const frame = THUMBNAIL_SIZES[design.shape]

  // As big as fits across and down, and never wider than 960.
  const width = Math.max(
    0,
    Math.min(maxWidth, 960, (maxHeight * frame.width) / frame.height)
  )
  const scale = width / frame.width
  const sorted = [...design.layers].filter((layer) => !layer.hidden).sort((a, b) => a.zIndex - b.zIndex)

  /** A drag's every move: shown and saved, but the drag as a whole is the one undo step. */
  function moveLayers(patches: Map<string, Partial<ThumbnailLayer>>) {
    change(
      (current) => ({
        ...current,
        layers: current.layers.map((layer) => {
          const patch = patches.get(layer.id)
          return patch ? ({ ...layer, ...patch } as ThumbnailLayer) : layer
        }),
      }),
      { transient: true }
    )
  }

  function down(event: React.PointerEvent, layer: ThumbnailLayer, mode: Drag["mode"]) {
    if (event.button !== 0) return
    event.stopPropagation()
    // A press inside the words being typed places the cursor, as in any box.
    if (layer.id === editingId) return
    event.preventDefault()
    // Shift-click adds the layer to the pick, or takes it off.
    if (mode === "move" && event.shiftKey) {
      toggleLayer(layer.id)
      return
    }
    // Pressing one of several picked layers drags them all together.
    const group =
      mode === "move" && selectedLayerIds.length > 1 && selectedLayerIds.includes(layer.id)
        ? selectedLayerIds
        : [layer.id]
    if (group.length === 1) selectLayer(layer.id)
    const starts = design.layers
      .filter((one) => group.includes(one.id) && !one.locked)
      .map((one) => ({ id: one.id, x: one.x, y: one.y, width: one.width, height: one.height }))
    dragRef.current = {
      layerId: layer.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      starts,
      moved: false,
    }
    beginStep()
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  function move(event: React.PointerEvent) {
    const drag = dragRef.current
    const rect = boardRef.current?.getBoundingClientRect()
    if (!drag || !rect?.width || !drag.starts.length) return
    const dx = (event.clientX - drag.startX) / rect.width
    const dy = (event.clientY - drag.startY) / rect.height
    if (!drag.moved && Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY) < 3) return
    drag.moved = true
    const layer = design.layers.find((one) => one.id === drag.layerId)
    const patches = new Map<string, Partial<ThumbnailLayer>>()
    if (drag.mode === "move") {
      const moving = new Set(drag.starts.map((start) => start.id))
      // Holding Cmd (or Ctrl) drags without snapping. Locked and hidden layers are not snapped to.
      const snapped = snapGroupMove({
        starts: drag.starts,
        dx,
        dy,
        others: design.layers.filter((one) => !moving.has(one.id) && !one.hidden && !one.locked),
        boardPx: { width: rect.width, height: rect.height },
        free: event.metaKey || event.ctrlKey,
      })
      for (const start of drag.starts) {
        patches.set(start.id, keepOnBoard({ ...start, x: start.x + snapped.shiftX, y: start.y + snapped.shiftY }))
      }
      setGuides({ lines: snapped.lines, gaps: snapped.gaps })
    } else if (drag.mode === "resize" && layer) {
      const words = layer.type === "text"
      const resized = layer.rotation
        ? { box: resizeFromCorner(drag.starts[0], layer.rotation, dx, dy, frame), lines: [] }
        : snapCornerResize({
            start: drag.starts[0],
            dx,
            dy: words ? 0 : dy,
            others: design.layers.filter((one) => one.id !== layer.id && !one.hidden && !one.locked),
            boardPx: { width: rect.width, height: rect.height },
            free: event.metaKey || event.ctrlKey,
          })
      if (words) {
        // The hand sets how wide words run before they wrap; their height follows them (thumbnail-words-box.ts).
        const start = drag.starts[0]
        patches.set(layer.id, {
          ...resizedWordsBox(start, { width: resized.box.width, height: start.height }, frame, layer.rotation),
          sizing: "own",
        })
        setGuides({ lines: resized.lines.filter((line) => line.axis === "x"), gaps: [] })
      } else {
        patches.set(layer.id, resized.box)
        setGuides({ lines: resized.lines, gaps: [] })
      }
    } else if (drag.mode === "tilt" && layer) {
      const pointX = (event.clientX - rect.left) / rect.width
      const pointY = (event.clientY - rect.top) / rect.height
      const rotation = tiltToward(drag.starts[0], pointX, pointY, frame, event.shiftKey)
      patches.set(layer.id, { rotation: rotation || undefined })
    } else if ((drag.mode === "tail" || drag.mode === "tip") && layer?.type === "shape") {
      const pointX = (event.clientX - rect.left) / rect.width
      const pointY = (event.clientY - rect.top) / rect.height
      patches.set(layer.id, withArrowEnd(layer, drag.mode, pointX, pointY))
    }
    moveLayers(patches)
  }

  function up(event: React.PointerEvent) {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    setGuides(NO_GUIDES)
    endStep(drag.moved)
    ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
    // A plain click on one of several picked layers picks that one alone.
    if (!drag.moved && selectedLayerIds.length > 1) selectLayer(drag.layerId)
  }

  // The board's keys, wherever the keyboard is, as long as nobody is typing: Backspace or Delete takes every
  // picked layer off and Escape lets go of them (Tyler, 3 Nov 2026: clicking a layer never moves the keyboard
  // onto the board, so the board alone listening heard nothing). Cmd+Z and Cmd+Shift+Z undo and redo, the
  // arrow keys move the picked layers, Cmd+A picks them all, and Cmd+C, Cmd+V and Cmd+D copy, paste and
  // duplicate them.
  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      // Escape during a drag puts the board back and keeps the layer picked.
      if (event.key === "Escape" && dragRef.current) {
        event.preventDefault()
        dragRef.current = null
        setGuides(NO_GUIDES)
        cancelStep()
        return
      }
      // A control that already used the key (a slider's arrow) keeps it to itself, as in the carousel.
      if (event.defaultPrevented || typingElsewhere(event.target)) return
      const command = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (command && key === "z") {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
        return
      }
      if (command && key === "y") {
        event.preventDefault()
        redo()
        return
      }
      // Cmd+A picks every layer a click could pick: hidden and locked ones stay out (editor-keys.md). Cmd only, never
      // Control, as for every key added after Tyler's 19 Oct 2026 rule (carousel-slide-order.md).
      if (event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey && key === "a") {
        event.preventDefault()
        setSelectedLayers(design.layers.filter((layer) => !layer.hidden && !layer.locked).map((layer) => layer.id))
        return
      }
      if (command && key === "v" && copiedLayers.length) {
        event.preventDefault()
        paste(copiedLayers)
        return
      }
      if (!selectedLayerIds.length) return
      const picked = design.layers.filter((layer) => selectedLayerIds.includes(layer.id))
      if (command && key === "c") {
        // Left to the page when words on it are selected, so copying text still works.
        if (window.getSelection()?.toString()) return
        event.preventDefault()
        copiedLayers = picked
      } else if (command && key === "d") {
        event.preventDefault()
        paste(picked)
      } else if (event.key.startsWith("Arrow") && !command) {
        event.preventDefault()
        change((current) => ({ ...current, layers: nudgeLayers(current.layers, selectedLayerIds, event.key, event.shiftKey, frame) }))
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault()
        deleteLayers(selectedLayerIds)
      } else if (event.key === "Escape") {
        selectLayer(null)
      }
    }
    function paste(copies: ThumbnailLayer[]) {
      let added: string[] = []
      let skipped = 0
      change((current) => {
        const result = pasteLayers(current.layers, copies)
        added = result.addedIds
        skipped = result.skipped
        return { ...current, layers: result.layers }
      })
      if (skipped) showErrorToast(`A thumbnail holds up to ${THUMBNAIL_LAYER_MAX} layers.`)
      if (added.length) setSelectedLayers(added)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [cancelStep, change, deleteLayers, design.layers, frame, redo, selectLayer, selectedLayerIds, setSelectedLayers, undo])

  // A press anywhere outside the board lets go of every picked layer (Tyler,
  // 26 Nov 2026: "clicking outside the canvas unselect everything"). The
  // right panel, and the menus and windows that open from it, change the
  // picked layers, so a press there keeps them.
  React.useEffect(() => {
    if (!selectedLayerIds.length) return
    function onDown(event: PointerEvent) {
      const target = event.target as Element | null
      if (!target || boardRef.current?.contains(target)) return
      if (
        target.closest(
          '[data-screen-label="Inspector"], [data-thumbnail-keep-pick], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [data-slot=popover-content], [data-slot=select-content]'
        )
      ) {
        return
      }
      selectLayer(null)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [selectLayer, selectedLayerIds.length])

  // Pictures dropped on the board go to the library and onto the board.
  // Every drop is caught first, so a video or a PDF dropped here never opens in the tab (Part 13).
  const guest = useProjectGuest() !== null
  async function drop(event: React.DragEvent) {
    event.preventDefault()
    const dropped = [...event.dataTransfer.files]
    if (guest && dropped.length) {
      showErrorToast("Uploads need the owner's own sign-in.")
      return
    }
    const files = dropped.filter((file) => file.type.startsWith("image/"))
    if (!files.length) {
      if (dropped.length) showErrorToast("Only pictures go on a thumbnail.")
      return
    }
    if (design.layers.length + files.length > THUMBNAIL_LAYER_MAX) {
      showErrorToast(`A thumbnail holds up to ${THUMBNAIL_LAYER_MAX} layers.`)
      return
    }
    await run(files.length === 1 ? "Adding the picture…" : `Adding ${files.length} pictures…`, async () => {
      try {
        for (const file of files) {
          const media = await uploadMedia(file)
          change((current) => ({
            ...current,
            layers: [
              ...current.layers,
              { ...fullPictureLayer({ mediaId: media.id, url: media.url, name: media.original_name }, topZ(current.layers)), x: 0.1, y: 0.1, width: 0.5, height: 0.5, fit: "contain" },
            ],
          }))
        }
      } catch (error) {
        throw new Error(getMediaErrorMessage(error))
      }
    })
  }

  const onlyPicked = selectedLayerIds.length === 1 ? design.layers.find((layer) => layer.id === selectedLayerIds[0]) : undefined
  const arrow = onlyPicked?.type === "shape" && onlyPicked.shape === "arrow" && !onlyPicked.locked && !onlyPicked.hidden ? onlyPicked : null

  return (
    <div className="grid justify-items-center gap-2">
      <div
        ref={boardRef}
        role="application"
        aria-label="Thumbnail board"
        tabIndex={0}
        onPointerDown={(event) => {
          if (!event.shiftKey) selectLayer(null)
        }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => void drop(event)}
        // isolate: the layers, guides and covered spots stack inside the board, never over a popover.
        className="relative isolate touch-none overflow-hidden rounded-sm shadow-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ width, height: frame.height * scale, backgroundColor: design.backgroundColor }}
      >
        {sorted.map((layer) => {
          const picked = selectedLayerIds.includes(layer.id)
          return (
            <div
              key={layer.id}
              data-thumbnail-layer={layer.id}
              onPointerDown={(event) => down(event, layer, "move")}
              onDoubleClick={() => {
                if (layer.type !== "text" || layer.locked) return
                selectLayer(layer.id)
                setEditingId(layer.id)
              }}
              className={cn(
                "absolute",
                layer.id === editingId ? "cursor-text" : layer.locked ? "cursor-default" : "cursor-move",
                // Drawn after the words, whose own outline would cover it. A picked layer's frame is LayerFrame's.
                !picked && "after:pointer-events-none after:absolute after:inset-0 hover:after:outline-1 hover:after:outline-white/60"
              )}
              style={{
                left: `${layer.x * 100}%`,
                top: `${layer.y * 100}%`,
                width: `${layer.width * 100}%`,
                height: `${layer.height * 100}%`,
                zIndex: layer.zIndex,
                // A tilted layer's box turns with it, so its outline and dots sit on it (Tilt a layer).
                ...(layer.rotation ? { transform: `rotate(${layer.rotation}deg)` } : {}),
              }}
            >
              <ThumbnailLayerView layer={layer} shape={design.shape} scale={scale} filterKey={`board-${layer.id}`} />
              {layer.id === editingId && layer.type === "text" ? (
                <InlineWords layer={layer} scale={scale} boxRef={wordsBoxRef} onDone={() => setEditingId(null)} />
              ) : null}
              {beforeAfter?.layerId === layer.id && layer.type === "image" ? (
                <BoardCompare beforeUrl={beforeAfter.beforeUrl} fit={layer.fit} onDone={() => setBeforeAfter(null)} />
              ) : null}
            </div>
          )
        })}
        <ShapesLayer layers={design.layers} shape={design.shape} />
        {/* An arrow's two ends, each pulled anywhere on the board (Point an arrow anywhere). */}
        {arrow && arrow.type === "shape" ? <ArrowEndDots arrow={arrow} onPress={(event, end) => down(event, arrow, end)} /> : null}
        {covered === "on" ? <CoveredSpots shape={design.shape} boardHeightPx={frame.height * scale} /> : null}
        {sorted
          // An arrow picked alone shows its two end dots instead of its box.
          .filter((layer) => selectedLayerIds.includes(layer.id) && layer !== arrow)
          .map((layer) => (
            <LayerFrame
              key={layer.id}
              layer={layer}
              boardHeightPx={frame.height * scale}
              onPress={
                selectedLayerIds.length === 1 && !layer.locked && layer.id !== editingId ? (event, mode) => down(event, layer, mode) : undefined
              }
            />
          ))}
        <BoardGuides lines={guides.lines} gaps={guides.gaps} />
      </div>
      <BoardTools
        covered={covered === "on"}
        onCovered={(on) => setCovered(on ? "on" : "off")}
        onYellow={
          editingId
            ? () => {
                const box = wordsBoxRef.current
                if (!box) return
                const { selectionStart, selectionEnd } = box
                change((current) => ({
                  ...current,
                  layers: current.layers.map((one) =>
                    one.id === editingId && one.type === "text" ? toggleAccentRange(one, selectionStart, selectionEnd) : one
                  ),
                }))
              }
            : undefined
        }
      />
    </div>
  )
}

/**
 * A picked layer's blue frame, with its corner and turn dots when it is the
 * one picked. It lies over every layer, so neither the words' own outline nor
 * a layer above it hides part of it; presses go through all but the dots.
 */
function LayerFrame({
  layer,
  boardHeightPx,
  onPress,
}: {
  layer: ThumbnailLayer
  boardHeightPx: number
  /** None while several are picked, or the layer is locked or being typed into: then there are no dots. */
  onPress?: (event: React.PointerEvent, mode: "resize" | "tilt") => void
}) {
  // A layer at the board's top edge has the turn dot just inside, where the board does not cut it off.
  const dotAbove = layer.y * boardHeightPx >= TILT_DOT_ROOM_PX
  return (
    <div
      data-thumbnail-frame={layer.id}
      className="pointer-events-none absolute z-[1001] outline-2 outline-offset-0 outline-sky-400"
      style={{
        left: `${layer.x * 100}%`,
        top: `${layer.y * 100}%`,
        width: `${layer.width * 100}%`,
        height: `${layer.height * 100}%`,
        ...(layer.rotation ? { transform: `rotate(${layer.rotation}deg)` } : {}),
      }}
    >
      {onPress ? (
        <>
          <span
            role="presentation"
            data-thumbnail-handle="resize"
            onPointerDown={(event) => onPress(event, "resize")}
            className="pointer-events-auto absolute -right-1.5 -bottom-1.5 size-3 cursor-nwse-resize rounded-full border-2 border-white bg-sky-500"
          />
          {/* The turn dot above the middle; Shift keeps to steps of 15 degrees (Tilt a layer). */}
          {dotAbove ? <span aria-hidden className="absolute -top-5 left-1/2 h-5 w-px bg-sky-400" /> : null}
          <span
            role="presentation"
            data-thumbnail-handle="tilt"
            onPointerDown={(event) => onPress(event, "tilt")}
            className={cn(
              "pointer-events-auto absolute left-1/2 size-3 -translate-x-1/2 cursor-grab rounded-full border-2 border-sky-500 bg-white",
              dotAbove ? "-top-6" : "top-2"
            )}
          />
        </>
      ) : null}
    </div>
  )
}

/** A picked arrow's tail and tip dots, where its ends are on the board. */
function ArrowEndDots({
  arrow,
  onPress,
}: {
  arrow: Extract<ThumbnailLayer, { type: "shape" }>
  onPress: (event: React.PointerEvent, end: "tail" | "tip") => void
}) {
  const ends = arrowEnds(arrow)
  return (
    <>
      {(["tail", "tip"] as const).map((end) => (
        <span
          key={end}
          role="presentation"
          data-thumbnail-handle={end}
          onPointerDown={(event) => onPress(event, end)}
          className={cn(
            "absolute size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-white",
            end === "tip" ? "bg-sky-500" : "bg-sky-300"
          )}
          style={{ left: `${ends[end].x * 100}%`, top: `${ends[end].y * 100}%`, zIndex: 1001 }}
        />
      ))}
    </>
  )
}

/**
 * What YouTube draws over the picture, shaded on the board so words stay out
 * from under it (YouTube's covered spots; youtube-covered.ts). The video
 * length and the watched line are drawn as YouTube draws them, a dark time
 * badge and a red bar part way along, each with its name above it. Never in
 * the download, and presses go through it.
 */
function CoveredSpots({ shape, boardHeightPx }: { shape: ThumbnailDesign["shape"]; boardHeightPx: number }) {
  return (
    <div aria-hidden data-thumbnail-covered className="pointer-events-none absolute inset-0 z-[1000]">
      {YOUTUBE_COVERED_SPOTS[shape].map((spot) => {
        const place = { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.width * 100}%`, height: `${spot.height * 100}%` }
        if (spot.example === "length-badge") {
          // Where and how big YouTube's badge was on a 500 px search result: its right edge 98.5%
          // across, its bottom 97% down, and 7% of the thumbnail's height (words at 5%).
          const right = ((spot.x + spot.width - 0.985) / spot.width) * 100
          const bottom = ((spot.y + spot.height - 0.97) / spot.height) * 100
          return (
            <div key={spot.label} className="absolute" style={place}>
              <div className="absolute flex flex-col items-end gap-1" style={{ right: `${right}%`, bottom: `${bottom}%` }}>
                <span className="rounded-sm bg-black/70 px-1 text-[10px] leading-4 whitespace-nowrap text-white">{spot.label}</span>
                <span
                  className="rounded-[0.25em] bg-black/80 px-[0.3em] leading-[1.4] font-medium whitespace-nowrap text-white"
                  style={{ fontSize: `${Math.max(8, boardHeightPx * 0.05)}px` }}
                >
                  12:34
                </span>
              </div>
            </div>
          )
        }
        if (spot.example === "watched-bar") {
          return (
            <div key={spot.label} className="absolute" style={place}>
              <span className="absolute bottom-full left-1 mb-1 rounded-sm bg-black/70 px-1 text-[10px] leading-4 text-white">{spot.label}</span>
              {/* YouTube's grey track with the red part already watched. */}
              <div className="absolute inset-0 bg-white/35">
                <div className="h-full w-2/5 bg-[#ff0000]" />
              </div>
            </div>
          )
        }
        return (
          <div
            key={spot.label}
            className="absolute flex items-start justify-end overflow-hidden bg-black/45 ring-1 ring-white/50 ring-inset"
            style={place}
          >
            {spot.height > 0.05 ? <span className="truncate px-1 text-[10px] leading-4 text-white/90">{spot.label}</span> : null}
          </div>
        )
      })}
    </div>
  )
}

/**
 * The lines a dragged layer snapped to, across the whole board, and the equal
 * gaps it was spaced at, as on the carousel stage. Drawn in the accent colour
 * on purpose: they are a measuring overlay, not a dividing line.
 */
function BoardGuides({ lines, gaps }: { lines: SnapLine[]; gaps: SnapGap[] }) {
  if (!lines.length && !gaps.length) return null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[1002]">
      {lines.map((line) => (
        <div
          key={`${line.axis}-${line.at}`}
          data-snap-line={line.axis}
          className="absolute bg-[var(--acc)]"
          style={line.axis === "x" ? { left: `${line.at * 100}%`, top: 0, bottom: 0, width: 1 } : { top: `${line.at * 100}%`, left: 0, right: 0, height: 1 }}
        />
      ))}
      {gaps.map((gap, index) => (
        <div
          key={`${gap.axis}-${gap.from}-${index}`}
          data-snap-gap={gap.axis}
          className="absolute border-[var(--acc)]"
          style={
            gap.axis === "x"
              ? { left: `${gap.from * 100}%`, width: `${(gap.to - gap.from) * 100}%`, top: `${gap.cross * 100}%`, height: 0, borderTopWidth: 1, borderStyle: "dashed" }
              : { top: `${gap.from * 100}%`, height: `${(gap.to - gap.from) * 100}%`, left: `${gap.cross * 100}%`, width: 0, borderLeftWidth: 1, borderStyle: "dashed" }
          }
        />
      ))}
    </div>
  )
}

/**
 * Under the board: Undo and Redo (Cmd+Z and Cmd+Shift+Z), and the switch for
 * YouTube's covered spots, on until switched off and remembered in this browser.
 */
function BoardTools({
  covered,
  onCovered,
  onYellow,
}: {
  covered: boolean
  onCovered: (on: boolean) => void
  /** While words are typed into on the board: the picked words made yellow, or plain again. */
  onYellow?: () => void
}) {
  const { undo, redo, canUndo, canRedo } = useThumbnails()
  const coveredLabel = covered ? "Hide what YouTube covers" : "Show what YouTube covers"
  return (
    <div className="flex items-center gap-1" data-thumbnail-keep-pick>
      {/* Yellow keeps its place while nobody is typing, so the buttons beside it never shift (Part 15). */}
      {onYellow ? (
        <Hint label="Pick words in the box, then click to make them yellow, or plain again">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            data-thumbnail-yellow
            // Pressed without taking the keyboard from the words, so the picked words stay picked.
            onPointerDown={(event) => event.preventDefault()}
            onClick={onYellow}
          >
            <HighlighterIcon className="text-yellow-500" />
            Yellow
          </Button>
        </Hint>
      ) : (
        <Button type="button" size="sm" variant="secondary" className="invisible" aria-hidden tabIndex={-1}>
          <HighlighterIcon />
          Yellow
        </Button>
      )}
      <Hint label="Undo" keys="⌘Z">
        <Button type="button" variant="ghost" size="icon" aria-label="Undo" onClick={() => (canUndo ? undo() : showErrorToast("Nothing to undo yet."))}>
          <Undo2Icon />
        </Button>
      </Hint>
      <Hint label="Redo" keys="⇧⌘Z">
        <Button type="button" variant="ghost" size="icon" aria-label="Redo" onClick={() => (canRedo ? redo() : showErrorToast("Nothing to redo."))}>
          <Redo2Icon />
        </Button>
      </Hint>
      <Hint label={coveredLabel}>
        <Button
          type="button"
          variant={covered ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={covered}
          aria-label={coveredLabel}
          onClick={() => onCovered(!covered)}
        >
          <ScanEyeIcon />
          Covered spots
        </Button>
      </Hint>
    </div>
  )
}

/**
 * Typing straight into a words layer on the board (Tyler, 26 Nov 2026:
 * "double click on the text let me edit the text inline"). A box laid out
 * exactly as the words are, over them, with its own letters see-through and
 * only its cursor and selection showing, so what shows while typing is the
 * layer itself, every look on. Escape or a press anywhere else ends it.
 * Marked words keep their marks while the words around them change, and
 * Yellow under the board makes the picked words yellow, or plain again.
 */
function InlineWords({
  layer,
  scale,
  boxRef,
  onDone,
}: {
  layer: ThumbnailText
  scale: number
  /** The box typed in, for Yellow under the board to read which words are picked. */
  boxRef: React.MutableRefObject<HTMLTextAreaElement | null>
  onDone: () => void
}) {
  const { change } = useThumbnails()
  const ref = React.useRef<HTMLTextAreaElement>(null)
  const font = requireTextFont(layer.fontId)
  React.useEffect(() => {
    const box = ref.current
    if (!box) return
    box.focus()
    box.select()
  }, [])
  return (
    <textarea
      ref={(node) => {
        ref.current = node
        boxRef.current = node
      }}
      aria-label="Words"
      value={layer.text}
      maxLength={2_000}
      spellCheck={false}
      onPointerDown={(event) => event.stopPropagation()}
      onChange={(event) => {
        const text = event.target.value
        change((current) => ({
          ...current,
          layers: current.layers.map((one) =>
            // Yellow, bold and highlighted words keep their marks as the words around them change.
            one.id === layer.id && one.type === "text" ? { ...one, text, marks: carryMarks(one.text, text, one.marks) } : one
          ),
        }))
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          onDone()
        }
      }}
      onBlur={onDone}
      className="absolute inset-0 m-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none"
      style={{
        fontFamily: font.family,
        fontSize: layer.fontSize * scale,
        fontWeight: font.weight,
        lineHeight: lineHeightOf(layer),
        letterSpacing: `${letterSpacingOf(layer)}em`,
        textAlign: layer.align,
        whiteSpace: "pre-wrap",
        overflowWrap: "break-word",
        color: "transparent",
        caretColor: layer.color,
      }}
    />
  )
}

/**
 * The before and after slider on a board picture (picture-clean-up.md): the
 * old picture on the left of the line, the new one on the right.
 */
function BoardCompare({
  beforeUrl,
  fit,
  onDone,
}: {
  beforeUrl: string
  fit: "fill" | "cover" | "contain"
  onDone: () => void
}) {
  const [at, setAt] = React.useState(50)
  const ref = React.useRef<HTMLDivElement>(null)
  return (
    <div ref={ref} className="absolute inset-0" onPointerDown={(event) => event.stopPropagation()}>
      <img
        src={beforeUrl}
        alt="Before"
        draggable={false}
        className="absolute inset-0 h-full w-full"
        style={{ objectFit: fit === "contain" ? "contain" : "cover", clipPath: `inset(0 ${100 - at}% 0 0)` }}
      />
      <Slider
        min={0}
        max={100}
        value={[at]}
        aria-label="Before and after"
        onValueChange={([value]) => setAt(value)}
        className="absolute inset-x-2 bottom-10 w-auto"
      />
      <span className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `${at}%` }} />
      <Button type="button" size="sm" variant="secondary" className="absolute right-2 bottom-2" onClick={onDone}>
        Done
      </Button>
    </div>
  )
}
