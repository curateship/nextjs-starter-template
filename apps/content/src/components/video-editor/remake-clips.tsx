import * as React from "react"
import {
  ClipboardPasteIcon,
  CopyIcon,
  CopyPlusIcon,
  DropletIcon,
  EraserIcon,
  FilmIcon,
  FolderSearchIcon,
  Loader2Icon,
  MicIcon,
  PaletteIcon,
  RotateCwIcon,
  ScissorsIcon,
  SmartphoneIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
  RefreshCwIcon,
} from "lucide-react"
import { useNavigate } from "@tanstack/react-router"
import { ContextMenu as ContextMenuPrimitive } from "radix-ui"
import { toast } from "sonner"

import { InspectorCard } from "@/components/broadcasts/inspector-fields"
import { copyLook, takesLook } from "@/lib/video/copied-look"
import { canMatchColour, matchPlan, NOTHING_TO_MATCH_MESSAGE } from "@/lib/video/match-colour"
import {
  CONTEXT_MENU_CONTENT_CLASS,
  CONTEXT_MENU_DESTRUCTIVE_ITEM_CLASS,
  CONTEXT_MENU_ITEM_CLASS,
} from "@/components/shared/editor-media-context-menu"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useCaptionSettings } from "@/components/video-editor/caption-settings-context"
import {
  findClip,
  timelineOf,
  useEditorRuntime,
  useEditorSelector,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import { blurOverClip, newBlurClip } from "@/components/video-editor/blur-clip"
import { LipSyncDialog } from "@/components/video-editor/lip-sync-dialog"
import {
  PictureCleanUpDialog,
  type CleanUpKind,
} from "@/components/video-editor/picture-clean-up-dialog"
import { useMovingStills } from "@/components/video-editor/moving-stills-context"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { canSplitAtScenes, splitAtScenes, useFindingScenes } from "@/components/video-editor/scene-splits"
import { matchOthersTo, useMatchingColour } from "@/components/video-editor/match-colour"
import { useClipClipboard } from "@/components/video-editor/use-clip-clipboard"
import { revealInMedia } from "@/components/video-editor/media-reveal"
import { useWideScreen } from "@/lib/layout/wide-screen"
import {
  RemakeClipsContext,
  useRemakeClips,
  type RemakeClipsValue,
} from "@/components/video-editor/remake-clips-context"
import { LengthCounter } from "@/components/video-assets/length-counter"
import { aiUnitCostCents } from "@/lib/ai/ai-models"
import {
  getAiToolErrorMessage,
  loadVoices,
  remakeVoiceLine,
  type Voice,
} from "@/lib/api/video/ai-tools"
import { getFirstFrameErrorMessage, remakeFirstFrame } from "@/lib/api/video/first-frames"
import { voiceCostCents } from "@/lib/video/ai-estimates"
import {
  DEFAULT_IMAGE_MODEL,
  IMAGE_MODELS,
  shotCostCents,
  type GeminiImageModelId,
} from "@/lib/video/asset-factories"
import {
  isMovingOrigin,
  isPictureOrigin,
  isVoiceOrigin,
  type ClipOrigin,
  type PictureOrigin,
  type VoiceOrigin,
} from "@/lib/video/clip-origin"
import { stillRefusal, stillShotLengths } from "@/lib/video/moving-still"
import { formatCents, isProjectSpendLimitMessage } from "@/lib/video/project-spend"
import {
  landVoiceLine,
  OPENAI_VOICE_MODEL,
  REMAKE_VOICE_NO_ROOM_MESSAGE,
} from "@/lib/video/remake-clip"
import { TRANSLATE_VOICE_MODEL } from "@/lib/video/translate"
import {
  VOICE_MODEL_IDS,
  VOICE_MODELS,
  VOICE_NO_TEXT_MESSAGE,
  VOICE_NO_VOICE_MESSAGE,
  VOICE_TEXT_MAX,
  type VoiceModelId,
} from "@/lib/video/voice"
import { spokenScript, voicePausesRefusal } from "@/lib/video/voice-direction"
import { showErrorToast } from "@/lib/toast/error-toast"
import { makeShort } from "@/lib/api/video/project-videos"
import { isShortRefusal, shortRefusal } from "@/lib/video/short-from-stretch"
import { editorId, formatClock } from "@/lib/video/timeline-utils"
import { companyOf, VIDEO_MODELS } from "@/lib/video/video-models"

/**
 * Make it again on a clip the AI made (`workspace/docs/regenerate-a-scene.md`).
 * A picture and a voice line are made inside the request and swapped in at
 * once, as one Undo step. A moving clip goes through Make it move's job
 * (moving-stills.tsx), which swaps it when the new shot arrives.
 */

function onTimeline(store: ReturnType<typeof useEditorRuntime>["store"], clipId: string) {
  return findClip(store.getSnapshot().state.tracks, clipId)?.clip
}

function seconds(ms: number) {
  return (ms / 1000).toFixed(1)
}

/** A price in dollars. A short voice line costs a fraction of a cent, which "$0.00" would hide. */
function dollars(cents: number) {
  return cents > 0 && cents < 1 ? "under $0.01" : formatCents(cents)
}

/** What one more reading costs with this voice and model. */
function voiceLineCents(origin: VoiceOrigin, voice: Pick<Voice, "speaker">, modelId: string, text: string) {
  const model =
    voice.speaker === "openai"
      ? OPENAI_VOICE_MODEL
      : origin.tool === "translate"
        ? TRANSLATE_VOICE_MODEL
        : modelId
  return voiceCostCents(model, text.length)
}

/** What making this clip once more costs at the choices it was made with. */
function remakeCents(clip: EditorClip, origin: ClipOrigin) {
  if (isPictureOrigin(origin)) return aiUnitCostCents(origin.model, 1)
  if (isMovingOrigin(origin)) {
    // A Google clip is made again on today's model, whatever it was made on.
    const company = companyOf(origin.model) ?? "gemini"
    return shotCostCents(
      stillShotLengths(clip.durationMs)[0],
      VIDEO_MODELS[company].id,
      origin.quality,
      origin.sound ?? true
    )
  }
  return voiceLineCents(origin, origin.voice, origin.model, origin.prompt)
}

function useReportError() {
  const { openSettings } = useProjectSettings()
  return React.useCallback(
    (message: string) => {
      showErrorToast(
        message,
        isProjectSpendLimitMessage(message)
          ? { label: "Raise limit", onClick: openSettings }
          : undefined
      )
    },
    [openSettings]
  )
}

/** A guest sent from Project uses no AI (`video-project-guests.md`), so for a guest there is nothing here. */
export function RemakeClipsProvider({ children }: { children: React.ReactNode }) {
  if (useProjectGuest()) return children
  return <OwnerRemakeClips>{children}</OwnerRemakeClips>
}

type Editing =
  | { clip: EditorClip; origin: PictureOrigin }
  | { clip: EditorClip; origin: VoiceOrigin }

function OwnerRemakeClips({ children }: { children: React.ReactNode }) {
  const { store } = useEditorRuntime()
  const stills = useMovingStills()
  const [editing, setEditing] = React.useState<Editing | null>(null)
  const [cleaning, setCleaning] = React.useState<{
    clip: EditorClip
    kind: CleanUpKind
  } | null>(null)
  const [lipping, setLipping] = React.useState<EditorClip | null>(null)

  const value = React.useMemo<RemakeClipsValue>(
    () => ({
      open: (clipId) => {
        if (store.refuseIfLocked()) return
        const clip = onTimeline(store, clipId)
        const origin = clip?.origin
        if (!clip || !origin) return
        if (isMovingOrigin(origin)) {
          stills?.open(clipId)
          return
        }
        if (isPictureOrigin(origin) && clip.kind === "image") setEditing({ clip, origin })
        if (isVoiceOrigin(origin) && clip.kind === "audio") setEditing({ clip, origin })
      },
      cleanUp: (clipId, kind) => {
        if (store.refuseIfLocked()) return
        const clip = onTimeline(store, clipId)
        if (clip?.kind === "image" && clip.mediaId) setCleaning({ clip, kind })
      },
      matchLips: (clipId) => {
        if (store.refuseIfLocked()) return
        const clip = onTimeline(store, clipId)
        if (clip?.kind === "video" && clip.mediaId) setLipping(clip)
      },
    }),
    [store, stills]
  )

  return (
    <RemakeClipsContext.Provider value={value}>
      {children}
      {editing && isPictureOrigin(editing.origin) ? (
        <RemakePictureDialog
          key={editing.clip.id}
          clip={editing.clip}
          origin={editing.origin}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {cleaning ? (
        <PictureCleanUpDialog
          key={`${cleaning.clip.id}:${cleaning.kind}`}
          clip={cleaning.clip}
          kind={cleaning.kind}
          onClose={() => setCleaning(null)}
        />
      ) : null}
      {lipping ? (
        <LipSyncDialog key={lipping.id} clip={lipping} onClose={() => setLipping(null)} />
      ) : null}
      {editing && isVoiceOrigin(editing.origin) ? (
        <RemakeVoiceDialog
          key={editing.clip.id}
          clip={editing.clip}
          origin={editing.origin}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </RemakeClipsContext.Provider>
  )
}

/**
 * Make it again on a picture: its direction and the picture model, with the
 * same actor, sheet pictures and extras, and the price on the button.
 */
function RemakePictureDialog({
  clip,
  origin,
  onClose,
}: {
  clip: EditorClip
  origin: PictureOrigin
  onClose: () => void
}) {
  const { store, dispatch, videoId, saveNow } = useEditorRuntime()
  const { project, refreshSpend } = useProjectSettings()
  const reportError = useReportError()
  const startModel =
    IMAGE_MODELS.find((item) => item.id === origin.model)?.id ?? DEFAULT_IMAGE_MODEL
  const [prompt, setPrompt] = React.useState(origin.prompt)
  const [model, setModel] = React.useState<GeminiImageModelId>(startModel)
  const [invalid, setInvalid] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const cents = aiUnitCostCents(model, 1)
  const dirty = prompt !== origin.prompt || model !== startModel

  async function submit() {
    const direction = prompt.trim()
    if (!direction) {
      setInvalid(true)
      showErrorToast("Write what the picture shows.")
      return
    }
    setBusy(true)
    try {
      // The server reads the clip off the saved timeline.
      await saveNow()
      const frame = await remakeFirstFrame({ videoId, clipId: clip.id, prompt: direction, model })
      refreshSpend()
      // A scene's picture lands on the Media panel rather than the AI clip panel.
      if (origin.tool === "brief") store.refreshMediaShelf()
      if (!onTimeline(store, clip.id)) {
        toast(
          origin.tool === "brief"
            ? "The picture was deleted meanwhile. The new one is in the Media panel."
            : "The picture was deleted meanwhile. The new one is with the first frames in the AI clip panel."
        )
        onClose()
        return
      }
      dispatch({
        type: "UPDATE_CLIP",
        clipId: clip.id,
        patch: {
          mediaId: frame.image.id,
          url: frame.image.url,
          name: frame.image.original_name,
          origin: frame.origin,
        },
      })
      onClose()
    } catch (error) {
      reportError(getFirstFrameErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog open dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Make it again</DialogTitle>
            <DialogDescription>
              The new picture takes this one&apos;s place on the timeline and
              nothing else moves.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <DialogBody>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>The picture</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  {clip.url ? (
                    <div className="grid place-items-center overflow-hidden rounded-lg bg-muted">
                      <img
                        src={clip.url}
                        alt={clip.name}
                        draggable={false}
                        className="block max-h-48 w-auto object-contain"
                      />
                    </div>
                  ) : null}
                  <p className="text-sm text-muted-foreground">
                    {seconds(clip.durationMs)} seconds from {formatClock(clip.startMs)}.
                    The new picture keeps this clip&apos;s length, fit, colour and
                    slow move.
                  </p>
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>The recipe</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid min-w-0 gap-2">
                    <Label htmlFor="remake-picture-direction">Direction</Label>
                    <Textarea
                      id="remake-picture-direction"
                      rows={1}
                      maxLength={5000}
                      value={prompt}
                      disabled={busy}
                      aria-invalid={invalid || undefined}
                      onChange={(event) => {
                        setPrompt(event.target.value)
                        setInvalid(false)
                      }}
                    />
                    <LengthCounter length={prompt.length} max={5000} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="remake-picture-model">Model</Label>
                    <Select
                      value={model}
                      onValueChange={(next) => setModel(next as GeminiImageModelId)}
                      disabled={busy}
                    >
                      <SelectTrigger id="remake-picture-model" className="w-full sm:w-auto">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {IMAGE_MODELS.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.label} · {formatCents(aiUnitCostCents(item.id, 1))}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {origin.tool === "brief"
                      ? project.look?.style
                        ? `Sent with it: the project's style line, "${project.look.style}".`
                        : "It is made from the direction alone, as it was for the brief."
                      : `Sent with it: the actor's pictures and the extras it was made with${
                          project.look?.style
                            ? `, and the project's style line, "${project.look.style}"`
                            : ""
                        }.`}
                  </p>
                </CardContent>
              </Card>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2Icon className="animate-spin" /> : <RotateCwIcon />}
                Make it again · {formatCents(cents)}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/**
 * Make it again on a voice line: its script, the voice, and the model where
 * the voice has models to choose between. It keeps the settings it was read
 * with. The window says how long it runs now, because a new reading can come
 * out longer.
 */
function RemakeVoiceDialog({
  clip,
  origin,
  onClose,
}: {
  clip: EditorClip
  origin: VoiceOrigin
  onClose: () => void
}) {
  const { store, dispatch, videoId, saveNow } = useEditorRuntime()
  const captionSettings = useCaptionSettings()
  const { refreshSpend } = useProjectSettings()
  const reportError = useReportError()
  const startModel =
    VOICE_MODEL_IDS.find((id) => id === origin.model) ?? "eleven_multilingual_v2"
  const [script, setScript] = React.useState(origin.prompt)
  const [voices, setVoices] = React.useState<Voice[] | null>(null)
  const [voicesRefused, setVoicesRefused] = React.useState(false)
  const [voiceId, setVoiceId] = React.useState(origin.voice.id)
  const [modelId, setModelId] = React.useState<VoiceModelId>(startModel)
  const [invalid, setInvalid] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  // Another language speaks through ElevenLabs alone, so only its voices fit.
  React.useEffect(() => {
    let active = true
    loadVoices()
      .then((loaded) => {
        if (!active) return
        setVoices(
          origin.tool === "translate"
            ? loaded.filter((voice) => voice.speaker === "elevenlabs")
            : loaded
        )
      })
      .catch((error: unknown) => {
        if (!active) return
        setVoicesRefused(true)
        showErrorToast(getAiToolErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [origin.tool])

  const chosen = voices?.find((voice) => voice.id === voiceId)
  const originalGone = voices !== null && !voices.some((voice) => voice.id === origin.voice.id)
  const speaker = chosen?.speaker ?? origin.voice.speaker
  const offersModels = speaker === "elevenlabs" && origin.tool !== "translate"
  const cents = voiceLineCents(origin, { speaker }, modelId, script)
  const dirty = script !== origin.prompt || voiceId !== origin.voice.id || modelId !== startModel
  const words = store
    .getSnapshot()
    .state.tracks.some((track) =>
      track.clips.some((other) => other.kind === "text" && other.spokenBy === clip.id)
    )

  async function submit() {
    if (!spokenScript(script)) {
      setInvalid(true)
      showErrorToast(VOICE_NO_TEXT_MESSAGE)
      return
    }
    const pauses = voicePausesRefusal(script)
    if (pauses) {
      setInvalid(true)
      showErrorToast(pauses)
      return
    }
    if (!chosen) {
      showErrorToast(VOICE_NO_VOICE_MESSAGE)
      return
    }
    setBusy(true)
    try {
      // The server reads the line off the saved timeline.
      await saveNow()
      const line = await remakeVoiceLine({
        videoId,
        clipId: clip.id,
        voiceId: chosen.id,
        voiceName: chosen.name,
        modelId: origin.tool === "translate" ? TRANSLATE_VOICE_MODEL : modelId,
        text: script,
      })
      refreshSpend()
      const landed = landVoiceLine(store.getSnapshot().state.tracks, {
        clipId: clip.id,
        line,
        newId: editorId,
        look: captionSettings.look,
      })
      if (!landed) {
        // It was read and paid for, so say where it went.
        showErrorToast(
          onTimeline(store, clip.id)
            ? REMAKE_VOICE_NO_ROOM_MESSAGE
            : "The voice line was deleted meanwhile. The new reading is in the Voices panel."
        )
        return
      }
      dispatch({
        type: "REMAKE_VOICE_LINE",
        clipId: clip.id,
        line,
        look: captionSettings.look,
      })
      if (line.notice) toast(line.notice)
      onClose()
    } catch (error) {
      reportError(getAiToolErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog open dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Make it again</DialogTitle>
            <DialogDescription>
              The new reading starts where this one starts, and nothing else
              moves.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <DialogBody>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>What it says</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <Textarea
                    id="remake-voice-script"
                    aria-label="What it says"
                    rows={1}
                    maxLength={VOICE_TEXT_MAX}
                    value={script}
                    disabled={busy}
                    aria-invalid={invalid || undefined}
                    onChange={(event) => {
                      setScript(event.target.value)
                      setInvalid(false)
                    }}
                  />
                  <LengthCounter length={script.length} max={VOICE_TEXT_MAX} />
                  <p className="text-sm text-muted-foreground">
                    {origin.tool === "hook"
                      ? "The opening words on screen change to the new line."
                      : words
                        ? "Its captions are replaced with the new reading's, in the same look."
                        : "It has no captions, so none are added."}
                  </p>
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>How it sounds</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="remake-voice-who">Voice</Label>
                    {/* The value never changes while the list loads: a Select
                        in a form whose value went from empty to a voice as
                        the list arrived handed an empty pick back up, which
                        blanked the voice (seen 20 Oct 2026). An empty pick
                        is passed over for the same reason. */}
                    <Select
                      value={voiceId}
                      onValueChange={(next) => {
                        if (next) setVoiceId(next)
                      }}
                      disabled={busy || !voices?.length}
                    >
                      <SelectTrigger id="remake-voice-who" className="w-full">
                        <SelectValue
                          placeholder={
                            voices === null && !voicesRefused
                              ? "Fetching voices…"
                              : "Pick a voice"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {(voices ?? []).map((voice) => (
                          <SelectItem key={voice.id} value={voice.id}>
                            {voice.name}
                            {voice.yours ? " (yours)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {originalGone ? (
                      <p className="text-sm text-muted-foreground">
                        {origin.voice.name}, the voice it was read with, is no
                        longer there. Pick another.
                      </p>
                    ) : null}
                  </div>
                  {offersModels ? (
                    <div className="grid gap-2">
                      <Label htmlFor="remake-voice-model">Quality</Label>
                      <Select
                        value={modelId}
                        onValueChange={(next) => setModelId(next as VoiceModelId)}
                        disabled={busy}
                      >
                        <SelectTrigger id="remake-voice-model" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {VOICE_MODELS.map((model) => (
                            <SelectItem key={model.id} value={model.id}>
                              {model.label}, {model.note.toLowerCase()}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                  <p role="note" className="text-sm text-muted-foreground">
                    It runs {seconds(clip.durationMs)} seconds now. A new reading
                    can come out longer. Then the clip grows, and if the next clip
                    on its track is in the way, it moves to a track of its own at
                    the same start.
                  </p>
                </CardContent>
              </Card>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || (voices === null && !voicesRefused)}>
                {busy ? <Loader2Icon className="animate-spin" /> : <RotateCwIcon />}
                Make it again · {dollars(cents)}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}

// Whether a Short is being made from this editor. Every clip's menu reads it, so a second press, from any clip,
// waits for the first instead of making "… Short 2" (Polish/13 Part 12).
let makingShort = false
const makingShortListeners = new Set<() => void>()
function setMakingShort(next: boolean) {
  makingShort = next
  for (const listener of makingShortListeners) listener()
}
function useMakingShort() {
  return React.useSyncExternalStore(
    (listener) => {
      makingShortListeners.add(listener)
      return () => makingShortListeners.delete(listener)
    },
    () => makingShort,
    () => false
  )
}

/**
 * The right-click menu on a timeline clip. Every clip gets Copy, Paste,
 * Duplicate and Delete first, so no clip ever falls through to the browser's
 * own menu. Then Blur a spot on a picture or video, Make it move on a
 * picture, Make it again on anything the AI made, and Try again or Clear
 * after a failed shot. Outside the editor itself, such as the History
 * preview (`readOnly`), a clip gets no menu unless one of those last ones
 * applies.
 */
export function ClipContextMenu({
  clip,
  readOnly,
  children,
}: {
  clip: EditorClip
  readOnly: boolean
  children: React.ReactElement
}) {
  const { dispatch, clock, store, videoId } = useEditorRuntime()
  const { copy, paste } = useClipClipboard()
  const stills = useMovingStills()
  const remake = useRemakeClips()
  const copiedLook = useEditorSelector((state) => state.copiedLook)
  const shot = stills?.shotFor(clip.id)
  const failed = shot?.status === "error" ? shot : null
  const canBlur = !readOnly && (clip.kind === "image" || clip.kind === "video")
  const canMove = !!stills && clip.kind === "image"
  const canRemake = !!remake && !!clip.origin
  const canClean = !readOnly && !!remake && clip.kind === "image" && !!clip.mediaId
  const canMatchLips = !readOnly && !!remake && clip.kind === "video" && !!clip.mediaId
  const canLook = !readOnly && takesLook(clip.kind)
  // Split at scene changes (scene-splits.md): a video clip of a library file.
  const canScenes = !readOnly && canSplitAtScenes(clip)
  const findingScenes = useFindingScenes(clip.id)
  // Make a Short (shorts-from-a-walk.md): a video clip of a video that is not tall already. A guest makes no videos.
  const tall = useEditorSelector((state) => state.aspect === "9:16")
  const guest = useProjectGuest() !== null
  const canShort = !readOnly && !guest && clip.kind === "video" && !tall
  // Show in Media (Polish/14 Part 27): a clip of a file, where the Media panel is on screen to show it in.
  const wide = useWideScreen()
  const mediaType = clip.kind === "video" || clip.kind === "image" || clip.kind === "audio" ? clip.kind : null
  const canShowInMedia = !readOnly && wide && !!clip.mediaId && mediaType !== null
  const making = useMakingShort()
  // Match others to this (match-colour.md): a video or picture from a file, on the timeline and not an ad.
  const canMatch = !readOnly && canMatchColour(clip)
  const matching = useMatchingColour()
  const [nothingToMatch, setNothingToMatch] = React.useState(false)
  const matchRow = React.useRef<HTMLDivElement>(null)
  const matched = React.useRef(false)
  // Why the picked clips can't make a Short, worked out as the menu opens and said under its row, not in a toast.
  const [shortWhyNot, setShortWhyNot] = React.useState<string | null>(null)
  const navigate = useNavigate()
  if (readOnly && !canMove && !canRemake && !failed) return children

  // Every picked clip when this one is among them, otherwise this one alone,
  // which becomes the selection so the inspector and the timeline agree.
  function pickedClipIds() {
    const { selectedClipIds } = store.getSnapshot().state
    if (selectedClipIds.includes(clip.id)) return selectedClipIds
    dispatch({ type: "SELECT_CLIP", clipId: clip.id })
    return [clip.id]
  }

  // Onto every picked clip when this one is among them, otherwise onto this
  // one alone (copy-a-clips-look.md).
  function pasteLook() {
    const { selectedClipIds } = store.getSnapshot().state
    const clipIds = selectedClipIds.includes(clip.id) ? selectedClipIds : [clip.id]
    dispatch({ type: "PASTE_LOOK", clipIds })
  }

  // The picked video clips, from the first one's start to the last one's end, as a new tall video
  // in the same project, opened at once. The long video is only read.
  async function makeShortOfPicked() {
    if (makingShort) return
    const clipIds = pickedClipIds()
    const timeline = timelineOf(store)
    const refusal = shortRefusal(timeline, clipIds)
    if (refusal) {
      showErrorToast(refusal)
      return
    }
    setMakingShort(true)
    try {
      const made = await makeShort(videoId, timeline, clipIds)
      void navigate({ to: "/admin/video-editor/$projectId", params: { projectId: made.project_id }, search: { video: made.id } })
    } catch (error) {
      // A refusal the server made says why; anything else is said plainly.
      const said = error instanceof Error ? error.message : ""
      showErrorToast(isShortRefusal(said) ? said : "The Short could not be made. Try again.")
    } finally {
      setMakingShort(false)
    }
  }

  /** The clips Make a Short would use, read without picking anything, for the reason under its row. */
  function shortRefusalNow() {
    const { selectedClipIds } = store.getSnapshot().state
    return shortRefusal(timelineOf(store), selectedClipIds.includes(clip.id) ? selectedClipIds : [clip.id])
  }

  // The same blur the Elements panel's Blur button lays down, at the playhead
  // when it is on this clip, and ending with the clip if that comes first.
  function blurSpot() {
    const { atMs, room } = blurOverClip(clip, clock.getTime())
    dispatch({ type: "ADD_OVERLAY", clip: newBlurClip(room), atMs })
  }
  return (
    <ContextMenuPrimitive.Root
      onOpenChange={(open) => {
        if (open && canShort) setShortWhyNot(shortRefusalNow())
        if (open && canMatch) {
          const { tracks, selectedClipIds } = store.getSnapshot().state
          setNothingToMatch(!matchPlan(tracks, clip.id, selectedClipIds))
        }
      }}
    >
      <ContextMenuPrimitive.Trigger asChild>{children}</ContextMenuPrimitive.Trigger>
      <ContextMenuPrimitive.Portal>
        <ContextMenuPrimitive.Content
          className={CONTEXT_MENU_CONTENT_CLASS}
          // The menu sits in a portal, but React still hands its presses up
          // to the timeline, which would take the pointer for scrubbing and
          // leave the item never chosen.
          onPointerDown={(event) => event.stopPropagation()}
        >
          {readOnly ? null : (
            <>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => {
                  pickedClipIds()
                  copy()
                }}
              >
                <CopyIcon />
                Copy
              </ContextMenuPrimitive.Item>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => void paste()}
              >
                <ClipboardPasteIcon />
                Paste at the playhead
              </ContextMenuPrimitive.Item>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => dispatch({ type: "DUPLICATE_CLIP", clipId: clip.id })}
              >
                <CopyPlusIcon />
                Duplicate
              </ContextMenuPrimitive.Item>
              {canShowInMedia ? (
                <ContextMenuPrimitive.Item
                  className={CONTEXT_MENU_ITEM_CLASS}
                  onSelect={() => revealInMedia(clip.mediaId!, mediaType!)}
                >
                  <FolderSearchIcon />
                  Show in Media
                </ContextMenuPrimitive.Item>
              ) : null}
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_DESTRUCTIVE_ITEM_CLASS}
                onSelect={() => dispatch({ type: "DELETE_CLIPS", clipIds: pickedClipIds() })}
              >
                <Trash2Icon />
                Delete
              </ContextMenuPrimitive.Item>
              {canScenes || canShort || canLook || canMatch || canBlur || canClean || canMatchLips || canMove || canRemake || failed ? (
                <ContextMenuPrimitive.Separator className="-mx-1 my-1 h-px bg-border" />
              ) : null}
            </>
          )}
          {canScenes ? (
            <ContextMenuPrimitive.Item
              className={CONTEXT_MENU_ITEM_CLASS}
              disabled={findingScenes}
              onSelect={() => void splitAtScenes(clip, { dispatch, store })}
            >
              {findingScenes ? <Loader2Icon className="animate-spin" /> : <ScissorsIcon />}
              {findingScenes ? "Finding scene changes" : "Split at scene changes"}
            </ContextMenuPrimitive.Item>
          ) : null}
          {canShort ? (
            <>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                disabled={making}
                onSelect={(event) => {
                  // The menu stays open: on the reason written under the row, or on "Making the Short…" until the
                  // new video opens and this clip's menu goes with the old one.
                  event.preventDefault()
                  if (!shortWhyNot) void makeShortOfPicked()
                }}
              >
                {making ? <Loader2Icon className="animate-spin" /> : <SmartphoneIcon />}
                {making ? "Making the Short…" : "Make a Short"}
              </ContextMenuPrimitive.Item>
              {shortWhyNot && !making ? (
                <p className="max-w-64 px-2 pb-1.5 pl-8 text-xs text-muted-foreground">{shortWhyNot}</p>
              ) : null}
            </>
          ) : null}
          {canLook ? (
            <>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => {
                  const look = copyLook(clip)
                  if (look) dispatch({ type: "COPY_LOOK", look })
                }}
              >
                <CopyIcon />
                Copy look
              </ContextMenuPrimitive.Item>
              {copiedLook ? (
                <ContextMenuPrimitive.Item
                  className={CONTEXT_MENU_ITEM_CLASS}
                  onSelect={pasteLook}
                >
                  <ClipboardPasteIcon />
                  Paste look
                </ContextMenuPrimitive.Item>
              ) : null}
            </>
          ) : null}
          {canMatch ? (
            <>
              <ContextMenuPrimitive.Item
                ref={matchRow}
                className={CONTEXT_MENU_ITEM_CLASS}
                disabled={matching}
                onSelect={(event) => {
                  // The second time round is the row clicking itself, which is how the menu is closed.
                  if (matched.current) {
                    matched.current = false
                    return
                  }
                  event.preventDefault()
                  if (nothingToMatch) return
                  void matchOthersTo(clip.id, { dispatch, store }).then((done) => {
                    if (!done || !matchRow.current) return
                    matched.current = true
                    // Once the row is on again: a click on one that is off does nothing.
                    requestAnimationFrame(() => {
                      matchRow.current?.click()
                      matched.current = false
                    })
                  })
                }}
              >
                {matching ? <Loader2Icon className="animate-spin" /> : <PaletteIcon />}
                {matching ? "Matching…" : "Match others to this"}
              </ContextMenuPrimitive.Item>
              {nothingToMatch && !matching ? (
                <p className="max-w-64 px-2 pb-1.5 pl-8 text-xs text-muted-foreground">{NOTHING_TO_MATCH_MESSAGE}</p>
              ) : null}
            </>
          ) : null}
          {canBlur ? (
            <ContextMenuPrimitive.Item
              className={CONTEXT_MENU_ITEM_CLASS}
              onSelect={blurSpot}
            >
              <DropletIcon />
              Blur a spot
            </ContextMenuPrimitive.Item>
          ) : null}
          {canClean ? (
            <>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => remake.cleanUp(clip.id, "reflection")}
              >
                <SparklesIcon />
                Remove reflection…
              </ContextMenuPrimitive.Item>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => remake.cleanUp(clip.id, "object")}
              >
                <EraserIcon />
                Remove an object…
              </ContextMenuPrimitive.Item>
            </>
          ) : null}
          {canMatchLips ? (
            <ContextMenuPrimitive.Item
              className={CONTEXT_MENU_ITEM_CLASS}
              onSelect={() => remake.matchLips(clip.id)}
            >
              <MicIcon />
              Match the lips…
            </ContextMenuPrimitive.Item>
          ) : null}
          {canMove ? (
            <ContextMenuPrimitive.Item
              className={CONTEXT_MENU_ITEM_CLASS}
              onSelect={() => stills.open(clip.id)}
            >
              <FilmIcon />
              Make it move…
            </ContextMenuPrimitive.Item>
          ) : null}
          {canRemake ? (
            <ContextMenuPrimitive.Item
              className={CONTEXT_MENU_ITEM_CLASS}
              onSelect={() => remake.open(clip.id)}
            >
              <RotateCwIcon />
              Make it again…
            </ContextMenuPrimitive.Item>
          ) : null}
          {failed && stills ? (
            <>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => stills.retry(failed)}
              >
                <RotateCwIcon />
                Try again
              </ContextMenuPrimitive.Item>
              <ContextMenuPrimitive.Item
                className={CONTEXT_MENU_ITEM_CLASS}
                onSelect={() => stills.clear(failed)}
              >
                <XIcon />
                Clear the failed try
              </ContextMenuPrimitive.Item>
            </>
          ) : null}
        </ContextMenuPrimitive.Content>
      </ContextMenuPrimitive.Portal>
    </ContextMenuPrimitive.Root>
  )
}

/**
 * The inspector's way in, beside the right-click menu (Tyler, 20 Oct 2026):
 * on any clip the AI made, the price of making it once more and a button
 * for the same window. A moving clip being made again says so instead, and
 * a failed try gives the reason with Try again and Clear.
 */
export function RemakeCard({ clip }: { clip: EditorClip }) {
  const remake = useRemakeClips()
  const stills = useMovingStills()
  const origin = clip.origin
  if (!remake || !origin) return null
  const moving = isMovingOrigin(origin)
  const shot = moving ? stills?.shotFor(clip.id) : undefined

  if (stills && shot?.status === "error") {
    return (
      <InspectorCard
        icon={<RefreshCwIcon />}
        title="Make it again"
        description={`Couldn't make it again. ${shot.error_message ?? "The shot could not be made."}`}
      >
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={() => stills.retry(shot)}>
            <RotateCwIcon />
            Try again
          </Button>
          <Button type="button" variant="ghost" className="flex-1" onClick={() => stills.clear(shot)}>
            <XIcon />
            Clear the failed try
          </Button>
        </div>
      </InspectorCard>
    )
  }
  if (shot) {
    return (
      <InspectorCard
        icon={<RefreshCwIcon />}
        title="Make it again"
        description="It takes a few minutes, and the new shot takes this clip's place by itself."
      >
        <p role="status" className="flex items-center gap-2 text-sm font-medium">
          <Loader2Icon aria-hidden className="size-4 motion-safe:animate-spin" />
          Making it again
        </p>
      </InspectorCard>
    )
  }
  const refusal = moving ? stillRefusal(clip) : null
  if (refusal) {
    return (
      <InspectorCard icon={<RefreshCwIcon />} title="Make it again">
        <p className="text-sm leading-relaxed text-muted-foreground">{refusal}</p>
      </InspectorCard>
    )
  }
  const price = dollars(remakeCents(clip, origin))
  const description = isPictureOrigin(origin)
    ? origin.tool === "brief"
      ? `Makes this scene's picture again from its direction, for ${price}.`
      : `Makes this picture again from its words, with the same actor and extras, for ${price}.`
    : moving
      ? `Google makes this shot again from the picture it started on, from ${price}.`
      : `Reads this line again from its script, for ${price}.`
  return (
    <InspectorCard icon={<RefreshCwIcon />} title="Make it again" description={description}>
      <Button type="button" variant="outline" className="w-full" onClick={() => remake.open(clip.id)}>
        <RotateCwIcon />
        Make it again…
      </Button>
    </InspectorCard>
  )
}
