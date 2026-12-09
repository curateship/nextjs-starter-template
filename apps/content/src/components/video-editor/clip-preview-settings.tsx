import * as React from "react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  heldClipPreviewRecipe,
  holdClipPreviewRecipe,
  readClipPreviewRecipe,
} from "@/components/video-editor/use-clip-preview-recipe"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { saveClipPreviewRecipeSetting } from "@/lib/api/video/clip-preview"
import { describeAuthError } from "@/lib/api/error-message"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import {
  clipPreviewRecipeSchema,
  PREVIEW_SOUND_LABELS,
  PREVIEW_SOUNDS,
  RECIPE_INVALID_MESSAGE,
  type ClipPreviewRecipe,
  type PreviewSound,
} from "@/lib/video/clip-preview-recipe"

/** How long after the last keystroke the recipe saves itself. */
const SAVE_AFTER_MS = 700

/** What the boxes hold as typed: seconds, not milliseconds. */
type Draft = { seconds: string; crossfade: string; fadeIn: string; words: string; text: boolean; sound: PreviewSound; zoom: boolean }

function draftOf(recipe: ClipPreviewRecipe): Draft {
  return {
    seconds: String(recipe.seconds),
    crossfade: String(recipe.crossfadeMs / 1000),
    fadeIn: String(recipe.fadeInMs / 1000),
    words: recipe.words,
    text: recipe.text,
    sound: recipe.sound,
    zoom: recipe.zoom,
  }
}

function secondsToMs(text: string) {
  const trimmed = text.trim()
  return /^\d+(\.\d+)?$/.test(trimmed) ? Math.round(Number(trimmed) * 1000) : NaN
}

/** The draft's boxes by the recipe's field names, so a refused field marks only its own box. */
const BOX_OF_FIELD: Record<string, keyof Draft> = { seconds: "seconds", crossfadeMs: "crossfade", fadeInMs: "fadeIn", words: "words" }

/** The recipe the boxes hold, or which boxes are wrong. */
function recipeOf(draft: Draft): { recipe: ClipPreviewRecipe } | { wrong: ReadonlySet<keyof Draft> } {
  const parsed = clipPreviewRecipeSchema.safeParse({
    seconds: /^\d+(\.\d+)?$/.test(draft.seconds.trim()) ? Number(draft.seconds.trim()) : NaN,
    crossfadeMs: secondsToMs(draft.crossfade),
    fadeInMs: secondsToMs(draft.fadeIn),
    words: draft.words,
    text: draft.text,
    sound: draft.sound,
    zoom: draft.zoom,
  })
  if (parsed.success) return { recipe: parsed.data }
  return { wrong: new Set(parsed.error.issues.flatMap((issue) => BOX_OF_FIELD[String(issue.path[0])] ?? [])) }
}

function problemMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? "The Clip preview recipe could not be saved."
}

const NUMBER_FIELDS: { key: "seconds" | "crossfade" | "fadeIn"; label: string; hint: string }[] = [
  {
    key: "seconds",
    label: "Seconds a clip",
    hint: "How long each clip of the preview runs, 1 to 10 in whole or half seconds. The Clip preview tool starts with it.",
  },
  {
    key: "crossfade",
    label: "Crossfade, in seconds",
    hint: "The blend into every preview clip after the first. 0 is none, a straight cut; otherwise 0.1 to 2.",
  },
  {
    key: "fadeIn",
    label: "Fade into the video, in seconds",
    hint: "How the first clip after the preview fades in. 0 is none; otherwise 0.2 to 5. A fade you set by hand is never changed.",
  },
]

/**
 * The Clip preview card on Settings → App settings → YouTube
 * (`workspace/docs/clip-preview.md`): the recipe every preview made with the
 * Clip preview tool is laid with. One for every video (Tyler, 8 Dec 2026:
 * "One for every video"). Saves itself as you type.
 */
export function ClipPreviewSettings() {
  const [draft, setDraft] = React.useState<Draft | null>(() => {
    const held = heldClipPreviewRecipe()
    return held ? draftOf(held) : null
  })
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [wrong, setWrong] = React.useState<ReadonlySet<keyof Draft>>(new Set())
  const setSaveStatus = useReportedSaveStatus()
  const typing = useSaveAfterTyping(SAVE_AFTER_MS)

  React.useEffect(() => {
    if (heldClipPreviewRecipe()) return
    let cancelled = false
    readClipPreviewRecipe()
      .then((loaded) => {
        if (!cancelled) setDraft(draftOf(loaded))
      })
      .catch((error) => {
        if (!cancelled) setLoadError(problemMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function save(value: Draft, sayProblem: boolean) {
    const read = recipeOf(value)
    if ("wrong" in read) {
      setWrong(read.wrong)
      if (sayProblem) showErrorToast(RECIPE_INVALID_MESSAGE)
      return
    }
    const { recipe } = read
    setWrong(new Set())
    const before = heldClipPreviewRecipe()
    if (!before || JSON.stringify(before) === JSON.stringify(recipe)) return
    holdClipPreviewRecipe(recipe)
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await saveClipPreviewRecipeSetting(recipe)
      setSaveStatus("saved")
    } catch (error) {
      holdClipPreviewRecipe(before)
      setSaveStatus("idle")
      showErrorToast(problemMessage(error))
    }
  }

  /** A switch or a pick saves the moment it changes. */
  function pick(next: Draft) {
    setDraft(next)
    typing.cancel()
    void save(next, true)
  }

  /** A typed box saves 700ms after the last letter, and at once when left. */
  function type(next: Draft) {
    setDraft(next)
    typing.later(() => void save(next, false))
  }

  function leave() {
    typing.cancel()
    if (draft) void save(draft, true)
  }

  return (
    <CollapsibleSettingsCard
      storageId="video-clip-preview-recipe"
      title="Clip preview"
      description="How the Clip preview tool in the editor's Tools lays a preview at the start of a video. A change shows on the next clip added, or with Apply the recipe in the tool."
    >
      {loadError ? (
        <ErrorRow
          message={loadError}
          onRetry={() => {
            setLoadError(null)
            setReloads((reload) => reload + 1)
          }}
        />
      ) : !draft ? (
        <LoadingRow label="Reading the Clip preview recipe…" />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {NUMBER_FIELDS.map((field) => (
              <div key={field.key} className="grid gap-2">
                <FieldLabel htmlFor={`clip-preview-${field.key}`} hint={field.hint}>
                  {field.label}
                </FieldLabel>
                <Input
                  id={`clip-preview-${field.key}`}
                  inputMode="decimal"
                  value={draft[field.key]}
                  aria-invalid={wrong.has(field.key) || undefined}
                  onChange={(event) => type({ ...draft, [field.key]: event.target.value })}
                  onBlur={leave}
                />
              </div>
            ))}
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor="clip-preview-sound" hint="Music plays the first music clip on the video under the whole preview, from where its clip starts, with the clips' own sound off. Each clip's end then lands on a beat when the music's beats are known.">
              Sound
            </FieldLabel>
            <Select value={draft.sound} onValueChange={(next) => pick({ ...draft, sound: next as PreviewSound })}>
              <SelectTrigger id="clip-preview-sound" className="sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PREVIEW_SOUNDS.map((sound) => (
                  <SelectItem key={sound} value={sound}>
                    {PREVIEW_SOUND_LABELS[sound]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="clip-preview-text">Words over the preview</Label>
            <Switch id="clip-preview-text" checked={draft.text} onCheckedChange={(on) => pick({ ...draft, text: on })} />
          </div>
          {draft.text ? (
            <div className="grid gap-2">
              <FieldLabel htmlFor="clip-preview-words" hint="White, size 56, at the bottom left, with no block behind it. Written once when the preview starts; type over them on the timeline for one video.">
                The words
              </FieldLabel>
              <Input
                id="clip-preview-words"
                value={draft.words}
                aria-invalid={wrong.has("words") || undefined}
                onChange={(event) => type({ ...draft, words: event.target.value })}
                onBlur={leave}
              />
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="clip-preview-zoom">Slow zoom on each clip</Label>
            <Switch id="clip-preview-zoom" checked={draft.zoom} onCheckedChange={(on) => pick({ ...draft, zoom: on })} />
          </div>
        </div>
      )}
    </CollapsibleSettingsCard>
  )
}
