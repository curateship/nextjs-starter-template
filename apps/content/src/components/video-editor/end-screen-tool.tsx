import * as React from "react"
import { MonitorPlayIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useEditorDurationMs, useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { ToolCard, ToolPanelFrame, ToolRunButton } from "@/components/video-editor/tool-panel-frame"
import { useOutroLength } from "@/components/video-editor/use-intro-outro"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { describeAuthError } from "@/lib/api/error-message"
import { loadEndScreenWords, saveEndScreenWordsSetting } from "@/lib/api/video/end-screen"
import { showErrorToast } from "@/lib/toast/error-toast"
import { END_SCREEN_ASPECT, END_SCREEN_MS, endScreenFromMs } from "@/lib/video/end-screen"
import {
  BACKDROP_FADE_MS,
  DEFAULT_END_SCREEN_BACKDROP,
  END_SCREEN_OUTRO_MESSAGE,
  END_SCREEN_WIDE_MESSAGE,
  END_SCREEN_WORDS_MAX,
  type EndScreenBackdrop,
} from "@/lib/video/end-screen-backdrop"

/** How long after the last letter the words are kept for the next video. */
const SAVE_AFTER_MS = 700
const ABOUT =
  "The last 20 seconds go darker, with an outline round the spots where YouTube puts its video box and its Subscribe circle."
/** The words typed on this page, so the next video has them before their save is back. */
let typed: EndScreenBackdrop | null = null

/**
 * Tools → End screen (`workspace/docs/youtube/end-screen.md`): the backdrop
 * under YouTube's end screen, put on, taken off, and its two lines of words.
 */
export function EndScreenTool({ back }: { back: { label: string; onClick: () => void } }) {
  const { videoId } = useEditorRuntime()
  const { project } = useProjectSettings()
  const aspect = useEditorSelector((state) => state.aspect)
  const backdrop = useEditorSelector((state) => state.endScreenBackdrop)
  const wide = aspect === END_SCREEN_ASPECT
  const covered = useOutroLength(videoId, project, wide) >= END_SCREEN_MS
  const refusal = !wide ? END_SCREEN_WIDE_MESSAGE : covered ? END_SCREEN_OUTRO_MESSAGE : null
  return (
    // Its button's words are as long as Languages', so it joins the name at the same width.
    <ToolPanelFrame back={back} title="End screen" longName mainAction={backdrop || refusal ? undefined : <AddBackdrop />}>
      {/* One section, so it has no card (Tyler, 17 Dec 2026: "basically any panels that only has one section"). */}
      <ToolCard solo id="tools-end-screen-backdrop" title="End screen" icon={<MonitorPlayIcon />} description={refusal ?? ABOUT}>
        {backdrop ? <BackdropWords backdrop={backdrop} /> : null}
      </ToolCard>
    </ToolPanelFrame>
  )
}

/** In the heading, where Tyler's arrow of 26 Dec 2026 put it ("move the button here"). */
function AddBackdrop() {
  const { store, dispatch, clock, videoId } = useEditorRuntime()
  const { project } = useProjectSettings()
  const durationMs = useEditorDurationMs()
  const outroMs = useOutroLength(videoId, project, true)
  const [adding, setAdding] = React.useState(false)

  async function add() {
    if (store.refuseIfLocked()) return
    const fromMs = endScreenFromMs(durationMs, outroMs)
    if (fromMs === null) {
      showErrorToast("Add a video to the timeline first.")
      return
    }
    setAdding(true)
    // The starting words do when the kept ones can't be read: they can be changed here.
    const words = typed ?? (await loadEndScreenWords().catch(() => DEFAULT_END_SCREEN_BACKDROP))
    setAdding(false)
    dispatch({ type: "SET_END_SCREEN_BACKDROP", backdrop: words })
    // To where it is all the way in, so it is on the player at once.
    clock.seek(Math.min(durationMs, fromMs + BACKDROP_FADE_MS))
  }

  // No icon: beside one the words are cut short at the panel's narrowest.
  return (
    <ToolRunButton label="Add the backdrop" running={adding} runningLabel="Adding…" onPress={() => void add()} />
  )
}

function BackdropWords({ backdrop }: { backdrop: EndScreenBackdrop }) {
  const { store, dispatch, clock, videoId } = useEditorRuntime()
  const { project } = useProjectSettings()
  const durationMs = useEditorDurationMs()
  const outroMs = useOutroLength(videoId, project, useEditorSelector((state) => state.aspect) === END_SCREEN_ASPECT)
  const { later } = useSaveAfterTyping(SAVE_AFTER_MS)

  /** Brings the player to the end screen, so the words show as they are typed. */
  function show() {
    const fromMs = endScreenFromMs(durationMs, outroMs)
    if (fromMs !== null && clock.getTime() < fromMs + BACKDROP_FADE_MS) clock.seek(Math.min(durationMs, fromMs + BACKDROP_FADE_MS))
  }

  function type(part: Partial<EndScreenBackdrop>) {
    const words = { ...backdrop, ...part }
    dispatch({ type: "SET_END_SCREEN_BACKDROP", backdrop: words, transient: true })
    // Refused in a locked window, which has said so.
    if (store.getSnapshot().state.endScreenBackdrop !== words) return
    typed = words
    later(() => {
      saveEndScreenWordsSetting(words).catch((error: unknown) =>
        showErrorToast(
          describeAuthError(error instanceof Error ? error.message : "") ?? "These words were not kept for your next video."
        )
      )
    })
  }

  /** The typing is over, so all of it is one undo step. */
  function done() {
    const { endScreenBackdrop, endScreenBefore } = store.getSnapshot().state
    if (endScreenBefore) dispatch({ type: "SET_END_SCREEN_BACKDROP", backdrop: endScreenBackdrop })
  }

  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor="end-screen-video">Over the video box</Label>
        <Input
          id="end-screen-video"
          maxLength={END_SCREEN_WORDS_MAX}
          value={backdrop.video}
          onFocus={show}
          onChange={(event) => type({ video: event.target.value })}
          onBlur={done}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="end-screen-subscribe">Over Subscribe</Label>
        <Input
          id="end-screen-subscribe"
          maxLength={END_SCREEN_WORDS_MAX}
          value={backdrop.subscribe}
          onFocus={show}
          onChange={(event) => type({ subscribe: event.target.value })}
          onBlur={done}
        />
      </div>
      <p className="text-xs text-muted-foreground">Leave one empty for no words. Your next video starts with these.</p>
      <Button
        type="button"
        variant="ghost"
        className="-ml-1 justify-self-start px-1 text-destructive hover:text-destructive"
        onClick={() => dispatch({ type: "SET_END_SCREEN_BACKDROP", backdrop: null })}
      >
        <Trash2Icon />
        Take it off
      </Button>
    </>
  )
}
