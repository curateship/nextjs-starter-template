import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import {
  Loader2Icon,
  SparklesIcon,
  FileTextIcon,
} from "lucide-react"

import { CopyLabel } from "@/components/content-app/copy-label"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { ToolCard } from "@/components/video-editor/tool-panel-frame"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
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
import { withEstimate, writerCostCents } from "@/lib/video/ai-estimates"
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
export function SubtitlesDescription() {
  const { videoId } = useEditorRuntime()
  // Read once per video, so going back to the tab shows the words at once
  // (Tyler, 5 Dec 2026: "why does it need to load every time I open the tab").
  const [known] = React.useState(() => knownWords.get(videoId))
  if (known !== undefined) return <DescriptionEditor key={videoId} videoId={videoId} savedWords={known} />
  return <FirstRead key={videoId} videoId={videoId} />
}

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

function FirstRead({ videoId }: { videoId: string }) {
  const read = useLoad(
    () => readDescriptionAhead(videoId),
    (error) => getDescriptionErrorMessage(error, "The description could not be read. Try again."),
    { keys: [videoId] }
  )
  if (read.error && read.data === null) return <ErrorRow message={read.error} onRetry={read.retry} />
  if (read.data === null) return <Loader2Icon className="mx-auto size-4 animate-spin text-muted-foreground" aria-label="Reading the description" />
  return <DescriptionEditor videoId={videoId} savedWords={read.data} />
}

function DescriptionEditor({ videoId, savedWords }: { videoId: string; savedWords: string }) {
  const { projectId, clock } = useEditorRuntime()
  const guest = useProjectGuest() !== null
  const subtitles = useEditorSelector((state) => state.subtitles)
  const [words, setWords] = React.useState(savedWords)
  const box = React.useRef<HTMLTextAreaElement>(null)
  const save = useDescriptionSave(videoId, words)
  // A change made elsewhere (the Clip preview's Timestamps) lands in what is typed.
  React.useEffect(() => {
    const take = (change: (words: string) => string) => setWords((typed) => change(typed))
    openEditors.set(videoId, take)
    return () => {
      if (openEditors.get(videoId) === take) openEditors.delete(videoId)
    }
  }, [videoId])

  const count = descriptionCount(words)
  const videoMs = useEditorDurationMs()
  // YouTube's rules for the times, checked as they are typed (timestamps.md).
  const problems = React.useMemo(() => checkTimestamps(words, videoMs), [words, videoMs])
  const { copied, flash } = useCopiedFlash()
  const subtitleChars = subtitles.reduce((sum, line) => sum + line.text.length + 1, 0)

  return (
    // The Description panel's one section, so no card round it.
    <ToolCard
      solo
      icon={<FileTextIcon />}
      id="tools-description-words"
      title="YouTube description"
      description="It saves as you type. Insert puts the playhead's time where you are typing."
    >
      {guest ? null : (
        <TemplatePicker videoId={videoId} projectId={projectId} words={words} onWords={setWords} subtitleChars={subtitleChars} />
      )}
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="video-description-words">Description</Label>
          <InsertTimeButton clock={clock} box={box} words={words} onWords={setWords} />
        </div>
        <Textarea
          ref={box}
          id="video-description-words"
          value={words}
          maxLength={VIDEO_DESCRIPTION_STORE_MAX}
          className="min-h-56"
          placeholder="What the video gives the viewer, in a few short lines."
          onChange={(event) => setWords(event.target.value)}
          // A click on a time such as "1:44" moves the playhead there (Tyler, 5 Dec 2026:
          // "is it possible to click on the timestamp and it select on the timeline?").
          onClick={(event) => {
            const box = event.currentTarget
            if (box.selectionStart !== box.selectionEnd) return
            const atMs = timeUnderCursor(box.value, box.selectionStart)
            if (atMs !== null) clock.seek(atMs)
          }}
          onBlur={save.flush}
        />
        {problems.length ? <TimestampProblems problems={problems} onSeek={(ms) => clock.seek(ms)} /> : null}
        <WordsToAvoidNote text={words} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={cn("text-sm tabular-nums", count.over ? "font-medium text-destructive" : "text-muted-foreground")}>
          {descriptionCountWords(count)}
        </p>
        {/* Nothing to copy until something is typed (Polish/08 Part 16). */}
        {words.trim() ? (
          <Button type="button" variant="outline" size="sm" onClick={() => void copyDescription(words.trim()).then((done) => done && flash())}>
            <CopyLabel label="Copy" copied={copied} />
          </Button>
        ) : null}
      </div>
    </ToolCard>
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

/** "Insert 2:15": the playhead's time where the cursor is, the cursor left after it (Part 17). */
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
    <Button
      type="button"
      variant="outline"
      size="sm"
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
      Insert {time}
    </Button>
  )
}

/** The project's templates, No template first, and Write with AI for the picked one's "AI writes it" sections (Part 18). */
function TemplatePicker({
  videoId,
  projectId,
  words,
  onWords,
  subtitleChars,
}: {
  videoId: string
  projectId: string
  words: string
  onWords: (words: string) => void
  /** How many characters the subtitles hold, for Write with AI's price. */
  subtitleChars: number
}) {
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

  function use(template: YoutubeTemplateRow) {
    setPickedId(template.id)
    onWords(layOutTemplate(template.sections))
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
      onWords(fillAiSections(words, written))
    } catch (error) {
      showErrorToast(getDescriptionErrorMessage(error, "The description could not be written. Try again."))
    } finally {
      setWriting(false)
    }
  }

  if (!templates.length) return null
  return (
    <div className="grid gap-2">
      <Label htmlFor="video-description-template">Template</Label>
      <Select
        value={picked?.id ?? NO_TEMPLATE}
        onValueChange={(next) => {
          if (next === NO_TEMPLATE) return setPickedId(NO_TEMPLATE)
          const template = templates.find((one) => one.id === next)
          if (!template) return
          // Words already typed are asked about before they go.
          if (words.trim()) setAsking(template)
          else use(template)
        }}
      >
        <SelectTrigger id="video-description-template" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TEMPLATE}>No template</SelectItem>
          {templates.map((template) => (
            <SelectItem key={template.id} value={template.id}>
              {template.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {aiSections.length ? (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={writing} onClick={() => void write()}>
          {writing ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
          {writing ? "Writing…" : withEstimate("Write with AI", cents)}
        </Button>
      ) : null}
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
          if (asking) use(asking)
          setAsking(null)
        }}
      />
    </div>
  )
}
