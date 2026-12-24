import * as React from "react"
import { Loader2Icon, MusicIcon, Replace, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { useEditorRuntime, type EditorClip } from "@/components/video-editor/editor-store"
import { FractionSliderField, ReadOnlyRows } from "@/components/video-editor/inspector-fraction-field"
import { ReplaceMediaDialog } from "@/components/video-editor/replace-media-dialog"
import { clipSteadyKey, retrySteadyCopy, useSteadyCopies } from "@/components/video-editor/steady-copy-store"
import {
  CLIP_SPEED_STEP,
  clipSpeed,
  formatSpeed,
  MAX_CLIP_SPEED,
  MIN_CLIP_SPEED,
  sourceSpanMs,
} from "@/lib/video/clip-playback"
import { asSentence } from "@/lib/video/as-sentence"
import { formatClipLength, MIN_CLIP_MS } from "@/lib/video/timeline-utils"

/**
 * The ⋮ in a clip's inspector header, last after the collapse-all button
 * (Tyler, 5 Dec 2026: "Add a 3 dot dropdown here and move things in there
 * that make sense like the loop card, the speed, steady";
 * workspace/docs/clip-settings-menu.md). The record ⋮ of the Admin 3 panel
 * design: one General tab of grouped rows, each saving as it changes.
 *
 * - **Footage** (Tyler, 5 Dec 2026: "move the footage into the dropdown as
 *   well"): one Replace media row with a small thumbnail of the file, which
 *   closes the ⋮ and opens the library.
 * - **Speed** opens a small box with its slider and how much footage and
 *   timeline room the clip takes.
 * - **Loop** (a file whose length is known) and **Steady** (a video from
 *   Media) are switches on their rows. Steady's progress or failure shows
 *   under the list.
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
            label: "General",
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
  const { dispatch } = useEditorRuntime()
  const steadyStates = useSteadyCopies(React.useMemo(() => [clip], [clip]))
  const canLoop = Boolean(clip.sourceDurationMs)
  const canSteady = clip.kind === "video" && Boolean(clip.mediaId)
  const steady = canSteady && clip.steady && clip.mediaId ? steadyStates.get(clipSteadyKey(clip)) : undefined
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

  return (
    <PickGroup
      title="Playback"
      after={
        steady?.status === "preparing" ? (
          <p className="flex items-center gap-2 px-0.5 text-sm text-muted-foreground" role="status">
            <Loader2Icon className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden />
            Making the steadied copy of this clip. It plays as shot until the copy is ready, and an export waits for it.
          </p>
        ) : steady?.status === "failed" && clip.mediaId ? (
          <div className="grid gap-2 px-0.5" role="status">
            <p className="text-sm text-muted-foreground">The steadied copy could not be made. {asSentence(steady.error)} The clip plays as shot.</p>
            <Button type="button" variant="outline" className="w-full" onClick={() => retrySteadyCopy({ ...clip, mediaId: clip.mediaId! })}>
              <RotateCcw />
              Try again
            </Button>
          </div>
        ) : null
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
    </PickGroup>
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
