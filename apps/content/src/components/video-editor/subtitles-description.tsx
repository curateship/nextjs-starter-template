import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { CheckIcon, ClockIcon, CopyIcon, LayoutTemplateIcon, Loader2Icon, SparklesIcon } from "lucide-react"

import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { ToolBody, ToolPanelFrame, ToolRunButton } from "@/components/video-editor/tool-panel-frame"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { Hint } from "@/components/video-assets/hint"
import { SetDot } from "@/components/video-assets/set-dot"
import { useEditorDurationMs, useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { WordsToAvoidNote } from "@/components/video-editor/words-to-avoid-note"
import { useWriter } from "@/components/video-templates/template-store"
import {
  getDescriptionErrorMessage,
  loadDescription,
  loadDescriptionTemplates,
  saveDescription,
  writeDescriptionParts,
} from "@/lib/api/video/video-description"
import type { YoutubeTemplateRow } from "@/lib/api/social/youtube"
import { useLoad } from "@/lib/hooks/use-load"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatAiEstimate, writerCostCents } from "@/lib/video/ai-estimates"
import type { PlaybackClock } from "@/lib/video/playback-clock"
import {
  DESCRIPTION_SAID_CHARS,
  descriptionCount,
  descriptionCountWords,
  fillAiSections,
  layOutTemplate,
  timeUnderCursor,
  VIDEO_DESCRIPTION_STORE_MAX,
  waitingAiSections,
} from "@/lib/video/video-description"
import { chapterTime } from "@/lib/video/youtube-chapters"
import { checkTimestamps, type TimestampProblem } from "@/lib/video/timestamp-check"

const SAVE_DELAY_MS = 700
const NO_TEMPLATE = "none"

/**
 * The Description in the editor's Tools panel
 * (`workspace/docs/youtube-description.md`, `tools-panel.md`). It moved there
 * from the Subtitles panel on 6 Dec 2026 (Tyler: "Move the discription
 * feature from subtitles rail panel to it"). The words are
 * typed here and saved as typed, and are the whole description: times go in
 * with Insert, and no pin adds a line of its own (Tyler, 5 Dec 2026: "why is
 * this still here").
 */
export function SubtitlesDescription({ back }: { back: Back }) {
  const { videoId } = useEditorRuntime()
  // Read once per video, so going back to the tab shows the words at once
  // (Tyler, 5 Dec 2026: "why does it need to load every time I open the tab").
  const [known] = React.useState(() => knownWords.get(videoId))
  if (known !== undefined) return <DescriptionEditor key={videoId} videoId={videoId} savedWords={known} back={back} />
  return <FirstRead key={videoId} videoId={videoId} back={back} />
}

type Back = { label: string; onClick: () => void }

/** The words as last read or typed, per video, kept while the page is open. */
const knownWords = new Map<string, string>()
const reading = new Map<string, Promise<string>>()
const wordWatchers = new Set<() => void>()

function keepWords(videoId: string, words: string | undefined) {
  if (words === undefined) knownWords.delete(videoId)
  else knownWords.set(videoId, words)
  for (const watcher of wordWatchers) watcher()
}

/**
 * The words as last read or saved while the page is open, or undefined before
 * the first read: the right panel's Description card shows them as they are
 * typed in Tools (draft-panel.md).
 */
export function useKeptDescription(videoId: string) {
  return React.useSyncExternalStore(
    (watcher) => {
      wordWatchers.add(watcher)
      return () => wordWatchers.delete(watcher)
    },
    () => knownWords.get(videoId),
    () => undefined
  )
}

/**
 * Reads a video's description once and keeps it. The Tools panel calls this
 * as it opens, so the Description usually has the words before it is
 * opened.
 */
export function readDescriptionAhead(videoId: string): Promise<string> {
  const kept = knownWords.get(videoId)
  if (kept !== undefined) return Promise.resolve(kept)
  let pending = reading.get(videoId)
  if (!pending) {
    pending = loadDescription(videoId)
      .then((words) => {
        if (!knownWords.has(videoId)) keepWords(videoId, words)
        return knownWords.get(videoId) ?? words
      })
      .finally(() => reading.delete(videoId))
    reading.set(videoId, pending)
  }
  return pending
}

/** The Description box open on each video, which takes a change made elsewhere into what is typed. */
const openEditors = new Map<string, (change: (words: string) => string) => void>()

/**
 * Changes a video's description from outside the box: the Clip preview tool
 * moving its Timestamps (clip-preview.md). An open box takes the change into
 * what is typed and saves it as if typed; otherwise the saved words are read,
 * changed and saved. Resolves once saved, or once the open box has it.
 */
export async function changeDescription(videoId: string, change: (words: string) => string) {
  const open = openEditors.get(videoId)
  if (open) {
    open(change)
    return
  }
  const words = await readDescriptionAhead(videoId)
  const next = change(words)
  if (next === words) return
  keepWords(videoId, next)
  try {
    await saveDescription(videoId, next)
  } catch (error) {
    keepWords(videoId, undefined)
    throw error
  }
}

/** A project's description templates as last read, kept while the page is open. */
const knownTemplates = new Map<string, YoutubeTemplateRow[]>()
function readTemplates(projectId: string): Promise<YoutubeTemplateRow[]> {
  return loadDescriptionTemplates(projectId).then((rows) => {
    knownTemplates.set(projectId, rows)
    return rows
  })
}

/** Reads the project's templates ahead, once, for a person who sees them (a guest does not). */
export function readTemplatesAhead(projectId: string) {
  if (!knownTemplates.has(projectId)) readTemplates(projectId).catch(() => undefined)
}

function FirstRead({ videoId, back }: { videoId: string; back: Back }) {
  const read = useLoad(
    () => readDescriptionAhead(videoId),
    (error) => getDescriptionErrorMessage(error, "The description could not be read. Try again."),
    { keys: [videoId] }
  )
  if (read.data !== null) return <DescriptionEditor videoId={videoId} savedWords={read.data} back={back} />
  return (
    <ToolPanelFrame back={back} title="Description">
      <ToolBody>
        {read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : (
          <Loader2Icon className="mx-auto size-4 animate-spin text-muted-foreground" aria-label="Reading the description" />
        )}
      </ToolBody>
    </ToolPanelFrame>
  )
}

function DescriptionEditor({ videoId, savedWords, back }: { videoId: string; savedWords: string; back: Back }) {
  const guest = useProjectGuest() !== null
  const [words, setWords] = React.useState(savedWords)
  const save = useDescriptionSave(videoId, words)
  // A change made elsewhere (the Clip preview's Timestamps) lands in what is typed.
  React.useEffect(() => {
    const take = (change: (words: string) => string) => setWords((typed) => change(typed))
    openEditors.set(videoId, take)
    return () => {
      if (openEditors.get(videoId) === take) openEditors.delete(videoId)
    }
  }, [videoId])

  const typing = { back, words, onWords: setWords, onLeave: save.flush }
  // A guest has no templates and no AI, so neither is asked for.
  return guest ? <DescriptionLayout {...typing} /> : <WithTemplates videoId={videoId} {...typing} />
}

type Typing = {
  back: Back
  words: string
  onWords: React.Dispatch<React.SetStateAction<string>>
  /** The box was left, so the words are saved at once. */
  onLeave: () => void
}

/**
 * The tool as Tyler drew it (20 Dec 2026, "revamp discription tool ui"): Write
 * with AI in the heading, then one box holding the words and how long they are.
 * The template, Insert and Copy were a bar at the box's foot until 24 Dec
 * 2026, when he moved them to the top right of the heading ("Move all these
 * here"). They are icons there, named on hover, as Subtitles' are.
 */
function DescriptionLayout({
  back,
  words,
  onWords,
  onLeave,
  mainAction,
  mainNote,
  template,
}: Typing & {
  mainAction?: React.ReactNode
  mainNote?: React.ReactNode
  /** The Template icon and its menu, first of the heading's icons. */
  template?: React.ReactNode
}) {
  const { clock } = useEditorRuntime()
  const box = React.useRef<HTMLTextAreaElement>(null)
  const count = descriptionCount(words)
  const videoMs = useEditorDurationMs()
  // YouTube's rules for the times, checked as they are typed (timestamps.md).
  const problems = React.useMemo(() => checkTimestamps(words, videoMs), [words, videoMs])
  const { copied, flash } = useCopiedFlash()

  return (
    <ToolPanelFrame
      back={back}
      title="Description"
      action={
        <div className="flex shrink-0 items-center">
          {template}
          <InsertTimeButton clock={clock} box={box} words={words} onWords={onWords} />
          {/* Nothing to copy until something is typed (Polish/08 Part 16). */}
          {words.trim() ? (
            <Hint label={copied ? "Copied" : "Copy"}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={copied ? "Copied" : "Copy"}
                className={NARROW_ICON}
                onClick={() => void copyDescription(words.trim()).then((done) => done && flash())}
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
              </Button>
            </Hint>
          ) : null}
        </div>
      }
      mainBelow
      mainAction={mainAction}
      mainNote={mainNote}
    >
      <ToolBody>
        <div className="min-w-0 rounded-xl border bg-card has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-3 has-[textarea:focus-visible]:ring-ring/50">
          <Textarea
            ref={box}
            id="video-description-words"
            aria-label="Description"
            value={words}
            maxLength={VIDEO_DESCRIPTION_STORE_MAX}
            // The box round it draws the outline and the focus ring.
            className="min-h-72 resize-none border-0 px-4 pt-4 pb-2 shadow-none focus-visible:ring-0 dark:bg-transparent"
            placeholder="What the video gives the viewer, in a few short lines."
            onChange={(event) => onWords(event.target.value)}
            // A click on a time such as "1:44" moves the playhead there (Tyler, 5 Dec 2026:
            // "is it possible to click on the timestamp and it select on the timeline?").
            onClick={(event) => {
              const box = event.currentTarget
              if (box.selectionStart !== box.selectionEnd) return
              const atMs = timeUnderCursor(box.value, box.selectionStart)
              if (atMs !== null) clock.seek(atMs)
            }}
            onBlur={onLeave}
          />
          <p className={cn("px-4 pb-2.5 text-right text-xs tabular-nums", count.over ? "font-medium text-destructive" : "text-muted-foreground")}>
            {count.over
              ? descriptionCountWords(count)
              : `${count.characters.toLocaleString("en-US")} / ${count.max.toLocaleString("en-US")}`}
          </p>
        </div>
        {problems.length ? <TimestampProblems problems={problems} onSeek={(ms) => clock.seek(ms)} /> : null}
        <WordsToAvoidNote text={words} />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Saves as you type. The clock adds the playhead's time where you're typing.
        </p>
      </ToolBody>
    </ToolPanelFrame>
  )
}

/**
 * The times YouTube would ignore, under the box: "Needs fixing 2", then each
 * line and why. Pressing one moves the playhead to its time.
 */
function TimestampProblems({ problems, onSeek }: { problems: TimestampProblem[]; onSeek: (ms: number) => void }) {
  return (
    <div className="grid gap-1.5" role="status">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
        Needs fixing <span className="tabular-nums">{problems.length}</span>
      </p>
      <ul className="grid gap-1 text-sm">
        {problems.map((problem) => (
          <li key={`${problem.line}-${problem.why}`}>
            <button
              type="button"
              className="grid w-full min-w-0 gap-0.5 rounded-md px-1.5 py-1 text-left hover:bg-muted"
              onClick={() => onSeek(problem.ms)}
            >
              <span className="truncate font-medium">{problem.text}</span>
              <span className="text-muted-foreground">{problem.why}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** True once the words are on the clipboard. */
async function copyDescription(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    showErrorToast("The description could not be copied. Select the words and copy them yourself.")
    return false
  }
}

/** Saves the words 700ms after the last letter, and at once when the box is left or the tab shuts. */
function useDescriptionSave(videoId: string, words: string) {
  const sent = React.useRef(words)
  const latest = React.useRef(words)
  React.useEffect(() => {
    latest.current = words
  }, [words])
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const send = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const next = latest.current
    if (next === sent.current) return
    sent.current = next
    keepWords(videoId, next)
    saveDescription(videoId, next)
      .then(() => dismissErrorToast())
      .catch((error) => {
        // Tried again with the next letter, or when the box is left. Forgotten
        // here, so the tab opened again reads what was really saved.
        keepWords(videoId, undefined)
        sent.current = ""
        showErrorToast(getDescriptionErrorMessage(error))
      })
  }, [videoId])

  React.useEffect(() => {
    if (words === sent.current) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(send, SAVE_DELAY_MS)
  }, [send, words])

  React.useEffect(() => () => send(), [send])
  return { flush: send }
}

/** The heading's icons a size smaller at the panel's narrowest, as Subtitles' are, so all three fit beside the arrow. */
const NARROW_ICON = "@max-[14rem]/tool-heading:size-7"

/** "Insert 2:15": the playhead's time where the cursor is, the cursor left after it (Part 17). Its icon alone in a narrow panel. */
function InsertTimeButton({
  clock,
  box,
  words,
  onWords,
}: {
  clock: PlaybackClock
  box: React.RefObject<HTMLTextAreaElement | null>
  words: string
  onWords: (words: string) => void
}) {
  const time = React.useSyncExternalStore(clock.subscribe, () => chapterTime(clock.getTime()), () => "0:00")
  return (
    <Hint label={`Insert ${time}`}>
      <Button
        type="button"
        variant="ghost"
        aria-label={`Insert ${time}`}
        className="px-2 tabular-nums @max-[14rem]/tool-heading:h-7 @max-[14rem]/tool-heading:px-1.5"
        // Pressed with the mouse, the box keeps its cursor.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const element = box.current
          const start = element?.selectionStart ?? words.length
          const end = element?.selectionEnd ?? words.length
          onWords(`${words.slice(0, start)}${time}${words.slice(end)}`)
          requestAnimationFrame(() => {
            element?.focus()
            element?.setSelectionRange(start + time.length, start + time.length)
          })
        }}
      >
        <ClockIcon />
        <span className="hidden @[17rem]/tool-heading:inline">{time}</span>
      </Button>
    </Hint>
  )
}

/** The project's templates, No template first, and Write with AI for the picked one's "AI writes it" sections (Part 18). */
function WithTemplates({ videoId, ...typing }: Typing & { videoId: string }) {
  const { words, onWords } = typing
  const { projectId } = useEditorRuntime()
  // How many characters the subtitles hold, for Write with AI's price.
  const subtitleChars = useEditorSelector((state) => state.subtitles.reduce((sum, line) => sum + line.text.length + 1, 0))
  // Shown at once from the last read, then read again quietly, so a template
  // made in Promo meanwhile still turns up (Tyler, 5 Dec 2026: "why does this
  // needs to load everytime?").
  const [templates, setTemplates] = React.useState<YoutubeTemplateRow[]>(() => knownTemplates.get(projectId) ?? [])
  // The template picked for each video is kept in this browser, so coming back to the Description, after a
  // reload too, shows it and its Write with AI, and never asks to replace the words to get them back
  // (Polish/08 Part 10, Polish/09 Part 32).
  const [pickedId, setPickedId] = useKept(keptKey("description-template", useKeptOwner(), videoId), NO_TEMPLATE, isString)
  const [asking, setAsking] = React.useState<YoutubeTemplateRow | null>(null)
  const [writing, setWriting] = React.useState(false)
  const writer = useWriter()

  React.useEffect(() => {
    let current = true
    readTemplates(projectId)
      .then((rows) => {
        if (current) setTemplates(rows)
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [projectId])

  const picked = templates.find((template) => template.id === pickedId) ?? null
  const aiSections = picked?.sections.filter((section) => section.kind === "ai") ?? []
  const saidChars = subtitleChars ? Math.min(subtitleChars, DESCRIPTION_SAID_CHARS) : DESCRIPTION_SAID_CHARS
  const cents =
    writer && aiSections.length
      ? writerCostCents(writer, 1_200 + saidChars + aiSections.reduce((sum, section) => sum + section.text.length, 0), 400 * aiSections.length)
      : null

  function layOut(template: YoutubeTemplateRow) {
    setPickedId(template.id)
    onWords(layOutTemplate(template.sections))
  }

  function pick(id: string) {
    if (id === (picked?.id ?? NO_TEMPLATE)) return
    if (id === NO_TEMPLATE) return setPickedId(NO_TEMPLATE)
    const template = templates.find((one) => one.id === id)
    if (!template) return
    // Words already typed are asked about before they go.
    if (words.trim()) setAsking(template)
    else layOut(template)
  }

  async function write() {
    if (!picked) return
    const waiting = waitingAiSections(words, picked.sections)
    if (!waiting.length) {
      showErrorToast(`Every "AI writes it" section has been typed over. Pick ${picked.name} again to lay it out afresh.`)
      return
    }
    setWriting(true)
    dismissErrorToast()
    try {
      const written = await writeDescriptionParts(
        videoId,
        waiting.map((section) => ({ name: section.name, note: section.text }))
      )
      // Into the words as they are now, so what was typed meanwhile stays.
      onWords((typed) => fillAiSections(typed, written))
    } catch (error) {
      showErrorToast(getDescriptionErrorMessage(error, "The description could not be written. Try again."))
    } finally {
      setWriting(false)
    }
  }

  return (
    <>
      <DescriptionLayout
        {...typing}
        mainAction={
          aiSections.length ? (
            <ToolRunButton label="Write with AI" Icon={SparklesIcon} running={writing} runningLabel="Writing…" onPress={() => void write()} />
          ) : null
        }
        mainNote={aiSections.length && cents !== null ? formatAiEstimate(cents) : null}
        template={
          templates.length ? (
            <DropdownMenu>
              <Hint label={picked ? `Template: ${picked.name}` : "Template"}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Template: ${picked?.name ?? "No template"}`}
                    className={cn("relative", NARROW_ICON)}
                  >
                    <LayoutTemplateIcon />
                    {picked ? <SetDot /> : null}
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              {/* studio-root brings the editor's accent into the portal. */}
              <DropdownMenuContent align="end" className="studio-root max-w-72 min-w-48">
                {[{ id: NO_TEMPLATE, name: "No template" }, ...templates].map((one) => {
                  const on = one.id === (picked?.id ?? NO_TEMPLATE)
                  return (
                    <DropdownMenuItem key={one.id} onSelect={() => pick(one.id)}>
                      <span className="min-w-0 flex-1 truncate">{one.name}</span>
                      <CheckIcon aria-hidden className={on ? undefined : "opacity-0"} />
                      {on ? <span className="sr-only">, picked</span> : null}
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null
        }
      />
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(next) => {
          if (!next) setAsking(null)
        }}
        title="Replace the words?"
        description={`The words in the box go, and the ${asking?.name ?? ""} template's layout takes their place.`}
        confirmLabel="Replace"
        destructive
        onConfirm={() => {
          if (asking) layOut(asking)
          setAsking(null)
        }}
      />
    </>
  )
}
