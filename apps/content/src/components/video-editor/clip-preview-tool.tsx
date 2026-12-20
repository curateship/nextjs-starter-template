import * as React from "react"
import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { Link } from "@tanstack/react-router"
import {
  GripVerticalIcon,
  MinusIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"

import { useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Hint } from "@/components/video-assets/hint"
import { ToolPanelFrame } from "@/components/video-editor/tool-panel-frame"
import { useEditorRuntime, useEditorSelector, type EditorClip } from "@/components/video-editor/editor-store"
import { TRIAL_ID, useClipPreviewActions } from "@/components/video-editor/use-clip-preview-actions"
import { holdClipPreviewRecipe } from "@/components/video-editor/use-clip-preview-recipe"
import { usePreviewTimestamps } from "@/components/video-editor/use-preview-timestamps"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { saveClipPreviewRecipeSetting } from "@/lib/api/video/clip-preview"
import { describeAuthError } from "@/lib/api/error-message"
import { showErrorToast } from "@/lib/toast/error-toast"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"
import { usePlaybackPlaying } from "@/lib/video/playback-clock"
import {
  matchesRecipe,
  previewOf,
  previewSound,
  previewWarnings,
  walkTimeOf,
  type Preview,
  type PreviewPart,
  type PreviewWarning,
} from "@/lib/video/clip-preview"
import {
  MAX_PREVIEW_SECONDS,
  MIN_PREVIEW_SECONDS,
  PREVIEW_SECONDS_MESSAGE,
  PREVIEW_SOUND_LABELS,
  previewSecondsFrom,
  type ClipPreviewRecipe,
} from "@/lib/video/clip-preview-recipe"
import { formatClock } from "@/lib/video/timeline-utils"
import { keyBelongsElsewhere } from "@/components/video-editor/editor-keys"

/** How long after the last keystroke the Seconds box saves into the recipe. */
const SAVE_AFTER_MS = 700
function problemMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? "The seconds could not be saved to the Clip preview recipe."
}

/**
 * The preview clip Replace works on: the last preview clip picked in the list
 * or on the timeline. It is kept here, not only as the editor's picked clip,
 * because moving the playhead by clicking the ruler lets go of the editor's
 * pick, and moving the playhead is the step between picking and Replace.
 */
function usePickedPreviewClip(preview: Preview, selectedClipId: string | null) {
  const isPreviewClip = (id: string | null) =>
    id !== null && [...preview.pieces, ...preview.stray].some((part) => part.clip.id === id)
  const [picked, setPicked] = React.useState(() => (isPreviewClip(selectedClipId) ? selectedClipId : null))
  const [seen, setSeen] = React.useState(selectedClipId)
  if (seen !== selectedClipId) {
    setSeen(selectedClipId)
    if (isPreviewClip(selectedClipId)) setPicked(selectedClipId)
  }
  return isPreviewClip(picked) ? picked : null
}

/**
 * The Clip preview tool in the editor's Tools panel
 * (`workspace/docs/clip-preview.md`). Tyler, 8 Dec 2026: "I drag the playhead
 * where I want to clip the preview (I can set how many second for the
 * preview) after I click, the clip automatically gets placed in front of the
 * timeline". It opens in the panel, never a window, so the timeline stays
 * free to scrub.
 */
export function ClipPreviewTool({ back }: { back: { label: string; onClick: () => void } }) {
  const { store, dispatch, clock } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const selectedClipId = useEditorSelector((state) => state.selectedClipId)
  const { recipe, add, replace } = useClipPreviewActions()
  const preview = React.useMemo(() => previewOf(tracks), [tracks])
  const picked = usePickedPreviewClip(preview, selectedClipId)
  const warnings = React.useMemo(() => previewWarnings(tracks), [tracks])
  const matches = React.useMemo(() => matchesRecipe(tracks, recipe, TRIAL_ID), [recipe, tracks])

  const seconds = useSecondsBox(recipe)
  function addNow() {
    const value = seconds.commit()
    if (value !== null) add(value, { ...recipe, seconds: value })
  }

  return (
    // Play is in the heading, as in Tyler's picture of 19 Dec 2026: its icon alone while the panel is narrow, since
    // with its word it left the name no room (8 Dec 2026).
    <ToolPanelFrame back={back} title="Clip preview" action={<PlayPreviewButton endMs={preview.endMs} />}>
      <div className="@container/clip-preview">
        <div className="-mx-1 grid grid-cols-[minmax(0,1fr)] gap-3.75 pt-3.75 @[16rem]/clip-preview:mx-0">
          {preview.pieces.length ? <PreviewBar preview={preview} /> : null}
          <section className="grid gap-3 rounded-xl bg-muted/50 p-2 @[16rem]/clip-preview:p-4">
            <div className="grid gap-1">
              <h2 className="text-[15px] font-semibold">Add from playhead</h2>
              <p className="text-sm text-muted-foreground">New clips go to the front of the video, after the ones already there.</p>
            </div>
            {/* Add clip drops to a row of its own in a narrow panel, with Replace beside the seconds. */}
            <div className="flex flex-wrap gap-2">
              <SecondsStepper seconds={seconds} onEnter={addNow} />
              <Button
                type="button"
                className="order-last flex-[1_1_100%] @[19rem]/clip-preview:order-none @[19rem]/clip-preview:flex-1"
                aria-label="Add clip"
                aria-keyshortcuts="P"
                onClick={addNow}
              >
                Add clip
                <kbd aria-hidden className="rounded bg-primary-foreground/15 px-1.5 font-mono text-xs leading-5">
                  P
                </kbd>
              </Button>
              <Hint label="Replace the picked clip">
                <Button type="button" variant="outline" size="icon" className="ml-auto" aria-label="Replace the picked clip" onClick={() => replace(picked)}>
                  <RefreshCwIcon />
                </Button>
              </Hint>
            </div>
          </section>
          <PreviewList
            preview={preview}
            tracks={tracks}
            pickedId={picked}
            warnings={warnings}
            onPick={(part) => {
              dispatch({ type: "SELECT_CLIP", clipId: part.clip.id })
              clock.seek(part.clip.startMs)
            }}
            onMove={(clipId, toIndex) => {
              if (store.refuseIfLocked()) return
              dispatch({ type: "CLIP_PREVIEW_MOVE", clipId, toIndex, recipe })
            }}
            onRemove={(part) => {
              if (store.refuseIfLocked()) return
              const atMs = clock.getTime()
              const endMs = part.clip.startMs + part.clip.durationMs
              dispatch({ type: "CLIP_PREVIEW_REMOVE", clipId: part.clip.id, recipe })
              // The playhead stays on the same moment of the video, which moved up.
              if (preview.pieces.includes(part) && atMs >= endMs) clock.seek(atMs - part.clip.durationMs)
            }}
          />
          <RecipeSection
            recipe={recipe}
            tracks={tracks}
            matches={matches}
            onApply={() => dispatch({ type: "CLIP_PREVIEW_APPLY", recipe })}
          />
        </div>
      </div>
    </ToolPanelFrame>
  )
}

/**
 * One of the panel's two white cards, Clips and Recipe: an outline, the name
 * with something at its right end, and a line under them. Drawn from Tyler's
 * picture of 19 Dec 2026, so it has no icon and doesn't fold as a `ToolCard`
 * does. The outline is the shared Card's, so Settings → Styling → Spacing &
 * borders sets it. Its contents bring their own space at the sides (`BOX_X`).
 */
function PreviewCard({ title, description, side, children }: { title: string; description?: string; side?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="min-w-0 gap-0 py-0">
      <div className={cn("flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b py-3", BOX_X)}>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {side}
      </div>
      {children}
    </Card>
  )
}
const BOX_X = "px-3 @[16rem]/clip-preview:px-4"

/** Seconds a clip: typed, or stepped half a second at a time with − and +. */
function SecondsStepper({ seconds, onEnter }: { seconds: ReturnType<typeof useSecondsBox>; onEnter: () => void }) {
  const step = (by: number) => {
    const now = previewSecondsFrom(seconds.text) ?? MIN_PREVIEW_SECONDS
    const next = Math.min(MAX_PREVIEW_SECONDS, Math.max(MIN_PREVIEW_SECONDS, now + by))
    seconds.type(String(next))
  }
  return (
    <div
      className={cn(
        // The Input primitive's frame, drawn round the whole stepper so − and + sit inside it.
        "flex h-8 shrink-0 items-center rounded-lg border border-input bg-background transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        !seconds.valid && "border-destructive ring-3 ring-destructive/20 dark:border-destructive/50 dark:ring-destructive/40"
      )}
    >
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Half a second shorter" onClick={() => step(-0.5)}>
        <MinusIcon />
      </Button>
      <label className="flex items-center gap-1 text-sm tabular-nums">
        <input
          id="clip-preview-seconds"
          inputMode="decimal"
          aria-label="Seconds a clip"
          className="w-7 bg-transparent text-right outline-none @[16rem]/clip-preview:w-8"
          value={seconds.text}
          aria-invalid={!seconds.valid || undefined}
          onChange={(event) => seconds.type(event.target.value)}
          onBlur={seconds.leave}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            onEnter()
          }}
        />
        <span className="text-muted-foreground">s</span>
      </label>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Half a second longer" onClick={() => step(0.5)}>
        <PlusIcon />
      </Button>
    </div>
  )
}

/** The Seconds box: typed freely, checked when left, and saved into the recipe so the next video starts with it. */
function useSecondsBox(recipe: ClipPreviewRecipe) {
  const [text, setText] = React.useState(String(recipe.seconds))
  const [valid, setValid] = React.useState(true)
  const typing = useSaveAfterTyping(SAVE_AFTER_MS)
  // A change on the settings page shows here too.
  const [shown, setShown] = React.useState(recipe.seconds)
  if (shown !== recipe.seconds) {
    setShown(recipe.seconds)
    setText(String(recipe.seconds))
  }

  async function save(value: number) {
    if (value === recipe.seconds) return
    const before = recipe
    const next = { ...recipe, seconds: value }
    holdClipPreviewRecipe(next)
    try {
      await saveClipPreviewRecipeSetting(next)
    } catch (error) {
      holdClipPreviewRecipe(before)
      showErrorToast(problemMessage(error))
    }
  }

  /** The seconds typed, saved, or null with the box marked and the toast saying why. */
  function commit(): number | null {
    typing.cancel()
    const value = previewSecondsFrom(text)
    setValid(value !== null)
    if (value === null) {
      showErrorToast(PREVIEW_SECONDS_MESSAGE)
      return null
    }
    void save(value)
    return value
  }

  return {
    text,
    valid,
    type(next: string) {
      setText(next)
      const value = previewSecondsFrom(next)
      if (value !== null) {
        setValid(true)
        typing.later(() => void save(value))
      }
    },
    leave() {
      commit()
    },
    commit,
  }
}

/** Play, in the heading: the preview from 0:00 to the preview's end, then it stops there. Pressed again, or Space, stops it. */
function PlayPreviewButton({ endMs }: { endMs: number }) {
  const { clock } = useEditorRuntime()
  const playing = usePlaybackPlaying(clock)
  const [mine, setMine] = React.useState(false)
  const active = mine && playing

  React.useEffect(() => {
    if (!mine) return
    return clock.subscribe(() => {
      if (!clock.playing) {
        setMine(false)
        return
      }
      if (clock.getTime() >= endMs) {
        clock.pause()
        clock.seek(endMs)
        setMine(false)
      }
    })
  }, [clock, endMs, mine])

  const word = active ? "Stop" : "Play"
  return (
    <Hint label={active ? "Stop the preview" : "Play the preview"}>
      <Button
        type="button"
        variant="outline"
        aria-label={word}
        className="w-8 rounded-full px-0 @[17rem]/tool-heading:w-auto @[17rem]/tool-heading:px-3"
        onClick={() => {
          if (active) {
            clock.pause()
            return
          }
          if (!endMs) {
            showErrorToast("There's no preview to play yet. Add a clip to it first.")
            return
          }
          clock.seek(0)
          clock.play()
          setMine(true)
        }}
      >
        {active ? <PauseIcon className="fill-current" /> : <PlayIcon className="fill-current" />}
        <span className="hidden @[17rem]/tool-heading:inline">{word}</span>
      </Button>
    </Hint>
  )
}

/** The preview as a bar: how many clips, how long it runs, and a block for each clip as wide as the clip is long. */
function PreviewBar({ preview }: { preview: Preview }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap justify-between gap-x-2 text-sm tabular-nums">
        <span>{preview.pieces.length} {plural(preview.pieces.length, "clip")}</span>
        <span className="text-muted-foreground">{`0:00–${formatClock(preview.endMs)}`}</span>
      </div>
      <div aria-hidden className="flex h-2 gap-0.5">
        {preview.pieces.map((part, index) => (
          <span
            key={part.clip.id}
            style={{ flexGrow: part.clip.durationMs }}
            className={cn("basis-0 rounded-sm", index % 2 ? "bg-foreground/65" : "bg-foreground")}
          />
        ))}
      </div>
    </div>
  )
}

/** The recipe the preview is laid with, Change to open it in Settings, and Apply when the preview no longer matches it. */
function RecipeSection({
  recipe,
  tracks,
  matches,
  onApply,
}: {
  recipe: ClipPreviewRecipe
  tracks: Parameters<typeof previewSound>[0]
  matches: boolean
  onApply: () => void
}) {
  const sound = previewSound(tracks, recipe)
  const rows: [string, string][] = [
    // The Settings card's names (clip-preview-settings.tsx), so each row can be found there.
    ["Crossfade", recipe.crossfadeMs ? `${recipe.crossfadeMs / 1000} s` : "None"],
    ["Sound", PREVIEW_SOUND_LABELS[sound]],
    ["Words over the preview", recipe.text ? `“${recipe.words}”` : "None"],
    ["Fade into the video", recipe.fadeInMs ? `${recipe.fadeInMs / 1000} s` : "None"],
    ["Slow zoom on each clip", recipe.zoom ? "On" : "Off"],
  ]
  return (
    <PreviewCard
      title="Recipe"
      description="The same for every video"
      side={
        <Button asChild variant="secondary" size="sm">
          <Link to="/admin/settings/$tab" params={{ tab: "youtube" }} aria-label="Change the recipe">
            Change
          </Link>
        </Button>
      }
    >
      <div className={cn("grid gap-3 py-3", BOX_X)}>
        <dl className="grid grid-cols-[minmax(0,1fr)] gap-y-2 text-sm @[16rem]/clip-preview:gap-y-3">
          {rows.map(([name, value]) => (
            <div key={name} className="@[16rem]/clip-preview:flex @[16rem]/clip-preview:justify-between @[16rem]/clip-preview:gap-4">
              <dt className="text-muted-foreground">{name}</dt>
              <dd
                className={cn(
                  "min-w-0 break-words @[16rem]/clip-preview:text-right",
                  (value === "Off" || value === "None") && "text-muted-foreground"
                )}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {recipe.sound === "music" && sound !== "music" ? (
          <p className="text-sm text-muted-foreground">There's no music on the video, so each clip keeps its own sound.</p>
        ) : null}
        {matches ? null : (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>This preview was laid with a different recipe.</span>
            <Button type="button" variant="outline" size="sm" onClick={onApply}>
              Apply the recipe
            </Button>
          </div>
        )}
      </div>
      <p className={cn("bg-muted/50 py-2.5 text-xs text-muted-foreground", BOX_X)}>Lives in Settings → YouTube</p>
    </PreviewCard>
  )
}

function PreviewList({
  preview,
  tracks,
  pickedId,
  warnings,
  onPick,
  onMove,
  onRemove,
}: {
  preview: Preview
  tracks: Parameters<typeof walkTimeOf>[0]
  /** The clip Replace works on, marked in the list. */
  pickedId: string | null
  warnings: PreviewWarning[]
  onPick: (part: PreviewPart) => void
  onMove: (clipId: string, toIndex: number) => void
  onRemove: (part: PreviewPart) => void
}) {
  const sensors = useNavSensors()
  const ids = preview.pieces.map((part) => part.clip.id)
  const warned = new Set(warnings.flatMap((warning) => warning.clipIds))

  function dragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const to = ids.indexOf(String(over.id))
    if (to >= 0) onMove(String(active.id), to)
  }

  return (
    <PreviewCard
      title="Clips"
      side={
        preview.pieces.length ? (
          <span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">{`${preview.pieces.length} · ${formatClock(preview.endMs)}`}</span>
        ) : undefined
      }
    >
      {preview.pieces.length || preview.stray.length ? null : (
        <p className={cn("py-3 text-sm text-muted-foreground", BOX_X)}>Move the playhead to a moment and press Add clip or P.</p>
      )}
      {preview.pieces.length ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul className="divide-y" aria-label="The preview's clips">
              {preview.pieces.map((part, index) => (
                <PreviewRow
                  key={part.clip.id}
                  part={part}
                  number={index + 1}
                  from={walkTimeOf(tracks, part.clip)}
                  picked={part.clip.id === pickedId}
                  warned={warned.has(part.clip.id)}
                  onPick={() => onPick(part)}
                  onRemove={() => onRemove(part)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : null}
      {preview.stray.length ? (
        <div className={cn(preview.pieces.length > 0 && "border-t")}>
          <p className={cn("py-3 text-sm text-muted-foreground", BOX_X)}>
            Out of place: moved away from the start by hand. Drag it back on the timeline, or press × to take it out.
          </p>
          <ul className="divide-y border-t">
            {preview.stray.map((part) => (
              <StrayRow key={part.clip.id} part={part} picked={part.clip.id === pickedId} onPick={() => onPick(part)} onRemove={() => onRemove(part)} />
            ))}
          </ul>
        </div>
      ) : null}
      {warnings.length ? (
        <ul className={cn("grid gap-2 border-t py-3 text-sm", BOX_X)} aria-label="Preview warnings">
          {warnings.map((warning) => (
            <li key={warning.text} className="flex items-start gap-2">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
              <span>{warning.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </PreviewCard>
  )
}

/** A row, tight at the panel's narrowest so the picture, the time and × fit on one line. */
const ROW = "flex items-center py-2 pr-0.5 pl-1 @[16rem]/clip-preview:gap-1 @[16rem]/clip-preview:pr-3 @[16rem]/clip-preview:pl-2"

/** One clip of the preview: drag it by its handle, press it to pick it, × to take it out. */
function PreviewRow({
  part,
  number,
  from,
  picked,
  warned,
  onPick,
  onRemove,
}: {
  part: PreviewPart
  number: number
  from: number | null
  picked: boolean
  warned: boolean
  onPick: () => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(part.clip.id, true)
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(ROW, picked && "bg-muted")}
    >
      <button
        type="button"
        className="flex h-8 w-3.5 shrink-0 cursor-grab items-center justify-center text-muted-foreground active:cursor-grabbing @[16rem]/clip-preview:w-5"
        aria-label={`Drag clip ${number} to a new place`}
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 text-left @[16rem]/clip-preview:gap-3" onClick={onPick} aria-pressed={picked}>
        <ClipPicture clip={part.clip} number={number} />
        <span className="grid min-w-0">
          <span className="text-xs font-medium tabular-nums @[16rem]/clip-preview:text-sm">
            <span className="sr-only">Clip {number}, </span>
            {from === null ? `From ${formatClock(part.clip.trimStartMs)} in its file` : `From ${formatClock(from)}`}
          </span>
          <span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
            {(part.clip.durationMs / 1000).toFixed(1)} s
            {warned ? <TriangleAlertIcon className="size-3.5 text-(--warn)" aria-label="Has a warning below" /> : null}
          </span>
        </span>
      </button>
      <RemoveButton label={`Take clip ${number} out of the preview`} onRemove={onRemove} />
    </li>
  )
}

function StrayRow({ part, picked, onPick, onRemove }: { part: PreviewPart; picked: boolean; onPick: () => void; onRemove: () => void }) {
  return (
    <li className={cn(ROW, "pl-4", picked && "bg-muted")}>
      <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 text-left @[16rem]/clip-preview:gap-3" onClick={onPick} aria-pressed={picked}>
        <ClipPicture clip={part.clip} />
        <span className="text-sm tabular-nums">At {formatClock(part.clip.startMs)}</span>
      </button>
      <RemoveButton label={`Take the clip at ${formatClock(part.clip.startMs)} out of the preview`} onRemove={onRemove} />
    </li>
  )
}

function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Hint label="Take it out">
      <Button type="button" variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground @[16rem]/clip-preview:size-7" aria-label={label} onClick={onRemove}>
        <XIcon className="size-3 @[16rem]/clip-preview:size-4" />
      </Button>
    </Hint>
  )
}

/** The clip's first frame, from its own file at the moment it starts, with its place in the preview in the corner. */
function ClipPicture({ clip, number }: { clip: EditorClip; number?: number }) {
  return (
    <span className="relative h-7 w-10 shrink-0 overflow-hidden rounded-md bg-muted @[16rem]/clip-preview:h-11 @[16rem]/clip-preview:w-18" aria-hidden>
      {clip.url ? (
        <video
          src={`${clip.url}#t=${(clip.trimStartMs / 1000).toFixed(2)}`}
          muted
          playsInline
          preload="metadata"
          className="size-full object-cover"
        />
      ) : null}
      {number === undefined ? null : (
        <span className="absolute bottom-0.5 left-0.5 rounded-sm @[16rem]/clip-preview:bottom-1 @[16rem]/clip-preview:left-1 bg-black/70 px-1 text-[10px] leading-4 font-medium text-white tabular-nums">{number}</span>
      )}
    </span>
  )
}

/**
 * What Clip preview does with no panel open, for the owner's editor: P adds
 * the playhead's moment to the preview, as Add clip does, and the
 * description's Timestamps move when the preview's length does. P is left
 * alone while typing, inside an open window, menu or list, and with Cmd, Ctrl
 * or Alt held.
 */
export function ClipPreviewKeeper() {
  const { add, recipe } = useClipPreviewActions()
  usePreviewTimestamps(true)
  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "p" || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      if (keyBelongsElsewhere(event.target)) return
      event.preventDefault()
      add(recipe.seconds)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [add, recipe.seconds])
  return null
}
