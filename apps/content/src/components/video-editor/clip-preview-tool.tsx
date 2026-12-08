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
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import { useEditorRuntime, useEditorSelector, type EditorClip } from "@/components/video-editor/editor-store"
import { TRIAL_ID, useClipPreviewActions } from "@/components/video-editor/use-clip-preview-actions"
import { holdClipPreviewRecipe } from "@/components/video-editor/use-clip-preview-recipe"
import { usePreviewTimestamps } from "@/components/video-editor/use-preview-timestamps"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { saveClipPreviewRecipeSetting } from "@/lib/api/video/clip-preview"
import { describeAuthError } from "@/lib/api/error-message"
import { showErrorToast } from "@/lib/toast/error-toast"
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
    <>
      <EditorPanelHeader back={back} title="Clip preview" action={<PlayPreviewButton endMs={preview.endMs} />} />
      <ScrollArea className="min-h-0 flex-1">
        <div className="@container/clip-preview grid grid-cols-[minmax(0,1fr)] divide-y">
          <section className="grid gap-3 p-3" aria-labelledby="clip-preview-add">
            <div className="grid gap-1">
              <SectionLabel id="clip-preview-add">Add from playhead</SectionLabel>
              <p className="text-sm text-muted-foreground">
                New clips go to the front of the video, after the ones already there.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <SecondsStepper seconds={seconds} onEnter={addNow} />
              <Button type="button" className="flex-1" aria-label="Add to preview" aria-keyshortcuts="P" onClick={addNow}>
                <PlusIcon />
                Add
                <kbd aria-hidden className="rounded bg-primary-foreground/15 px-1.5 font-mono text-xs leading-5">
                  P
                </kbd>
              </Button>
              <Button type="button" variant="outline" className="grow" onClick={() => replace(picked)}>
                <RefreshCwIcon />
                Replace
              </Button>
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
      </ScrollArea>
    </>
  )
}

/** The small capital heading each part of the panel starts with. */
function SectionLabel({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  )
}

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
        "flex h-8 shrink-0 items-center rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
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
          className="w-8 bg-transparent text-right outline-none"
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

/** Play, in the header: the preview from 0:00 to the preview's end, then it stops there. Pressed again, or Space, stops it. */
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

  return (
    <Button
      type="button"
      variant="outline"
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
      {active ? <PauseIcon /> : <PlayIcon />}
      {active ? "Stop" : "Play"}
    </Button>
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
    ["Between clips", recipe.crossfadeMs ? `${recipe.crossfadeMs / 1000} s crossfade` : "Straight cut"],
    ["Sound", PREVIEW_SOUND_LABELS[sound]],
    ["Overlay", recipe.text ? `"${recipe.words}"` : "None"],
    ["Into video", recipe.fadeInMs ? `${recipe.fadeInMs / 1000} s fade` : "Straight cut"],
    ["Zoom", recipe.zoom ? "Slow zoom in" : "Off"],
  ]
  return (
    <section className="grid gap-3 p-3" aria-labelledby="clip-preview-recipe">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel id="clip-preview-recipe">Recipe</SectionLabel>
        <Link
          to="/admin/settings/$tab"
          params={{ tab: "youtube" }}
          className="text-sm underline underline-offset-2"
          aria-label="Change the recipe"
        >
          Change
        </Link>
      </div>
      <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm @[16rem]/clip-preview:grid-cols-[auto_minmax(0,1fr)]">
        {rows.map(([name, value]) => (
          <React.Fragment key={name}>
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="mb-1 min-w-0 break-words @[16rem]/clip-preview:mb-0">{value}</dd>
          </React.Fragment>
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
    </section>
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
    <section className="grid gap-3 p-3" aria-label="The preview's clips">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <SectionLabel>{`Clips · ${preview.pieces.length}`}</SectionLabel>
        {preview.pieces.length ? (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            <span className="sr-only">Preview </span>
            {`0:00 - ${formatClock(preview.endMs)}`}
          </span>
        ) : null}
      </div>
      {!preview.pieces.length && !preview.stray.length ? (
        <p className="text-sm text-muted-foreground">Move the playhead to a moment and press Add or P.</p>
      ) : null}
      {preview.pieces.length ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul className="grid gap-2">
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
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            Out of place: moved away from the start by hand. Drag it back on the timeline, or press × to take it out.
          </p>
          <ul className="grid gap-2">
            {preview.stray.map((part) => (
              <StrayRow key={part.clip.id} part={part} picked={part.clip.id === pickedId} onPick={() => onPick(part)} onRemove={() => onRemove(part)} />
            ))}
          </ul>
        </div>
      ) : null}
      {warnings.length ? (
        <ul className="grid gap-2 text-sm" aria-label="Preview warnings">
          {warnings.map((warning) => (
            <li key={warning.text} className="flex items-start gap-2">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <span>{warning.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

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
      className={cn("flex items-center gap-1 rounded-lg border p-1 @[16rem]/clip-preview:p-2 @[16rem]/clip-preview:pl-1", picked ? "border-primary bg-muted" : "bg-card")}
    >
      <button
        type="button"
        className="flex h-8 w-5 shrink-0 cursor-grab items-center justify-center text-muted-foreground active:cursor-grabbing"
        aria-label={`Drag clip ${number} to a new place`}
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left @[16rem]/clip-preview:gap-3" onClick={onPick} aria-pressed={picked}>
        <ClipPicture clip={part.clip} number={number} />
        <span className="grid min-w-0">
          <span className="flex items-center gap-1 text-sm font-medium whitespace-nowrap tabular-nums">
            <span className="sr-only">Clip {number}, </span>
            {(part.clip.durationMs / 1000).toFixed(1)} s
            {warned ? <TriangleAlertIcon className="size-3.5 text-destructive" aria-label="Has a warning below" /> : null}
          </span>
          <span className="truncate text-xs text-muted-foreground tabular-nums">
            {from === null ? `from ${formatClock(part.clip.trimStartMs)} in its file` : `from ${formatClock(from)}`}
          </span>
        </span>
      </button>
      <RemoveButton label={`Take clip ${number} out of the preview`} onRemove={onRemove} />
    </li>
  )
}

function StrayRow({ part, picked, onPick, onRemove }: { part: PreviewPart; picked: boolean; onPick: () => void; onRemove: () => void }) {
  return (
    <li className={cn("flex items-center gap-1 rounded-lg border p-1 @[16rem]/clip-preview:p-2", picked ? "border-primary bg-muted" : "bg-card")}>
      <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left @[16rem]/clip-preview:gap-3" onClick={onPick} aria-pressed={picked}>
        <ClipPicture clip={part.clip} />
        <span className="text-sm tabular-nums">At {formatClock(part.clip.startMs)}</span>
      </button>
      <RemoveButton label={`Take the clip at ${formatClock(part.clip.startMs)} out of the preview`} onRemove={onRemove} />
    </li>
  )
}

function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} onClick={onRemove}>
          <XIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Take it out</TooltipContent>
    </Tooltip>
  )
}

/** The clip's first frame, from its own file at the moment it starts, with its place in the preview in the corner. */
function ClipPicture({ clip, number }: { clip: EditorClip; number?: number }) {
  return (
    <span className="relative h-8 w-12 shrink-0 overflow-hidden rounded-md bg-muted @[16rem]/clip-preview:h-10 @[16rem]/clip-preview:w-16" aria-hidden>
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
        <span className="absolute bottom-0.5 left-0.5 rounded-sm bg-background/80 px-1 font-mono text-[10px] text-muted-foreground">{number}</span>
      )}
    </span>
  )
}

/**
 * What Clip preview does with no panel open, for the owner's editor: P adds
 * the playhead's moment to the preview, as Add to preview does, and the
 * description's Timestamps move when the preview's length does. P is left
 * alone while typing, inside an open window, and with Cmd, Ctrl or Alt held.
 */
export function ClipPreviewKeeper() {
  const { add, recipe } = useClipPreviewActions()
  usePreviewTimestamps(true)
  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "p" || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest('[role="dialog"], [role="alertdialog"]'))
      ) {
        return
      }
      event.preventDefault()
      add(recipe.seconds)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [add, recipe.seconds])
  return null
}
