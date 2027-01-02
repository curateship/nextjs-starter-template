import * as React from "react"
import { Loader2Icon, MusicIcon, Replace, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { PickGroup, PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { useEditorRuntime, useEditorSelector, type EditorClip, type EditorState } from "@/components/video-editor/editor-store"
import { FractionSliderField, ReadOnlyRows } from "@/components/video-editor/inspector-fraction-field"
import { ReplaceMediaDialog } from "@/components/video-editor/replace-media-dialog"
import { clipGrainKey, clipSteadyKey, retrySteadyCopy, useSteadyCopies } from "@/components/video-editor/steady-copy-store"
import {
  CLIP_SPEED_STEP,
  clipSpeed,
  formatSpeed,
  MAX_CLIP_SPEED,
  MIN_CLIP_SPEED,
  sourceSpanMs,
} from "@/lib/video/clip-playback"
import { asSentence } from "@/lib/video/as-sentence"
import { GRAIN_OPTIONS, type GrainStrength } from "@/lib/video/grain-clean"
import { formatClipLength, MIN_CLIP_MS } from "@/lib/video/timeline-utils"

/**
 * The ⋮ in a clip's inspector header, last after the collapse-all button
 * (Tyler, 5 Dec 2026: "Add a 3 dot dropdown here and move things in there
 * that make sense like the loop card, the speed, steady";
 * workspace/docs/clip-settings-menu.md). The record ⋮ of the Admin 3 panel
 * design: one Settings tab of grouped rows, each saving as it changes. The
 * first tab of a ⋮ is Settings, never General (the UI standard, "The left ⋮").
 *
 * - **Footage** (Tyler, 5 Dec 2026: "move the footage into the dropdown as
 *   well"): one Replace media row with a small thumbnail of the file, which
 *   closes the ⋮ and opens the library.
 * - **Speed** opens a small box with its slider and how much footage and
 *   timeline room the clip takes.
 * - **Loop** (a file whose length is known) and **Steady** (a video from
 *   Media) are switches on their rows. Steady's progress or failure shows
 *   under the list.
 * - **Clean up grain** (a video from Media) is Off, Light, Medium or Strong,
 *   on every video clip picked (clean-up-grain.md).
 *
 * A video, picture or sound clip has the ⋮; a picture's holds Footage only.
 * Text, shapes and the other kinds have none.
 */
export function ClipSettingsMenu({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  const [open, setOpen] = React.useState(false)
  const [replaceOpen, setReplaceOpen] = React.useState(false)
  if (clip.kind !== "video" && clip.kind !== "image" && clip.kind !== "audio") return null
  return (
    <>
      <TabbedMenu
        label="Clip settings"
        align="end"
        width="20.4rem"
        open={open}
        onOpenChange={setOpen}
        tabs={[
          {
            value: "general",
            label: "Settings",
            content: (
              <div className="grid gap-4 px-3 py-2">
                <FootageGroup
                  clip={clip}
                  onReplace={() => {
                    setOpen(false)
                    setReplaceOpen(true)
                  }}
                />
                {clip.kind !== "image" ? <PlaybackGroup clip={clip} /> : null}
              </div>
            ),
          },
        ]}
      />
      {/* Outside the ⋮, so closing the ⋮ leaves the library open. */}
      <ReplaceMediaDialog
        open={replaceOpen}
        onOpenChange={setReplaceOpen}
        onReplace={(media) => {
          dispatch({ type: "REPLACE_CLIP_MEDIA", clipId: clip.id, media })
          setReplaceOpen(false)
        }}
      />
    </>
  )
}

/**
 * One row: Replace media with a small thumbnail of the clip's file on the
 * right (Tyler, 5 Dec 2026: "dont need to see the full image. just a small
 * thumb here to replace"). A video's thumbnail is its first frame, a paused
 * player; a sound has no picture, so it shows a note.
 */
function FootageGroup({ clip, onReplace }: { clip: EditorClip; onReplace: () => void }) {
  return (
    <PickGroup title="Footage">
      <button
        type="button"
        onClick={onReplace}
        className={`flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted ${focusRingInset}`}
      >
        <Replace aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">Replace media</span>
        <span className="flex h-8 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
          {clip.kind === "video" && clip.url ? (
            <video src={clip.url} preload="metadata" muted playsInline className="size-full object-cover" />
          ) : clip.kind === "image" && clip.url ? (
            <img src={clip.url} alt="" className="size-full object-cover" />
          ) : (
            <MusicIcon aria-hidden className="size-4 text-muted-foreground" />
          )}
        </span>
      </button>
    </PickGroup>
  )
}

function PlaybackGroup({ clip }: { clip: EditorClip }) {
  const { store, dispatch } = useEditorRuntime()
  const copies = useSteadyCopies(React.useMemo(() => [clip], [clip]))
  const canLoop = Boolean(clip.sourceDurationMs)
  const canSteady = clip.kind === "video" && Boolean(clip.mediaId)
  const steady = canSteady && clip.steady && clip.mediaId ? copies.get(clipSteadyKey(clip)) : undefined
  const cleaned = canSteady && clip.grain ? copies.get(clipGrainKey(clip)) : undefined
  const grainClips = useEditorSelector((state) => grainClipIds(state).length)
  const speed = clipSpeed(clip)

  function setLoop(on: boolean) {
    const sourceMs = clip.sourceDurationMs ?? 0
    dispatch({
      type: "UPDATE_CLIP",
      clipId: clip.id,
      // Off again, the clip is cut back to what is left of its file (clip-loop.md).
      patch: on
        ? { loop: true }
        : {
            loop: undefined,
            durationMs: Math.min(clip.durationMs, Math.max(MIN_CLIP_MS, (sourceMs - clip.trimStartMs) / speed)),
          },
    })
  }

  function setGrain(value: string) {
    const grain = value === "off" ? undefined : (value as GrainStrength)
    dispatch({
      type: "UPDATE_CLIPS",
      patches: grainClipIds(store.getSnapshot().state).map((clipId) => ({ clipId, patch: { grain } })),
    })
  }

  return (
    <PickGroup
      title="Playback"
      after={
        <>
          {grainClips > 1 && canSteady ? (
            <p className="px-0.5 text-sm text-muted-foreground">Clean up grain: on {grainClips} picked clips.</p>
          ) : null}
          {steady?.status === "preparing" ? (
            <CopyBeingMade>
              Making the steadied copy of this clip. It plays as shot until the copy is ready, and an export waits for it.
            </CopyBeingMade>
          ) : steady?.status === "failed" ? (
            <CopyFailed onRetry={() => retrySteadyCopy({ ...clip, mediaId: clip.mediaId! })}>
              The steadied copy could not be made. {asSentence(steady.error)} The clip plays as shot.
            </CopyFailed>
          ) : null}
          {cleaned?.status === "preparing" ? (
            <CopyBeingMade>
              Making a cleaned copy for the preview, which shows the grain until it is ready. An export does not wait for it.
            </CopyBeingMade>
          ) : cleaned?.status === "failed" ? (
            <CopyFailed
              onRetry={() => retrySteadyCopy({ ...clip, mediaId: clip.mediaId! }, { steady: !!clip.steady, grain: clip.grain! })}
            >
              The cleaned copy for the preview could not be made. {asSentence(cleaned.error)} An export still cleans the grain.
            </CopyFailed>
          ) : null}
        </>
      }
    >
      <PickRow label="Speed" value={formatSpeed(speed)}>
        <FractionSliderField
          id="clip-speed"
          label="How fast"
          value={speed}
          min={MIN_CLIP_SPEED}
          max={MAX_CLIP_SPEED}
          step={CLIP_SPEED_STEP}
          format={formatSpeed}
          onChange={(next, firstOfDrag) =>
            dispatch({ type: "SET_CLIP_SPEED", clipId: clip.id, speed: next, transient: !firstOfDrag })
          }
        />
        <ReadOnlyRows
          rows={[
            ["Footage used", formatClipLength(sourceSpanMs(clip))],
            ["Room on the timeline", formatClipLength(clip.durationMs)],
          ]}
        />
        <p className="text-sm text-muted-foreground">Playing it faster leaves it less room on the timeline.</p>
      </PickRow>
      {canLoop ? (
        <SwitchRow
          label="Loop"
          checked={!!clip.loop}
          onChange={setLoop}
        />
      ) : null}
      {canSteady ? (
        <SwitchRow
          label="Steady"
          checked={!!clip.steady}
          onChange={(on) => dispatch({ type: "UPDATE_CLIP", clipId: clip.id, patch: { steady: on || undefined } })}
        />
      ) : null}
      {canSteady ? (
        <PickMenuRow
          label="Clean up grain"
          value={GRAIN_OPTIONS.find((option) => option.id === clip.grain)?.label ?? "Off"}
          empty={!clip.grain}
          options={[{ value: "off", label: "Off" }, ...GRAIN_OPTIONS.map((option) => ({ value: option.id, label: option.label }))]}
          selected={clip.grain ?? "off"}
          onPick={setGrain}
        />
      ) : null}
    </PickGroup>
  )
}

/** The picked clips Clean up grain goes on: every video of a file. */
function grainClipIds(state: EditorState) {
  return state.tracks
    .flatMap((track) => track.clips)
    .filter((clip) => clip.kind === "video" && clip.mediaId && state.selectedClipIds.includes(clip.id))
    .map((clip) => clip.id)
}

function CopyBeingMade({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 px-0.5 text-sm text-muted-foreground" role="status">
      <Loader2Icon className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

function CopyFailed({ onRetry, children }: { onRetry: () => void; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 px-0.5" role="status">
      <p className="text-sm text-muted-foreground">{children}</p>
      <Button type="button" variant="outline" className="w-full" onClick={onRetry}>
        <RotateCcw />
        Try again
      </Button>
    </div>
  )
}

/**
 * A row of the list with a switch on the right, as the project ⋮'s Commenting
 * rows are: a short name and no line under it (the Admin 3 panel design).
 */
function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 text-muted-foreground">{label}</span>
      <Switch checked={checked} aria-label={label} onCheckedChange={onChange} />
    </label>
  )
}
