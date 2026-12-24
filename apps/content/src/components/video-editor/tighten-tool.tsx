import * as React from "react"
import { isBoolean, isStringList, keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { AudioLinesIcon, FilmIcon, ScanSearchIcon, ScissorsIcon } from "lucide-react"

import { DisabledReason } from "@/components/ui/disabled-reason"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  findJumpCuts,
  getAiToolErrorMessage,
  type AiToolsAvailability,
} from "@/lib/api/video/ai-tools"
import { AiChoiceField } from "@/components/video-editor/ai-choice-field"
import { OUTLINED_CARD_X, OutlinedCard, ToolBody, ToolPanelFrame, ToolRunButton } from "@/components/video-editor/tool-panel-frame"
import { useTimesShown } from "@/components/video-editor/use-times-shown"
import { formatClock } from "@/lib/video/timeline-utils"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { plural } from "@/lib/format/plural"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import {
  DEFAULT_FILLER_TERMS,
  FILLER_WORD_OPTIONS,
} from "@/lib/video/filler-words"
import {
  JUMP_CUT_SENSITIVITIES,
  type JumpCutMode,
  type JumpCutSensitivity,
  type JumpCutSuggestion,
} from "@/lib/video/jump-cuts"
import {
  findClip,
  useEditorRuntime,
  useEditorSelector,
  type EditorClip,
  type EditorTrack,
} from "@/components/video-editor/editor-store"

/**
 * Tightening up a clip: Tools → Tighten, in the panel (tools-panel.md), laid
 * out as in Tyler's picture of 20 Dec 2026: its one step in the heading, the
 * clip it works on, then two white cards. Once cuts are found to pick over,
 * the step in the heading is to make them.
 *
 * It works on the clip you have picked, or the longest one with sound in it if
 * you have not picked anything — pressing a button should not need a step
 * beforehand. In the panel the timeline stays free, so picking another clip
 * moves Tighten onto it and lets go of the cuts found on the last one
 * (Polish/11 Part 8); a look already running finishes on the clip it started
 * on. By default it just makes the cuts; ask to see them first and it lists
 * every one to be kept or dropped, each time a press away on the playhead.
 * Either way it is one action, so one press of undo puts the clip back
 * exactly as it was.
 */
export function TightenTool({
  back,
  shown,
  onDone,
  onRunning,
  canUseWords,
  available,
}: {
  back: { label: string; onClick: () => void }
  /** On screen, rather than kept drawn behind the Tools list. */
  shown: boolean
  /** The cuts were made: the list again, starting afresh next time. */
  onDone: () => void
  /** What its tile says while it runs. */
  onRunning: (word: string | null) => void
  /** Filler words need a transcript, which needs a key. */
  canUseWords: boolean
  available: AiToolsAvailability | null
}) {
  const { videoId, dispatch, saveNow, clock } = useEditorRuntime()
  const timesShown = useTimesShown(shown)
  // The clip you picked, or the longest one with sound in it. Asking somebody
  // to select a clip before they can press a button is a step for nothing when
  // there is only ever one obvious answer.
  const clipId = useEditorSelector((state) => {
    if (state.selectedClipId) {
      const picked = findClip(state.tracks, state.selectedClipId)
      if (picked && hasSound(picked.clip)) return picked.clip.id
    }
    return longestClipWithSound(state.tracks)
  })
  const clipName = useEditorSelector((state) =>
    clipId ? (findClip(state.tracks, clipId)?.clip.name ?? null) : null
  )
  const isSound = useEditorSelector((state) =>
    clipId ? findClip(state.tracks, clipId)?.clip.kind === "audio" : false
  )
  // How you like to cut comes back each time (coming-back.md, polish batch 4).
  const owner = useKeptOwner()
  const [mode, setMode] = useKept<JumpCutMode>(keptKey("tighten-mode", owner), "dead-air", oneOf(["dead-air", "filler"]))
  const [sensitivity, setSensitivity] = useKept<JumpCutSensitivity>(
    keptKey("tighten-sensitivity", owner),
    "balanced",
    oneOf(JUMP_CUT_SENSITIVITIES.map((one) => one.id))
  )
  const [terms, setTerms] = useKept<string[]>(keptKey("tighten-words", owner), DEFAULT_FILLER_TERMS, isStringList)
  const [looking, setLooking] = React.useState(false)
  // "Just do it" makes the cuts as soon as it has found them; "Show me first"
  // lists them to be picked over.
  const [straightAway, setStraightAway] = useKept(keptKey("tighten-straight-away", owner), true, isBoolean)
  // The cuts found, and the clip they were found on.
  const [found, setFound] = React.useState<{ clipId: string; cuts: JumpCutSuggestion[] } | null>(null)
  const [keep, setKeep] = React.useState<Set<string>>(new Set())

  React.useEffect(() => onRunning(looking ? "Listening…" : null), [looking, onRunning])

  // Cuts found on another clip are not this one's.
  if (found && found.clipId !== clipId) {
    setFound(null)
    setKeep(new Set())
  }
  const cuts = found?.cuts ?? null
  const chosen = (cuts ?? []).filter((cut) => !keep.has(cut.id))

  async function look() {
    if (!clipId) return
    // The clip it started on, whatever is picked by the time the answer lands.
    const target = clipId
    setLooking(true)
    try {
      // The server reads the saved timeline, so anything still waiting to be
      // sent goes first.
      await saveNow()
      const answer = await findJumpCuts({
        videoId,
        clipId: target,
        mode,
        sensitivity,
        fillerTerms: mode === "filler" ? terms : undefined,
      })
      dismissErrorToast()
      // With nothing to cut, it stays and says so, whichever way was picked.
      if (straightAway && answer.suggestions.length) {
        cut(target, answer.suggestions)
        return
      }
      setFound({ clipId: target, cuts: answer.suggestions })
      setKeep(new Set())
    } catch (error) {
      showErrorToast(getAiToolErrorMessage(error))
    } finally {
      setLooking(false)
    }
  }

  function cut(target: string, removals: JumpCutSuggestion[]) {
    if (!removals.length) return onDone()
    dispatch({
      type: "APPLY_JUMP_CUTS",
      clipId: target,
      removals: removals.map((one) => ({
        clipStartMs: one.clipStartMs,
        clipEndMs: one.clipEndMs,
      })),
      rippleClipIds: [],
    })
    onDone()
  }

  const body = cn("grid grid-cols-[minmax(0,1fr)] gap-4 py-4", OUTLINED_CARD_X)
  const ClipIcon = isSound ? AudioLinesIcon : FilmIcon
  return (
    <ToolPanelFrame
      title="Tighten"
      back={back}
      mainAction={
        found?.cuts.length ? (
          <ToolRunButton
            label={`Make ${chosen.length} ${plural(chosen.length, "cut", "cuts")}`}
            Icon={ScissorsIcon}
            running={false}
            runningLabel=""
            onPress={() => {
              // Never greyed while idle: it says what is missing instead (Polish/08 Part 13).
              if (!chosen.length) return showErrorToast("Tick at least one cut.")
              cut(found.clipId, chosen)
            }}
          />
        ) : (
          <ToolRunButton
            label={straightAway ? "Tighten it" : "Look through it"}
            Icon={straightAway ? ScissorsIcon : ScanSearchIcon}
            running={looking}
            runningLabel="Listening…"
            onPress={() => {
              if (!clipId) return showErrorToast("Nothing on this timeline has sound in it.")
              void look()
            }}
          />
        )
      }
    >
      <ToolBody>
        {clipName ? (
          <div className="grid gap-x-3 gap-y-0.5 px-1 text-sm text-muted-foreground @[16rem]/tool-body:flex @[16rem]/tool-body:items-center @[16rem]/tool-body:justify-between">
            <p className="flex min-w-0 items-center gap-2">
              <ClipIcon className="size-4 shrink-0" aria-hidden />
              <span className="sr-only">Working on </span>
              <span className="truncate">{clipName}</span>
            </p>
            <p className="shrink-0 text-xs">Undo puts it back</p>
          </div>
        ) : (
          <p className="px-1 text-sm text-muted-foreground">Nothing on this timeline has sound in it.</p>
        )}

        <OutlinedCard title="What to look for">
          <div className={body}>
            <Tabs
              value={mode}
              onValueChange={(next) => {
                setMode(next as JumpCutMode)
                setFound(null)
              }}
            >
              <PanelTabsList key={timesShown}>
                <TabsTrigger className="flex-1" value="dead-air">Dead air</TabsTrigger>
                <DisabledReason
                  disabled={!canUseWords}
                  // Starts from the 24px of padding the other tab brings, so the two halves come out even.
                  className="flex-[1_1_1.5rem]"
                  reason="Finding filler words needs a Gemini or OpenAI key. Add one on Settings, AI."
                >
                  <TabsTrigger className="flex-1" value="filler" disabled={!canUseWords}>
                    Filler words
                  </TabsTrigger>
                </DisabledReason>
              </PanelTabsList>
            </Tabs>

            {mode === "dead-air" ? (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
                <Label>How much to cut</Label>
                <Tabs
                  value={sensitivity}
                  onValueChange={(next) => {
                    setSensitivity(next as JumpCutSensitivity)
                    setFound(null)
                  }}
                >
                  <PanelTabsList key={timesShown}>
                    {JUMP_CUT_SENSITIVITIES.map((option) => (
                      <TabsTrigger className="flex-1" key={option.id} value={option.id}>
                        {option.label}
                      </TabsTrigger>
                    ))}
                  </PanelTabsList>
                </Tabs>
                <p className="text-sm text-muted-foreground">
                  {JUMP_CUT_SENSITIVITIES.find((option) => option.id === sensitivity)?.note}. Free, since it only
                  listens to the sound.
                </p>
              </div>
            ) : (
              <div className="grid gap-2">
                <Label>Which words</Label>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {FILLER_WORD_OPTIONS.map((option) => (
                    <label key={option.term} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={terms.includes(option.term)}
                        onCheckedChange={() => {
                          setTerms((current) =>
                            current.includes(option.term)
                              ? current.filter((term) => term !== option.term)
                              : [...current, option.term]
                          )
                          setFound(null)
                        }}
                        aria-label={option.label}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
                <p className="text-sm text-muted-foreground">
                  This one has to listen to what was said, so it comes off your AI budget.
                </p>
                <AiChoiceField kind="transcriber" available={available} />
              </div>
            )}
          </div>
        </OutlinedCard>

        <OutlinedCard title="How to do it">
          <div className={body}>
            <Tabs
              value={straightAway ? "now" : "review"}
              onValueChange={(next) => {
                setStraightAway(next === "now")
                setFound(null)
              }}
            >
              <PanelTabsList key={timesShown}>
                <TabsTrigger className="flex-1" value="now">Just do it</TabsTrigger>
                <TabsTrigger className="flex-1" value="review">Show me first</TabsTrigger>
              </PanelTabsList>
            </Tabs>
          </div>
        </OutlinedCard>

        {cuts ? (
          <OutlinedCard title={cuts.length ? `${cuts.length} ${plural(cuts.length, "cut", "cuts")} found` : "Nothing to cut"}>
            <div className={body}>
              {cuts.length ? (
                cuts.map((cut) => (
                  <div key={cut.id} className="flex items-center justify-between gap-3 text-sm">
                    <label className="flex min-w-0 items-center gap-2">
                      <Checkbox
                        checked={!keep.has(cut.id)}
                        onCheckedChange={() =>
                          setKeep((current) => {
                            const next = new Set(current)
                            if (next.has(cut.id)) next.delete(cut.id)
                            else next.add(cut.id)
                            return next
                          })
                        }
                        aria-label={`Cut ${cut.reason} at ${formatClock(cut.timelineStartMs)}`}
                      />
                      <span className="truncate">{cut.reason}</span>
                    </label>
                    {/* The time takes the playhead there, as Review's rows do (Polish/11 Part 13). */}
                    <button
                      type="button"
                      className={cn("shrink-0 rounded-sm text-muted-foreground tabular-nums underline-offset-2 hover:text-foreground hover:underline", focusRing)}
                      aria-label={`Go to ${formatClock(cut.timelineStartMs)}`}
                      onClick={() => clock.seek(cut.timelineStartMs)}
                    >
                      {formatClock(cut.timelineStartMs)} · {formatSeconds(cut.removedDurationMs)}
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Nothing in this clip is worth taking out.</p>
              )}
            </div>
          </OutlinedCard>
        ) : null}
      </ToolBody>
    </ToolPanelFrame>
  )
}

/**
 * The tabs' row, its tabs sharing the card's width evenly (Tyler's picture, 20
 * Dec 2026). It wraps onto a second row in a panel too narrow for all
 * of its words, each tab still its usual height, rather than running past the
 * panel's edge or hiding "Tight" behind a sideways scroll. The raised pill
 * follows the chosen tab onto either row (use-sliding-pill.ts).
 */
function PanelTabsList({ children }: { children: React.ReactNode }) {
  return <TabsList className="flex h-auto w-full flex-wrap">{children}</TabsList>
}

/** Only footage and sound can be listened to; a title has nothing to cut. */
function hasSound(clip: EditorClip) {
  return (clip.kind === "video" || clip.kind === "audio") && !!clip.mediaId
}

/** The obvious thing to work on when nothing has been picked. */
function longestClipWithSound(tracks: EditorTrack[]) {
  let best: EditorClip | null = null
  for (const track of tracks) {
    if (track.muted) continue
    for (const clip of track.clips ?? []) {
      if (!hasSound(clip)) continue
      if (!best || clip.durationMs > best.durationMs) best = clip
    }
  }
  return best?.id ?? null
}

/** "1.2s" — short enough to sit at the end of a row. */
function formatSeconds(ms: number) {
  return `${(ms / 1000).toFixed(1)}s`
}
