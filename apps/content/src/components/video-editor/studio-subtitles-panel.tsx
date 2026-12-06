import * as React from "react"
import { FileTextIcon, ListChecksIcon, PlusIcon, SubtitlesIcon, Trash2Icon, UploadIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { Hint } from "@/components/video-assets/hint"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { SubtitleDownloadMenu, useSubtitleUpload } from "@/components/video-editor/subtitle-file-actions"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { readDescriptionAhead, readTemplatesAhead, SubtitlesDescription } from "@/components/video-editor/subtitles-description"
import { useSubtitleExportFit } from "@/components/video-editor/use-subtitle-export-fit"
import { useSubtitleCheck } from "@/components/video-editor/use-subtitle-check"
import { useSubtitlesUi } from "@/components/video-editor/subtitles-ui"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { subtitleProblems } from "@/lib/video/subtitle-check"
import {
  addSubtitle,
  changeSubtitle,
  readSubtitleTime,
  removeSubtitles,
  subtitleAt,
  subtitleTime,
  type Subtitle,
} from "@/lib/video/subtitles"
import { editorId } from "@/lib/video/timeline-utils"

const SUBTITLES_TABS = [
  { value: "subtitles", label: "Subtitles", icon: SubtitlesIcon },
  { value: "description", label: "Description", icon: FileTextIcon },
] as const
type SubtitlesTab = (typeof SUBTITLES_TABS)[number]["value"]

/**
 * The Subtitles panel: two tabs in its header, Subtitles and the video's
 * YouTube Description (`workspace/docs/youtube-description.md`). Tyler,
 * 5 Dec 2026: "this should not be in the right panel. shopuld be in teh
 * subtitle panel".
 *
 * The Subtitles tab (`workspace/docs/subtitles.md`, Parts 2, 3 and 10): every
 * line of the video's subtitles in time order, its start, end and words
 * edited in place. A click on a row moves the playhead there, the row playing
 * is marked, and the check marks rows a viewer cannot read. Add line types a
 * new one at the playhead; Enter in a row's words types the next.
 */
export function SubtitlesPanel() {
  const { dispatch, store, clock, videoId, projectId, saveNow } = useEditorRuntime()
  const lines = useEditorSelector((state) => state.subtitles)
  const ui = useSubtitlesUi()
  const check = useSubtitleCheck()
  const problems = React.useMemo(() => subtitleProblems(lines, check), [lines, check])
  const fit = useSubtitleExportFit(videoId)
  const [tab, setTab] = React.useState<SubtitlesTab>("subtitles")
  // The description and the templates are read as the panel opens, so its
  // Description tab shows at once.
  const guest = useProjectGuest() !== null
  React.useEffect(() => {
    readDescriptionAhead(videoId).catch(() => undefined)
    if (!guest) readTemplatesAhead(projectId)
  }, [guest, projectId, videoId])
  const [onlyProblems, setOnlyProblems] = React.useState(false)
  // Select puts a tick box on every line; Done takes them away and lets go of the ticks.
  const [selecting, setSelecting] = React.useState(false)
  const [ticked, setTicked] = React.useState<Set<string>>(() => new Set())
  const words = React.useRef(new Map<string, HTMLTextAreaElement>())

  const playingId = React.useSyncExternalStore(
    clock.subscribe,
    () => subtitleAt(store.getSnapshot().state.subtitles, clock.getTime())?.id ?? null,
    () => null
  )

  // A line asked for (a new one, or a double click on its block) takes the
  // cursor once its row is drawn.
  const focusRequest = ui?.focusRequest ?? null
  // A line asked for from the timeline shows the Subtitles tab first.
  const [lastRequest, setLastRequest] = React.useState(focusRequest)
  if (focusRequest !== lastRequest) {
    setLastRequest(focusRequest)
    if (focusRequest) setTab("subtitles")
  }
  React.useEffect(() => {
    if (!focusRequest) return
    const box = words.current.get(focusRequest)
    if (!box) return
    box.focus()
    box.scrollIntoView({ block: "nearest" })
    ui?.focused()
  }, [focusRequest, lines, ui])

  // A filter with nothing left to show goes back to every line.
  const showProblems = onlyProblems && problems.size > 0
  const shown = showProblems ? lines.filter((line) => problems.has(line.id)) : lines
  const tickedNow = lines.filter((line) => ticked.has(line.id))

  function set(next: Subtitle[], transient = false) {
    dispatch({ type: "SET_SUBTITLES", subtitles: next, transient })
  }

  function addAt(atMs: number) {
    const current = store.getSnapshot().state.subtitles
    const added = addSubtitle(current, atMs, editorId())
    if (typeof added === "string") return showErrorToast(added)
    set(added.lines)
    ui?.focusWords(added.line.id)
  }

  const upload = useSubtitleUpload({
    count: lines.length,
    undoable: true,
    onLines: (next) => {
      if (store.refuseIfLocked()) return
      setTicked(new Set())
      set(next)
    },
  })

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Underlined on the header's bottom edge, as the Sounds tabs; a picker of icons once the panel is too narrow. */}
      <DashboardCardHeader className="@container/subtitles">
        <DashboardTabs
          style="underline"
          className="@max-[17.5rem]/subtitles:hidden"
          value={tab}
          onValueChange={(next) => setTab(next === "description" ? "description" : "subtitles")}
          tabs={SUBTITLES_TABS.map((one) => ({
            value: one.value,
            label: one.label,
            count: one.value === "subtitles" && lines.length ? lines.length : undefined,
          }))}
        />
        <div className="hidden min-w-0 @max-[17.5rem]/subtitles:block">
          <IconChoiceMenu
            label="Subtitles or Description"
            value={tab}
            onPick={(next) => setTab(next)}
            choices={SUBTITLES_TABS.map((one) => ({ value: one.value, label: one.label, icon: one.icon }))}
          />
        </div>
        {tab === "subtitles" ? (
          <div className="ml-auto flex shrink-0 items-center">
            <Hint label="Upload a subtitle file">
              <Button type="button" variant="ghost" size="icon" aria-label="Upload a subtitle file" onClick={upload.pick}>
                <UploadIcon />
              </Button>
            </Hint>
            <SubtitleDownloadMenu videoId={videoId} lines={lines} beforeRead={saveNow} />
          </div>
        ) : null}
      </DashboardCardHeader>
      {upload.element}
      {tab === "description" ? (
        <ScrollArea className="min-h-0 flex-1">
          <div className="p-3">
            <SubtitlesDescription />
          </div>
        </ScrollArea>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => addAt(clock.getTime())}>
                <PlusIcon />
                Add line
              </Button>
              {lines.length ? (
              <Button
                type="button"
                variant={selecting ? "secondary" : "outline"}
                size="sm"
                aria-pressed={selecting}
                onClick={() => {
                  if (selecting) setTicked(new Set())
                  setSelecting(!selecting)
                }}
              >
                <ListChecksIcon />
                {selecting ? "Done" : "Select"}
              </Button>
            ) : null}
            {selecting && tickedNow.length ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  onClick={() => {
                    set(removeSubtitles(store.getSnapshot().state.subtitles, ticked))
                    setTicked(new Set())
                  }}
                >
                  <Trash2Icon />
                  Delete {tickedNow.length} {plural(tickedNow.length, "line", "lines")}
                </Button>
              ) : null}
            </div>
            {lines.length ? (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Which lines">
                <FilterPill pressed={!showProblems} onClick={() => setOnlyProblems(false)}>
                  All <span className="tabular-nums">{lines.length}</span>
                </FilterPill>
                {problems.size ? (
                  <FilterPill pressed={showProblems} onClick={() => setOnlyProblems(true)}>
                    <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
                    Needs fixing <span className="tabular-nums">{problems.size}</span>
                  </FilterPill>
                ) : null}
              </div>
            ) : null}
            {fit?.clipsMoved && lines.length ? (
              <p className="text-sm text-muted-foreground">
                The clips changed since the last export, so the downloaded times may no longer fit its file. Export again before you upload.
              </p>
            ) : null}
            {!lines.length ? (
              <div className="grid gap-3">
                <p className="text-sm text-muted-foreground">
                  No subtitles yet. Add line types one at the playhead, and Upload a file brings in an .srt, .vtt or .sbv. They are
                  kept beside the video for YouTube's CC button and never drawn on the picture.
                </p>
                <div>
                  <Button type="button" variant="outline" size="sm" onClick={upload.pick}>
                    <UploadIcon />
                    Upload a file
                  </Button>
                </div>
              </div>
            ) : (
              <ul className="-mx-3 grid" aria-label="Subtitle lines">
                {shown.map((line) => (
                  <SubtitleRow
                    key={line.id}
                    line={line}
                    playing={line.id === playingId}
                    picked={line.id === ui?.picked}
                    ticked={ticked.has(line.id)}
                    selecting={selecting}
                    problems={problems.get(line.id)}
                    wordsRef={(box) => {
                      if (box) words.current.set(line.id, box)
                      else words.current.delete(line.id)
                    }}
                    onTick={(on) => {
                      const next = new Set(ticked)
                      if (on) next.add(line.id)
                      else next.delete(line.id)
                      setTicked(next)
                    }}
                    onSeek={() => {
                      ui?.pick(line.id)
                      clock.seek(line.startMs)
                    }}
                    onChange={(patch, transient) =>
                      set(changeSubtitle(store.getSnapshot().state.subtitles, line.id, patch), transient)
                    }
                    onCommit={() => set(store.getSnapshot().state.subtitles)}
                    onDelete={() => set(removeSubtitles(store.getSnapshot().state.subtitles, [line.id]))}
                    onNext={() => addAt(line.endMs)}
                  />
                ))}
              </ul>
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  )
}

function SubtitleRow({
  line,
  playing,
  picked,
  ticked,
  selecting,
  problems,
  wordsRef,
  onTick,
  onSeek,
  onChange,
  onCommit,
  onDelete,
  onNext,
}: {
  line: Subtitle
  playing: boolean
  picked: boolean
  ticked: boolean
  /** Select is on, so every row shows its tick box. */
  selecting: boolean
  problems: string[] | undefined
  wordsRef: (box: HTMLTextAreaElement | null) => void
  onTick: (on: boolean) => void
  onSeek: () => void
  onChange: (patch: Partial<Pick<Subtitle, "startMs" | "endMs" | "text">>, transient: boolean) => void
  /** Ends a run of typing as one Undo step. */
  onCommit: () => void
  onDelete: () => void
  onNext: () => void
}) {
  const label = `Subtitle at ${subtitleTime(line.startMs)}`
  const empty = !line.text.trim()
  // "No words" is said by the box itself, in red; anything else goes under the words.
  const said = problems?.filter((problem) => problem !== "No words") ?? []
  return (
    <li
      aria-label={label}
      aria-current={playing || undefined}
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 px-3 py-2.5 transition-colors",
        problems?.length ? "bg-destructive/5" : playing || picked ? "bg-muted" : "hover:bg-muted/50"
      )}
      onClick={(event) => {
        // A click on the row's own controls does what they do; anywhere else
        // goes to the line, and so does putting the cursor in its words.
        if ((event.target as HTMLElement).closest("button, input, textarea")) return
        onSeek()
      }}
    >
      <div className="flex items-start gap-2">
        {selecting ? (
          <Checkbox
            checked={ticked}
            onCheckedChange={(on) => onTick(on === true)}
            aria-label={`Tick the ${label.toLowerCase()}`}
            className="mt-1"
          />
        ) : null}
        <div className="grid">
          <TimeField label="Starts" value={line.startMs} onCommit={(startMs) => onChange({ startMs }, false)} />
          <TimeField label="Ends" value={line.endMs} quiet onCommit={(endMs) => onChange({ endMs }, false)} />
        </div>
      </div>
      <div className="grid min-w-0 gap-1">
        <Textarea
          ref={wordsRef}
          rows={1}
          value={line.text}
          placeholder="Missing text. Type what is said"
          aria-label={`Words of the ${label.toLowerCase()}`}
          aria-invalid={problems?.length ? true : undefined}
          className={cn(
            "field-sizing-content min-h-7 resize-none rounded-sm border-transparent bg-transparent px-1 py-0.5 shadow-none focus-visible:border-input dark:bg-transparent",
            empty && "placeholder:text-destructive"
          )}
          onFocus={onSeek}
          onChange={(event) => onChange({ text: event.target.value }, true)}
          onBlur={onCommit}
          onKeyDown={(event) => {
            // Enter types the next line; Shift and Enter breaks this one in two.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              onCommit()
              onNext()
            }
          }}
        />
        {said.length ? <p className="px-1 text-xs text-destructive">{said.join(". ")}.</p> : null}
      </div>
      <Hint label="Delete this line">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 text-muted-foreground"
          aria-label={`Delete the ${label.toLowerCase()}`}
          onClick={onDelete}
        >
          <Trash2Icon />
        </Button>
      </Hint>
    </li>
  )
}

/** "All 5" and "Needs fixing 1" over the lines: the one showing is filled. */
function FilterPill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" size="sm" variant={pressed ? "default" : "outline"} aria-pressed={pressed} className="rounded-full" onClick={onClick}>
      {children}
    </Button>
  )
}

/** A start or end, shown as "1:01.2" and typed the same way. Read when the field is left or Enter is pressed. */
function TimeField({
  label,
  value,
  quiet = false,
  onCommit,
}: {
  label: string
  value: number
  /** The end, under the start and in grey. */
  quiet?: boolean
  onCommit: (ms: number) => void
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const [invalid, setInvalid] = React.useState(false)
  function commit() {
    if (draft === null) return
    const ms = readSubtitleTime(draft)
    if (ms === null) {
      setInvalid(true)
      showErrorToast(`Write the time as minutes and seconds, such as 1:02.5.`)
      return
    }
    setInvalid(false)
    setDraft(null)
    if (ms !== value) onCommit(ms)
  }
  return (
    <Input
      aria-label={label}
      aria-invalid={invalid || undefined}
      inputMode="decimal"
      value={draft ?? subtitleTime(value)}
      className={cn(
        "h-6 w-[4.5rem] rounded-sm border-transparent bg-transparent px-1 font-mono text-sm shadow-none tabular-nums focus-visible:border-input dark:bg-transparent",
        quiet ? "text-muted-foreground" : "font-medium"
      )}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit()
        if (event.key === "Escape") {
          setDraft(null)
          setInvalid(false)
        }
      }}
    />
  )
}
