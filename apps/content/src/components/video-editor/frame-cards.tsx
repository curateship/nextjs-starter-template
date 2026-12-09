import * as React from "react"
import {
  Maximize2Icon,
  LayoutPanelTopIcon,
  PictureInPicture2Icon,
  ScanIcon,
} from "lucide-react"
import { toast } from "sonner"

import { ColorField, FieldLabel, InspectorCard, SliderField } from "@/components/broadcasts/inspector-fields"
import { OptionCard } from "@/components/social/option-card"
import { Button } from "@/components/ui/button"
import { usePlatformInset } from "@/components/video-editor/caption-settings-context"
import { useEditorRuntime, useEditorSelector, type EditorClip } from "@/components/video-editor/editor-store"
import { FractionSliderField } from "@/components/video-editor/inspector-fraction-field"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { clipFit, storedClipFit, type ClipFit } from "@/lib/video/clip-frame-fit"
import {
  clipCornerShare,
  clipFrameBorder,
  clipFrameShape,
  DEFAULT_FRAME_BORDER,
  DEFAULT_FRAME_BORDER_COLOR,
  FRAME_SHAPE_LABELS,
  FRAME_SHAPES,
  MAX_CORNER_SHARE,
  MAX_FRAME_BORDER,
  MIN_CORNER_SHARE,
  MIN_FRAME_BORDER,
  squareInBox,
  type FrameShape,
} from "@/lib/video/clip-frame-shape"
import { CLIP_SCALE_STEP, clipBox, clipScale, isPlacedPicture, MIN_CLIP_SCALE } from "@/lib/video/clip-size"
import {
  currentVideoLayout,
  layoutPatches,
  MAX_PICTURE_IN_PICTURE_SCALE,
  resizesInPlayer,
  splitPartner,
  VIDEO_LAYOUTS,
  type VideoLayoutId,
} from "@/lib/video/video-layouts"

/**
 * A picture or video's place in the frame, as three cards (Tyler, 5 Dec 2026:
 * "The UX for the frame needs to be reworked. Its too confusing", then all
 * ten ideas picked; `workspace/docs/clip-frame-cards.md`):
 *
 * - **Layout**, always: four drawn tiles, the clip's current layout picked.
 * - **Fit**, for a full-frame clip: Show it all or Fill the frame.
 * - **Picture in picture**, for a clip smaller than the frame: Back to full
 *   frame, Size (not in a split), Shape and Border.
 *
 * A clip shows Fit or Picture in picture, never both, so nothing on screen
 * does nothing, and a shape or border can never shrink a full-frame clip.
 */
export function FrameCards({ clip }: { clip: EditorClip }) {
  if (clip.kind !== "video" && clip.kind !== "image") return null
  return (
    <>
      <LayoutCard clip={clip} />
      {isPlacedPicture(clip) ? <PictureInPictureCard clip={clip} /> : <FitCard clip={clip} />}
    </>
  )
}

/** One drawn choice: a small picture over its name, outlined in black when picked. */
function PictureTile({
  label,
  hint,
  picked,
  onPick,
  children,
}: {
  label: string
  hint?: string
  picked: boolean
  onPick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className={cn(
        "flex min-w-0 flex-col items-center gap-1.5 rounded-lg border bg-background px-1 py-2 text-center text-xs font-medium hover:bg-muted",
        picked && "border-foreground bg-muted ring-1 ring-foreground",
        focusRing
      )}
    >
      <span aria-hidden className="text-muted-foreground">
        {children}
      </span>
      <span className="break-words">{label}</span>
      {hint ? <span className="font-normal text-muted-foreground">{hint}</span> : null}
    </button>
  )
}

/** A tall frame, 26 by 44, with what fills it drawn inside. */
function FrameDrawing({ children }: { children?: React.ReactNode }) {
  return (
    <svg width="26" height="44" viewBox="0 0 26 44">
      <rect x="1" y="1" width="24" height="42" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {children}
    </svg>
  )
}

const LAYOUT_DRAWINGS: Record<VideoLayoutId, React.ReactNode> = {
  full: <rect x="2.5" y="2.5" width="21" height="39" rx="2" fill="currentColor" opacity="0.6" />,
  corner: <rect x="13" y="5" width="9" height="15" rx="1.5" fill="currentColor" opacity="0.6" />,
  stacked: <rect x="2.5" y="2.5" width="21" height="19.5" rx="1.5" fill="currentColor" opacity="0.6" />,
  "side-by-side": <rect x="2.5" y="2.5" width="10.5" height="39" rx="1.5" fill="currentColor" opacity="0.6" />,
}

function LayoutCard({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const inset = usePlatformInset()
  const current = currentVideoLayout(clip)

  // Pressed again, a tile puts the clip back as it sets it: a corner box that
  // was moved or resized goes back to 30% in the corner.
  function apply(layout: VideoLayoutId) {
    const split = layout === "stacked" || layout === "side-by-side"
    const partner = split ? splitPartner(tracks, clip.id) : null
    dispatch({ type: "UPDATE_CLIPS", patches: layoutPatches(layout, clip, partner, inset) })
    if (split && !partner) {
      toast("Only this clip moved. Put another clip on the track below to fill the other half.")
    }
  }

  return (
    <InspectorCard icon={<LayoutPanelTopIcon />} title="Layout">
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Layout">
        {VIDEO_LAYOUTS.map((layout) => (
          <PictureTile key={layout.id} label={layout.label} picked={current === layout.id} onPick={() => apply(layout.id)}>
            <FrameDrawing>{LAYOUT_DRAWINGS[layout.id]}</FrameDrawing>
          </PictureTile>
        ))}
      </div>
      {current === "stacked" || current === "side-by-side" ? (
        <p className="text-sm text-muted-foreground">The clip on the track below fills the other half.</p>
      ) : null}
    </InspectorCard>
  )
}

const FIT_TILES: { id: ClipFit; label: string; hint: string; drawing: React.ReactNode }[] = [
  {
    id: "contain",
    label: "Show it all",
    hint: "Black bars at the edges",
    drawing: (
      <svg width="28" height="46" viewBox="0 0 28 46">
        <rect x="1" y="1" width="26" height="44" rx="3" fill="currentColor" />
        <rect x="1" y="16" width="26" height="14" className="fill-background" opacity="0.75" />
      </svg>
    ),
  },
  {
    id: "cover",
    label: "Fill the frame",
    hint: "Crops the edges",
    drawing: (
      <svg width="28" height="46" viewBox="0 0 28 46">
        <rect x="1" y="1" width="26" height="44" rx="3" fill="currentColor" opacity="0.35" />
        <rect x="8" y="1" width="12" height="44" fill="currentColor" opacity="0.7" />
      </svg>
    ),
  },
]

/** A full-frame clip: whether the whole picture shows, or it fills the frame. */
function FitCard({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  const fit = clipFit(clip)
  return (
    <InspectorCard icon={<ScanIcon />} title="Fit">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="How this clip meets the frame">
        {FIT_TILES.map((tile) => (
          <PictureTile
            key={tile.id}
            label={tile.label}
            hint={tile.hint}
            picked={fit === tile.id}
            onPick={() => {
              if (fit !== tile.id) dispatch({ type: "UPDATE_CLIP", clipId: clip.id, patch: { fit: storedClipFit(tile.id) } })
            }}
          >
            {tile.drawing}
          </PictureTile>
        ))}
      </div>
      {fit === "cover" ? (
        // The crop slider went (Part 4): the picture drags in the player instead (editor-preview.tsx).
        <p className="text-sm text-muted-foreground">Drag the picture in the player to choose what shows.</p>
      ) : null}
    </InspectorCard>
  )
}

const SHAPE_DRAWINGS: Record<FrameShape, React.ReactNode> = {
  rectangle: <rect x="3" y="3" width="24" height="24" fill="currentColor" opacity="0.6" />,
  rounded: <rect x="3" y="3" width="24" height="24" rx="7" fill="currentColor" opacity="0.6" />,
  circle: <circle cx="15" cy="15" r="12" fill="currentColor" opacity="0.6" />,
}

/**
 * A clip smaller than the frame. It always fills its box (Tyler: "No, it
 * fills its box"), so a shape or border also sets it to fill, and neither
 * ever moves or shrinks it (Part 7).
 */
function PictureInPictureCard({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  const aspect = useEditorSelector((state) => state.aspect)
  const shape = clipFrameShape(clip)
  const border = clipFrameBorder(clip)

  function patch(next: Partial<EditorClip>, transient = false) {
    dispatch({ type: "UPDATE_CLIP", clipId: clip.id, patch: next, transient })
  }

  function pickShape(next: FrameShape) {
    if (next === shape) return
    // Leaving a circle gives the clip back the box its layout sets: its half
    // in a split, the frame's shape otherwise.
    const layout = currentVideoLayout(clip)
    const unsquare: Partial<EditorClip> =
      shape !== "circle"
        ? {}
        : layout === "stacked"
          ? { boxWidth: undefined }
          : layout === "side-by-side"
            ? { boxHeight: undefined }
            : { boxWidth: undefined, boxHeight: undefined }
    if (next === "rectangle") {
      patch({ ...unsquare, frameShape: undefined })
      return
    }
    if (next === "rounded") {
      patch({ ...unsquare, fit: "cover", frameShape: next })
      return
    }
    // A circle needs a square box: the biggest square its box holds, so a
    // circle in a split stays in its half and one in the corner keeps its size.
    const [across, down] = aspect.split(":").map(Number)
    patch({ fit: "cover", ...squareInBox(clipBox(clip), across / down), frameShape: next })
  }

  return (
    <InspectorCard icon={<PictureInPicture2Icon />} title="Picture in picture">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => dispatch({ type: "UPDATE_CLIPS", patches: layoutPatches("full", clip, null) })}
      >
        <Maximize2Icon />
        Back to full frame
      </Button>
      {resizesInPlayer(clip) ? (
        <FractionSliderField
          id="clip-scale"
          label="Size"
          value={clipScale(clip)}
          min={MIN_CLIP_SCALE}
          max={MAX_PICTURE_IN_PICTURE_SCALE}
          step={CLIP_SCALE_STEP}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={(scale, firstOfDrag) => patch({ scale }, !firstOfDrag)}
        />
      ) : null}
      <div className="grid gap-2.5">
        <FieldLabel>Shape</FieldLabel>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Shape">
          {FRAME_SHAPES.map((option) => (
            <PictureTile key={option} label={FRAME_SHAPE_LABELS[option]} picked={shape === option} onPick={() => pickShape(option)}>
              <svg width="30" height="30" viewBox="0 0 30 30">
                {SHAPE_DRAWINGS[option]}
              </svg>
            </PictureTile>
          ))}
        </div>
      </div>
      {shape === "rounded" ? (
        <SliderField
          id="clip-corner"
          label="Corner size"
          value={Math.round(clipCornerShare(clip) * 100)}
          min={Math.round(MIN_CORNER_SHARE * 100)}
          max={Math.round(MAX_CORNER_SHARE * 100)}
          onChange={(value) => patch({ cornerRadius: value / 100 }, true)}
        />
      ) : null}
      <OptionCard
        id={`clip-border-${clip.id}`}
        title="Border"
        hint="A line just inside the edge"
        checked={border !== null}
        onCheckedChange={(on) =>
          patch(
            on
              ? { fit: "cover", borderWidth: DEFAULT_FRAME_BORDER, borderColor: clip.borderColor ?? DEFAULT_FRAME_BORDER_COLOR }
              : { borderWidth: undefined, borderColor: undefined }
          )
        }
      >
        {border ? (
          <>
            <ColorField label="Border colour" value={border.color} onChange={(borderColor) => patch({ borderColor }, true)} />
            <SliderField
              id="clip-border-width"
              label="Border thickness"
              value={border.width}
              min={MIN_FRAME_BORDER}
              max={MAX_FRAME_BORDER}
              onChange={(borderWidth) => patch({ borderWidth }, true)}
            />
          </>
        ) : null}
      </OptionCard>
    </InspectorCard>
  )
}
